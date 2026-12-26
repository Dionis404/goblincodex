import type { APIRoute } from 'astro';
import { SFL_API_BASE, fetchWithTimeout } from '../../lib/sflApi';
import { getCachedCatalogItems } from '../../lib/catalog-cache';
import { withTtlCache } from '../../lib/cache';
import { clientIp } from '../../lib/rate-limit';
import { ASSET_GROUPS, PRICE_MODES, buildFarmProfile, validFarmId, type FarmProfile, type MarketQuote, type PriceMode } from '../../lib/farm-valuation';
import { getCurrentChapter } from '../../lib/chapters';
import { latestFarmFx, type FarmFx } from '../../lib/farm-fx';
import { BONUS_KINDS, type BonusKind } from '../../lib/farm-economy';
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
async function market():Promise<MarketQuote[]> {
  const {data}=await withTtlCache('farm-profile:market',5*60_000,async()=>{
    // One batch from collector's own DB, never a request per individual NFT.
    const r=await fetchWithTimeout(`${SFL_API_BASE}/sfl/prices/latest?limit=20000`,15000);
    if(!r.ok)throw Error('market unavailable');
    const quotes=await r.json();
    if(!Array.isArray(quotes)||!quotes.length)throw Error('market empty');
    return quotes as MarketQuote[];
  },{swr:true});
  return data;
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
  const [quoted,catalog,exchange]=await Promise.allSettled([market(),getCachedCatalogItems(),flowerRate()]);
  const sprites=new Map<string,string>();
  if(catalog.status==='fulfilled')for(const i of catalog.value.data) {
    if(i.sprite && /^[a-zA-Z0-9_./ -]+\.(?:png|webp|svg)$/i.test(i.sprite)&&!i.sprite.includes('..'))
      sprites.set(`${i.type==='wearable'?'wearables':'collectibles'}:${i.name}`,`/sprites/${i.sprite}`);
  }
  return buildFarmProfile({id,farm:snapshot.data,capturedAt:snapshot.updated_at,
    quotes:quoted.status==='fulfilled'?quoted.value:[],marketAvailable:quoted.status==='fulfilled',
    ticketName:getCurrentChapter()?.ticket,spriteByName:sprites,flowerRate:exchange.status==='fulfilled'?exchange.value:null,catalog:catalog.status==='fulfilled'?catalog.value.data:undefined});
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
    const profile=await profileFor(id);
    if(!profile)return json({status:'pending'},202);
    if(url.searchParams.get('view')==='overview')return json({status:'ready',world:profile.analysis.world,otherCount:profile.analysis.otherInventory.length});
    if(url.searchParams.get('view')==='inventory'){
      const q=(url.searchParams.get('q')??'').trim().slice(0,100).toLowerCase();
      const items=profile.analysis.otherInventory.filter(x=>!q||x.name.toLowerCase().includes(q)||x.group.toLowerCase().includes(q));
      const pageSize=25,pages=Math.max(1,Math.ceil(items.length/pageSize)),page=Math.min(pages,Math.max(1,Math.floor(Number(url.searchParams.get('page'))||1)));
      return json({status:'ready',items:items.slice((page-1)*pageSize,page*pageSize),matched:items.length,page,pages});
    }
    if(url.searchParams.get('view')==='bonuses'){
      const kind=url.searchParams.get('kind')??'all',q=(url.searchParams.get('q')??'').trim().slice(0,100).toLowerCase();
      const items=profile.analysis.bonuses.filter(b=>(kind==='all'||(BONUS_KINDS.includes(kind as BonusKind)&&b.kind===kind))&&(!q||[b.name,b.label,...b.effects].some(s=>s.toLowerCase().includes(q))));
      const pageSize=12,pages=Math.max(1,Math.ceil(items.length/pageSize)),page=Math.min(pages,Math.max(1,Math.floor(Number(url.searchParams.get('page'))||1)));
      return json({status:'ready',items:items.slice((page-1)*pageSize,page*pageSize),matched:items.length,page,pages,counts:profile.analysis.bonusCounts,catalogAvailable:profile.catalogAvailable});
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
    return json({status:'ready',summary:{...summary,economy:analysis.economy,bonusCounts:analysis.bonusCounts},rows:filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE),page,pages,matched:filtered.length});
  }catch(err){
    console.error('[farm-profile] unavailable',err instanceof Error?err.message:'unknown');
    return json({status:'unavailable'},503);
  }
};
