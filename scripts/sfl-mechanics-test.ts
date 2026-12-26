import assert from 'node:assert/strict';
import {PRODUCE,PRODUCE_BY_NAME,baseGrowMs} from '../src/lib/sfl-produce-data';
import {EMPTY_SETUP, growModel, growPlan, mechanicRank} from '../src/lib/sfl-growing';
import {honeyModel,machineModel,saltModel,storedSalt} from '../src/lib/sfl-production';
import {mechanicSnapshot} from '../src/lib/sfl-mechanic-snapshot';
const p=(name:string)=>PRODUCE_BY_NAME.get(name)!;
const eq=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
assert.equal(PRODUCE.length,37);
assert.equal(baseGrowMs('Sunflower'),60000);
eq(p('Wheat').hours,24);eq(p('Wheat').seedPrice,5);
eq(p('Banana').hours,12);eq(p('Rice').hours,32);eq(p('Grape').hours,12);
const wheat=growModel(p('Wheat'),EMPTY_SETUP);
eq(wheat.normal,1);eq(wheat.expected,1);eq(wheat.hours,24);
const w=growModel(p('Wheat'),{...EMPTY_SETUP,items:['Green Amulet','Sickle']});
eq(w.normal,3);eq(w.expected,3.9);
const k=growModel(p('Wheat'),{...EMPTY_SETUP,items:['Kuebiko','Scarecrow']});
eq(k.normal,1.2);eq(k.seedPrice,0);
const b=growModel(p('Banana'),EMPTY_SETUP);
eq(b.harvestMean,4);const bp=growPlan(p('Banana'),b,4,24,0.1,1,100,1,0);
eq(bp.seedCount,2);eq(bp.coins,140);eq(bp.output,8);eq(bp.margin!,5.8);
assert.equal(growPlan(p('Banana'),b,1,24,0,0,100,1,0).margin,null);
assert.equal(growPlan(p('Rice'),growModel(p('Rice'),EMPTY_SETUP),1,24,0,1,100,null,0).margin,null);
const rice=growModel(p('Rice'),{...EMPTY_SETUP,items:['Rice Shirt'],skills:{'Seeded Bounty':2}});
eq(rice.oil,2);eq(rice.normal,2.75);eq(rice.seedsPerPlant,2);
assert.equal(mechanicRank({...EMPTY_SETUP,skills:{'Crop Extension Module I':3}},'Crop Extension Module I'),1);
const machine=machineModel(EMPTY_SETUP,p('Potato'),100);eq(machine.hours,5/6);eq(machine.totalOil,5/6);eq(machine.output,100);assert.equal(machine.allowed,true);
assert.equal(machineModel(EMPTY_SETUP,p('Wheat'),100).allowed,false);
assert.equal(machineModel(EMPTY_SETUP,p('Carrot'),100).allowed,false);
assert.equal(machineModel({...EMPTY_SETUP,skills:{'Crop Extension Module II':1}},p('Carrot'),100).allowed,true);
eq(machineModel({...EMPTY_SETUP,skills:{'Oil Gadget':3,'Efficiency Extension Module':3}},p('Potato'),100).totalOil,.25);
const salt=saltModel({...EMPTY_SETUP,sculpture:6,items:['Salt Worker Gnome']},4);eq(salt.hours,7*.95*.7);eq(salt.fullYield,360);eq(salt.maxCharges,5);
eq(storedSalt(2,100,100+2*3600000,1,5)!,5);
const honey=honeyModel({...EMPTY_SETUP,items:['Queen Bee','Honeycomb Shield','Ruins Flower']},3,.5);eq(honey.hours,12);eq(honey.daily,6.15);
const snap=mechanicSnapshot({crops:{secretKey:{x:1,y:2,crop:{name:'Wheat',baseDurationMs:86400000}},other:{x:2,y:3,crop:{name:'Wheat'}},removed:{x:0,y:0,removedAt:1}},fruitPatches:{a:{x:1,y:1,fruit:{name:'Banana',harvestsLeft:3}}},greenhouse:{oil:25,pots:{a:{plant:{name:'Rice'}}}},saltFarm:{level:4,nodes:{a:{salt:{storedCharges:2,nextChargeAt:100}}}},beehives:{bee:{x:1,y:1,honey:{produced:43200000},flowers:[{}]}},buildings:{'Crop Machine':[{coordinates:{x:1,y:2},queue:[{crop:'Potato',seeds:100,readyAt:123}]}]}});
assert.equal(snap.plotCount,2);assert.equal(snap.crops[0].meanHours,24);assert.equal(snap.crops[0].recorded,1);
assert.equal(snap.fruits[0].harvestsLeft,3);assert.equal(snap.oil,25);assert.equal(snap.hives[0].produced,.5);assert.equal(snap.machine.queue[0].seedCount,100);
assert.ok(!JSON.stringify(snap).includes('secretKey'));assert.ok(!JSON.stringify(snap).includes('coordinates'));
console.log('SFL mechanics passed: cultivation, machine, salt, honey, sanitized snapshot');

// Upstream 32a0a47af83610f2fe7ff142948ac9ec006d7183:
// plantGreenhouse.ts, harvestGreenHouse.ts, plant.ts, harvest.ts, fruitHarvested.ts.
import {growEffectApplies,EMPTY_SCENARIO,GREENHOUSE_ITEMS,GREENHOUSE_SKILLS} from '../src/lib/sfl-growing';
const wheatSkills=['Young Farmer','Experienced Farmer','Old Farmer','Green Thumb','Strong Roots'];
const expectedSkills:Record<string,string[]>={Grape:['Greenhouse Gamble','Glass Room','Seeded Bounty','Greasy Plants','Slick Saver','Rice and Shine','Vine Velocity','Seedy Business'],Rice:['Greenhouse Gamble','Glass Room','Seeded Bounty','Greasy Plants','Slick Saver','Rice and Shine','Rice Rocket','Seedy Business'],Olive:['Greenhouse Gamble','Glass Room','Seeded Bounty','Greasy Plants','Slick Saver','Rice and Shine','Olive Express','Seedy Business']};
const allSkills=Object.fromEntries(GREENHOUSE_SKILLS.map(n=>[n,1]));
for(const crop of ['Grape','Rice','Olive']){
 const actual=GREENHOUSE_SKILLS.filter(n=>growEffectApplies(p(crop),{...EMPTY_SETUP,skills:allSkills},EMPTY_SCENARIO,n,'skill'));
 assert.deepEqual([...new Set(actual)].sort(),expectedSkills[crop].slice().sort(),crop+' strictly applicable skill filter');
}
const grapeItems=GREENHOUSE_ITEMS.filter(n=>growEffectApplies(p('Grape'),EMPTY_SETUP,EMPTY_SCENARIO,n,'item'));
assert.deepEqual([...new Set(grapeItems)].sort(),['Antique Dress','Grape Granny','Grape Pants','Kuebiko','Pharaoh Gnome','Turbo Sprout','Vinny'].sort());
for(const [crop,expect] of [['Sunflower',['Young Farmer','Green Thumb']],['Carrot',['Experienced Farmer','Green Thumb']],['Wheat',['Old Farmer','Green Thumb','Strong Roots']]] as const){
 const all=Object.fromEntries(wheatSkills.map(n=>[n,3]));
 assert.deepEqual(wheatSkills.filter(n=>growEffectApplies(p(crop),{...EMPTY_SETUP,skills:all},EMPTY_SCENARIO,n,'skill')).sort(),[...expect].sort());
}
assert.equal(growEffectApplies(p('Rice'),EMPTY_SETUP,EMPTY_SCENARIO,'Hoot','item'),true);
assert.equal(growEffectApplies(p('Olive'),EMPTY_SETUP,EMPTY_SCENARIO,'Hoot','item'),false);
assert.equal(growEffectApplies(p('Grape'),EMPTY_SETUP,EMPTY_SCENARIO,'Rice Shirt','item'),false);
assert.equal(growEffectApplies(p('Grape'),{...EMPTY_SETUP,items:['Grape Granny']},EMPTY_SCENARIO,'Grape Granny','item'),true);
assert.equal(growEffectApplies(p('Wheat'),{...EMPTY_SETUP,items:['Kuebiko']},EMPTY_SCENARIO,'Scarecrow','item'),false);
console.log('Strict crop-specific boost matrix passed: greenhouse, crop categories, selected irrelevant skills, nonstacking');
