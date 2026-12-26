import assert from 'node:assert/strict';
import {CLAY_STEP_MS,clayTimer,clayCompletionTime,workSpeed,workInterval,refillInterval,cropTime,cropCombinedSpeed,IRRIGATE_UNITS} from '../src/lib/yakkamon-work';
import {ykFarmerWorkSpeedBonus} from '../src/lib/yakkamon-stats';
const HOUR=3600000;
for(const n of [1,2,3,4]){
  const intervals=Array(n).fill(CLAY_STEP_MS);
  assert.equal(clayTimer(intervals),4*HOUR/n);
  assert.equal(clayCompletionTime(intervals),4*HOUR/n);
  assert.equal(clayTimer(intervals,50),2*HOUR/n);
  assert.equal(clayCompletionTime(intervals,100),0);
}
assert.equal(clayTimer([20000,10000]),4800000);
assert.equal(clayCompletionTime([20000,10000]),4800000);
assert.equal(clayTimer([workInterval(20000,workSpeed(0,0,0,1,true))]),16*HOUR);
assert.equal(clayTimer(Array(4).fill(workInterval(20000,workSpeed(0,100)))),1800000);
assert.equal(ykFarmerWorkSpeedBonus('common','S',10),18);
assert.equal(workInterval(20000,workSpeed(18,20,1)),13452);
assert.equal(refillInterval(360000,2),180000);
assert.equal(refillInterval(48000,1,20000),20000);
assert.equal(refillInterval(48000,2,30000),24000);
assert.equal(cropTime(19800,1),22000); // round 4.5 steps to 5
assert.equal(cropTime(13200,1),13200);
assert.equal(cropTime(135000,1),136400);
assert(Math.abs(cropCombinedSpeed(1.4,1.3)-1.7)<1e-10);
assert.equal(cropCombinedSpeed(.25,.25),.25);
assert.equal(IRRIGATE_UNITS,36);
assert(cropTime(135000,1,1)<cropTime(135000,1));
console.log('Resource/crop/clay timing fixtures: OK');
