import assert from 'node:assert/strict';
import { buildReadiness,workReadyAt } from '../src/lib/farm-readiness';
const h=3600000, now=Date.parse('2026-12-26T20:00:00Z'),start=now-h;
assert.equal(workReadyAt(start,2*h,[]),now+h);
assert.equal(workReadyAt(start,2*h,[{from:start,to:now,speed:2}]),now);
assert.equal(workReadyAt(start,3*h,[{from:start,to:now,speed:2},{from:start,to:now,speed:1.5}]),now);
const farm={
 crops:{a:{x:0,y:0,crop:{name:'Wheat',plantedAt:start,baseDurationMs:2*h}},
 b:{x:0,y:1,crop:{name:'Wheat',plantedAt:start,baseDurationMs:2*h}},
 c:{x:0,y:2,removedAt:now,crop:{name:'Wheat',plantedAt:start,baseDurationMs:2*h}}, d:{x:0,y:3}},
 fruitPatches:{a:{x:0,y:1,fruit:{name:'Apple',plantedAt:start-5*h,harvestedAt:start,harvestsLeft:3,baseDurationMs:4*h},fertiliser:{name:'Turbofruit Mix',fertilisedAt:start}}},
 greenhouse:{pots:{a:{plant:{name:'Rice',plantedAt:start,baseDurationMs:8*h}},b:{}}},
 trees:{a:{x:0,y:0,wood:{choppedAt:start,baseDurationMs:2*h}},b:{x:0,y:1,wood:{choppedAt:start,baseDurationMs:2*h}}},
 boostHistory:{'Super Totem':[{from:start,to:now}],'Time Warp Totem':[{from:start,to:now}]},
 henHouse:{animals:{a:{type:'Chicken',asleepAt:start,awakeAt:now+5*h,baseDurationMs:2*h}}},
 barn:{animals:{a:{type:'Cow',state:'sick'}}},
 saltFarm:{nodes:{a:{salt:{storedCharges:2,nextChargeAt:now+h}},b:{salt:{storedCharges:0,nextChargeAt:now+h}}}},
 buildings:{'Compost Bin':[{coordinates:{x:0,y:0},producing:{readyAt:now+h,items:{'Sprout Mix':10}}}], 'Crop Machine':[{coordinates:{x:0,y:0},queue:[{crop:'Wheat',growsUntil:now+h,baseDurationMs:10*h}]}]},
 delivery:{orders:[{from:'NPC',readyAt:now,items:{Wood:1}},{from:'Missing',readyAt:now,items:{Stone:1}}]},inventory:{Wood:2},bumpkin:{sessionId:'PRIVATE'},
};
const a=buildReadiness(farm,now);
const row=(name:string)=>a.timers.find(t=>t.name===name)!;
assert.equal(a.emptyPlots,1);assert.equal(a.emptyPots,1);
assert.equal(a.timers.find(t=>t.group==='crops')?.count,2);
assert.equal(row('Wood').at,0); // overlapping totems are merged, not ×4
assert.equal(row('Wood').count,2);
assert.ok(row('Apple').at!>now); // harvestedAt, not original plantedAt
assert.equal(row('Chicken').at,now+h); // totems don't speed animal sleep
assert.equal(row('Cow').action,'Нужно лечение');
assert.equal(a.timers.filter(t=>t.name==='Salt').length,2);
assert.equal(row('Sprout Mix').at,now+h);
assert.ok(a.timers.some(t=>t.group==='production'&&t.name==='Wheat'&&t.at===null));
assert.ok(!a.timers.some(t=>t.name==='Missing'));
assert.ok(!JSON.stringify(a).includes('PRIVATE'));
console.log('readiness: overlap, removed nodes, resources, fruit phases, sleep, salt, deliveries, uncertain queues OK');
