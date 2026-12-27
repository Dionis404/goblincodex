import {farmUsdValue,type FarmFx} from './farm-fx';

/** Current-rate conversions only; never pretend to be historical USD values. */
export const MARKET_FX_MAX_AGE_MS=30*60_000;
export function currentMarketFx(value:unknown,now=Date.now()):FarmFx|null{
  if(!value||typeof value!=='object')return null;
  const rate=value as Partial<FarmFx>;
  if(typeof rate.usdPerFlower!=='number'||!Number.isFinite(rate.usdPerFlower)||rate.usdPerFlower<=0||typeof rate.capturedAt!=='string')return null;
  const t=Date.parse(rate.capturedAt);
  if(!Number.isFinite(t)||t>now+5*60_000||now-t>MARKET_FX_MAX_AGE_MS)return null;
  return {usdPerFlower:rate.usdPerFlower,capturedAt:rate.capturedAt};
}
export function formatMarketUsd(value:number|null|undefined,rate:FarmFx|null|undefined):string|null{
  const usd=farmUsdValue(value??null,currentMarketFx(rate));
  if(usd===null||usd<0)return null;
  // Fractional FLOWER resource prices are far below one cent; a fixed
  // currency formatter would misleadingly turn them into "$0.00".
  const options:Intl.NumberFormatOptions=usd>0&&usd<0.01
    ?{maximumSignificantDigits:3}
    :{minimumFractionDigits:2,maximumFractionDigits:usd<1?4:2};
  return '$'+usd.toLocaleString('ru-RU',options);
}
export function formatMarketRate(rate:FarmFx):string{
  return '$'+rate.usdPerFlower.toLocaleString('ru-RU',{maximumSignificantDigits:6});
}
