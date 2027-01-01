import type {DeliveryValue,DeliveryKind} from './delivery-analytics';

/** One representative order per NPC: within a NPC, take a weighted mean
 * of observed order variants, then sum across NPCs. Counts are observations
 * across farms, NOT quantities a player can submit. */
export type DeliveryTotals={
 npcs:number;observations:number;reward:number|null;rewardFlower:number|null;
 buyCost:number|null;buyKnownCost:number|null;buyPricedNpcs:number;
 sellBulk:number|null;sellFixed:number|null;sellKnownBulk:number|null;sellKnownFixed:number|null;sellPricedNpcs:number;
};
export type DeliveryDayTotal=DeliveryTotals&{day:string};
type RewardProjection=(r:DeliveryValue)=>{reward:number;rewardFlower:number|null};
const finite=(v:number|null):v is number=>v!==null&&Number.isFinite(v);
const defaultReward:RewardProjection=r=>({reward:r.reward,rewardFlower:r.rewardFlower});
export function summarizeDeliveryRows(rows:DeliveryValue[],project:RewardProjection=defaultReward,perOrder=false):DeliveryTotals {
 const grouped=new Map<string,DeliveryValue[]>();
 for(const r of rows)if(r.npc&&Number.isFinite(r.count)&&r.count>0){const key=perOrder?String(grouped.size):r.npc;const g=grouped.get(key)??[];g.push(r);grouped.set(key,g);}
 let reward=0,rewardFlower=0,rfCovered=true,buy=0,sellBulk=0,sellFixed=0,buyHasKnown=false,sellHasKnown=false,buyPricedNpcs=0,sellPricedNpcs=0,observations=0;
 for(const list of grouped.values()){
  const count=list.reduce((n,r)=>n+r.count,0);observations+=count;
  let buyComplete=true,sellComplete=true;
  for(const r of list){
   const w=r.count/count,p=project(r);
   reward+=p.reward*w;
   if(finite(p.rewardFlower))rewardFlower+=p.rewardFlower*w;else rfCovered=false;
   const known=finite(r.cost)?r.cost:r.knownCost;
   if(finite(known)){buy+=known*w;buyHasKnown=true;}
   if(!finite(r.cost))buyComplete=false;
   const fullSale=finite(r.sellValue)&&r.sale!==null&&!r.sale.missing.length;
   if(r.sale&&(fullSale||r.sale.bulk>0||r.sale.fixed>0)){sellBulk+=r.sale.bulk*w;sellFixed+=r.sale.fixed*w;sellHasKnown=true;}
   if(!fullSale)sellComplete=false;
  }
  if(buyComplete)buyPricedNpcs++;if(sellComplete)sellPricedNpcs++;
 }
 const npcs=grouped.size;
 return {npcs,observations,reward:npcs?reward:null,rewardFlower:npcs&&rfCovered?rewardFlower:null,
  buyCost:npcs&&buyPricedNpcs===npcs?buy:null,buyKnownCost:buyHasKnown?buy:null,buyPricedNpcs,
  sellBulk:npcs&&sellPricedNpcs===npcs?sellBulk:null,sellFixed:npcs&&sellPricedNpcs===npcs?sellFixed:null,
  sellKnownBulk:sellHasKnown?sellBulk:null,sellKnownFixed:sellHasKnown?sellFixed:null,sellPricedNpcs};
}
export function summarizeDailyDeliveries(rows:DeliveryValue[]):DeliveryDayTotal[]{
 const days=new Map<string,DeliveryValue[]>();
 for(const r of rows){const day=r.day??r.at.slice(0,10),g=days.get(day)??[];g.push(r);days.set(day,g);}
 return [...days.entries()].map(([day,orders])=>({day,...summarizeDeliveryRows(orders)})).sort((a,b)=>b.day.localeCompare(a.day));
}
export function evaluateDeliveryTotal(total:DeliveryTotals,kind:DeliveryKind,scenario:'buy'|'sell',fee=.15){
 const net=(bulk:number|null,fixed:number|null)=>bulk===null||fixed===null?null:bulk*(1-fee)+fixed*.9;
 const cost=scenario==='buy'?total.buyCost:net(total.sellBulk,total.sellFixed);
 const known=scenario==='buy'?total.buyKnownCost:net(total.sellKnownBulk,total.sellKnownFixed);
 const pricedNpcs=scenario==='buy'?total.buyPricedNpcs:total.sellPricedNpcs;
 const tickets=kind==='tickets'&&total.reward!==null&&total.reward>0?total.reward:null;
 const pricePerTicket=tickets!==null&&cost!==null?cost/tickets:null;
 const knownPricePerTicket=tickets!==null&&known!==null?known/tickets:null;
 const profit=kind!=='tickets'&&cost!==null&&total.rewardFlower!==null?total.rewardFlower-cost:null;
 return {cost,knownCost:known,pricedNpcs,pricePerTicket,knownPricePerTicket,profit};
}

/** Each completed basket is one actual delivery, including repeated NPCs.
 * Missing valuations count toward coverage and cannot masquerade as zero. */
export function summarizeCompletedDeliveryCosts(values:(DeliveryValue|null)[],kind:DeliveryKind,scenario:'buy'|'sell',fee=.15){
 const total=evaluateDeliveryTotal(summarizeDeliveryRows(values.filter((v):v is DeliveryValue=>v!==null),undefined,true),kind,scenario,fee);
 return {cost:total.pricedNpcs===values.length?total.cost:null,knownCost:total.knownCost,priced:total.pricedNpcs,count:values.length};
}
