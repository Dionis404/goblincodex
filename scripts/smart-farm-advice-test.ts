import assert from 'node:assert/strict';
import {buildSmartAdvice} from '../src/lib/smart-farm-advice';
import {buildRoutineAlerts} from '../src/lib/routine-notifications';
const now=Date.parse('2026-12-30T12:00Z'),day=86400000,H=3600000,week=Date.parse('2026-12-28T00:00Z'),end=week+7*day;
const base={
 inventory:{Wood:10,Doll:1},wardrobe:{},bumpkin:{experience:1000,skills:{},previousPowerUseAt:{}},
 bounties:{requests:[{id:'p1',name:'Pig Doll'},{id:'p2',name:'Pig Doll'},{id:'gold',name:'Gold'}],completed:[{id:'gold',soldAt:week+H}]},
 buildings:{'Crafting Box':[{coordinates:{x:1,y:1},readyAt:week}]},
 craftingBox:{queue:[{id:'queued',name:'Pig Doll',type:'collectible',readyAt:now+H}],recipes:{'Pig Doll':{time:8*H,name:'Pig Doll',type:'collectible',ingredients:[{collectible:'Doll'},{collectible:'Wood'},null,null,null,null,null,null,null]}}},
};
const rows=buildSmartAdvice(base,now);
const board=rows.find(r=>r.label==='Доска Поппи')!;
assert(board.detail.includes('Pig Doll ×1 уже в крафте')&&board.detail.includes('Изготовь Pig Doll ×1'),board.detail);
assert.equal(board.validUntil,end);
assert(!board.detail.includes('Gold'));
const complete=structuredClone(base);
complete.bounties.completed.push({id:'p1',soldAt:now},{id:'p2',soldAt:now});
assert(buildSmartAdvice(complete,now).some(r=>r.action==='Забрать бонус'&&r.detail.includes('100')));
assert(!buildSmartAdvice({...complete,bounties:{...complete.bounties,bonusClaimedAt:now}},now).some(r=>r.action==='Забрать бонус'));
assert(!buildSmartAdvice({...base,bounties:{...base.bounties,completed:[{id:'gold',soldAt:week-1}]}},now).some(r=>r.label==='Доска Поппи'));
const missingRecipe=structuredClone(base);missingRecipe.craftingBox.recipes={} as typeof missingRecipe.craftingBox.recipes;
assert(buildSmartAdvice(missingRecipe,now).some(r=>r.detail.includes('проверь рецепт')));
const stock=structuredClone(base);(stock.inventory as Record<string,number>)['Pig Doll']=2;
assert(buildSmartAdvice(stock,now).some(r=>r.action==='Сдать задания'));

const cow={inventory:{},barn:{animals:{a:{type:'Cow',experience:180,claimedExperience:180,awakeAt:0,state:'idle'}}},bounties:{requests:[{id:'cow1',name:'Cow',level:2,items:{'Duende Cap':6}}],completed:[]}};
assert(buildSmartAdvice(cow,now).some(r=>r.label==='Корова'&&r.detail.includes('ур. 2')&&r.detail.includes('180 XP')));
const banked=structuredClone(cow);banked.barn.animals.a.experience=360;banked.barn.animals.a.state='ready';
assert(buildSmartAdvice(banked,now).some(r=>r.detail.includes('опыт уже набран')&&r.detail.includes('Забери продукцию')));
const ready=structuredClone(banked);ready.barn.animals.a.claimedExperience=360;ready.barn.animals.a.state='idle';
assert(buildSmartAdvice(ready,now).some(r=>r.action==='Можно сдать'));

const deadline=end-H;
const crop={inventory:{'Rapid Root':5},bumpkin:{skills:{'Instant Growth':1},previousPowerUseAt:{}},
 farmActivity:{'Wheat Harvested':0},choreBoard:{chores:{cornwell:{name:'Harvest Wheat 400 times',startedAt:week+H,initialProgress:0}}},
 crops:{one:{x:1,y:1,crop:{name:'Wheat',plantedAt:deadline-day,baseDurationMs:day}},two:{x:2,y:1}},
};
const warning=buildSmartAdvice(crop,deadline).find(r=>r.action==='Риск не успеть')!;
assert(warning&&warning.detail.includes('400')&&warning.detail.includes('Instant Growth')&&warning.detail.includes('Rapid Root'),warning?.detail);
assert.equal(warning.validUntil,end);
assert(buildSmartAdvice(crop,now).some(r=>r.action==='Риск не успеть')); // long tasks warn early
const enough={...crop,crops:Object.fromEntries(Array.from({length:400},(_,i)=>[String(i),{x:i,y:0}]))};
assert(!buildSmartAdvice(enough,now).some(r=>r.action==='Риск не успеть'));
const done={...crop,farmActivity:{'Wheat Harvested':400}};
assert(!buildSmartAdvice(done,deadline).some(r=>r.action==='Риск не успеть'));
const routine=buildRoutineAlerts(base,now);
assert(routine.some(r=>r.category==='smart'&&r.label==='Доска Поппи'));
console.log('Smart advice: Poppy deficits across duplicate requests, queued crafts, weekly bonus, animal XP/claims, crop deadline and available accelerators verified');

const mining={inventory:{'Ore Hourglass':1},bumpkin:{skills:{},previousPowerUseAt:{}},farmActivity:{'Stone Mined':0},choreBoard:{chores:{bert:{name:'Mine Stones 100 times',startedAt:week+H,initialProgress:0}}},stones:{a:{x:1,y:1,multiplier:3,stone:{minedAt:deadline-4*H,baseDurationMs:4*H}}}};
const miningRisk=buildSmartAdvice(mining,deadline).find(r=>r.action==='Риск не успеть');
assert(miningRisk&&miningRisk.detail.includes('3.')&&miningRisk.detail.includes('Ore Hourglass'),miningRisk?.detail);
const cooking={inventory:{'Gourmet Hourglass':1},bumpkin:{skills:{'Instant Gratification':1},previousPowerUseAt:{}},farmActivity:{'Wheat Cake Cooked':0},choreBoard:{chores:{gordo:{name:'Cook Wheat Cakes 10 times',startedAt:week+H,initialProgress:0}}},buildings:{Bakery:[{coordinates:{x:1,y:1},readyAt:week,crafting:[]}]}};
const cookingRisk=buildSmartAdvice(cooking,deadline).find(r=>r.action==='Риск не успеть');
assert(cookingRisk&&cookingRisk.detail.includes('Instant Gratification')&&cookingRisk.detail.includes('Gourmet Hourglass'),cookingRisk?.detail);

const sleepers={inventory:{},barn:{animals:{a:{type:'Cow',experience:7200,claimedExperience:7200,awakeAt:now+2*H,state:'idle'}}},bounties:{requests:[{id:'low',name:'Cow',level:2,items:{'Duende Cap':6}},{id:'high',name:'Cow',level:13,items:{'Duende Cap':8}}],completed:[]}};
const wait=buildSmartAdvice(sleepers,now).find(r=>r.label==='Корова');
assert(wait?.action==='Дождаться пробуждения'&&wait.detail.includes('баунти ур. 13')&&!wait.detail.includes('нужен ур. 2'),wait?.detail);

// A ticket-paying cow must be unsold; coin-only cows, other animals, old
// chapter tickets and unknown rewards do not generate this advice.
const mixed={...sleepers,barn:{animals:{...sleepers.barn.animals,sheep:{type:'Sheep',experience:7200,claimedExperience:7200,awakeAt:now+H,state:'idle'}}},bounties:{requests:[
 {id:'coin',name:'Cow',level:15,coins:1000},
 {id:'sold',name:'Cow',level:13,items:{'Duende Cap':8}},
 {id:'sheep',name:'Sheep',level:10,items:{'Duende Cap':8}},
 {id:'past',name:'Cow',level:12,items:{'Swamp Lily':8}},
 {id:'unknown',name:'Cow',level:10},
 {id:'zero',name:'Cow',level:11,items:{'Duende Cap':0}},
 {id:'ticket',name:'Cow',level:7,items:{'Duende Cap':'7'}},
],completed:[{id:'sold',soldAt:week+H}]}};
const animalAdvice=buildSmartAdvice(mixed,now).filter(r=>r.topic==='animals');
assert.equal(animalAdvice.length,1);
assert(animalAdvice[0].label==='Корова'&&animalAdvice[0].detail.includes('баунти ур. 7'),animalAdvice[0].detail);
assert(!buildSmartAdvice({...mixed,bounties:{...mixed.bounties,completed:[...mixed.bounties.completed,{id:'ticket',soldAt:now}]}},now).some(r=>r.topic==='animals'));
assert(buildRoutineAlerts(mixed,now).filter(r=>r.category==='smart'&&r.topic==='animals').length===1);
console.log('Smart animal bounties: only open current-chapter ticket cows; other rewards and animals excluded');
