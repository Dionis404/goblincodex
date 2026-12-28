import {coinRateRows,coinRateSummary} from './coinRate';
import type {FarmCalculatorData} from './farm-calculator-data';
import type {OptimizerMarket,OptimizerQuote} from './farm-optimizer-market';
import {valueOperation,type FarmOrder} from './farm-operations';
import {createValuer} from './rewardValue';
import {isMarketResource} from './tradeable';

export type ProfitableDelivery={npc:string;readyAt:number;items:{name:string;required:number}[];cost:number;reward:number;profit:number;coins:number;flower:number};
export type ProfitableDeliveries={status:'ready';capturedAt:string;orders:ProfitableDelivery[];coinRate:number|null;unpriced:number}|{status:'unavailable'};
const DAY=86400000;
function historicalFloor(q:OptimizerQuote,now:number):number|null{
 const time=Date.parse(q.averageFloorCapturedAt??'');
 return q.tradeable===true&&typeof q.averageFloor==='number'&&Number.isFinite(q.averageFloor)&&q.averageFloor>0&&
  (q.averageFloorDays??0)>=5&&Number.isFinite(time)&&time>=now-DAY&&time<=now+300000?q.averageFloor:null;
}
/** Replacement-cost estimate. All inputs priced at seven-day median asks,
 * not a momentary listing. Unpriced market resources cannot fall back to
 * recipe cost. Non-tradeable craft/food uses the existing base cost model. */
export function profitableDeliveries(orders:FarmOrder[],market:OptimizerMarket,calculator:Pick<FarmCalculatorData,'skills'|'badges'|'ownedBoosts'>,capturedAt:string,now=Date.now()):ProfitableDeliveries{
 const captured=Date.parse(capturedAt);
 if(!Number.isFinite(captured)||captured>now+30000||now-captured>15*60000||Math.floor(captured/DAY)!==Math.floor(now/DAY))return {status:'unavailable'};
 const prices=Object.fromEntries(Object.entries(market).map(([name,q])=>[name,historicalFloor(q,now)]));
 if(!Object.values(prices).some(p=>p!==null))return {status:'unavailable'};
 const rank=Math.min(3,Math.max(0,Math.floor(calculator.skills['Coin Swindler']??0))) as 0|1|2|3;
 const rates=coinRateSummary(coinRateRows(prices,{coinSwindler:rank,greenThumbLegacy:calculator.badges.includes('Green Thumb')||!!calculator.ownedBoosts?.includes('Green Thumb')}));
 // This is a market-based rate; do not infer one from a single illiquid listing.
 const coinRate=rates.top.length===3?rates.rate:null;
 const base=createValuer(prices,coinRate);
 const price=(name:string)=>{
  const quoted=prices[name];if(typeof quoted==='number')return quoted;
  if(market[name]?.tradeable||isMarketResource(name))return null;
  return base.unit(name).unit??base.unit(name.replace(/'/g,'’')).unit;
 };
 const result:ProfitableDelivery[]=[];let unpriced=0;
 for(const o of orders){
  if(o.status!=='open'||o.blocked||o.note?.includes('NPC требует Cropkeeper')||o.readyAt===null||o.readyAt>captured||!o.projectedReward||!o.items.length||
   o.items.some(i=>i.available===null||!Number.isFinite(i.available)||i.available<i.required||!Number.isFinite(i.required)||i.required<=0))continue;
  const r=o.projectedReward;
  // Ticket/other item rewards are intentionally NOT assigned a market value.
  if(!(r.coins||r.flower))continue;
  const v=valueOperation(o.items,r,{price,coinRate});
  if(v.cost===null||v.rewardFlower===null||v.profit===null){unpriced++;continue;}
  if(!Number.isFinite(v.profit)||v.profit<=1e-9)continue;
  result.push({npc:o.npc,readyAt:o.readyAt,items:o.items.map(i=>({name:i.name,required:i.required})),cost:v.cost,reward:v.rewardFlower,profit:v.profit,coins:r.coins??0,flower:r.flower??0});
 }
 return {status:'ready',capturedAt,orders:result.sort((a,b)=>b.profit-a.profit||a.npc.localeCompare(b.npc)),coinRate,unpriced};
}
