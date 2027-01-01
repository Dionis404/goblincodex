import type { APIRoute } from 'astro';
import { SFL_API_BASE, fetchWithTimeout } from '../../lib/sflApi';
import { getCachedCatalogItems } from '../../lib/catalog-cache';
import { withTtlCache } from '../../lib/cache';
import { clientIp } from '../../lib/rate-limit';
import { ASSET_GROUPS, PRICE_MODES, buildFarmProfile, validFarmId, type FarmProfile, type PriceMode } from '../../lib/farm-valuation';
import {getPoppyPotionAverage} from '../../lib/poppy-potion-server';
import {farmMarketQuotes} from '../../lib/farm-market-quotes';
import { getCurrentChapter } from '../../lib/chapters';
import { latestFarmFx, type FarmFx } from '../../lib/farm-fx';
import { BONUS_KINDS, type BonusKind } from '../../lib/farm-economy';
import {loadFarmOptimizerMarket} from '../../lib/farm-optimizer-market-server';
import {peteRewardPrices} from '../../lib/pete-quest-prices';
import {profitableDeliveries} from '../../lib/profitable-deliveries';
import {FARM_REFRESH_REQUEST_WINDOW_MS,FARM_REFRESH_PENDING_MS,cooldownSeconds,newerSnapshot,retrySeconds,refreshCooldownMs,refreshAdmissionSeconds,type FarmRefreshPurpose,type RefreshAttempt} from '../../lib/farm-refresh';
import {queueDiggingRefresh} from '../../lib/db';
import {rememberWorkshop,workshopResult} from '../../lib/workshop-server';
import {rememberPersonalDeliveries,personalDeliveryResult,startPersonalDeliveryArchive} from '../../lib/personal-delivery-server';
export const prerender=false;

const TTL=60_000, EMPTY_TTL=3500, LIMIT=150, PAGE_SIZE=25;
const profiles=new Map<string,{at:number;profile:FarmProfile|null}>();
const inflight=new Map<string,Promise<FarmProfile|null>>();
const ipRequests=new Map<string,{at:number;count:number;ids:Set<string>}>();
let lastSweep=0;

function limit(ip:string,id:string) {
  const now=Date.now();
  if(now-lastSweep>60_000) {lastSweep=now; for(const [key,r] of ipRequests)if(now-r.at>=60_000)ipRequests.delete(key);}
  let r=ipRequests.get(ip);
  if(!r||now-r.at>=60_000) {r={at:now,count:0,ids:new Set()};ipRequests.set(ip,r);}
  if(r.count>=30||(!r.ids.has(id)&&r.ids.size>=4))return Math.max(1,Math.ceil((r.at+60_000-now)/1000));
  r.count++;r.ids.add(id);return null;
}
function json(data:unknown,status=200,extra:Record<string,string>={}) {
  return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow',...extra}});
}
async function flowerRate():Promise<FarmFx|null> {
  const {data}=await withTtlCache('farm-profile:flower-rate',5*60_000,async()=>{
    const r=await fetchWithTimeout(`${SFL_API_BASE}/sfl/prices/flower-rate?hours=24`,10000);
    if(!r.ok)throw Error('flower rate unavailable');
    const points=await r.json();
    if(!latestFarmFx(points))throw Error('flower rate missing');
    return points;
  },{swr:true});
  // A stale-if-error cache must not turn a day-old quote into a current rate.
  return latestFarmFx(data);
}
async function compute(id:string):Promise<FarmProfile|null> {
  const u=new URL(`${SFL_API_BASE}/farms`);u.searchParams.set('ids',id);
  const r=await fetchWithTimeout(u.toString(),10000);
  if(!r.ok)throw Error('collector unavailable');
  const batch=await r.json();
  if(!batch||typeof batch!=='object'||!Object.hasOwn(batch,id))throw Error('unexpected collector response');
  const snapshot=batch[id];
  if(snapshot==null)return null;
  if(!snapshot.data||typeof snapshot.data!=='object'||!snapshot.data.farm||typeof snapshot.data.farm!=='object'||!Number.isFinite(Date.parse(snapshot.updated_at)))throw Error('invalid snapshot');
  const [quoted,catalog,exchange,potion]=await Promise.allSettled([farmMarketQuotes(),getCachedCatalogItems(),flowerRate(),getPoppyPotionAverage()]);
  const sprites=new Map<string,string>();
  if(catalog.status==='fulfilled')for(const i of catalog.value.data) {
    if(i.sprite && /^[a-zA-Z0-9_./ -]+\.(?:png|webp|svg)$/i.test(i.sprite)&&!i.sprite.includes('..'))
      sprites.set(`${i.type==='wearable'?'wearables':'collectibles'}:${i.name}`,`/sprites/${i.sprite}`);
  }
  const profile=buildFarmProfile({id,farm:snapshot.data,capturedAt:snapshot.updated_at,
    quotes:quoted.status==='fulfilled'?quoted.value:[],marketAvailable:quoted.status==='fulfilled',
    ticketName:getCurrentChapter()?.ticket,spriteByName:sprites,flowerRate:exchange.status==='fulfilled'?exchange.value:null,catalog:catalog.status==='fulfilled'?catalog.value.data:undefined,potionAverage:potion.status==='fulfilled'?potion.value:undefined});
  rememberPersonalDeliveries(profile,snapshot.data.farm,quoted.status==='fulfilled'?quoted.value:[]);
  rememberWorkshop(profile,snapshot.data.farm,quoted.status==='fulfilled'?quoted.value:[]);
  startPersonalDeliveryArchive();
  return profile;
}
async function collectorStamp(id:string):Promise<string|null>{
 const u=new URL(`${SFL_API_BASE}/farms`);u.searchParams.set('ids',id);
 const r=await fetchWithTimeout(u.toString(),10000);
 if(!r.ok)throw Error('collector unavailable');
 const stamp=(await r.json())?.[id]?.updated_at;
 if(typeof stamp!=='string'||!Number.isFinite(Date.parse(stamp)))return null;
 const cached=profiles.get(id);if(cached?.profile&&newerSnapshot(stamp,cached.profile.capturedAt))cached.at=0;
 const queued=farmRefreshes.get(id);if(queued&&newerSnapshot(stamp,queued.baseline))farmRefreshes.delete(id);
 return stamp;
}
async function profileFor(id:string) {
  const hit=profiles.get(id);
  if(hit&&Date.now()-hit.at<(hit.profile?TTL:EMPTY_TTL))return hit.profile;
  const running=inflight.get(id);if(running)return running;
  if(inflight.size>=8)throw Error('busy');
  const p=compute(id).then(profile=>{
    profiles.delete(id);profiles.set(id,{at:Date.now(),profile});
    while(profiles.size>LIMIT)profiles.delete(profiles.keys().next().value!);
    return profile;
  }).finally(()=>inflight.delete(id));
  inflight.set(id,p);return p;
}
export const GET:APIRoute=async context=>{
  const url=context.url,id=(url.searchParams.get('id')??'').trim();
  if(!validFarmId(id))return json({status:'invalid'},400);
  let socket:string|undefined;try{socket=context.clientAddress;}catch{}
  const wait=limit(clientIp(context.request,socket),id);
  if(wait)return json({status:'limited'},429,{'Retry-After':String(wait)});
  try {
    if(url.searchParams.get('view')==='stamp'){
      const stamp=await collectorStamp(id);
      if(!stamp)return json({status:'pending'},202);
      return json({status:'ready',capturedAt:stamp});
    }
    const profile=await profileFor(id);
    if(!profile)return json({status:'pending'},202);
    if(url.searchParams.get('view')==='workshop')return json(await workshopResult(profile));
    if(url.searchParams.get('view')==='personal-deliveries'){
      const kind=url.searchParams.get('kind')??'tickets';
      if(kind!=='tickets'&&kind!=='coins'&&kind!=='flower')return json({status:'invalid'},400);
      return json(await personalDeliveryResult(profile,kind,url.searchParams.get('history')==='1'));
    }
    if(url.searchParams.get('view')==='profitable-deliveries'){
      const market=await loadFarmOptimizerMarket();
      const p=profitableDeliveries(profile.analysis.operations.orders,market,profile.analysis.calculator,profile.capturedAt);
      return json(p,p.status==='ready'?200:503);
    }
    if(url.searchParams.get('view')==='pete-reward-prices'){
      const market=await loadFarmOptimizerMarket();
      const now=Date.now();
      return json({status:'ready',valuedAt:now,prices:peteRewardPrices(market,profile.flowerRate,now)});
    }
    if(url.searchParams.get('view')==='identity'){
      const {id,name,level,capturedAt,avatarToken}=profile;return json({status:'ready',identity:{id,name,level,capturedAt,avatarToken}});
    }
    if(url.searchParams.get('view')==='calculator'){
      const {id,name,capturedAt,vip,island,xp,level,ascension,coins,resourceFee,flowerRate,avatarToken}=profile;
      return json({status:'ready',snapshot:{id,name,capturedAt,vip,island,xp,level,ascension,coins,resourceFee,flowerRate,avatarToken,readiness:profile.analysis.readiness,operations:profile.analysis.operations,economy:profile.analysis.economy,routine:profile.routine??[],...profile.analysis.calculator}});
    }
    if(url.searchParams.get('view')==='overview')return json({status:'ready',world:profile.analysis.world,otherCount:profile.analysis.otherInventory.length});
    if(url.searchParams.get('view')==='inventory'){
      const q=(url.searchParams.get('q')??'').trim().slice(0,100).toLowerCase();
      const items=profile.analysis.otherInventory.filter(x=>!q||x.name.toLowerCase().includes(q)||x.group.toLowerCase().includes(q));
      const pageSize=25,pages=Math.max(1,Math.ceil(items.length/pageSize)),page=Math.min(pages,Math.max(1,Math.floor(Number(url.searchParams.get('page'))||1)));
      return json({status:'ready',items:items.slice((page-1)*pageSize,page*pageSize),matched:items.length,page,pages});
    }
    if(url.searchParams.get('view')==='bonuses'){
      const resource=url.searchParams.get('resource')??'all';
      const kind=url.searchParams.get('kind')??'all',q=(url.searchParams.get('q')??'').trim().slice(0,100).toLowerCase();
      const items=profile.analysis.bonuses.filter(b=>(resource==='all'||b.resourceIds?.includes(resource))&&(kind==='all'||(BONUS_KINDS.includes(kind as BonusKind)&&b.kind===kind))&&(!q||[b.name,b.label,...b.effects].some(s=>s.toLowerCase().includes(q))));
      const pageSize=12,pages=Math.max(1,Math.ceil(items.length/pageSize)),page=Math.min(pages,Math.max(1,Math.floor(Number(url.searchParams.get('page'))||1)));
      return json({status:'ready',items:items.slice((page-1)*pageSize,page*pageSize),matched:items.length,page,pages,resources:Object.fromEntries([...new Set(profile.analysis.bonuses.flatMap(b=>b.resourceIds??[]))].map(id=>[id,profile.analysis.bonuses.filter(b=>b.resourceIds?.includes(id)).length])),counts:profile.analysis.bonusCounts,catalogAvailable:profile.catalogAvailable});
    }
    const category=url.searchParams.get('category')??'all';
    const mode:PriceMode=PRICE_MODES.includes(url.searchParams.get('sort') as PriceMode)?url.searchParams.get('sort') as PriceMode:'sale';
    const q=(url.searchParams.get('q')??'').trim().slice(0,100).toLocaleLowerCase('ru');
    const missing=url.searchParams.get('missing')==='1';
    const filtered=profile.assets.filter(a=>(category==='all'||(ASSET_GROUPS.includes(category as typeof ASSET_GROUPS[number])&&a.group===category))&&(!q||a.name.toLocaleLowerCase('ru').includes(q))&&(!missing||a.prices[mode]==null));
    filtered.sort((a,b)=>{
      const av=a.prices[mode],bv=b.prices[mode];
      if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;
      return (bv??0)*b.quantity-(av??0)*a.quantity||a.name.localeCompare(b.name);
    });
    const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
    const page=Math.min(pages,Math.max(1,Math.floor(Number(url.searchParams.get('page'))||1)));
    const {assets,analysis,...summary}=profile;
    return json({status:'ready',summary:{...summary,operations:analysis.operations,readiness:analysis.readiness,economy:analysis.economy,bonusCounts:analysis.bonusCounts},rows:filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE),page,pages,matched:filtered.length});
  }catch(err){
    console.error('[farm-profile] unavailable',err instanceof Error?err.message:'unknown');
    return json({status:'unavailable'},503);
  }
};

// A manual refresh only enqueues a read-only snapshot in the existing collector.
// Never expose credentials or start direct SFL requests, and bound queue pressure.
const refreshRequests=new Map<string,RefreshAttempt[]>(),farmRefreshes=new Map<string,{queuedAt:number;baseline:string}>();
let globalRefreshes:RefreshAttempt[]=[];
export const POST:APIRoute=async context=>{
  const id=(context.url.searchParams.get('id')??'').trim();
  if(!validFarmId(id))return json({status:'invalid'},400);
  if(!context.request.headers.get('content-type')?.startsWith('application/json'))return json({status:'invalid'},415);
  const origin=context.request.headers.get('origin');
  const fetchSite=context.request.headers.get('sec-fetch-site');
  if(fetchSite==='cross-site'||(origin&&origin!==context.url.origin&&fetchSite!=='same-origin'))return json({status:'forbidden'},403);
  let socket:string|undefined;try{socket=context.clientAddress;}catch{}
  const ip=clientIp(context.request,socket),now=Date.now();
  const purpose:FarmRefreshPurpose=context.url.searchParams.get('purpose')==='digging'?'digging':'normal';
  const period=FARM_REFRESH_PENDING_MS;
  // Refresh only an already opened profile. The ordinary GET covers unseen IDs.
  const profile=profiles.get(id)?.profile;
  if(!profile)return json({status:'not-loaded'},409);
  const fresh=(capturedAt:string|null)=>{
    const retryAfter=capturedAt?cooldownSeconds(capturedAt,Date.now(),purpose):null;
    return json({status:'fresh',capturedAt,retryAfter,cooldownSeconds:refreshCooldownMs(purpose)/1000},200,retryAfter!==null?{'Retry-After':String(retryAfter)}:{});
  };
  if((cooldownSeconds(profile.capturedAt,now,purpose)??0)>0)return fresh(profile.capturedAt);
  for(const [key,entry] of farmRefreshes)if(now-entry.queuedAt>=period)farmRefreshes.delete(key);
  for(const [key,stamps] of refreshRequests){const recent=stamps.filter(t=>now-t.at<FARM_REFRESH_REQUEST_WINDOW_MS);if(recent.length)refreshRequests.set(key,recent);else refreshRequests.delete(key);}
  const recent=refreshRequests.get(ip)??[];
  globalRefreshes=globalRefreshes.filter(t=>now-t.at<60_000);
  const queued=farmRefreshes.get(id);
  const queuedResponse=(entry:{queuedAt:number;baseline:string})=>json({status:'refreshing',capturedAt:entry.baseline,queuedAt:entry.queuedAt,retryAfter:Math.max(1,Math.ceil((entry.queuedAt+period-Date.now())/1000)),pollAfter:10},202);
  if(queued)return queuedResponse(queued);
  const retryAfter=refreshAdmissionSeconds(recent,globalRefreshes,purpose,now);
  if(retryAfter)return json({status:'limited',retryAfter},429,{'Retry-After':String(retryAfter)});
  const attempt={at:now,purpose};
  refreshRequests.set(ip,[...recent,attempt]);globalRefreshes.push(attempt);
  const entry={queuedAt:now,baseline:profile.capturedAt};farmRefreshes.set(id,entry);
  try{
    if(purpose==='digging'){
      const result=await queueDiggingRefresh(id);
      if(result.status==='fresh'){
        farmRefreshes.delete(id);profiles.delete(id);return fresh(result.capturedAt);
      }
      if(result.status==='limited'){
        farmRefreshes.delete(id);return json({status:'limited',retryAfter:30},429,{'Retry-After':'30'});
      }
      if(result.status==='missing'||!result.capturedAt){
        farmRefreshes.delete(id);return json({status:'unavailable',reason:'not-found'},503);
      }
      // Queue response baseline must remain the originally shown snapshot;
      // a newer DB snapshot will be picked up by the client's next poll.
      return queuedResponse(entry);
    }
    const r=await fetch(`${SFL_API_BASE}/farm/${id}/refresh`,{method:'POST',signal:AbortSignal.timeout(10000)});
    if(r.status===429){farmRefreshes.delete(id);const wait=retrySeconds(r.headers.get('Retry-After'))??60;return json({status:'limited',retryAfter:wait},429,{'Retry-After':String(wait)});}
    if(!r.ok)throw Error('queue unavailable');
    const data=await r.json();
    if(data.status==='fresh'){
      farmRefreshes.delete(id);
      // The collector may be newer than the profile cache. Get its actual
      // stamp; don't derive a made-up cooldown from the stale local profile.
      let stamp:string|null=null;try{stamp=await collectorStamp(id);}catch{/* exact time unavailable */}
      profiles.delete(id);return fresh(stamp);
    }
    if(data.status==='skipped'){farmRefreshes.delete(id);return json({status:'unavailable',reason:'not-found'},503);}
    if(data.status!=='refreshing'){farmRefreshes.delete(id);return json({status:'unavailable'},503);}
    return queuedResponse(entry);
  }catch{farmRefreshes.delete(id);return json({status:'unavailable'},503);}
};
