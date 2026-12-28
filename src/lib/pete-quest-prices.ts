import {coinRateRows,coinRateSummary} from './coinRate';
import {createValuer} from './rewardValue';
import {PRODUCE} from './sfl-produce-data';
import {gemUsd,DEFAULT_GEM_PACK} from './gemPacks';
import type {OptimizerMarket} from './farm-optimizer-market';
import type {FarmFx} from './farm-fx';

// Replacement values for the factual reward catalog used by Goblin Bot.
// Untradeable flowers, mushrooms and charms remain unknown, not zero.
export const PETE_REWARDS=['Coins','Gem','Wood','Stone','Iron','Gold','Carrot','Pumpkin','Kale','Corn','Beetroot','Egg','Honey','Axe','Pickaxe','Iron Pickaxe','Rod','Carrot Seed','Pumpkin Seed','Wheat Seed','Kale Seed','Corn Seed','Celestine Seed','Wild Mushroom','White Pansy','Red Pansy','Purple Pansy','Yellow Pansy','Love Charm'] as const;
export type PeteRewardPrices=Record<typeof PETE_REWARDS[number],number|null>;
const DAY=86400000;
export function peteRewardPrices(market:OptimizerMarket,fx:FarmFx|null,now=Date.now()):PeteRewardPrices{
 const median=(name:string)=>{
  const q=market[name],at=Date.parse(q?.averageFloorCapturedAt??'');
  return q?.tradeable===true&&typeof q.averageFloor==='number'&&Number.isFinite(q.averageFloor)&&q.averageFloor>0&&
   (q.averageFloorDays??0)>=5&&Number.isFinite(at)&&at>=now-DAY&&at<=now+300000?q.averageFloor:null;
 };
 const prices=Object.fromEntries(Object.keys(market).map(k=>[k,median(k)]));
 const rate=coinRateSummary(coinRateRows(prices,{coinSwindler:0,greenThumbLegacy:false}));
 const coinRate=rate.top.length===3&&rate.rate&&rate.rate>0?rate.rate:null;
 const value=createValuer(prices,coinRate);
 const gemRate=fx&&fx.usdPerFlower>0&&Date.parse(fx.capturedAt)>=now-DAY&&Date.parse(fx.capturedAt)<=now+300000?gemUsd(DEFAULT_GEM_PACK,true)/fx.usdPerFlower:null;
 return Object.fromEntries(PETE_REWARDS.map(name=>{
  if(name==='Coins')return [name,coinRate?1/coinRate:null];
  if(name==='Gem')return [name,gemRate];
  if(name==='Celestine Seed'){
   // Limited moon seed, not a regular shop item: mean four unboosted harvests.
   const fruit=median('Celestine');return [name,fruit===null?null:4*fruit];
  }
  const seed=PRODUCE.find(p=>p.seed===name&&!p.limited);
  if(seed)return [name,coinRate?seed.seedPrice/coinRate:null];
  if(['Axe','Pickaxe','Iron Pickaxe','Rod'].includes(name))return [name,value.unit(name).unit];
  return [name,median(name)];
 })) as PeteRewardPrices;
}
