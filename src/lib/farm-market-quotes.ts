import {SFL_API_BASE,fetchWithTimeout} from './sflApi';
import {withTtlCache} from './cache';
import type {MarketQuote} from './farm-valuation';
/** Same batch used by valuation and optimizer; no request per item. */
export async function farmMarketQuotes():Promise<MarketQuote[]>{
 const {data}=await withTtlCache('farm-profile:market',5*60_000,async()=>{
  const r=await fetchWithTimeout(`${SFL_API_BASE}/sfl/prices/latest?limit=20000`,15000);
  if(!r.ok)throw Error('market unavailable');
  const quotes=await r.json();if(!Array.isArray(quotes)||!quotes.length)throw Error('market empty');
  return quotes as MarketQuote[];
 },{swr:true});
 return data;
}
