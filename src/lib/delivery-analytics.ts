import { VALUER_PRICE_NAMES } from './rewardValue';
import { coinRateRows, coinRateSummary, NO_COIN_SELL_BOOSTS } from './coinRate';
import {deliveryUnits,saleTotal,DELIVERY_EXTRA_PRICE_NAMES,type ProductionRecipe,type SaleAmounts} from './delivery-production';

export type DeliveryKind='tickets'|'coins'|'flower';
export type BasketItems=Record<string,number>;
export type DeliveryObservation={npc:string;kind:DeliveryKind;at:string;day?:string;items:BasketItems|null;count:number;reward:number;minReward:number;maxReward:number};
export type DeliveryValue=DeliveryObservation & {cost:number|null;knownCost:number|null;rewardFlower:number|null;profit:number|null;perTicket:number|null;missing:string[];estimates:string[];sale:SaleAmounts|null;sellValue:number|null;sellProfit:number|null;sellPerTicket:number|null};
export type DeliveryHistory={day:string;npc:string;count:number;priced:number;avgReward:number;minReward:number;maxReward:number;avgCost:number|null;avgProfit:number|null;perTicket:number|null;items:BasketItems|null;legacy:boolean;sellPriced:number;avgSaleBulk:number|null;avgSaleFixed:number|null;avgSellProfit:number|null;sellPerTicket:number|null;sellTicketBulk:number|null;sellTicketFixed:number|null;avgSellReward:number|null};
export type DeliveryNpcHistory=Omit<DeliveryHistory,'day'|'items'>&{days:number};
export type MoneySample={npc:unknown;items:unknown;coins:unknown;flower:unknown;count:unknown};
export const DELIVERY_DAYS=30;
export const DELIVERY_PRICE_NAMES=[...new Set([...VALUER_PRICE_NAMES,...DELIVERY_EXTRA_PRICE_NAMES])];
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
export function makeDeliveryValuer(prices:Record<string,number|null>,offers:Record<string,number|null>={},at=Date.now(),craft:Record<string,ProductionRecipe>={}){
 const rate=coinRateSummary(coinRateRows(prices,NO_COIN_SELL_BOOSTS));
 const coinRate=rate.top.length===3?rate.rate:null;
 const unit=deliveryUnits({buy:prices,offers},coinRate,at,craft);
 return {coinRate,value:(o:DeliveryObservation):DeliveryValue=>{
  const missing:string[]=[],estimates:string[]=[];let total=0;
  const sale:SaleAmounts|null=o.items?{bulk:0,fixed:0,excluded:[],missing:[]}:null;
  if(o.items){for(const [name,count] of Object.entries(o.items)){
   const u=unit(name);
   if(u.buy===null||!Number.isFinite(u.buy)||u.buy<0)missing.push(name);else total+=u.buy*count;
   if(u.note&&(u.buy!==null||!u.sale.missing.length))estimates.push(name+': '+u.note);
   if(sale){sale.bulk+=u.sale.bulk*count;sale.fixed+=u.sale.fixed*count;sale.excluded.push(...u.sale.excluded);sale.missing.push(...u.sale.missing);}
  }}
  if(sale){sale.excluded=[...new Set(sale.excluded)];sale.missing=[...new Set(sale.missing)];}
  const cost=o.items&&!missing.length?total:null, sellValue=sale?saleTotal(sale):null;
  const rewardFlower=o.kind==='flower'?o.reward:o.kind==='coins'&&coinRate?o.reward/coinRate:null;
  return {...o,cost,knownCost:o.items&&missing.length<Object.keys(o.items).length?total:null,rewardFlower,profit:cost!==null&&rewardFlower!==null?rewardFlower-cost:null,perTicket:o.kind==='tickets'&&cost!==null&&o.reward>0?cost/o.reward:null,
   missing,estimates,sale,sellValue,sellProfit:sellValue!==null&&rewardFlower!==null?rewardFlower-sellValue:null,sellPerTicket:o.kind==='tickets'&&sellValue!==null&&o.reward>0?sellValue/o.reward:null};
 }};
}
function summarizeHistoryGroup(npc:string,a:DeliveryValue[]):Omit<DeliveryHistory,'day'>{
  const count=a.reduce((n,r)=>n+r.count,0);
  const known=a.filter(r=>r.cost!==null),priced=known.reduce((n,r)=>n+r.count,0);
  const profit=a.filter(r=>r.profit!==null),profitCount=profit.reduce((n,r)=>n+r.count,0);
  const weighted=(rows:DeliveryValue[],field:'cost'|'profit'|'reward',den:number)=>den?rows.reduce((n,r)=>n+(r[field]??0)*r.count,0)/den:null;
  const ticketRows=known.filter(r=>r.kind==='tickets'),tickets=ticketRows.reduce((n,r)=>n+r.reward*r.count,0);
  const baskets=new Set(a.map(r=>JSON.stringify(r.items)));
  const sold=a.filter(r=>r.sellValue!==null&&r.sale),sellPriced=sold.reduce((n,r)=>n+r.count,0),sellTickets=sold.filter(r=>r.kind==='tickets').reduce((n,r)=>n+r.reward*r.count,0);
  const saleSum=(k:'bulk'|'fixed')=>sold.reduce((n,r)=>n+r.sale![k]*r.count,0);
  const sellRewardsKnown=sold.every(r=>r.rewardFlower!==null);
  return {npc,count,priced,items:baskets.size===1?a[0].items:null,legacy:a.every(r=>r.items===null),avgReward:weighted(a,'reward',count)??0,minReward:Math.min(...a.map(r=>r.minReward)),maxReward:Math.max(...a.map(r=>r.maxReward)),
   avgCost:weighted(known,'cost',priced),avgProfit:profitCount===priced?weighted(profit,'profit',profitCount):null,
   perTicket:tickets?ticketRows.reduce((n,r)=>n+r.cost!*r.count,0)/tickets:null,
   sellPriced,avgSaleBulk:sellPriced?saleSum('bulk')/sellPriced:null,avgSaleFixed:sellPriced?saleSum('fixed')/sellPriced:null,avgSellReward:sellPriced&&sellRewardsKnown?sold.reduce((n,r)=>n+r.rewardFlower!*r.count,0)/sellPriced:null,
   avgSellProfit:sellPriced&&sold.every(r=>r.sellProfit!==null)?sold.reduce((n,r)=>n+r.sellProfit!*r.count,0)/sellPriced:null,
   sellPerTicket:sellTickets?sold.reduce((n,r)=>n+r.sellValue!*r.count,0)/sellTickets:null,sellTicketBulk:sellTickets?saleSum('bulk')/sellTickets:null,sellTicketFixed:sellTickets?saleSum('fixed')/sellTickets:null};
}
export function dailyDeliveryHistory(rows:DeliveryValue[]):DeliveryHistory[]{
 const map=new Map<string,DeliveryValue[]>();
 for(const r of rows){const key=(r.day??r.at.slice(0,10))+'\u0000'+r.npc;const a=map.get(key)??[];a.push(r);map.set(key,a);}
 return [...map.entries()].map(([key,a])=>{
  const [day,npc]=key.split('\u0000');
  return {day,...summarizeHistoryGroup(npc,a)};
 }).sort((a,b)=>b.day.localeCompare(a.day)||a.npc.localeCompare(b.npc));
}
// One row per NPC across the selected archive period. Use actual historical
// order weights and paired reward/cost samples, never today's prices.
export function npcDeliveryHistory(rows:DeliveryValue[]):DeliveryNpcHistory[]{
 const groups=new Map<string,DeliveryValue[]>();
 for(const r of rows){const a=groups.get(r.npc)??[];a.push(r);groups.set(r.npc,a);}
 return [...groups.entries()].map(([npc,a])=>{
  const {items:_,...summary}=summarizeHistoryGroup(npc,a);
  return {...summary,days:new Set(a.map(r=>r.day??r.at.slice(0,10))).size};
 }).sort((a,b)=>a.npc.localeCompare(b.npc));
}
