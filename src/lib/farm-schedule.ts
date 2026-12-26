/** Player's repeating real-life schedule, in local civil time.
 * Sleep blocks collection, not growth. Delay is the minimum wait after a node
 * is ready, not a fictional slowing of the game's growth timer. */
export type FarmSchedule={wakeHour:number;sleepHours:number;delayMinutes:number;utcOffsetMinutes:number;repeatInstant:boolean};
export const DEFAULT_SCHEDULE:FarmSchedule={wakeHour:8,sleepHours:8,delayMinutes:15,utcOffsetMinutes:0,repeatInstant:false};
export function localSchedule():FarmSchedule{return {...DEFAULT_SCHEDULE,utcOffsetMinutes:typeof window!=='undefined'?-new Date().getTimezoneOffset():0};}
const H=3600000,DAY=24*H;
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:min));
export function normalizeSchedule(s?:FarmSchedule):FarmSchedule{
 const a=s??DEFAULT_SCHEDULE;return {wakeHour:clamp(a.wakeHour,0,23.99),sleepHours:clamp(a.sleepHours,0,23),delayMinutes:clamp(a.delayMinutes,0,1440),utcOffsetMinutes:clamp(a.utcOffsetMinutes,-720,840),repeatInstant:!!a.repeatInstant};
}
/** Relative hours from local midnight. If sleep is zero: evenly spaced 24h. */
export function dailyVisits(count:number,raw:FarmSchedule):number[]{
 const s=normalizeSchedule(raw),n=Math.floor(clamp(count,1,96));if(s.sleepHours===0)return Array.from({length:n},(_,i)=>s.wakeHour+i*24/n);
 const awake=24-s.sleepHours,last=Math.max(0,awake-.25);return Array.from({length:n},(_,i)=>s.wakeHour+(n===1?0:i*last/(n-1)));
}
export function scheduledVisits(from:number,to:number,count:number,raw:FarmSchedule):number[]{
 if(count<=0||to<from)return [];const s=normalizeSchedule(raw),shift=s.utcOffsetMinutes*60000,base=Math.floor((from+shift)/DAY)-1,end=Math.floor((to+shift)/DAY)+1;
 const out:number[]=[];for(let day=base;day<=end;day++)for(const h of dailyVisits(count,s)){const t=day*DAY-shift+h*H;if(t>=from-1&&t<=to+1)out.push(t);}
 return [...new Set(out)].sort((a,b)=>a-b);
}
export function nextVisitAt(ready:number,visits:number[],fromIndex=0):number{
 let lo=fromIndex,hi=visits.length;while(lo<hi){const mid=(lo+hi)>>1;if(visits[mid]+1<ready)lo=mid+1;else hi=mid;}return lo;
}
const cache=new Map<string,number>();
function memo(key:string,fn:()=>number){const hit=cache.get(key);if(hit!==undefined)return hit;const v=fn();if(cache.size>3000)cache.clear();cache.set(key,v);return v;}
/** Long-term renewal rate. With instant returns and no immediate retry, the
 * ready state is credited to the next visit, so sleep/lag also constrain crits. */
export function scheduledCyclesPerDay(hours:number,visits:number,raw:FarmSchedule,instantPct=0):number{
 if(!Number.isFinite(hours)||hours<=0)return 0;const q=clamp(instantPct/100,0,.99);if(visits<=0)return 24/hours/(1-q);
 const s=normalizeSchedule(raw),key=JSON.stringify(['cycles',hours,visits,s,q]);return memo(key,()=>{
  const warm=14*DAY,end=74*DAY,times=scheduledVisits(0,end,visits,s),mass=new Float64Array(times.length);if(!times.length)return 0;
  mass[0]=1;let total=0;const delay=s.delayMinutes*60000;
  for(let i=0;i<times.length;i++){const available=mass[i];if(available<=0)continue;const t=times[i];if(t>=warm&&t<end)total+=s.repeatInstant?available/(1-q):available;
   const after=nextVisitAt(t+hours*H+delay,times,i+1);if(after<times.length)mass[after]+=s.repeatInstant?available:available*(1-q);
   if(!s.repeatInstant&&q>0){const next=nextVisitAt(t+delay,times,i+1);if(next<times.length)mass[next]+=available*q;}
  }
  return total/60;
 });
}
/** A charge regenerates until the node is full, then the timer restarts when
 * a charge is consumed, as in harvestSalt.ts. Collect stored charges at visits. */
export function scheduledSaltCharges(hours:number,max:number,visits:number,raw:FarmSchedule):number{
 if(hours<=0||max<=0)return 0;if(visits<=0)return 24/hours;
 const s=normalizeSchedule(raw),key=JSON.stringify(['salt',hours,max,visits,s]);return memo(key,()=>{
  const times=scheduledVisits(0,74*DAY,visits,s),interval=hours*H;let stored=0,next=interval,total=0;
  for(const t of times){if(stored<max&&t>=next){const newCharges=1+Math.floor((t-next)/interval);stored=Math.min(max,stored+newCharges);next+=newCharges*interval;}
   if(stored){if(t>=14*DAY&&t<74*DAY)total+=stored;if(stored===max)next=t+interval;stored=0;}
  }return total/60;
 });
}
export function scheduledMachineRuntime(tankHours:number,visits:number,raw:FarmSchedule):number{
 if(visits<=0)return 24;const h=dailyVisits(visits,raw);return h.reduce((a,t,i)=>a+Math.min(tankHours,(h[i+1]??h[0]+24)-t),0);
}
export type StreakRate={cycles:number;fifthFraction:number};
/** Expected Crimstone streak on the actual repeating collection schedule.
 * A streak resets 24h after recovery (never before minedAt + 48h).
 * Keep probability mass per streak position rather than inventing a fixed 5th
 * payout when the player may wait longer than the reset threshold. */
const streakCache=new Map<string,StreakRate>();
export function scheduledCrimstoneRate(hours:number,visits:number,raw:FarmSchedule,instantPct:number):StreakRate{
 const s=normalizeSchedule(raw),q=clamp(instantPct/100,0,.99);if(visits<=0)return {cycles:24/hours/(1-q),fifthFraction:.2};
 const key=JSON.stringify([hours,visits,s,q]),hit=streakCache.get(key);if(hit)return hit;
 const times=scheduledVisits(0,74*DAY-2,visits,s),mass=Array.from({length:times.length},()=>new Float64Array(5));
 if(!times.length)return {cycles:0,fifthFraction:0};mass[0][0]=1;
 const delay=s.delayMinutes*60000,resetAfter=(Math.max(24,hours)+24)*H;let actions=0,fifths=0;
 const send=(i:number,at:number,state:number,value:number)=>{if(i<times.length&&value>0){const next=times[i]-at>resetAfter?0:state;mass[i][next]+=value;}};
 for(let i=0;i<times.length;i++){const t=times[i],count=t>=14*DAY;
  const normalNext=nextVisitAt(t+hours*H+delay,times,i+1),instantNext=nextVisitAt(t+delay,times,i+1);
  for(let state=0;state<5;state++){const a=mass[i][state];if(a<=0)continue;
   if(s.repeatInstant){
    let active=a,k=state;for(let rounds=0;active>1e-12&&rounds<2000;rounds++){if(count){actions+=active;if(k===4)fifths+=active;}send(normalNext,t,(k+1)%5,active*(1-q));active*=q;k=(k+1)%5;}
   }else{if(count){actions+=a;if(state===4)fifths+=a;}send(normalNext,t,(state+1)%5,a*(1-q));send(instantNext,t,(state+1)%5,a*q);}
  }
 }
 const result={cycles:actions/60,fifthFraction:actions>0?fifths/actions:0};if(streakCache.size>1000)streakCache.clear();streakCache.set(key,result);return result;
}

/** Actual love slots reached during each repeated sleep. The second love is
 * at least one third of the original sleep after the first actual love,
 * not simply the second wall-clock third if the first was late. */
export function scheduledAnimalLoves(hours:number,visits:number,raw:FarmSchedule,cap:number):number{
 if(hours<=0||cap<=0)return 0;cap=Math.min(2,Math.floor(cap));if(visits<=0)return cap;
 const s=normalizeSchedule(raw),key=JSON.stringify(['loves',hours,visits,s,cap]);return memo(key,()=>{
  const times=scheduledVisits(0,74*DAY-2,visits,s);let start=times[0],last=start,used=0,cycles=0,total=0;
  const third=hours*H/3,delay=s.delayMinutes*60000;
  for(const t of times){if(t<start+third)continue;
   if(t>=start+hours*H+delay){if(t>=14*DAY){cycles++;total+=used;}start=t;last=t;used=0;}
   else if(t<start+hours*H&&used<cap&&t+1>=last+third){used++;last=t;}
  }return cycles?total/cycles:0;
 });
}
