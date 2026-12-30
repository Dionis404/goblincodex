import { createValuer, VALUER_PRICE_NAMES } from './rewardValue';
import { coinRateRows, coinRateSummary, NO_COIN_SELL_BOOSTS } from './coinRate';
import { isMarketResource } from './tradeable';

export type DeliveryKind='tickets'|'coins'|'flower';
export type BasketItems=Record<string,number>;
export type DeliveryObservation={npc:string;kind:DeliveryKind;at:string;day?:string;items:BasketItems|null;count:number;reward:number;minReward:number;maxReward:number};
export type DeliveryValue=DeliveryObservation & {cost:number|null;rewardFlower:number|null;profit:number|null;perTicket:number|null;missing:string[]};
export type DeliveryHistory={day:string;npc:string;count:number;priced:number;avgReward:number;minReward:number;maxReward:number;avgCost:number|null;avgProfit:number|null;perTicket:number|null;items:BasketItems|null;legacy:boolean};
export type MoneySample={npc:unknown;items:unknown;coins:unknown;flower:unknown;count:unknown};
export const DELIVERY_DAYS=30;
export const DELIVERY_PRICE_NAMES=VALUER_PRICE_NAMES;
function positive(x:unknown):number|null{
  if(typeof x!=='number' && (typeof x!=='string'||!x.trim()))return null;
  const n=Number(x);return Number.isFinite(n)&&n>0?n:null;
}
export function normalizeBasket(raw:unknown):BasketItems|null{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const entries=Object.entries(raw);
  if(!entries.length||entries.length>30)return null;
  const clean: [string,number][]=[];
  for(const [name,q] of entries){const n=positive(q);if(!name||name.length>100||n===null||n>1e8)return null;clean.push([name,n]);}
  return Object.fromEntries(clean.sort(([a],[b])=>a.localeCompare(b)));
}
export function aggregateMoneySample(raw:MoneySample[],at:string):DeliveryObservation[]{
 const groups=new Map<string,DeliveryObservation>();
 for(const o of raw){
  const flower=positive(o.flower),coins=positive(o.coins),count=positive(o.count),items=normalizeBasket(o.items);
  if(!items||!count||!Number.isSafeInteger(count)||typeof o.npc!=='string'||!o.npc||o.npc.length>100||(!flower&&!coins)||(flower&&coins))continue;
  const kind=flower?'flower':'coins',reward=(flower??coins)!;
  const key=JSON.stringify([o.npc,kind,items]);const old=groups.get(key);
  if(old){old.reward=(old.reward*old.count+reward*count)/(old.count+count);old.count+=count;old.minReward=Math.min(old.minReward,reward);old.maxReward=Math.max(old.maxReward,reward);}
  else groups.set(key,{npc:o.npc,kind,at,items,count,reward,minReward:reward,maxReward:reward});
 }
 return [...groups.values()];
}
export function makeDeliveryValuer(prices:Record<string,number|null>){
 const rate=coinRateSummary(coinRateRows(prices,NO_COIN_SELL_BOOSTS));
 const coinRate=rate.top.length===3?rate.rate:null;
 const clean=createValuer(prices,coinRate);
 return {coinRate,value:(o:DeliveryObservation):DeliveryValue=>{
  const missing:string[]=[];let total=0;
  if(o.items){for(const [name,count] of Object.entries(o.items)){
   const unit=prices[name]??(isMarketResource(name)?null:clean.unit(name).unit??clean.unit(name.replace(/'/g,'’')).unit);
   if(unit===null||unit===undefined||!Number.isFinite(unit)||unit<0){missing.push(name);continue;}
   total+=unit*count;
  }}
  const cost=o.items&&!missing.length?total:null;
  const rewardFlower=o.kind==='flower'?o.reward:o.kind==='coins'&&coinRate?o.reward/coinRate:null;
  return {...o,cost,rewardFlower,profit:cost!==null&&rewardFlower!==null?rewardFlower-cost:null,perTicket:o.kind==='tickets'&&cost!==null&&o.reward>0?cost/o.reward:null,missing};
 }};
}
export function dailyDeliveryHistory(rows:DeliveryValue[]):DeliveryHistory[]{
 const map=new Map<string,DeliveryValue[]>();
 for(const r of rows){const key=(r.day??r.at.slice(0,10))+'\u0000'+r.npc;const a=map.get(key)??[];a.push(r);map.set(key,a);}
 return [...map.entries()].map(([key,a])=>{
  const [day,npc]=key.split('\u0000'),count=a.reduce((n,r)=>n+r.count,0);
  const known=a.filter(r=>r.cost!==null),priced=known.reduce((n,r)=>n+r.count,0);
  const profit=a.filter(r=>r.profit!==null),profitCount=profit.reduce((n,r)=>n+r.count,0);
  const weighted=(rows:DeliveryValue[],field:'cost'|'profit'|'reward',den:number)=>den?rows.reduce((n,r)=>n+(r[field]??0)*r.count,0)/den:null;
  const ticketRows=known.filter(r=>r.kind==='tickets'),tickets=ticketRows.reduce((n,r)=>n+r.reward*r.count,0);
  const baskets=new Set(a.map(r=>JSON.stringify(r.items)));
  return {day,npc,count,priced,items:baskets.size===1?a[0].items:null,legacy:a.every(r=>r.items===null),avgReward:weighted(a,'reward',count)??0,minReward:Math.min(...a.map(r=>r.minReward)),maxReward:Math.max(...a.map(r=>r.maxReward)),
   avgCost:weighted(known,'cost',priced),avgProfit:profitCount===priced?weighted(profit,'profit',profitCount):null,
   perTicket:tickets?ticketRows.reduce((n,r)=>n+r.cost!*r.count,0)/tickets:null};
 }).sort((a,b)=>b.day.localeCompare(a.day)||a.npc.localeCompare(b.npc));
}
