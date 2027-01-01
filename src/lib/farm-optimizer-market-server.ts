import {farmMarketQuotes} from './farm-market-quotes';
import {isMarketResource} from './tradeable';
import {farmHistoricalQuotes} from './farm-market-history';
import {OPTIMIZER_NAMES,OPTIMIZER_RESOURCES,optimizerMarketIdentity,type OptimizerMarket} from './farm-optimizer-market';
const valid=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
export async function loadFarmOptimizerMarket():Promise<OptimizerMarket>{
  const market=await farmMarketQuotes(),byKey=new Map(market.map(q=>[q.item_key,q]));
  const byName=new Map(market.filter(q=>q.item_key.startsWith('collectibles-')).map(q=>[q.item_name.toLowerCase(),q]));
  const quote=(name:string)=>{const identity=optimizerMarketIdentity(name);const exact=identity.key?byKey.get(identity.key):undefined;return exact??(!identity.wearable?byName.get(name.toLowerCase()):undefined);};
  const keys=OPTIMIZER_RESOURCES.flatMap(name=>{
    const q=quote(name);
    return q&&isMarketResource(name)?[q.item_key]:[];
  });
  const historical=await farmHistoricalQuotes(keys);
  const result:OptimizerMarket={};
  for(const name of OPTIMIZER_NAMES){
    const q=quote(name);
    const {tradeable}=optimizerMarketIdentity(name);
    result[name]={floor:tradeable&&q?.listing_count!==0?valid(q?.floor):null,sale:tradeable?valid(q?.latest_sale):null,offer:tradeable&&q?.offer_count!==0?valid(q?.best_offer):null,capturedAt:q?.captured_at??null,tradeable,average:null,averageFloor:null,...(q?historical.get(q.item_key):undefined)};
  }
  return result;
}
