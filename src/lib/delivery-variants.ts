import {normalizeBasket,type BasketItems} from './delivery-analytics';
import {captureDeliveries} from './personal-deliveries';

export type TicketOrderSeen={key:string;npc:string;items:BasketItems;base:number;ticket:string;firstSeen:string;lastSeen:string;completed:boolean;skipped:boolean};
export type TicketVariantCount={npc:string;items:BasketItems;base:number;count:number;completed:number;firstSeen:string;lastSeen:string};
export type TicketConsensusRow={npc:string;items:unknown;reward:number;at:Date};
export type TicketVariant=Omit<TicketVariantCount,'count'|'completed'|'firstSeen'|'lastSeen'>&{
 count:number|null;completed:number|null;firstSeen:string|null;lastSeen:string|null;typicalDays:number;lastTypical:string|null;
};
export type TicketVariantStats={ticket:string|null;source:'archive'|'snapshot';days:number;since:string|null;latest:string|null;total:number;variants:TicketVariant[]};
const variantKey=(npc:string,items:BasketItems,base:number)=>JSON.stringify([npc,normalizeBasket(items),base]);
export function ticketOrdersFromSnapshot(delivery:unknown,at:string,keyFor:(id:string)=>string):TicketOrderSeen[]{
 return captureDeliveries({delivery},at,keyFor).orders.flatMap(o=>o.kind==='tickets'&&o.ticket?[{key:o.key,npc:o.npc,items:o.items,base:o.base,ticket:o.ticket,firstSeen:at,lastSeen:at,completed:o.completedAt!==null&&!o.skipped,skipped:o.skipped}]:[]);
}
/** Same farm+order ID seen on multiple snapshots is one order. */
export function deduplicateTicketOrders(rows:TicketOrderSeen[]){
 const found=new Map<string,TicketOrderSeen>();
 for(const r of rows){
  const old=found.get(r.key);if(!old){found.set(r.key,r);continue;}
  const latest=r.lastSeen>=old.lastSeen?r:old;
  found.set(r.key,{...latest,firstSeen:r.firstSeen<old.firstSeen?r.firstSeen:old.firstSeen,lastSeen:r.lastSeen>old.lastSeen?r.lastSeen:old.lastSeen,completed:r.completed||old.completed,skipped:r.skipped||old.skipped});
 }
 return [...found.values()];
}
export function countTicketOrders(rows:TicketOrderSeen[],ticket:string):TicketVariantCount[]{
 const groups=new Map<string,TicketVariantCount>();
 for(const r of deduplicateTicketOrders(rows).filter(r=>r.ticket===ticket)){
  const key=variantKey(r.npc,r.items,r.base),old=groups.get(key);
  if(old){old.count++;old.completed+=Number(r.completed&&!r.skipped);if(r.firstSeen<old.firstSeen)old.firstSeen=r.firstSeen;if(r.lastSeen>old.lastSeen)old.lastSeen=r.lastSeen;}
  else groups.set(key,{npc:r.npc,items:r.items,base:r.base,count:1,completed:Number(r.completed&&!r.skipped),firstSeen:r.firstSeen,lastSeen:r.lastSeen});
 }
 return [...groups.values()];
}
/** Old consensus is evidence of a typical basket on a day, not unique orders.
 * Count distinct UTC days; never add votes to ID-deduplicated counts. */
export function mergeTicketVariants(counts:TicketVariantCount[],consensus:TicketConsensusRow[]):TicketVariant[]{
 const found=new Map<string,TicketVariant>(),days=new Map<string,Set<string>>();
 for(const c of counts)found.set(variantKey(c.npc,c.items,c.base),{...c,typicalDays:0,lastTypical:null});
 for(const r of consensus){
  const items=normalizeBasket(r.items);if(!items||!Number.isFinite(r.reward)||r.reward<=0||!Number.isFinite(r.at.getTime()))continue;
  const key=variantKey(r.npc,items,r.reward),day=r.at.toISOString().slice(0,10);
  let v=found.get(key);if(!v){v={npc:r.npc,items,base:r.reward,count:null,completed:null,firstSeen:null,lastSeen:null,typicalDays:0,lastTypical:null};found.set(key,v);}
  const seen=days.get(key)??new Set<string>();seen.add(day);days.set(key,seen);
  v.typicalDays=seen.size;if(v.lastTypical===null||day>v.lastTypical)v.lastTypical=day;
 }
 return [...found.values()].sort((a,b)=>a.npc.localeCompare(b.npc)||(b.count??0)-(a.count??0)||b.typicalDays-a.typicalDays||variantKey(a.npc,a.items,a.base).localeCompare(variantKey(b.npc,b.items,b.base)));
}
