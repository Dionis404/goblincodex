import type {APIRoute} from 'astro';
import {cachedJsonResponse,errorJsonResponse,withTtlCache} from '../../../lib/cache';
import {getTicketDeliveryRows,getCachedMoneyDeliveryRows,getLegacyMoneyDeliveryRows,getDetailedMoneyDeliveryRows,getDeliveryObservedPrices,getDeliveryCraftLayouts} from '../../../lib/db';
import {aggregateMoneySample,normalizeBasket,makeDeliveryValuer,dailyDeliveryHistory,npcDeliveryHistory,DELIVERY_PRICE_NAMES,DELIVERY_DAYS,type DeliveryKind,type DeliveryObservation} from '../../../lib/delivery-analytics';
import {summarizeDeliveryRows,summarizeDailyDeliveries} from '../../../lib/delivery-totals';
import {discoveredCraftRecipes} from '../../../lib/delivery-production';
import {FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS} from '../../../lib/farm-market-ids.generated';
import {getCurrentChapter} from '../../../lib/chapters';

export const prerender=false;
async function load(kind:DeliveryKind){
 const now=new Date().toISOString();
 let current:DeliveryObservation[]=[],history:DeliveryObservation[]=[],legacy:DeliveryObservation[]=[];
 let source='ticket_consensus',detailActive=false;
 if(kind==='tickets'){
  const chapter=getCurrentChapter();
  const rows=(await getTicketDeliveryRows()).filter(r=>!chapter||r.at.getTime()>=Date.parse(chapter.startDate));
  for(const r of rows){
   const items=normalizeBasket(r.items);if(!items)continue;
   const o:DeliveryObservation={kind,npc:r.npc,at:r.at.toISOString(),items,count:r.count,reward:r.reward,minReward:r.reward,maxReward:r.reward};
   history.push(o);if(r.latest)current.push(o);
  }
 }else{
  const [sample,old,detail]=await Promise.all([getCachedMoneyDeliveryRows(),getLegacyMoneyDeliveryRows(kind),getDetailedMoneyDeliveryRows(kind)]);
  current=aggregateMoneySample(sample,now).filter(o=>o.kind===kind);source='recent_farm_cache';
  detailActive=detail.length>0;
  history=detail.flatMap(r=>{const items=normalizeBasket(r.items);return items?[{...r,kind,items,at:r.at.toISOString()}]:[]});
  // Legacy stats contain rewards but not item quantities; never estimate historical cost from them.
  const detailedDays=new Set(history.map(r=>(r.day??r.at.slice(0,10))+'|'+r.npc));
  legacy=old.filter(r=>!detailedDays.has(r.day+'|'+r.npc)&&r.count>0&&Number.isFinite(r.reward)).map(r=>({...r,kind,at:r.day+'T00:00:00.000Z',items:null}));
 }
 // All requested resource keys are looked up in a single bounded indexed query.
 // Current rows valued at the request time; historic rows at actual observation time.
 const all=[...current,...history],orderNames=[...new Set(all.flatMap(o=>Object.keys(o.items??{})))];
 const dollNames=orderNames.filter(n=>n==='Doll'||n.endsWith(' Doll'));
 const discovered=discoveredCraftRecipes(await getDeliveryCraftLayouts(dollNames.length?[...new Set(['Doll',...dollNames])]:[]));
 const names=[...new Set([...DELIVERY_PRICE_NAMES,...orderNames,...Object.values(discovered).flatMap(r=>Object.keys(r.items))])];
 const ids=new Map(names.flatMap(name=>Object.hasOwn(FARM_COLLECTIBLE_IDS,name)?[[name,'collectibles-'+FARM_COLLECTIBLE_IDS[name]] as const]:Object.hasOwn(FARM_WEARABLE_IDS,name)?[[name,'wearables-'+FARM_WEARABLE_IDS[name]] as const]:[]));
 const times=[...new Set(all.map(o=>o.at))];
 const quotes=await getDeliveryObservedPrices([...new Set(ids.values())],times);
 const maps=new Map<string,Record<string,number|null>>(),offers=new Map<string,Record<string,number|null>>();
 const keyNames=new Map<string,string[]>();for(const [n,k] of ids){const a=keyNames.get(k)??[];a.push(n);keyNames.set(k,a);}
 for(const q of quotes){const t=q.at.toISOString(),names=keyNames.get(q.item_key);if(!names)continue;const m=maps.get(t)??{},s=offers.get(t)??{};for(const name of names){m[name]=q.floor!==null&&Number.isFinite(q.floor)&&q.floor>0?q.floor:null;s[name]=q.offer!==null&&Number.isFinite(q.offer)&&q.offer>0?q.offer:null;}maps.set(t,m);offers.set(t,s);}
 const valuer=new Map([...new Set([...times,...legacy.map(o=>o.at)])].map(at=>[at,makeDeliveryValuer(maps.get(at)??{},offers.get(at)??{},Date.parse(at),at.slice(0,10)===now.slice(0,10)?discovered:{})]));
 const value=(r:DeliveryObservation)=>valuer.get(r.at)!.value(r);
 const valued=current.map(value).sort((a,b)=>kind==='tickets'?(a.perTicket??Infinity)-(b.perTicket??Infinity):b.count-a.count);
 const historicValues=[...history,...legacy].map(value);
 const historical=dailyDeliveryHistory(historicValues);
 return {kind,source,detailActive,days:DELIVERY_DAYS,chapter:getCurrentChapter()?.name??null,ticketName:getCurrentChapter()?.ticket??null,
   capturedAt:current[0]?.at??null,observations:current.reduce((s,r)=>s+r.count,0),current:valued,history:historical,npcHistory:npcDeliveryHistory(historicValues),currentTotals:summarizeDeliveryRows(valued),dailyTotals:summarizeDailyDeliveries(historicValues)};
}
export const GET:APIRoute=async({url})=>{
 const kind=url.searchParams.get('kind')??'tickets';
 if(kind!=='tickets'&&kind!=='coins'&&kind!=='flower')return new Response('Invalid delivery type',{status:400});
 try{const {data,cached}=await withTtlCache('delivery-analytics:v6:'+kind,15*60_000,()=>load(kind),{swr:true});return cachedJsonResponse(data,cached,600);}
 catch(e){return errorJsonResponse(e,'[delivery-analytics]');}
};
