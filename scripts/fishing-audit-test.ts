import assert from 'node:assert/strict';
import {fishingDailyLimit,NO_FISHING_LIMIT_BOOSTS,FISH_LIMIT_ITEMS,FISH_LIMIT_SKILLS,expectedFishPerCast,expectedRandomFishPerCast,NO_FISHING_BOOSTS,fishUnitCost} from '../src/lib/fishYield';
const now=Date.parse('2026-12-27T18:00:00Z');
assert.equal(fishingDailyLimit(NO_FISHING_LIMIT_BOOSTS,now).attempts,20);
const b={items:[...Object.keys(FISH_LIMIT_ITEMS),'Harpoon','Otty the Otter'],skills:Object.fromEntries(FISH_LIMIT_SKILLS.map(n=>[n,3])),vip:true};
const x=fishingDailyLimit(b,now);
assert.equal(x.attempts,20+10+5*5+10+25+50);assert.equal(x.expectedCasts,x.attempts/.8);assert.equal(x.harpoon,true);
assert.equal(fishingDailyLimit(b,Date.parse('2026-03-01')).attempts,x.attempts+5);
assert.equal(fishingDailyLimit(b,Date.parse('2026-05-04')).attempts,x.attempts);
assert.equal(fishingDailyLimit({items:[],skills:{'More With Less':2},vip:false},now).attempts,45); // actual rank table 25, comment says 30
const otty={...NO_FISHING_BOOSTS,otty:true};
for(const tier of ['basic','advanced','expert'] as const){
 assert.equal(expectedFishPerCast(tier,'spring',otty),expectedFishPerCast(tier,'spring',NO_FISHING_BOOSTS));
 assert.equal(fishUnitCost(tier,'spring',{Wood:.01,Stone:.02},1000,otty),fishUnitCost(tier,'spring',{Wood:.01,Stone:.02},1000,NO_FISHING_BOOSTS));
}
assert.equal(expectedRandomFishPerCast(otty),1/15);assert.equal(expectedRandomFishPerCast(NO_FISHING_BOOSTS),0);
console.log('fishing limits and Otty random-output separation passed');
