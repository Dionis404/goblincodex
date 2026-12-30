import snapshot from '../data/auction-raffles-snapshot.json';
import { CHAPTERS } from './chapters';

// Official Community API raffle list. Only publicly announced prize tables,
// never player profiles or a claim that every scheduled prize was received.
export type RafflePrize = {type:string;name:string;count:number};
export type RaffleSchedule = {id:string;startAt:number;endAt:number;prizes:RafflePrize[]};
export type RaffleSnapshot={source:string;capturedAt:string;raffles:RaffleSchedule[]};
export type RaffleItemEvent={id:string;endAt:number;chapter:number|null;chapterName:string|null;count:number;ended:boolean};
export type RaffleItemHistory={ended:number;upcoming:number;events:RaffleItemEvent[]};
export const officialRaffleSnapshot:RaffleSnapshot=snapshot;
const safeCount=(n:number)=>Number.isSafeInteger(n)&&n>0;
const isRaffleValid=(r:RaffleSchedule)=>typeof r.id==='string'&&!!r.id&&Number.isFinite(r.startAt)&&Number.isFinite(r.endAt)&&r.endAt>=r.startAt&&Array.isArray(r.prizes);
export function raffleHistoryIndex(data:RaffleSnapshot=officialRaffleSnapshot,now=Date.now()):Map<string,RaffleItemHistory> {
  const index=new Map<string,RaffleItemHistory>();
  // Avoid counting an updated prize schedule twice by stable official raffle ID.
  const unique=new Map(data.raffles.filter(isRaffleValid).map(r=>[r.id,r]));
  for(const raffle of unique.values()){
    const chapter=CHAPTERS.find(c=>raffle.startAt>=Date.parse(c.startDate)&&raffle.startAt<Date.parse(c.endDate));
    const ended=raffle.endAt<=now;
    const prizes=new Map<string,number>();
    for(const p of raffle.prizes){
      if(!['wearable','collectible'].includes(p.type)||!p.name||!safeCount(p.count))continue;
      const key=p.type+':'+p.name;prizes.set(key,(prizes.get(key)??0)+p.count);
    }
    for(const [key,count] of prizes){
      const h=index.get(key)??{ended:0,upcoming:0,events:[]};
      h[ended?'ended':'upcoming']+=count;
      h.events.push({id:raffle.id,endAt:raffle.endAt,chapter:chapter?.order??null,chapterName:chapter?.name??null,count,ended});
      index.set(key,h);
    }
  }
  for(const h of index.values()) h.events.sort((a,b)=>a.ended!==b.ended?Number(a.ended)-Number(b.ended):a.ended?b.endAt-a.endAt:a.endAt-b.endAt);
  return index;
}
export function raffleArchiveMeta(data:RaffleSnapshot,index:Map<string,RaffleItemHistory>,items:readonly {type:string;name:string}[]) {
  const all=[...new Map(data.raffles.filter(isRaffleValid).map(r=>[r.id,r])).values()];
  const matched=items.filter(item=>index.has(item.type+':'+item.name));
  return {capturedAt:data.capturedAt,totalRaffles:all.length,firstEndAt:all.length?Math.min(...all.map(x=>x.endAt)):null,lastEndAt:all.length?Math.max(...all.map(x=>x.endAt)):null,matchedItems:matched.length,matchedRaffles:new Set(matched.flatMap(item=>index.get(item.type+':'+item.name)!.events.map(e=>e.id))).size};
}
/** Current issued Polygon supply reconciles with the game treasury at one block;
 * auction and raffle schedules are independent evidence, not owner counts. */
export function supplyOutsideTreasury(supply:number|null|undefined,balance:number|null|undefined):number|null {
  return typeof supply==='number'&&typeof balance==='number'&&Number.isSafeInteger(supply)&&Number.isSafeInteger(balance)&&balance>=0&&supply>=balance?supply-balance:null;
}
