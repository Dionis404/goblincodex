import type {APIRoute} from 'astro';
import {getCachedCatalogItems} from '../../../lib/catalog-cache';
import {withTtlCache} from '../../../lib/cache';
import {buildMarketNftIndex,searchMarketNfts,type NftKind,type NftBoostFilter} from '../../../lib/market-nft-search';
export const prerender=false;
export const GET:APIRoute=async({url})=>{
  const params=url.searchParams;
  const rawKind=params.get('kind'),rawBonus=params.get('bonus');
  const kind:NftKind=rawKind==='collectibles'||rawKind==='wearables'?rawKind:'all';
  const bonus:NftBoostFilter=rawBonus==='with'||rawBonus==='without'?rawBonus:'all';
  const query=(params.get('q')??'').slice(0,100),page=Number(params.get('page')??0);
  const reveal=(params.get('reveal')??'').slice(0,40);
  let catalogAvailable=true;
  let index:ReturnType<typeof buildMarketNftIndex>;
  try{
    // One cached index for all queries; query/page combinations never create
    // unbounded cache entries. Item history uses the official marketplace IDs.
    const {data}=await withTtlCache('market-nft-search-index-v1',5*60_000,async()=>{
      const {data:catalog}=await getCachedCatalogItems();return buildMarketNftIndex(catalog);
    });
    index=data;
  }catch(err){
    console.error('[market-nft-search] catalog unavailable',err);
    index=buildMarketNftIndex([]);catalogAvailable=false;
  }
  const data=searchMarketNfts(index,{kind,bonus,query,page,reveal,catalogAvailable});
  return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':catalogAvailable?'public, max-age=60':'no-store'}});
};
