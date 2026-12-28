import {optimizerBuyPrice} from './farm-optimizer';
import type {OptimizerMarket,OptimizerSaleMode} from './farm-optimizer-market';
import {isMarketResource,isCollectibleTradeable} from './tradeable';

export type OwnUseInput={output:Record<string,number>;cost:number|null;bonusCoins?:number;coinRate?:number|null};
export type OwnUseResult={amounts:{name:string;quantity:number;price:number|null;value:number|null;tradeable:boolean}[];cost:number|null;coinCredit:number|null;effectiveCost:number|null;buyTotal:number|null;savings:number|null;unitCost:number|null;unitBuy:number|null;missing:string[];nontradeable:string[]};
const finite=(v:number|null|undefined):v is number=>typeof v==='number'&&Number.isFinite(v);
/** Production and market purchase are alternative ways to obtain the SAME basket.
 * Savings is avoided spending, not revenue. Market fees on selling are excluded.
 * Production cost already includes all operating inputs, including restocks. */
export function compareOwnUse(input:OwnUseInput,market:OptimizerMarket,mode:OptimizerSaleMode):OwnUseResult{
 const entries=Object.entries(input.output);
 const complete=entries.every(([,q])=>finite(q)&&q>=0);
 const output=entries.filter(([,q])=>finite(q)&&q>0);
 const amounts=output.map(([name,quantity])=>{
  const tradeable=market[name]?.tradeable??(isMarketResource(name)||isCollectibleTradeable(name));
  const price=tradeable?optimizerBuyPrice(market,name,mode):null;
  return {name,quantity,tradeable,price,value:price===null?null:quantity*price};
 });
 const cost=finite(input.cost)&&input.cost>=0?input.cost:null;
 const bonus=input.bonusCoins??0;
 const coinCredit=bonus===0?0:finite(bonus)&&bonus>0&&finite(input.coinRate)&&input.coinRate>0?bonus/input.coinRate:null;
 const effectiveCost=cost!==null&&coinCredit!==null?cost-coinCredit:null;
 const buyTotal=complete&&amounts.length&&amounts.every(a=>a.value!==null&&finite(a.value))?amounts.reduce((sum,a)=>sum+a.value!,0):null;
 const savings=buyTotal!==null&&effectiveCost!==null?buyTotal-effectiveCost:null;
 // A mixed basket has no single per-unit cost without arbitrary allocations.
 const single=complete&&amounts.length===1?amounts[0]:null;
 return {amounts,cost,coinCredit,effectiveCost,buyTotal,savings,unitCost:single&&effectiveCost!==null?effectiveCost/single.quantity:null,unitBuy:single?.price??null,missing:amounts.filter(a=>a.tradeable&&a.price===null).map(a=>a.name),nontradeable:amounts.filter(a=>!a.tradeable).map(a=>a.name)};
}

/** Cost from the same grow scenario, independent of price/fee on the sale
 * side. plan.margin cannot provide this when the market sale is unknown. */
export function growOwnUseCost(plan:{coins:number;oil:number;collections:number;restockCost:number|null},coinRate:number|null,oilUnitCost:number|null,extraCost:number,harvestMean:number):number|null{
 const priced=(q:number,p:number|null)=>q===0?0:finite(q)&&q>0&&finite(p)&&p>=0?q*p:null;
 const coins=priced(plan.coins,finite(coinRate)&&coinRate>0?1/coinRate:null);
 const oil=priced(plan.oil,oilUnitCost);
 const extra=extraCost===0?0:finite(harvestMean)&&harvestMean>0?priced(plan.collections/harvestMean,extraCost):null;
 const parts=[coins,oil,extra,plan.restockCost];
 return parts.every(v=>finite(v)&&v>=0)?parts.reduce<number>((s,v)=>s+v!,0):null;
}
export function periodOwnUseInput(row:OwnUseInput,period:number,coinRate:number|null):OwnUseInput{
 const factor=period/24;
 return {...row,output:Object.fromEntries(Object.entries(row.output).map(([name,q])=>[name,q*factor])),cost:row.cost===null?null:row.cost*factor,bonusCoins:row.bonusCoins===undefined?undefined:row.bonusCoins*factor,coinRate};
}
