import type { APIRoute } from 'astro';
import { getMarketRankingRows, getBudInstancesByIds, getPetNftInstancesByIds } from '../../../lib/db';
import { makeMarketRanking, MARKET_RANKING_PERIODS } from '../../../lib/market-ranking';
import { withTtlCache } from '../../../lib/cache';

export const prerender=false;

export const GET:APIRoute=async({url})=>{
  const param=Number(url.searchParams.get("hours")??24);
  const hours=MARKET_RANKING_PERIODS.find(n=>n===param)??24;
  try{
    const {data:rows}=await withTtlCache('market-ranking-v2:'+hours,hours===24?10*60_000:30*60_000,()=>getMarketRankingRows(hours),{swr:true});
    const result=makeMarketRanking(rows,Date.now(),hours);
    if(result.endAt){
      // Unique NFTs have mint-specific real artwork. Missing optional artwork
      // does not invalidate the measured trades.
      const nfts=[...result.buds,...result.pets,...result.rising.buds,...result.rising.pets,...result.falling.buds,...result.falling.pets];
      const ids=(category:'pets'|'buds')=>[...new Set(nfts.filter(r=>r.category===category).map(r=>Number(r.key.split('-')[1])))];
      const [buds,pets]=await Promise.all([
        getBudInstancesByIds(ids('buds')).catch(()=>[]),
        getPetNftInstancesByIds(ids('pets')).catch(()=>[]),
      ]);
      for(const row of nfts){
        if(row.category==='buds'){const bud=buds.find(x=>'buds-'+x.budId===row.key);if(bud){row.icon=bud.imageUrl;row.subtitle=bud.type;}}
        if(row.category==='pets'){const pet=pets.find(x=>'pets-'+x.petId===row.key);if(pet){row.icon=pet.imageUrl;row.subtitle=pet.type;}}
      }
    }
    return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=60'}});
  }catch(err){
    console.error('[market-ranking]',err);
    return new Response(JSON.stringify({unavailable:true}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }
};
