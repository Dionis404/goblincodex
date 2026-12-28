import {compareOwnUse} from './farm-own-use';
import {optimizerSalePrice} from './farm-optimizer';
import {isMarketResource,isCollectibleTradeable,limitedSaleAmount,isLimitedTradeResource,LIMITED_MARKETPLACE_FEE} from './tradeable';
import type {OptimizerMarket,OptimizerSaleMode} from './farm-optimizer-market';

export const tradeableOutput=(name:string,market:OptimizerMarket)=>market[name]?.tradeable??(isMarketResource(name)||isCollectibleTradeable(name));
export function productionEconomics(output:Record<string,number>,cost:number|null,market:OptimizerMarket,mode:OptimizerSaleMode,fee:number|null,period:number,allOutput:Record<string,number>=output){
 const own=compareOwnUse({output,cost},market,mode);
 const outcomes=Object.entries(output).map(([name,amount])=>{
  const tradeable=tradeableOutput(name,market),limit=allOutput[name]??amount;
  const sellable=tradeable&&limit>0?limitedSaleAmount(name,limit,period)*amount/limit:0;
  return {name,amount,tradeable,sellable,price:tradeable?optimizerSalePrice(market,name,mode):null};
 });
 const marketOutputs=outcomes.filter(x=>x.tradeable&&x.amount>0);
 const internalOutputs=outcomes.filter(x=>!x.tradeable&&x.amount>0);
 const missing=marketOutputs.filter(x=>x.price===null&&x.sellable>0).map(x=>x.name);
 const revenue=marketOutputs.length===0||missing.length||marketOutputs.some(x=>x.sellable>0&&!isLimitedTradeResource(x.name)&&fee===null)?null:marketOutputs.reduce((sum,x)=>sum+x.sellable*(x.price??0)*(1-(isLimitedTradeResource(x.name)?LIMITED_MARKETPLACE_FEE:fee??0)),0);
 return {own,outcomes,internal:internalOutputs.length>0,market:marketOutputs.length>0,missing,revenue,net:revenue===null||cost===null?null:revenue-cost};
}
