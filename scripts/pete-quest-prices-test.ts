import assert from 'node:assert/strict';
import {peteRewardPrices,PETE_REWARDS} from '../src/lib/pete-quest-prices';
import type {OptimizerMarket} from '../src/lib/farm-optimizer-market';
const now=Date.now(),stamp=new Date(now).toISOString();
const market:OptimizerMarket={
 Iron:{floor:999,sale:null,offer:null,capturedAt:stamp,tradeable:true,averageFloor:.1,averageFloorDays:6,averageFloorCapturedAt:stamp},
 Wood:{floor:999,sale:null,offer:null,capturedAt:stamp,tradeable:true,averageFloor:.02,averageFloorDays:2,averageFloorCapturedAt:stamp},
 Celestine:{floor:999,sale:null,offer:null,capturedAt:stamp,tradeable:true,averageFloor:1.5,averageFloorDays:5,averageFloorCapturedAt:stamp},
 'Love Charm':{floor:999,sale:null,offer:null,capturedAt:stamp,tradeable:false,averageFloor:.1,averageFloorDays:7,averageFloorCapturedAt:stamp},
};
const p=peteRewardPrices(market,{usdPerFlower:.08,capturedAt:stamp},now);
assert.equal(Object.keys(p).length,PETE_REWARDS.length);
assert.equal(p.Iron,.1);assert.equal(p.Wood,null);assert.equal(p['Celestine Seed'],6);
assert.equal(p['Love Charm'],null);assert.equal(p['Wild Mushroom'],null);
assert(p.Gem!==null&&p.Gem>0);assert.equal(peteRewardPrices(market,null,now).Gem,null);
console.log('Pumpkin Pete reward valuation safeguards passed');
