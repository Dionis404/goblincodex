/** Return on expense for a crop, measured in the same period and currency.
 * Net already deducts seed, oil, local costs, commissions and paid restocks.
 * Do not fabricate a percentage for an unpriced or zero-cost scenario. */
export function growProfitability(net:number|null,afterFee:number|null){
 if(net===null||afterFee===null||!Number.isFinite(net)||!Number.isFinite(afterFee))return {cost:null,percent:null,free:false};
 const cost=afterFee-net;
 if(cost< -1e-10)return {cost:null,percent:null,free:false};
 if(Math.abs(cost)<=1e-10)return {cost:0,percent:null,free:net>0};
 return {cost,percent:net/cost*100,free:false};
}
export function profitabilityScore(value:ReturnType<typeof growProfitability>){return value.free?Infinity:value.percent??-Infinity;}
