import {castCost,expectedFishPerCast,expectedRandomFishPerCast,type FishingBoosts,type FishTier} from './fishYield';
import {COMPOSTER_NAMES,runCost,wormStats,type ComposterBoosts} from './composter';
import type {SeasonName} from './baitCosts';
export const FISH_TIERS=['basic','advanced','expert'] as const;
export function fishingEconomics(tier:FishTier,season:SeasonName,prices:Record<string,number|null>,coinRate:number|null|undefined,fishing:FishingBoosts,compost:ComposterBoosts){
 const composter=COMPOSTER_NAMES[FISH_TIERS.indexOf(tier)],rod=castCost(prices,coinRate,fishing),bait=runCost(composter,season,prices,compost).perWorm,worms=wormStats(composter,compost),yield_=expectedFishPerCast(tier,season,fishing),random=expectedRandomFishPerCast(fishing);
 const total=rod===null||bait===null?null:rod+bait;
 return {rod,bait,total,composter,worm:worms.worm,wormsPerRun:worms.avg,yield:yield_,random,unit:total===null||yield_<=0?null:total/yield_};
}
