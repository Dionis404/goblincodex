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

// New producer and event contracts: physical object count != output quantity.
const modern=buildReadiness({
 crops:{a:{x:1,y:1,crop:{name:'Wheat',plantedAt:start,baseDurationMs:h,amount:2}},b:{x:2,y:2,crop:{name:'Wheat',plantedAt:start,baseDurationMs:h,amount:3}}},
 saltFarm:{nodes:{a:{salt:{storedCharges:0,nextChargeAt:now+h}},b:{salt:{storedCharges:0,nextChargeAt:now-7*h}}}},
 buildings:{
   'Cave':[{coordinates:{x:0,y:0}}],
   'Compost Bin':[{coordinates:{x:0,y:0},producing:{readyAt:now+h,items:{'Sprout Mix':10}}},{coordinates:{x:1,y:0}}],
   'Crafting Box':[{coordinates:{x:0,y:0}}],
   'Fire Pit':[{coordinates:{x:0,y:0},crafting:[{name:'Mashed Potato',startedAt:start,baseDurationMs:2*h,readyAt:now+5*h,skills:{'Double Nom':2}},{name:'Pumpkin Soup',baseDurationMs:h,readyAt:now+8*h}]}],
   'Crop Machine':[{coordinates:{x:0,y:0},oilSettledAt:start,unallocatedOilTime:3*h,queue:[{crop:'Wheat',seeds:10,baseDurationMs:2*h},{crop:'Potato',seeds:10,baseDurationMs:2*h}]}],
 },
 cave:{machines:{one:{batch:{recipe:'Mushroom',readyAt:now+h,dug:{a:{},b:{}}}},two:{}},construction:{tier:3,readyAt:now+2*h}},
 crabTraps:{trapSpots:{one:{waterTrap:{type:'Crab Pot',readyAt:now+h,caught:{Crab:2}}},two:{}}},
 henHouse:{animals:{a:{type:'Chicken',state:'ready',experience:360,claimedExperience:120,asleepAt:start,awakeAt:now,lovedAt:start}}},
 pets:{nfts:{a:{id:12345,coordinates:{x:0,y:0},pettedAt:start}}},
 bumpkin:{skills:{'Tree Blitz':2},previousPowerUseAt:{'Tree Blitz':start}},
 buds:{a:{type:'Plaza',id:9876}},
 floatingIsland:{schedule:[{startAt:start,endAt:now+5*h}],prizeClaims:[]},telegram:{quest:{name:'private-slug',startAt:now+h}}
},now,{items:['Ascension Staff',"Luna's Crescent",'Crab House'],skills:{},badges:[],buds:[],faction:'',season:'winter',sculpture:0,vip:false});
const mt=(name:string,facility?:string)=>modern.timers.find(t=>t.name===name&&(!facility||t.facility===facility))!;
assert.equal(modern.timers.find(t=>t.group==='crops')?.quantity,5);
assert.equal(modern.timers.find(t=>t.group==='crops')?.count,2);
assert.equal(modern.timers.find(t=>t.name==='Salt'&&t.at===now+h)?.quantity,10);
assert.equal(modern.timers.find(t=>t.name==='Salt'&&t.at===0)?.quantity,20);
assert.equal(mt('Myco Bin','Cave').quantity,23);
assert.equal(mt('Crab','Crab Traps').quantity,4);
assert.equal(mt('Mashed Potato','Fire Pit').at,now+h);
assert.equal(mt('Mashed Potato','Fire Pit').quantity,3);
assert.equal(mt('Pumpkin Soup','Fire Pit').at,now+2*h);
assert.equal(mt('Wheat','Crop Machine').at,now+h);
assert.equal(mt('Potato','Crop Machine').at,null);
assert.equal(mt('Egg','henHouse').quantity,1); // next banked claim is level 3, not xp level 4
assert.equal(mt('Feather','henHouse').quantity,1);
assert.equal(mt('Tree Blitz','Power Skills').at,Math.ceil((start+18*h*.5*.9)/1000)*1000);
assert.ok(modern.idle?.some(x=>x.name==='Myco Bin'&&x.count===1));
assert.ok(modern.idle?.some(x=>x.name==='Crab Pot'&&x.count===1));
assert.ok(modern.idle?.some(x=>x.name==='Compost Bin'&&x.count===1));
assert.ok(!JSON.stringify(modern).includes('private-slug'));
assert.ok(!JSON.stringify(modern).includes('12345')); // no pet ID exposure
console.log('readiness extended: quantities, banked claim, salt accrual, cooking and fuel chain, cave/traps, idle, events, public privacy OK');

// Regression: six Ancient Trees + two Basic Trees, actual chop counters from
// the pilot farm. The old expectation was 55. The second basic chop instantly
// regenerates; the next action adds 2.2 wood. No ninth physical node is created.
const woodSetup={items:['Squirrel'],skills:{'Tough Tree':3,"Lumberjack's Extra":1,'Tree Turnaround':1,'Tree Charge':1},badges:[],buds:[],faction:'goblins',season:'summer',sculpture:0,vip:false};
const woodFarm={inventory:{Axe:'58'},farmActivity:{'Basic Tree Chopped':29744,'Ancient Tree Chopped':12887},
 trees:Object.fromEntries(Array.from({length:8},(_,i)=>[String(i),{x:i,y:0,...(i<6?{tier:2,multiplier:4,name:'Ancient Tree'}:{}),wood:{choppedAt:now-2*h,baseDurationMs:h}}]))};
const woodTimer=(farm:Record<string,unknown>,id?:number)=>buildReadiness(farm,now,woodSetup,id).timers.find(t=>t.name==='Wood')!;
assert.equal(woodTimer(woodFarm).quantity,55);
const wave=woodTimer(woodFarm,62559);
assert.equal(wave.count,8);
assert.ok(Math.abs(wave.quantity!-60.4)<1e-8);
assert.equal(wave.quantityType,'expected'); // conditional, not already received
assert.equal(woodTimer({...woodFarm,inventory:{Axe:26}},62559).quantity,55); // not enough for full repeat wave
assert.equal(woodTimer({...woodFarm,farmActivity:undefined},62559).quantity,55);
assert.ok(Math.abs(woodTimer({...woodFarm,boostHistory:{'Legendary Shrine':[{from:now-1,to:now+h}]}},62559).quantity!-87.4)<1e-8);
assert.equal(woodFarm.farmActivity['Basic Tree Chopped'],29744); // pure projection
console.log('wood yield: 55 expected vs 60.4 forecast incl. repeat; axe budget, missing counters, shrine and stable node count OK');
