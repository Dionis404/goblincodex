import rawPasses from '../data/chapter-passes.json';
import type {ChapterInfo} from './chapters';

/** Source: SFL v3.2.2-small-fixes, commit 42fd202dab6393b59f44de6591e7e77efa107cd7.
 * features/game/types/{chapters,tracks}.ts, events/landExpansion/{deliver,completeNPCChore,sellBounty}.ts,
 * lib/utils/getSeasonWeek.ts. Forecast inputs are planned final task rewards, not guaranteed spawns.
 */
export const DAY=86400000;
export const TICKET_ORDER_BASES={"Pumpkin' Pete":1,Bert:2,Miranda:2,Finley:2,Raven:4,Finn:5,Timmy:5,Cornwell:3,Tywin:10,Jester:4,Pharaoh:6} as const;
export const CAVE_DWELLERS_TICKET_WEARABLES=['Duende Shoes','Duende Pants','Duende Shirt'] as const;
export type TicketNpc=keyof typeof TICKET_ORDER_BASES;
export function caveDwellerDeliveryTickets(npc:TicketNpc,vip:boolean,activeWearables:readonly string[],firstOrderOnDoubleDelivery:boolean) {
  const bonus=CAVE_DWELLERS_TICKET_WEARABLES.filter(x=>activeWearables.includes(x)).length;
  return (TICKET_ORDER_BASES[npc]+(vip?2:0)+bonus)*(firstOrderOnDoubleDelivery?2:1);
}
export type PassTier={points:number;free:Partial<Record<string,number>>;premium:Partial<Record<string,number>>};
const passes:Record<string,PassTier[]>=rawPasses.passes;
export const chapterPassTiers=(slug:string):readonly PassTier[]=>passes[slug]??[];
export const chapterPassSprite=(item:string)=>(rawPasses.sprites as Record<string,string>)[item];
export type RaceTask={delivery:number;bounty:number;chore:number;other:number;coins:number;flower:number;cost:number|null};
export const EMPTY_RACE_TASK:RaceTask={delivery:0,bounty:0,chore:0,other:0,coins:0,flower:0,cost:null};
const whole=(v:number)=>Number.isFinite(v)?Math.max(0,Math.min(1e8,Math.floor(v))):0;
const money=(v:number|null)=>v!==null&&Number.isFinite(v)&&v>=0?v:null;
export function raceTaskReward(t:RaceTask){
  const delivery=whole(t.delivery),bounty=whole(t.bounty),chore=whole(t.chore),other=whole(t.other),coins=whole(t.coins),flower=whole(t.flower);
  return {tickets:delivery+bounty+chore+other,points:5*(delivery+bounty)+3*chore+10*(coins+flower),cost:money(t.cost)};
}
export type RaceInput={
  chapter:ChapterInfo;
  now:number;
  today:boolean;
  weeklyDay:number;
  tickets:number;
  points:number;
  reserved:number;
  targetTickets:number;
  targetPoints:number;
  mode:'tickets'|'points';
  daily:RaceTask;
  weekly:RaceTask;
  /** Current known unclaimed tasks, included instead of the daily/weekly recurrence today. */
  remainingToday:RaceTask;
  /** Optional pass reward claims. These are claimed level counts, not points. */
  pass:null|{freeClaimed:number;premiumClaimed:number;vip:boolean};
};
export type RaceDay={date:number;tickets:number;points:number;gainedTickets:number;gainedPoints:number;passTickets:number;cost:number|null;weekly:boolean};
export function utcDay(now:number){return Math.floor(now/DAY)*DAY;}
export function mondayUtc(now:number){
  const day=utcDay(now);
  return day-((new Date(day).getUTCDay()+6)%7)*DAY;
}
/** For chapters from Salt Awakening: official computed UTC holiday ends on the
 * second Monday. Skip recurring plans in this initial window conservatively. */
export function chapterPlanStarts(chapter:ChapterInfo){
  const start=Date.parse(chapter.startDate);
  if(chapter.order<14)return start;
  const d=new Date(start),first=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);
  const second=first+((1-new Date(first).getUTCDay()+7)%7+7)*DAY;
  return Math.max(start,second);
}
const active=(r:ReturnType<typeof raceTaskReward>)=>r.tickets>0||r.points>0||r.cost!==null;
export function simulateChapterRace(i:RaceInput){
  const end=Date.parse(i.chapter.endDate),start=Date.parse(i.chapter.startDate),now=utcDay(i.now);
  if(![end,start,now].every(Number.isFinite)||end<=start||now>=end)return null;
  const tiers=chapterPassTiers(i.chapter.slug);
  let pts=whole(i.points),tickets=whole(i.tickets)-whole(i.reserved),cost:number|null=0,passTickets=0,
    free=whole(i.pass?.freeClaimed??0),premium=whole(i.pass?.premiumClaimed??0);
  const target=i.mode==='points'?whole(i.targetPoints):whole(i.targetTickets);
  const achieved=()=>i.mode==='points'?pts>=target:tickets>=target;
  const before=achieved();
  let reached=before?now:null;
  let costAtGoal:number|null=before?0:null;
  const claimPass=()=>{
    if(!i.pass)return 0;
    let reward=0;
    while(free<tiers.length&&tiers[free].points<=pts){reward+=tiers[free].free[i.chapter.ticket]??0;free++;}
    if(i.pass.vip)while(premium<tiers.length&&tiers[premium].points<=pts){reward+=tiers[premium].premium[i.chapter.ticket]??0;premium++;}
    tickets+=reward;passTickets+=reward;return reward;
  };
  const openingPassTickets=claimPass();
  if(reached===null&&achieved()&&now>=start){reached=now;costAtGoal=0;}
  const daily=raceTaskReward(i.daily),weekly=raceTaskReward(i.weekly),todayReward=raceTaskReward(i.remainingToday);
  const timeline:RaceDay[]=[];
  let dailyCount=0,weeklyCount=0;
  const plannedStart=chapterPlanStarts(i.chapter);
  const weekday=Math.min(6,whole(i.weeklyDay));
  // Today supplied explicitly: replacing the full normal day avoids adding
  // an already claimed task to a balance that includes it.
  for(let day=Math.max(now,utcDay(start));day<end&&timeline.length<366;day+=DAY){
    if(day<plannedStart)continue;
    if(day===now&&!i.today)continue;
    const isToday=day===now;
    const weeklyActive=!isToday&&new Date(day).getUTCDay()===weekday;
    const tasks=isToday?[todayReward]:weeklyActive?[daily,weekly]:[daily];
    if(!isToday){dailyCount++;if(weeklyActive)weeklyCount++;}
    let dayTickets=0,dayPoints=0,dayCost:number|null=0;
    for(const t of tasks){
      dayTickets+=t.tickets;dayPoints+=t.points;
      if(active(t))dayCost=dayCost===null||t.cost===null?null:dayCost+t.cost;
    }
    tickets+=dayTickets;pts+=dayPoints;
    const claimed=claimPass();
    cost=cost===null||dayCost===null?null:cost+dayCost;
    timeline.push({date:day,tickets,points:pts,gainedTickets:dayTickets,gainedPoints:dayPoints,passTickets:claimed,cost:dayCost,weekly:weeklyActive});
    if(reached===null&&achieved()){reached=day;costAtGoal=cost;}
  }
  const final=i.mode==='points'?pts:tickets;
  return {tickets,points:pts,deficit:Math.max(0,target-final),target,reached,alreadyReached:before,
    initialTickets:whole(i.tickets)-whole(i.reserved),initialPoints:whole(i.points),passTickets,openingPassTickets,cost,costAtGoal,dailyCount,weeklyCount,timeline};
}
export function raceWeeks(days:readonly RaceDay[]){
  const groups=new Map<number,RaceDay[]>();
  for(const d of days){const key=mondayUtc(d.date),items=groups.get(key)??[];items.push(d);groups.set(key,items);}
  return [...groups.values()].map(items=>({from:items[0].date,to:items.at(-1)!.date,
    gainedTickets:items.reduce((s,d)=>s+d.gainedTickets+d.passTickets,0),
    gainedPoints:items.reduce((s,d)=>s+d.gainedPoints,0),
    tickets:items.at(-1)!.tickets,points:items.at(-1)!.points,
    cost:items.some(d=>d.cost===null)?null:items.reduce((s,d)=>s+d.cost!,0)}));
}
