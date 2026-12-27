import {withTtlCache} from './cache';
import {getFarmPriceHistoryRows} from './db';
import type {OptimizerQuote} from './farm-optimizer-market';

export const PRICE_HISTORY_DAYS=7;
export const MIN_HISTORY_DAYS=5;
export const MIN_HISTORY_SALE_DAYS=3;

type HistoryFields=Pick<OptimizerQuote,'average'|'averageSamples'|'averageDays'|'averageCapturedAt'|'averageSalesDays'|'averageFloor'|'averageFloorSamples'|'averageFloorDays'|'averageFloorCapturedAt'>;
export type HistoryRow=Awaited<ReturnType<typeof getFarmPriceHistoryRows>>[number];

export function normalizePriceHistory(rows:HistoryRow[], now=Date.now()):Map<string,HistoryFields>{
  const result=new Map<string,HistoryFields>();
  for(const row of rows){
    const time=new Date(row.end_at).getTime();
    if(!Number.isFinite(time)||time<now-86400000||time>now+300000)continue;
    const valid=Number.isFinite(row.price)&&row.price>0;
    const days=Math.max(0,Math.min(PRICE_HISTORY_DAYS,row.seconds/86400));
    const adequate=valid&&days>=MIN_HISTORY_DAYS;
    const h=result.get(row.item_key)??{};
    if(row.kind==='sale'){
      h.average=adequate&&row.trade_days>=MIN_HISTORY_SALE_DAYS?row.price:null;
      h.averageSamples=row.samples;
      h.averageDays=days;
      h.averageSalesDays=row.trade_days;
      h.averageCapturedAt=new Date(time).toISOString();
    }else{
      h.averageFloor=adequate?row.price:null;
      h.averageFloorSamples=row.samples;
      h.averageFloorDays=days;
      h.averageFloorCapturedAt=new Date(time).toISOString();
    }
    result.set(row.item_key,h);
  }
  return result;
}

/** One batched query for resource keys only, never per-resource HTTP calls. */
export async function farmHistoricalQuotes(keys:string[]):Promise<Map<string,HistoryFields>>{
  const ordered=[...new Set(keys)].sort();
  if(!ordered.length)return new Map();
  try{
    const {data}=await withTtlCache('farm-optimizer-market-history-v2:'+ordered.join(','),30*60*1000,()=>getFarmPriceHistoryRows(ordered),{swr:true});
    return normalizePriceHistory(data);
  }catch{
    return new Map();
  }
}
