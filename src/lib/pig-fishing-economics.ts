import {castCost,expectedFishPerCast,type FishingBoosts,type FishTier} from './fishYield';
import {runCost,type ComposterName,type ComposterBoosts} from './composter';
import type {SeasonName} from './baitCosts';
import type {CycleRow} from './animals';

export type FishCostRange={min:number;max:number};
export type PigFishingBait={name:string;perWorm:number|null;withWormProduction:FishCostRange|null;breakEven:number|null};
const range=(min:number,max:number):FishCostRange=>({min,max});
const perCycle=(cost:number|null,fish:number,yieldRange:FishCostRange|null):FishCostRange|null=>cost===null||!yieldRange?null:range(cost*fish/yieldRange.max,cost*fish/yieldRange.min);
const threshold=(cost:number|null,fish:number,budget:number|null)=>cost===null||budget===null||budget<=0?null:cost*fish/budget;

/** Targeted, no-chum fishing, with successful ordinary catches only.
 * Grub / Red Wiggler pools both feed Gourmet Slop; their unknown tier
 * proportions cannot be replaced with uniform odds. Earthworm is all basic
 * only in winter, so Rich Slop gets no catch estimate in other seasons.
 * Random extras, misses, retries, paid attempts and weather are not priced.
 * The rod-only break-even threshold is independent of those probabilities. */
export function pigFishingEconomics(row:CycleRow,season:SeasonName,prices:Record<string,number|null>,coinRate:number|null|undefined,b:FishingBoosts,compost:ComposterBoosts,budget:number|null){
 if(row.food!=='Gourmet Slop'&&row.food!=='Rich Slop')return null;
 const fish=row.foodUnits,rod=castCost(prices,coinRate,b);
 const tiers:FishTier[]=row.food==='Gourmet Slop'?['advanced','expert']:['basic'];
 const yields=tiers.map(t=>expectedFishPerCast(t,season,b));
 const yieldRange=row.food==='Rich Slop'&&season!=='winter'?null:range(Math.min(...yields),Math.max(...yields));
 const configs:{name:string;composter:ComposterName}[]=row.food==='Gourmet Slop'?[{name:'Grub',composter:'Turbo Composter'},{name:'Red Wiggler',composter:'Premium Composter'}]:[{name:'Earthworm',composter:'Compost Bin'}];
 const baits=configs.map(({name,composter}):PigFishingBait=>{
  const perWorm=runCost(composter,season,prices,compost).perWorm;
  const total=rod===null||perWorm===null?null:rod+perWorm;
  return {name,perWorm,withWormProduction:perCycle(total,fish,yieldRange),breakEven:threshold(total,fish,budget)};
 });
 return {food:row.food,fish,rod,yieldRange,casts:yieldRange?range(fish/yieldRange.max,fish/yieldRange.min):null,
  ownWorms:perCycle(rod,fish,yieldRange),rodBreakEven:threshold(rod,fish,budget),fishBreakEven:budget!==null&&budget>0&&fish>0?budget/fish:null,baits};
}
