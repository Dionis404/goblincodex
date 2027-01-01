import {normalizeBasket,type DeliveryKind,type DeliveryObservation,type DeliveryValue,type BasketItems} from './delivery-analytics';
import {getCurrentChapter} from './chapters';
import {obj,arr,num,parseReward,projectOrder,rewardContext,type FarmReward,type RewardBoost} from './farm-order-mechanics';
import type {FarmOrder} from './farm-operations';

export const TICKET_BASE:Record<string,number>={"pumpkin' pete":1,bert:2,miranda:2,finley:2,raven:4,finn:5,timmy:5,cornwell:3,tywin:10,jester:4,pharaoh:6};
export type TrackedDelivery={key:string;npc:string;kind:DeliveryKind;items:BasketItems;base:number;ticket:string|null;readyAt:number|null;completedAt:number|null;skipped:boolean};
export type DeliveryCounter={delivered:number;skipped:number};
export type DeliveryCapture={valid:boolean;at:string;orders:TrackedDelivery[];counters:Record<string,DeliveryCounter>};
export type DeliveryEvent={key:string;npc:string;kind:DeliveryKind|null;items:BasketItems|null;base:number|null;ticket:string|null;from:string|null;at:string;source:'completed'|'counter'|'unmatched';count:number};
export type FarmDeliveryCurrent=DeliveryValue&{available:Record<string,number|null>;readyAt:number|null;blocked:boolean;note?:string;boosts:RewardBoost[];ticket:string|null};
export type FarmDeliveryHistory=DeliveryEvent&{value:DeliveryValue|null};
export type PersonalDeliveryResult={id:string;name:string;capturedAt:string;ticketName:string|null;kind:DeliveryKind;current:FarmDeliveryCurrent[];completedToday:DeliveryEvent[];history:FarmDeliveryHistory[];unmatched:FarmDeliveryHistory[];archive:'ready'|'unavailable';since:string|null};

export function deliveryKind(npc:string,r:FarmReward):{kind:DeliveryKind;base:number}|null{
 if((r.flower??0)>0&&(r.coins??0)>0)return null;
 if((r.flower??0)>0)return {kind:'flower',base:r.flower!};
 if((r.coins??0)>0)return {kind:'coins',base:r.coins!};
 const base=Object.hasOwn(TICKET_BASE,npc)?TICKET_BASE[npc]:0;
 return base?{kind:'tickets',base}:null;
}
const timestamp=(x:unknown)=>{const n=num(x);return n!==null&&n>=Date.UTC(2023,0,1)&&n<=Date.UTC(2100,0,1)?n:null;};
const count=(x:unknown)=>{const n=num(x);return n!==null&&Number.isSafeInteger(n)?n:null;};
export function captureDeliveries(raw:unknown,at:string,keyFor:(id:string)=>string):DeliveryCapture{
 const f=obj(raw),when=Date.parse(at),orders:TrackedDelivery[]=[],valid=Array.isArray(obj(f.delivery).orders);
 for(const a of arr(obj(f.delivery).orders).slice(0,100)){
  const o=obj(a),npc=typeof o.from==='string'?o.from.slice(0,100):'',items=normalizeBasket(o.items),kind=deliveryKind(npc,parseReward(o.reward));
  if(!npc||!items||!kind||typeof o.id!=='string'||!o.id||o.id.length>200)continue;
  const completed=timestamp(o.completedAt),completedAt=completed!==null&&completed<=when?completed:null;
  orders.push({key:keyFor(o.id),npc,...kind,items,readyAt:timestamp(o.readyAt),completedAt,skipped:!!o.skippedAt,ticket:kind.kind==='tickets'?getCurrentChapter(new Date(completedAt??when))?.ticket??null:null});
 }
 const counters:Record<string,DeliveryCounter>=Object.create(null);
 for(const [npc,a] of Object.entries(obj(f.npcs)).slice(0,200)){
  const n=obj(a),delivered=n.deliveryCount===undefined?0:count(n.deliveryCount),skipped=n.skippedCount===undefined?0:count(n.skippedCount);
  if(delivered!==null&&skipped!==null&&npc.length<=100)counters[npc]={delivered,skipped};
 }
 if(f.npcs&&typeof f.npcs==='object'&&!Array.isArray(f.npcs))for(const order of orders)if(!Object.hasOwn(obj(f.npcs),order.npc))counters[order.npc]={delivered:0,skipped:0};
 return {valid,at:new Date(at).toISOString(),orders,counters};
}
function event(o:TrackedDelivery,at:string,source:'completed'|'counter',from:string|null):DeliveryEvent{
 return {key:o.key,npc:o.npc,kind:o.kind,items:o.items,base:o.base,ticket:o.kind==='tickets'?getCurrentChapter(new Date(at))?.ticket??null:null,at,source,from,count:1};
}
/** A disappearing order is NOT evidence on its own. A counter confirms a
 * delivery, but the basket is only attributed if exactly one previous open
 * order vanished, the delivered counter advanced once, and no skip advanced.
 * Retain the observation interval and distinguish it from completedAt. */
export function deliveryEvents(previous:DeliveryCapture|null,next:DeliveryCapture):DeliveryEvent[]{
 if(!next.valid)return [];
 const events=next.orders.filter(o=>!o.skipped&&o.completedAt!==null).map(o=>event(o,new Date(o.completedAt!).toISOString(),'completed',null));
 if(!previous?.valid||Date.parse(previous.at)>=Date.parse(next.at))return events;
 const still=new Set(next.orders.map(o=>o.key)),prior=new Set(previous.orders.filter(o=>o.completedAt!==null).map(o=>o.key));
 for(const [npc,before] of Object.entries(previous.counters)){
  const after=next.counters[npc];if(!after||after.delivered<=before.delivered||after.skipped<before.skipped)continue;
  const delta=after.delivered-before.delivered;
  const explicit=events.filter(e=>e.npc===npc&&!prior.has(e.key)&&Date.parse(e.at)>Date.parse(previous.at)).length;
  let missing=Math.max(0,delta-explicit);
  if(!missing)continue;
  const vanished=previous.orders.filter(o=>o.npc===npc&&!o.skipped&&o.completedAt===null&&!still.has(o.key)&&o.readyAt!==null&&o.readyAt<=Date.parse(next.at));
  if(delta===1&&explicit===0&&after.skipped===before.skipped&&vanished.length===1){
   events.push(event(vanished[0],next.at,'counter',previous.at));missing--;
  }
  if(missing>0)events.push({key:'gap:'+npc+':'+next.at,npc,kind:null,items:null,base:null,ticket:null,at:next.at,from:previous.at,source:'unmatched',count:missing});
 }
 return events;
}
/** Current UTC game day only. Do not assign a counter interval crossing reset
 * to either day, or report a later archive event against an older snapshot. */
export function completedDeliveriesToday(capture:DeliveryCapture,saved:DeliveryEvent[],kind:DeliveryKind,now:number):DeliveryEvent[]{
 const start=Math.floor(now/86400000)*86400000,end=Math.min(now,Date.parse(capture.at));
 const open=new Set(capture.orders.filter(o=>!o.skipped&&o.completedAt===null).map(o=>o.key));
 const byKey=new Map<string,DeliveryEvent>();
 for(const e of [...saved,...deliveryEvents(null,capture)]){
  const at=Date.parse(e.at);
  if(e.kind!==kind||!e.items||e.source==='unmatched'||!(at>=start&&at<=end)||open.has(e.key))continue;
  if(e.source==='counter'&&(!e.from||!(Date.parse(e.from)>=start)))continue;
  if(!byKey.has(e.key)||e.source==='completed')byKey.set(e.key,e);
 }
 return [...byKey.values()].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
}
export function observation(o:Pick<TrackedDelivery,'npc'|'kind'|'items'>,reward:number,at:string):DeliveryObservation{
 return {npc:o.npc,kind:o.kind,items:o.items,at,count:1,reward,minReward:reward,maxReward:reward};
}
export function personalOpenOrders(raw:unknown,ops:FarmOrder[],at:string,now:number){
 const f=obj(raw),ctx=rewardContext(f,now),rawOrders=arr(obj(f.delivery).orders).filter(a=>typeof obj(a).from==='string'&&!!obj(a).from).slice(0,100);
 return rawOrders.flatMap((a,i)=>{
  const o=obj(a),npc=String(o.from).slice(0,100),items=normalizeBasket(o.items),kind=deliveryKind(npc,parseReward(o.reward)),op=ops[i];
  if(!kind||!items||!op||op.npc!==npc||op.status!=='open'||o.skippedAt||o.completedAt)return [];
  const projection=projectOrder(o,ctx,now),ticket=kind.kind==='tickets'?ctx.chapter?.ticket??null:null;
  const r=projection.reward,reward=kind.kind==='tickets'?ticket?r.items.find(x=>x.name===ticket)?.count??0:0:kind.kind==='coins'?r.coins??0:r.flower??0;
  return [{observation:observation({npc,kind:kind.kind,items},reward,at),available:Object.fromEntries(op.items.map(x=>[x.name,x.available])),readyAt:op.readyAt,blocked:!!projection.blocked,note:projection.note??op.note,boosts:projection.boosts,ticket}];
 });
}
