/** Serializable, allowlisted delivery bonuses from the selected farm.
 * Community order baskets are evaluated using these personal reward rules,
 * without exposing raw farm state or requesting additional game data. */
import {RECIPE_BY_NAME} from './food';
import {PRODUCE_BY_NAME} from './sfl-produce-data';
export const COIN_NPC_SKILLS:Record<string,string>={betty:"Betty's Friend",victoria:"Victoria's Secretary",blacksmith:"Forge-Ward Profits",corale:"Fishy Fortune"};
export type CashDeliveryBonuses={npcRates:Record<string,number>;fruitRate:number;foodRate:number;chefApron:boolean;crown:string|null};
export type DeliveryBonuses=CashDeliveryBonuses&{chapter:string|null;vip:boolean;chapterItems:string[];ticketHoliday:boolean;doubleActive:boolean;doubleNpcs:string[]};
export type DeliveryRewardBoost={name:string;value:string};
export const DELIVERY_NPCS=['bert','betty','blacksmith','corale','cornwell','finley','finn','gambit','gordo','grimbly','grimtooth','grubnuk','guria','jester','miranda','old salty','peggy','pharaoh',"pumpkin' pete",'raven','tango','timmy','tywin','victoria'];
export function cashDeliveryBonus(npc:string,items:string[],kind:'coins'|'flower',b:CashDeliveryBonuses){
 const boosts:DeliveryRewardBoost[]=[];let multiplier=1;
 const add=(name:string,amount:number)=>{if(amount>0){multiplier+=amount;boosts.push({name,value:'+'+Math.round(amount*100)+'%'});}};
 if(kind==='coins'){
  if(COIN_NPC_SKILLS[npc])add(COIN_NPC_SKILLS[npc],b.npcRates[npc]??0);
  if(npc==='tango'&&items.some(n=>PRODUCE_BY_NAME.get(n)?.family==='fruit'))add('Fruity Profit',b.fruitRate);
 }
 if(items.some(n=>RECIPE_BY_NAME.has(n)))add('Nom Nom',b.foodRate);
 if(b.chefApron&&items.some(n=>RECIPE_BY_NAME.get(n)?.isCake))add('Chef Apron',.2);
 if(b.crown)add(b.crown,.25);
 return {multiplier,boosts};
}
export function deliveryRewardBonus(npc:string,items:string[],kind:'tickets'|'coins'|'flower',b:DeliveryBonuses){
 const double=b.doubleNpcs.includes(npc)&&!(kind==='tickets'&&b.ticketHoliday),cash=kind==='tickets'?{multiplier:1,boosts:[] as DeliveryRewardBoost[]}:cashDeliveryBonus(npc,items,kind,b);
 const boosts=[...cash.boosts];let add=0;
 if(kind==='tickets'&&!b.ticketHoliday){if(b.vip){add+=2;boosts.push({name:'VIP Access',value:'+2'});}for(const name of b.chapterItems){add++;boosts.push({name,value:'+1'});}}
 if(double)boosts.push({name:'Double Delivery',value:'×2'});
 return {add,multiplier:cash.multiplier*(double?2:1),boosts,blocked:kind==='tickets'&&b.ticketHoliday};
}
