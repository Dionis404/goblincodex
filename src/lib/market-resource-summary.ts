import {TRADE_RESOURCE_LIMITS} from './tradeableData.generated';
import {WEEKLY_RESOURCE_SALE_LIMITS} from './tradeable';
import {FARM_COLLECTIBLE_IDS} from './farm-market-ids.generated';
import type {MarketRankingHours} from './market-ranking';

export type ResourceSummaryRow={
 item_key:string;requested_at:Date|string;end_at:Date|string;complete:boolean;
 start_floor:number|null;start_sale:number|null;start_listing_count:number|null;
 end_floor:number|null;end_sale:number|null;end_listing_count:number|null;
};
export type MarketResourceQuote={key:string;name:string;price:number|null;source:'floor'|'sale'|null;changePct:number|null};
export type MarketResourceSummaries={hours:MarketRankingHours;endAt:string|null;complete:boolean;items:MarketResourceQuote[]};
export const MARKET_RESOURCE_KEYS=Array.from(new Set([...Object.keys(TRADE_RESOURCE_LIMITS),...Object.keys(WEEKLY_RESOURCE_SALE_LIMITS)]))
 .flatMap(name=>{const id=FARM_COLLECTIBLE_IDS[name];return Number.isSafeInteger(id)&&id>0?[{key:'collectibles-'+id,name}]:[]});
const positive=(v:number|null|undefined)=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
function floor(v:number|null|undefined,listings:number|null|undefined){return listings===0?null:positive(v);}
export function buildResourceSummaries(rows:ResourceSummaryRow[],hours:MarketRankingHours):MarketResourceSummaries{
 const byKey=new Map(rows.map(row=>[row.item_key,row]));
 const first=rows[0],end=first?(first.end_at instanceof Date?first.end_at.getTime():Date.parse(first.end_at)):NaN;
 const endAt=Number.isFinite(end)?new Date(end).toISOString():null;
 const complete=Boolean(first?.complete&&endAt);
 const items=MARKET_RESOURCE_KEYS.map(({key,name}):MarketResourceQuote=>{
  const r=byKey.get(key);
  const currentFloor=floor(r?.end_floor,r?.end_listing_count),currentSale=positive(r?.end_sale);
  const source=currentFloor!==null?'floor':currentSale!==null?'sale':null;
  const price=currentFloor??currentSale;
  // Compare only the same quoted series and a covered start. Never use a
  // previous sale as the baseline for a current listing (or vice versa).
  const start=source==='floor'?floor(r?.start_floor,r?.start_listing_count):source==='sale'?positive(r?.start_sale):null;
  const delta=complete&&price!==null&&start!==null?(price-start)/start*100:null;
  return {key,name,price,source,changePct:delta!==null&&Number.isFinite(delta)?delta:null};
 });
 return {hours,endAt,complete,items};
}
