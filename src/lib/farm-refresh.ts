/** Farm collector snapshot refresh protocol; timestamps are server capture
 * times, not proof that a game action has propagated to the community API. */
export const FARM_REFRESH_COOLDOWN_MS=5*60_000;
export const DIGGING_REFRESH_COOLDOWN_MS=90_000;
export const FARM_REFRESH_REQUEST_WINDOW_MS=5*60_000;
export const FARM_REFRESH_PENDING_MS=5*60_000;
export type FarmRefreshPurpose='digging'|'normal';
export const refreshCooldownMs=(purpose:FarmRefreshPurpose='normal')=>purpose==='digging'?DIGGING_REFRESH_COOLDOWN_MS:FARM_REFRESH_COOLDOWN_MS;
export type RefreshAttempt={at:number;purpose:FarmRefreshPurpose};
// Keep the normal cap; permit four 90s digging requests in five minutes.
// Both types share the original four-per-minute global cap. Fast requests
// additionally get at most two of those slots so they cannot dominate.
export function refreshAdmissionSeconds(ip:RefreshAttempt[],global:RefreshAttempt[],purpose:FarmRefreshPurpose,now:number){
 return Math.max(windowRetrySeconds(ip.map(t=>t.at),4,FARM_REFRESH_REQUEST_WINDOW_MS,now),
   purpose==='normal'?windowRetrySeconds(ip.filter(t=>t.purpose==='normal').map(t=>t.at),2,FARM_REFRESH_REQUEST_WINDOW_MS,now):0,
   windowRetrySeconds(global.map(t=>t.at),4,60_000,now),
   purpose==='digging'?windowRetrySeconds(global.filter(t=>t.purpose==='digging').map(t=>t.at),2,60_000,now):0);
}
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
export function cooldownSeconds(capturedAt:string,now=Date.now(),purpose:FarmRefreshPurpose='normal'):number|null{
 const at=Date.parse(capturedAt);return Number.isFinite(at)?Math.max(0,Math.ceil((at+refreshCooldownMs(purpose)-now)/1000)):null;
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

/** Compare confirmed cave plots only, without local/provisional marks or the
 * unrelated beach map. Machine ordering and revealed record ordering do not matter. */
export function caveMapChanged(before:unknown,after:unknown):boolean|undefined{
 const signature=(value:unknown)=>{
  if(!value||typeof value!=='object')return null;
  const data=value as {tier?:unknown;machines?:unknown};
  if(!Array.isArray(data.machines))return null;
  const machines=data.machines.map(m=>{
   const x=m as {slot?:unknown;batch?:{recipe?:unknown;startedAt?:unknown;readyAt?:unknown;extraMushroomTiles?:unknown;extraBeetleTiles?:unknown;dug?:unknown;invalid?:unknown}|null};
   const b=x.batch;
   const dug=Array.isArray(b?.dug)?b.dug.map(t=>JSON.stringify([t.x,t.y,t.kind,t.item,t.amount,t.clue])).sort():null;
   return JSON.stringify([x.slot,b?[b.recipe,b.startedAt,b.readyAt,b.extraMushroomTiles,b.extraBeetleTiles,b.invalid,dug]:null]);
  }).sort();
  return JSON.stringify([data.tier,machines]);
 };
 const a=signature(before),b=signature(after);return a===null||b===null?undefined:a!==b;
}
