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
export type PersonalDeliveryResult={id:string;name:string;capturedAt:string;ticketName:string|null;kind:DeliveryKind;current:FarmDeliveryCurrent[];completedCurrent:FarmDeliveryHistory[];history:FarmDeliveryHistory[];unmatched:FarmDeliveryHistory[];archive:'ready'|'unavailable';since:string|null};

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
function event(o:TrackedDelivery):DeliveryEvent{
 const at=new Date(o.completedAt!).toISOString();
 return {key:o.key,npc:o.npc,kind:o.kind,items:o.items,base:o.base,ticket:o.kind==='tickets'?getCurrentChapter(new Date(at))?.ticket??null:null,at,source:'completed',from:null,count:1};
}
/** The game marks an actual order with completedAt. The NPC deliveryCount
 * is cumulative and may advance while old orders are regenerated or skipped.
 * Even one disappearing order + one increment does not prove which basket
 * was delivered. Keep just the unexplained counter change, never its basket. */
export function deliveryEvents(previous:DeliveryCapture|null,next:DeliveryCapture):DeliveryEvent[]{
 if(!next.valid)return [];
 const events=next.orders.filter(o=>!o.skipped&&o.completedAt!==null).map(event);
 if(!previous?.valid||Date.parse(previous.at)>=Date.parse(next.at))return events;
 const prior=new Set(previous.orders.filter(o=>o.completedAt!==null).map(o=>o.key));
 for(const [npc,before] of Object.entries(previous.counters)){
  const after=next.counters[npc];if(!after||after.delivered<=before.delivered||after.skipped<before.skipped)continue;
  const delta=after.delivered-before.delivered;
  const explicit=events.filter(e=>e.npc===npc&&!prior.has(e.key)&&Date.parse(e.at)>Date.parse(previous.at)).length;
  const missing=Math.max(0,delta-explicit);
  if(missing>0)events.push({key:'gap:'+npc+':'+next.at,npc,kind:null,items:null,base:null,ticket:null,at:next.at,from:previous.at,source:'unmatched',count:missing});
 }
 return events;
}
/** Match the selected farm's actual board, not the historic archive or a UTC
 * date boundary. An already completed order may remain on the game board
 * overnight. Only show orders that have their own completion marker. */
export function completedCurrentDeliveries(capture:DeliveryCapture,kind:DeliveryKind):DeliveryEvent[]{
 return deliveryEvents(null,capture).filter(e=>e.kind===kind).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
}
/** Existing beta archives may contain inferred baskets. Never value or show
 * them as historical deliveries. Preserve counter evidence separately, and
 * prefer explicit evidence from the current snapshot when available. */
export function verifiedDeliveryArchive(saved:DeliveryEvent[],exact:DeliveryEvent[]):DeliveryEvent[]{
 const byKey=new Map<string,DeliveryEvent>();
 for(const e of [...saved,...exact]){
  const prior=byKey.get(e.key);
  if(prior?.source==='completed'&&e.source!=='completed')continue;
  byKey.set(e.key,e.source==='counter'?{...e,source:'unmatched',kind:null,items:null,base:null,ticket:null}:e);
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
