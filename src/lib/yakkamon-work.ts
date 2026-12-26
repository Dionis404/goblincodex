/** Work timing from the public 26.12.2026 game client:
 * yakkamonListings-Bvx5UR-K.js (pu/My/hA, d_/Zr, P1/N1, dd/F1)
 * PanelButton-XVQdmlS4.js (OD/ED, zi, hD/mD).
 * These are constant-buff projections, not a farm routing/feed simulation.
 */
export const CLAY_DIG_MS = 14_400_000;
export const CLAY_STEP_MS = 20_000;
export const STAMINA_CHUNK = 25;
export const GROW_STEP_MS = 4_400;
export const GROW_STEP_UNITS = 8;
export const IRRIGATE_STEP_MS = 20_000;
export const IRRIGATE_UNITS = Math.round(GROW_STEP_UNITS * IRRIGATE_STEP_MS / GROW_STEP_MS);
export const workSpeed = (growth: number, percent: number, fedStacks=0, multiplier=1, hungry=false) =>
  (1 + growth / 100) * Math.max(.1, 1 + percent / 100) * (1 + .05 * fedStacks) * multiplier * (hungry ? .25 : 1);
export const workInterval = (baseMs: number, speed: number) => Math.max(1, Math.round(baseMs / Math.max(.00001,speed)));
export function clayTimer(intervals: number[], progressPercent=0) {
  const remain=CLAY_DIG_MS * (1-Math.max(0,Math.min(100,progressPercent))/100);
  if (!intervals.length || remain<=0) return 0;
  // Game HUD hde: continuous estimate of remaining progress.
  return Math.ceil(remain / intervals.reduce((n,ms)=>n+CLAY_STEP_MS/ms,0));
}
export function clayCompletionTime(intervals:number[],progressPercent=0) {
  const steps=Math.ceil((CLAY_DIG_MS*(1-Math.max(0,Math.min(100,progressPercent))/100)-1e-6)/CLAY_STEP_MS);
  if(!intervals.length||steps<=0)return 0;
  // Engine OD advances a fixed 20,000 progress per completed work step.
  const next=intervals.slice();let elapsed=0;
  for(let i=0;i<steps;i++){
    elapsed=Math.min(...next);
    const worker=next.indexOf(elapsed);
    next[worker]+=intervals[worker];
  }
  return elapsed;
}
export function refillInterval(baseMs:number,recharge=1,activeMs?:number) {
  const passive=baseMs-Math.round(baseMs*(1-1/Math.max(1,recharge)));
  return activeMs===undefined?passive:Math.min(passive,activeMs);
}
export function cropCombinedSpeed(grower:number,partner?:number) {
  return partner===undefined?grower:Math.max(grower+partner-1,Math.min(grower,partner));
}
export function cropTime(cycleMs:number,speed:number,waterSpeed?:number) {
  const steps=Math.max(1,Math.round(cycleMs/GROW_STEP_MS));
  const interval=workInterval(GROW_STEP_MS,speed);
  if(waterSpeed===undefined)return steps*interval;
  const waterInterval=workInterval(IRRIGATE_STEP_MS,waterSpeed);
  const target=steps*GROW_STEP_UNITS;
  // Water advances the plot, but harvest still occurs at a grower event.
  for(let n=1;n<=steps;n++){
    const time=n*interval;
    if(n*GROW_STEP_UNITS+Math.floor(time/waterInterval)*IRRIGATE_UNITS>=target)return time;
  }
  return steps*interval;
}
