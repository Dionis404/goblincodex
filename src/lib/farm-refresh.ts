/** Farm collector snapshot refresh protocol; timestamps are server capture
 * times, not proof that a game action has propagated to the community API. */
export const FARM_REFRESH_COOLDOWN_MS=5*60_000;
export const FARM_REFRESH_POLL_MAX_MS=4*60_000;
export const FARM_REFRESH_POLL_MIN_MS=10_000;
export type FarmRefreshNotice={kind:'checking'|'queue'|'cooldown'|'limited'|'success'|'waiting'|'error';text:string;retryAt?:number;baseline?:string;mapChanged?:boolean};
export function retrySeconds(value:unknown,now=Date.now()):number|null{
 if(typeof value==='number'&&Number.isFinite(value)&&value>=0)return Math.ceil(value);
 if(typeof value==='string'&&value.trim()){
  const n=Number(value);if(Number.isFinite(n)&&n>=0)return Math.ceil(n);
  const at=Date.parse(value);if(Number.isFinite(at))return Math.max(0,Math.ceil((at-now)/1000));
 }
 return null;
}
export function cooldownSeconds(capturedAt:string,now=Date.now()):number|null{
 const at=Date.parse(capturedAt);return Number.isFinite(at)?Math.max(0,Math.ceil((at+FARM_REFRESH_COOLDOWN_MS-now)/1000)):null;
}
export function windowRetrySeconds(stamps:number[],limit:number,period:number,now:number):number{
 const recent=stamps.filter(t=>now-t<period).sort((a,b)=>a-b);
 return recent.length<limit?0:Math.max(1,Math.ceil((recent[recent.length-limit]+period-now)/1000));
}
export function newerSnapshot(next:unknown,previous:string):next is string{
 return typeof next==='string'&&Number.isFinite(Date.parse(next))&&Date.parse(next)>Date.parse(previous);
}
export function refreshWaitLabel(seconds:number){const s=Math.max(0,Math.ceil(seconds)),m=Math.floor(s/60);return m?m+' мин '+String(s%60).padStart(2,'0')+' сек':s+' сек';}
export function delayAbortable(ms:number,signal:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
  signal.addEventListener('abort',abort,{once:true});
 });
}

/** Compare the revealed map only: an updated capture can legitimately have
 * the same field while the public game state is propagating. */
export function diggingMapChanged(before:unknown,after:unknown):boolean|undefined{
 const signature=(value:unknown)=>{
  if(!value||typeof value!=='object')return null;
  const data=value as {holes?:unknown;patterns?:unknown};
  if(!Array.isArray(data.holes))return null;
  const holes=data.holes.map(h=>{const x=h as {x?:unknown;y?:unknown;item?:unknown;items?:unknown};return JSON.stringify([x.x,x.y,x.item,x.items]);}).sort();
  return JSON.stringify([holes,data.patterns]);
 };
 const a=signature(before),b=signature(after);return a===null||b===null?undefined:a!==b;
}
