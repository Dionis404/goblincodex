export type FarmFx = {usdPerFlower:number; capturedAt:string};
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** One consistent USD rate for the entire profile; never mix historical item rates. */
export function latestFarmFx(points:unknown,now=Date.now()):FarmFx|null {
  if(!Array.isArray(points))return null;
  let latest:FarmFx|null=null;
  for(const p of points) {
    if(!p||typeof p!=='object'||typeof p.captured_at!=='string'||typeof p.usd!=='number'||!Number.isFinite(p.usd)||p.usd<=0)continue;
    const t=Date.parse(p.captured_at);
    if(!Number.isFinite(t)||t>now+5*60_000||now-t>MAX_AGE_MS)continue;
    if(!latest||t>Date.parse(latest.capturedAt))latest={usdPerFlower:p.usd,capturedAt:p.captured_at};
  }
  return latest;
}
export function farmUsdValue(flower:number|null, rate:FarmFx|null|undefined):number|null {
  if(flower==null||!Number.isFinite(flower)||flower<0||!rate||!Number.isFinite(rate.usdPerFlower)||rate.usdPerFlower<=0)return null;
  const usd=flower*rate.usdPerFlower;
  return Number.isFinite(usd)?usd:null;
}
