import {getTicketVariantRows,getDeliveryObservedPrices,getDeliveryCraftLayouts} from './db';
import {getCurrentChapter} from './chapters';
import {ticketVariantDays,ticketCostSummaries,type TicketVariantStats,type TicketVariant} from './delivery-variants';
import {makeDeliveryValuer,DELIVERY_PRICE_NAMES} from './delivery-analytics';
import {discoveredCraftRecipes} from './delivery-production';
import {deliveryQuoteKey} from './market-item-identity';
const WINDOW=30;

async function historicalCosts(variants:TicketVariant[]){
 const primary=variants.filter(v=>v.dates.some(d=>d.typical));
 const times=[...new Set(primary.flatMap(v=>v.dates.flatMap(d=>d.typical&&d.observedAt?[d.observedAt]:[])))];
 if(!times.length)return ticketCostSummaries(variants,()=>null);
 const orderNames=[...new Set(primary.flatMap(v=>Object.keys(v.items)))];
 const dollNames=orderNames.filter(n=>n==='Doll'||n.endsWith(' Doll'));
 const craft=discoveredCraftRecipes(await getDeliveryCraftLayouts(dollNames.length?[...new Set(['Doll',...dollNames])]:[]));
 const names=[...new Set([...DELIVERY_PRICE_NAMES,...orderNames,...Object.values(craft).flatMap(r=>Object.keys(r.items))])];
 const keyNames=new Map<string,string[]>();
 for(const name of names){const key=deliveryQuoteKey(name);if(key){const a=keyNames.get(key)??[];a.push(name);keyNames.set(key,a);}}
 const quotes=await getDeliveryObservedPrices([...keyNames.keys()],times);
 const maps=new Map<string,Record<string,number|null>>(),offers=new Map<string,Record<string,number|null>>();
 for(const q of quotes){const t=q.at.toISOString(),names=keyNames.get(q.item_key);if(!names)continue;
  const m=maps.get(t)??{},s=offers.get(t)??{};
  for(const name of names){m[name]=q.floor!==null&&Number.isFinite(q.floor)&&q.floor>0?q.floor:null;s[name]=q.offer!==null&&Number.isFinite(q.offer)&&q.offer>0?q.offer:null;}
  maps.set(t,m);offers.set(t,s);
 }
 const today=new Date().toISOString().slice(0,10);
 const valuers=new Map(times.filter(t=>maps.has(t)).map(t=>[t,makeDeliveryValuer(maps.get(t)??{},offers.get(t)??{},Date.parse(t),t.slice(0,10)===today?craft:{})]));
 return ticketCostSummaries(variants,(v,d)=>{
  if(!d.observedAt)return null;
  const valuer=valuers.get(d.observedAt);if(!valuer)return null;
  return valuer.value({npc:v.npc,kind:'tickets',at:d.observedAt,items:v.items,count:1,reward:v.base,minReward:v.base,maxReward:v.base}).cost;
 });
}
export async function ticketVariantStats():Promise<TicketVariantStats>{
 const chapter=getCurrentChapter(),ticket=chapter?.ticket??null;
 if(!ticket)return {ticket:null,days:WINDOW,since:null,latest:null,daysCovered:0,variants:[],npcCosts:{}};
 const rows=(await getTicketVariantRows()).filter(r=>r.at.getTime()>=Date.parse(chapter!.startDate));
 const variants=ticketVariantDays(rows),dates=[...new Set(variants.flatMap(r=>r.dates.map(d=>d.day)))].sort();
 // The variant archive stays available even if historical quotes are temporarily unavailable.
 const costs=await historicalCosts(variants).catch(()=>ticketCostSummaries(variants,()=>null));
 return {ticket,days:WINDOW,since:dates[0]??null,latest:dates.at(-1)??null,daysCovered:dates.length,...costs};
}
