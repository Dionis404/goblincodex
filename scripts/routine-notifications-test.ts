import assert from 'node:assert/strict';
import {buildRoutineAlerts,ROUTINE_CATEGORIES} from '../src/lib/routine-notifications';
const now=Date.parse('2026-12-28T14:00:00Z'),day=Math.floor(now/86400000)*86400000,h=3600000;
const fixture={
 island:{type:'volcano'},weather:{forecast:[{name:'sunshower',startAt:day,endAt:day+86400000}]},bumpkin:{experience:1000,skills:{},equipped:{}},inventory:{'Mashed Potato':2,'Boiled Eggs':1,'Wild Mushroom':5,'Mud':3,Mark:10,'Obsidian':1},
 dailyRewards:{chest:{collectedAt:day-1},streaks:4},shipments:{restockedAt:day-1},stock:{'Sunflower Seed':0},
 collectibles:{Barkley:[{coordinates:{x:1,y:1},readyAt:0}],Meowchi:[{coordinates:{x:2,y:1},readyAt:0}]},
 pets:{common:{Barkley:{name:'Barkley',experience:500,energy:250,pettedAt:now-h,requests:{food:['Mashed Potato','Boiled Eggs'],foodFed:['Boiled Eggs'],fedAt:day-1}},
 Meowchi:{name:'Meowchi',experience:500,energy:250,pettedAt:now-3*h,requests:{food:['Mashed Potato'],foodFed:[],fedAt:day-1}}},
 nfts:{}},
 buildings:{Cave:[{coordinates:{x:3,y:3},readyAt:0}]},
 cave:{tier:1,machines:{},merchant:{purchases:{"2":{}}},merchantVisit:{index:2,opensAt:now-h,closesAt:now+h,nextOpensAt:now+2*h,offers:[{slot:1,cost:{item:'Wild Mushroom',amount:3},reward:{item:'Mud',amount:4},limit:1},{slot:2,cost:{item:'Wild Mushroom',amount:1},reward:{item:'Mud',amount:8},limit:1}]}},
 farmActivity:{'Sunflower Harvested':700},choreBoard:{chores:{betty:{startedAt:now-h,name:'Harvest Sunflowers 150 times',initialProgress:500,reward:{}},peggy:{startedAt:now-h,name:'Harvest Sunflowers 150 times',initialProgress:690,reward:{}}}},
 faction:{name:'bumpkins'},kingdomChores:{chores:[{startedAt:now-h,activity:'Sunflower Harvested',startCount:690,requirement:3,description:'Harvest for faction',marks:2}],resetsAt:now+h},
 bounties:{requests:[{id:'secret-bounty',name:'Obsidian',sfl:20},{id:'missing',name:'Mark',quantity:50},{id:'animal',name:'Chicken',level:2}],completed:[]},
 fishing:{dailyAttempts:{'2026-12-28':3}},
 desert:{digging:{grid:[],patterns:[],extraDigs:0}}
};
const rows=buildRoutineAlerts(fixture,now);
assert.deepEqual(new Set(rows.map(r=>r.category)),new Set(ROUTINE_CATEGORIES));
assert.equal(rows.filter(r=>r.category==='pet_food').length,1);assert.equal(rows.find(r=>r.category==='pet_food')?.detail,'Mashed Potato');
assert.equal(rows.find(r=>r.category==='pet_fetch')?.label,'Barkley');
assert.equal(rows.find(r=>r.category==='merchant')?.count,1);
assert.equal(rows.filter(r=>r.category==='chores').length,2);
assert.equal(rows.find(r=>r.category==='bounties')?.count,1);
assert.equal(rows.find(r=>r.category==='fishing')?.count,17);
assert.equal(rows.find(r=>r.category==='digging')?.count,25);
assert.equal(rows.find(r=>r.category==='daily')?.validUntil,day+86400000);
assert(!JSON.stringify(rows).includes('secret-bounty'));
assert.equal(buildRoutineAlerts({},now).length,0);
const done=structuredClone(fixture);done.dailyRewards.chest.collectedAt=now;done.shipments.restockedAt=now;done.cave.merchantVisit.closesAt=now;
done.fishing.dailyAttempts['2026-12-28']=20;
done.pets.common.Barkley.requests.foodFed.push('Mashed Potato');done.pets.common.Barkley.energy=1;done.farmActivity['Sunflower Harvested']=500;
const after=buildRoutineAlerts(done,now);for(const category of ['daily','restock','merchant','pet_food','pet_fetch','fishing','chores'])assert(!after.some(r=>r.category===category),category);
const old=structuredClone(fixture);old.dailyRewards.chest.collectedAt=day;old.bumpkin.experience=1;
assert(!buildRoutineAlerts(old,now).some(r=>r.category==='daily'));
console.log('Routine events: 10 categories, UTC claims, pets sleep/food/energy, merchant unlocked stock, completed chores, bounties and attempt limits; no hidden IDs.');
