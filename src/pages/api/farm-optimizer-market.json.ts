import type {APIRoute} from 'astro';
import {loadFarmOptimizerMarket} from '../../lib/farm-optimizer-market-server';
import {PRICE_HISTORY_DAYS,MIN_HISTORY_DAYS,MIN_HISTORY_SALE_DAYS} from '../../lib/farm-market-history';
export const prerender=false;
export const GET:APIRoute=async()=>{
 try {
  const result=await loadFarmOptimizerMarket();
  return new Response(JSON.stringify({quotes:result,history:{days:PRICE_HISTORY_DAYS,minCoverageDays:MIN_HISTORY_DAYS,minSaleDays:MIN_HISTORY_SALE_DAYS,method:'time-weighted-median'}}),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=60'}});
 }catch{return new Response(JSON.stringify({quotes:{},unavailable:true}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});}
};
