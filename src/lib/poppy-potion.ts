/** Potion House: v3.2.3-nye startPotion.ts, Experiment.tsx,
 * and collectibles.ts POTION_HOUSE_EXOTIC_CROPS. Rewards not exported by
 * public client: verified final score / paid ticket pairs in cached farms,
 * normalized by game multiplier. Unknown score bins are never guessed. */
export const POTION_TICKET_COST:Readonly<Record<string,number>>={
 'White Carrot':200,'Warty Goblin Pumpkin':400,'Adirondack Potato':600,
 'Purple Cauliflower':800,Chiogga:2000,'Golden Helios':4000,'Black Magic':8000,
};
export const POTION_COIN_FEE=320;
const CONFIRMED_REWARDS:Readonly<Record<string,number>>={'0':0,'50':1,'70':4,'80':12,'90':25,'100':50};
export type PotionHistogram={score:string;entries:number;farms:number};
export type PotionAverage={mean:number;known:number;total:number;farms:number;at:number};
export function potionAverage(rows:PotionHistogram[],at:number):PotionAverage|null{
 let total=0,known=0,reward=0,farms=0;
 for(const row of rows){if(!Number.isSafeInteger(row.entries)||row.entries<0||!Number.isSafeInteger(row.farms)||row.farms<0||!/^\d+$/.test(row.score)||Number(row.score)>100)continue;
  total+=row.entries;farms=Math.max(farms,row.farms);
  if(Object.hasOwn(CONFIRMED_REWARDS,row.score)){known+=row.entries;reward+=row.entries*CONFIRMED_REWARDS[row.score];}
 }
 return farms>=5&&known>=100&&known/total>=.9&&reward>0?{mean:reward/known,known,total,farms,at}:null;
}
// Dec 30 aggregate: 12,722 score observations, 12,254 mapped; at least
// 17 farms. Only known normalized payout bins enter weighted mean. This
// is not a theoretical guaranteed win rate or a representative census.
export const POTION_REFERENCE:PotionAverage={mean:399891/12254,known:12254,total:12722,farms:17,at:Date.UTC(2026,11,30,16,25)};
export function potionCropCost(name:string,quantity:number,coinRate:number|null,mean:PotionAverage,apron=false){
 const tickets=Object.hasOwn(POTION_TICKET_COST,name)?POTION_TICKET_COST[name]*quantity:null;
 const fee=POTION_COIN_FEE*(apron?.5:1);
 if(tickets===null||!mean.mean||!Number.isFinite(mean.mean)||mean.mean>50)return null;
 const coins=tickets/mean.mean*fee;
 return {tickets,fee,coins,flower:coinRate&&coinRate>0?coins/coinRate:null};
}
