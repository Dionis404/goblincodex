import type { APIRoute } from 'astro';
import { getMarketChartRows } from '../../../../lib/db';
import { buildMarketChart,type MarketChartData } from '../../../../lib/market-chart';
import { MARKET_RANKING_PERIODS } from '../../../../lib/market-ranking';
export const prerender=false;

// Selected item history is compact and cached, but public arbitrary mint IDs
// must not grow the site's long-lived in-memory cache without a bound.
const CACHE_LIMIT=300,TTL=5*60_000;
const cache=new Map<string,{data:MarketChartData;until:number}>();
const inFlight=new Map<string,Promise<MarketChartData>>();
async function readChart(key:string,hours:number){
  const id=key+':'+hours,hit=cache.get(id);
  if(hit&&hit.until>Date.now()){cache.delete(id);cache.set(id,hit);return hit.data;}
  const existing=inFlight.get(id);if(existing)return existing;
  if(inFlight.size>=32)throw new Error('market chart busy');
  const pending=getMarketChartRows(key,hours).then(rows=>{
    const data=buildMarketChart(rows);
    cache.delete(id);cache.set(id,{data,until:Date.now()+TTL});
    if(cache.size>CACHE_LIMIT)cache.delete(cache.keys().next().value!);
    return data;
  }).finally(()=>inFlight.delete(id));
  inFlight.set(id,pending);return pending;
}
export const GET:APIRoute=async({params,url})=>{
  const key=params.itemKey??'';
  const hours=MARKET_RANKING_PERIODS.find(h=>h===Number(url.searchParams.get('hours')))??720;
  if(!/^(collectibles|wearables|pets|buds)-\d{1,12}$/.test(key))
    return new Response(JSON.stringify({error:'invalid item'}),{status:400,headers:{'Content-Type':'application/json'}});
  try{
    const data=await readChart(key,hours);
    return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=60'}});
  }catch(err){
    console.error('[market-chart]',err);
    return new Response(JSON.stringify({unavailable:true}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }
};
