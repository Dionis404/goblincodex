import assert from 'node:assert/strict';
import { ykData,type YkSpecies } from '../src/lib/yakkamon';
import { ykFarmerWorkSpeedBonus,projectYkStats,type YkStatProgression } from '../src/lib/yakkamon-stats';
import { farmEstimate,rankFarmer,type IdealSkill,type IdealTask } from '../src/lib/yakkamon-ideal';
const mons=ykData<YkSpecies[]>('species.json');const pudge=mons.find(m=>m.id==='waddla')!;
const skills=Object.fromEntries(ykData<IdealSkill[]>('skills.json').map(s=>[s.id,s]));
const progression=ykData<YkStatProgression>('world/progression.json');
assert.equal(ykFarmerWorkSpeedBonus('common','S',10),18);assert.equal(ykFarmerWorkSpeedBonus('exotic','S',10),32.4);assert.equal(ykFarmerWorkSpeedBonus('legendary','S',10),58.5);
const task:IdealTask={id:'tree',name:'Дуб',resource:'wood',job:'gather',cycleMs:2000,yield:1,stamina:25,refillMs:360000};
const base=farmEstimate(pudge,'S',1,[],skills,task,'day',0);const speed=farmEstimate(pudge,'S',1,['photosynthesis'],skills,task,'day',0);const shred=farmEstimate(pudge,'S',1,['shredder'],skills,task,'day',0);
assert(Math.abs(base.perHour-9.94475)<.001);assert(speed.perHour>base.perHour&&speed.perHour<10);assert(shred.perHour>19.7);
assert.deepEqual(projectYkStats(pudge,progression,progression.archetypes.balanced,30,'S',100),{hp:368,atk:128,def:77,spd:43});
const focus=projectYkStats(pudge,progression,progression.archetypes.balanced,30,'S',100,undefined,undefined,'atk');assert(focus.atk>128&&focus.hp<368);
const ranked=rankFarmer([[['photosynthesis',1]],[['shredder',1]]],pudge,'S',10,skills,task,'day',0);assert.equal(ranked[0].ids[0],'shredder');
console.log('Yakkamon ideal fixtures: OK');
import { recipeCost,storageCapacity,type Recipe } from '../src/lib/yakkamon-production';
const {recipes}=ykData<{recipes:Record<string,Recipe>}>('world/crafting.json');
assert.equal(storageCapacity(0),50);assert.equal(storageCapacity(6),16000);
assert.deepEqual(recipeCost(recipes,[{id:'ore',quantity:2}],true),{inputs:{stone:4},coins:60,batches:2});
assert.deepEqual(recipeCost(recipes,[{id:'storage-upgrade-2',quantity:1}],true),{inputs:{stone:6,wood:24},coins:570,batches:12});
assert.deepEqual(recipeCost(recipes,[{id:'embercrop-feed',quantity:3}],true),{inputs:{embercrop:6},coins:0,batches:3});
const contracts=ykData<{contracts:Record<string,{asks:{food?:string;amount:number}[]}>}>('world/contracts.json').contracts;
for(const [id,amount] of Object.entries({'farm-lunch':4,'picnic-order':6,'kiln-canteen':8,'mineral-lunch':2,'trough-fill':8,'trainers-tonic':6,'stable-rations':16,'winter-troughs':24,'mineral-troughs':8,'quarry-rations':20})){
 assert.equal(contracts[id].asks.find(a=>a.food==='plant-feed'||a.food==='mineral-feed')?.amount,amount);
}
console.log('Production and contract fixtures: OK');
import {duelAutoattackForSpecies,type DuelAutoattackData} from '../src/lib/yakkamon-duel';
const autos=ykData<DuelAutoattackData>('world/duel-guide.json');
assert.equal(duelAutoattackForSpecies({id:'an-ice-type',type:'ice'},autos)?.type,'normal');
assert.equal(duelAutoattackForSpecies({id:'a-bug-type',type:'bug'},autos)?.type,'normal');
assert.equal(duelAutoattackForSpecies({id:'bruin',type:'normal'},autos)?.name,'Furry Swipes');
assert.equal(duelAutoattackForSpecies({id:'placeholder50',type:'psychic'},autos)?.name,"Queen's Slap");

import {nextFeedOdds} from '../src/lib/yakkamon-catch';
const pudgeOdds={stars:1,appetite:18,baseCrit:.1,alwaysCalm:true,randomFlee:false,fleeShare:.3};
assert.equal(nextFeedOdds(pudgeOdds,0,'calm',0,false,false,false).catchChance,.1);
assert.equal(nextFeedOdds(pudgeOdds,12,'calm',0,false,false,false).catchChance,1);
assert.equal(nextFeedOdds(pudgeOdds,12,'calm',0,false,false,true).catchChance,0);
console.log('Catch odds fixtures: OK');
import {farmerProfiles,farmerSlotOptions,completeFarmerProfile,type Roll} from '../src/lib/yakkamon-ideal';
import {decodeFarmRolls,type EncodedFarmRollIndex} from '../src/lib/yakkamon-farm-optimal';
const farmIndex=decodeFarmRolls(ykData<EncodedFarmRollIndex>('world/farm-rolls.json'));
for(const mon of mons.filter(m=>farmIndex.bySpecies[m.id])){
 for(const level of [1,4,8,10]){
  const rolls=farmIndex.bySpecies[mon.id]['S:0'];
  const profiles=farmerProfiles(rolls,level,mon.ability);
  const best=rankFarmer(rolls,mon,'S',level,skills,task,'day',0)[0];
  const example=profiles.find(p=>p.ids.length===best.ids.length&&best.ids.every(id=>p.ids.includes(id)))!;
  assert.ok(example,mon.id+' example');
  const choices=example.slots.map(([id])=>id);
  for(let i=0;i<choices.length;i++)assert.ok(farmerSlotOptions(profiles,choices,i).includes(choices[i]));
  assert.equal(completeFarmerProfile(profiles,choices)?.ids.join(),example.ids.join());
  assert.equal(farmEstimate(mon,'S',level,example.ids,skills,task,'day',0).perHour,best.perHour);
  assert.equal(completeFarmerProfile(profiles,choices.map(()=>'')),undefined);
  assert.equal(best.cycleMs,best.harvestMs+best.refillMs);
  assert.ok(Math.abs(best.perHour-3600000/best.cycleMs*best.yieldPerCycle)<0.0001);
 }
}
const incompatible:Roll[]=[[['a',1],['b',4],['c',8]],[['a',1],['d',4],['e',8]]];
const profiles=farmerProfiles(incompatible,10);
assert.deepEqual(farmerSlotOptions(profiles,['a','d'],2),['e']);
assert.equal(completeFarmerProfile(profiles,['a','d','c']),undefined);
console.log('Farmer comparison: full level-appropriate profiles, reference copy and cycle metrics verified for all 39 species.');
import {farmEstimateForPace,farmerProfilesForPace} from '../src/lib/yakkamon-ideal';
for(const pace of ['lazy','steady','speedy'] as const){
 const {slow,fast}=farmEstimateForPace(pudge,pace,10,['photosynthesis'],skills,task,'day',0);
 assert.ok(slow.perHour<=fast.perHour);
 assert.ok(slow.cycleMs>=fast.cycleMs);
}
const speedyRange=farmEstimateForPace(pudge,'speedy',10,[],skills,task,'day',0);
assert.deepEqual(speedyRange.slow,farmEstimate(pudge,'A',10,[],skills,task,'day',0));
assert.deepEqual(speedyRange.fast,farmEstimate(pudge,'S',10,[],skills,task,'day',0));
const shared=farmerProfilesForPace({B:incompatible,S:[incompatible[0]]},'speedy',10);
assert.equal(shared.length,2);
assert.ok(completeFarmerProfile(shared,['a','b','c']));
assert.ok(completeFarmerProfile(shared,['a','d','e']));
assert.equal(completeFarmerProfile(shared,['a','b','e']),undefined);
console.log('Farmer pace ranges: hidden endpoints and compatible skills verified.');
