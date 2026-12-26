import type {APIRoute} from 'astro';
import {farmMarketQuotes} from '../../lib/farm-market-quotes';
import {FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS} from '../../lib/farm-market-ids.generated';
import {isTradeResource,isWearableTradeable,isCollectibleTradeable} from '../../lib/tradeable';
import {OPTIMIZER_NAMES,type OptimizerMarket} from '../../lib/farm-optimizer-market';
export const prerender=false;
const valid=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
export const GET:APIRoute=async()=>{
 try {
  const market=await farmMarketQuotes(),byKey=new Map(market.map(q=>[q.item_key,q]));
  const byName=new Map(market.filter(q=>q.item_key.startsWith('collectibles-')).map(q=>[q.item_name.toLowerCase(),q]));
  const result:OptimizerMarket={};
  for(const name of OPTIMIZER_NAMES){
    const wearable=Object.hasOwn(FARM_WEARABLE_IDS,name);
    const q=wearable?byKey.get('wearables-'+FARM_WEARABLE_IDS[name]):byKey.get('collectibles-'+FARM_COLLECTIBLE_IDS[name])??byName.get(name.toLowerCase());
    const tradeable=wearable?isWearableTradeable(name):isTradeResource(name)||isCollectibleTradeable(name);
    result[name]={floor:tradeable&&q?.listing_count!==0?valid(q?.floor):null,sale:tradeable?valid(q?.latest_sale):null,offer:tradeable&&q?.offer_count!==0?valid(q?.best_offer):null,capturedAt:q?.captured_at??null,tradeable};
  }
  return new Response(JSON.stringify({quotes:result}),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=60'}});
 }catch{return new Response(JSON.stringify({quotes:{},unavailable:true}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});}
};
