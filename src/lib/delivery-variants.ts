import {normalizeBasket,type BasketItems} from './delivery-analytics';
import type {SeasonName} from './baitCosts';

export type TicketConsensusRow={npc:string;items:unknown;variants:unknown;reward:number;at:Date};
export type TicketVariantDay={day:string;season:SeasonName;typical:boolean};
export type TicketVariant={npc:string;items:BasketItems;base:number;dates:TicketVariantDay[]};
export type TicketVariantStats={ticket:string|null;days:number;since:string|null;latest:string|null;daysCovered:number;variants:TicketVariant[]};
export const GAME_SEASONS=['spring','summer','autumn','winter'] as const;
// Weekly cycle from 16 Dec 2024 (the same UTC anchor used for game weather,
// fishing bait and delivery-production mechanics).
export function deliverySeason(at:number):SeasonName{
 const week=Math.floor((at-Date.UTC(2024,11,16))/(7*86400000));
 return GAME_SEASONS[((week%4)+4)%4];
}
const keyFor=(npc:string,items:BasketItems,base:number)=>JSON.stringify([npc,normalizeBasket(items),base]);
/** A global ticket basket may be on many farms and in many hourly snapshots.
 * Count an observed UTC day just once per NPC/basket, independently of votes.
 * The latest snapshot of each NPC/day identifies the representative order. */
export function ticketVariantDays(rows:TicketConsensusRow[]):TicketVariant[]{
 const variants=new Map<string,{npc:string;items:BasketItems;base:number;dates:Map<string,TicketVariantDay>}>(),last=new Map<string,{at:number;key:string;day:string}>();
 for(const r of rows){
  const at=r.at.getTime(),top=normalizeBasket(r.items);if(!Number.isFinite(at)||!top||!Number.isFinite(r.reward)||r.reward<=0||!r.npc)continue;
  const day=r.at.toISOString().slice(0,10),season=deliverySeason(at);
  const mark=(items:BasketItems)=>{const key=keyFor(r.npc,items,r.reward);
   let v=variants.get(key);if(!v){v={npc:r.npc,items,base:r.reward,dates:new Map()};variants.set(key,v);}
   if(!v.dates.has(day))v.dates.set(day,{day,season,typical:false});return key;};
  const key=mark(top),nk=r.npc+'\\0'+day,previous=last.get(nk);
  if(!previous||at>previous.at)last.set(nk,{at,key,day});
  for(const entry of Array.isArray(r.variants)?r.variants:[]){
   if(!entry||typeof entry!=='object'||!Number.isFinite(Number(entry.votes))||Number(entry.votes)<=0)continue;
   const items=normalizeBasket(entry.items);if(items)mark(items);
  }
 }
 for(const v of last.values()){const d=variants.get(v.key)?.dates.get(v.day);if(d)d.typical=true;}
 return [...variants.values()].map(v=>({...v,dates:[...v.dates.values()].sort((a,b)=>b.day.localeCompare(a.day))})).sort((a,b)=>a.npc.localeCompare(b.npc)||b.dates.filter(d=>d.typical).length-a.dates.filter(d=>d.typical).length||b.dates.length-a.dates.length||keyFor(a.npc,a.items,a.base).localeCompare(keyFor(b.npc,b.items,b.base)));
}

/** Historical frequency, not a probability of tomorrow's order. */
export function ticketVariantFrequency(dates:TicketVariantDay[],coveredDays:number){
 const main=dates.filter(d=>d.typical).length,seen=dates.length;
 return {main,seen,mainPercent:coveredDays?main/coveredDays*100:0,seenPercent:coveredDays?seen/coveredDays*100:0,coveredDays};
}
