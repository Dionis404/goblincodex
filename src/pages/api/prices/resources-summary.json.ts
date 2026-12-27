import type {APIRoute} from 'astro';
import {getMarketResourceSummaryRows} from '../../../lib/db';
import {MARKET_RESOURCE_KEYS,buildResourceSummaries} from '../../../lib/market-resource-summary';
import {MARKET_RANKING_PERIODS} from '../../../lib/market-ranking';
import {withTtlCache} from '../../../lib/cache';
export const prerender=false;
export const GET:APIRoute=async({url})=>{
  const hours=MARKET_RANKING_PERIODS.find(h=>h===Number(url.searchParams.get('hours')))??720;
  try{
    const {data}=await withTtlCache('market-resource-summary:'+hours,5*60_000,async()=>{
      const rows=await getMarketResourceSummaryRows(MARKET_RESOURCE_KEYS.map(x=>x.key),hours);
      return buildResourceSummaries(rows,hours);
    });
    return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=60'}});
  }catch(err){
    console.error('[market-resource-summary]',err);
    return new Response(JSON.stringify({unavailable:true}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }
};
