import assert from 'node:assert/strict';
import {POWER_SKILLS,powerCooldownHours,powerNextUseAt,powerSteadyState,saltMaxCharges,saltSurgeMissingCharges,HOUR_MS,type PowerSkillName} from '../src/lib/sfl-power-skills';

const expected:Record<PowerSkillName,number[]> = {
  'Instant Growth':[72,60,48], 'Tree Blitz':[24,18,12],
  'Greenhouse Guru':[96,84,72], 'Petal Blessed':[96,84,72],
  'Grease Lightning':[96,84,72], 'Instant Gratification':[96,84,72],
  'Barnyard Rouse':[120,96,84], 'Salt Surge':[72,60,48],
};
const eq=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} !== ${b}`);
for(const name of Object.keys(POWER_SKILLS) as PowerSkillName[]){
  for(let rank=1;rank<=3;rank++){
    const h=expected[name][rank-1];
    eq(powerCooldownHours(name,rank,[])!,h);
    eq(powerCooldownHours(name,rank,["Luna's Crescent"])!,h*.5);
    eq(powerCooldownHours(name,rank,['Ascension Staff'])!,h*.9);
    eq(powerCooldownHours(name,rank,["Luna's Crescent","Luna's Crescent",'Ascension Staff','Ascension Staff'])!,h*.45);
  }
}
assert.equal(powerCooldownHours('Tree Blitz',0,[]),null);
assert.equal(powerCooldownHours('Tree Blitz',4,[]),null);
assert.equal(powerNextUseAt('Tree Blitz',3,[],null),null);
eq(powerNextUseAt('Tree Blitz',3,["Luna's Crescent"],1000)!,1000+6*HOUR_MS);
assert.deepEqual([0,2,3,5,6].map(saltMaxCharges),[3,3,4,4,5]);
assert.equal(saltSurgeMissingCharges([3,5,0,2],6),10);
assert.equal(saltSurgeMissingCharges([null,1],6),null);
assert.equal(saltSurgeMissingCharges([4],0),null);

// 24h cooldown, regular 4h cycle: complete six natural and one forced collection.
const exact=powerSteadyState({cooldownHours:24,cycleHours:4,count:10,yieldPerAction:2,netPerAction:.1})!;
eq(exact.baselineYield,120);eq(exact.poweredYield,140);eq(exact.extraYield,20);eq(exact.extraNet!,1);
// 25h cooldown, 10h cycle: discarded fractional work means extra < one collection/cooldown.
const nonAligned=powerSteadyState({cooldownHours:25,cycleHours:10,count:1,yieldPerAction:1})!;
eq(nonAligned.baselineActions,2.4);eq(nonAligned.poweredActions,2.88);eq(nonAligned.extraActions,.48);
assert.equal(nonAligned.extraNet,null);
// Salt restarts its timer and fills the capacity, not just one charge.
const salt=powerSteadyState({cooldownHours:48,cycleHours:7,count:6,yieldPerAction:10,actionsPerActivation:5})!;
eq(salt.poweredActions,33);eq(salt.baselineActions,144/7);
assert.equal(powerSteadyState({cooldownHours:24,cycleHours:0,count:1,yieldPerAction:1}),null);
assert.equal(powerSteadyState({cooldownHours:24,cycleHours:4,count:0,yieldPerAction:1})!.extraYield,0);
assert.equal(powerSteadyState({cooldownHours:24,cycleHours:4,count:1,yieldPerAction:1,netPerAction:-2})!.extraNet,-2);
console.log('Verified 8 power skills, all ranks and wearable stacks, unknown timestamps, salt capacity and non-aligned cycle economics.');
