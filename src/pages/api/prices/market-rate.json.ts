import type {APIRoute} from 'astro';
import {fetchFlowerRate} from '../../../lib/sflApi';
import {withTtlCache} from '../../../lib/cache';
import {latestFarmFx,type FarmFx} from '../../../lib/farm-fx';
import {currentMarketFx} from '../../../lib/market-fx';
export const prerender=false;
export const GET:APIRoute=async()=>{
  let rate:FarmFx|null=null;
  try{
    // Share the farm profile rate cache, from the same collector, not a
    // different currency provider or an old price from an item snapshot.
    const {data}=await withTtlCache('farm-profile:flower-rate',5*60_000,async()=>{
      const rows=await fetchFlowerRate(24);
      if(!latestFarmFx(rows))throw Error('flower rate unavailable');
      return rows;
    },{swr:true});
    rate=currentMarketFx(latestFarmFx(data));
  }catch(err){console.error('[market-fx]',err);}
  return new Response(JSON.stringify({rate}),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':rate?'public, max-age=60':'no-store'}});
};
