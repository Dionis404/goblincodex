import assert from 'node:assert/strict';
import {buildFarmOperations,valueOperation} from '../src/lib/farm-operations';
import {buildReadiness} from '../src/lib/farm-readiness';
import {animalBountyLevel,choreDefinition,ticketHoliday} from '../src/lib/farm-order-mechanics';
const now=Date.parse('2026-12-27T18:00:00Z'),h=3600000;
const f={island:{type:'volcano'},inventory:{Wood:10,'Lifetime Farmer Banner':1,'Bumpkin Emblem':300,'Angler Doll':1,Mark:30},wardrobe:{'Duende Shirt':1},bumpkin:{equipped:{shirt:'Duende Shirt',hat:'Bumpkin Crown'},skills:{"Betty's Friend":2,"Bountiful Bounties":1}},faction:{name:'bumpkins'},npcs:{betty:{},bert:{deliveryCompletedAt:now-h},finley:{}},weather:{forecast:[{name:'doubleDelivery',startAt:now-h,endAt:now+h}]},collectibles:{'Angler Doll':[{coordinates:{x:1,y:1}}]},delivery:{orders:[{id:'secret123',from:'betty',readyAt:now,items:{Wood:8},reward:{coins:100}},{from:'finley',readyAt:now,items:{Wood:8},reward:{}},{from:'bert',readyAt:now,items:{Wood:1},reward:{}},{from:'betty',readyAt:now,completedAt:now,items:{Wood:2},reward:{coins:100}},{from:'grimbly',readyAt:now,items:{'Duende Shirt':1},reward:{sfl:5}}]},choreBoard:{chores:{betty:{name:'Harvest Sunflowers 150 times',initialProgress:500,startedAt:now-h,reward:{items:{'Duende Cap':2}}},unknown:{name:'Unknown objective',initialProgress:1,reward:{items:{Gem:1}}}}},farmActivity:{'Sunflower Harvested':600},kingdomChores:{chores:[{activity:'Sunflower Harvested',description:'Harvest for faction',image:'Sunflower',startedAt:now-h,startCount:599,requirement:2,marks:10}]},bounties:{requests:[{id:'private-bounty',name:'Mark',quantity:50,items:{'Duende Cap':2}},{id:'a',name:'Chicken',level:2,coins:100},{id:'b',name:'Obsidian',sfl:20},{name:'Angler Doll',items:{Gem:1}}],completed:[]},henHouse:{animals:{a:{type:'Chicken',state:'ready',experience:360,claimedExperience:120,awakeAt:now-h},b:{type:'Chicken',state:'sick',experience:240,awakeAt:0}}}};
const data=buildFarmOperations(f,buildReadiness(f,now),now,{price:n=>n==='Wood'?2:n==='Obsidian'?10:null,coinRate:100});
assert.ok(!JSON.stringify(data).includes('secret123'));assert.ok(!JSON.stringify(data).includes('private-bounty'));
assert.equal(data.orders[0].projectedReward?.coins,340); // (1+.45+.25)*2
assert.equal(data.orders[0].reward.coins,100);
assert.equal(data.orders[0].value?.cost,16);assert.equal(data.orders[0].value?.replacementCost,0);
assert.equal(data.orders[1].projectedReward?.items[0].count,10); // (2+2 VIP+1 outfit)*2
assert.equal(data.orders[2].projectedReward?.items[0].count,5); // already claimed today, no weather multiplier
assert.equal(data.orders[3].projectedReward,undefined); // do not rewrite history
assert.equal(data.orders[4].items[0].available,0); // item in active outfit
assert.equal(data.chores?.[0].progress,100);assert.equal(data.chores?.[0].requirement,150);assert.equal(data.chores?.[0].reward.items[0].count,5);
assert.equal(data.chores?.[1].progress,null);assert.equal(data.chores?.[2].reward.items[0].count,26); // faction rank +150%, crown +10%
assert.equal(data.bounties?.[0].items[0].required,50);assert.equal(data.bounties?.[0].reward.items[0].count,3); // no VIP bounty bonus
assert.equal(data.bounties?.[1].eligibleHealthy,1);assert.equal(data.bounties?.[1].eligibleSick,1);assert.equal(data.bounties?.[1].reward.coins,150);assert.equal(data.bounties?.[1].sickReward?.coins,112);
assert.equal(data.bounties?.[2].value?.profit,10);assert.equal(data.bounties?.[3].items[0].available,0);
assert.equal(ticketHoliday(Date.parse('2026-11-03T00:00:00Z')),true);
assert.equal(animalBountyLevel({type:'Chicken',state:'ready',experience:360,claimedExperience:60}),1);
assert.ok(choreDefinition('Harvest Sunflowers 150 times'));
assert.equal(valueOperation([{name:'Unknown',required:1,available:1}],{coins:100,flower:null,items:[]},{price:()=>null,coinRate:100}).replacementCost,0);
console.log('operations: delivery rewards, first-of-day weather, ticket/VIP rules, stock, chores, faction ranks, animal bounties, cost uncertainty & privacy OK');

// Delivery analytics uses the same rules as the live farm order projection,
// but can evaluate community baskets that aren't on this farm's board.
import {deliveryRewardBonus} from '../src/lib/delivery-bonuses';
const delivery=data.deliveryBonuses!;
assert.equal(delivery.vip,true);
assert.deepEqual(delivery.chapterItems,['Duende Shirt']);
assert.equal(delivery.doubleActive,true);
assert.ok(delivery.doubleNpcs.includes('finley'));
assert.ok(!delivery.doubleNpcs.includes('bert'));
const finley=deliveryRewardBonus('finley',['Wood'],'tickets',delivery);
assert.equal((2+finley.add)*finley.multiplier,10);
const bert=deliveryRewardBonus('bert',['Wood'],'tickets',delivery);
assert.equal((2+bert.add)*bert.multiplier,5);
const betty=deliveryRewardBonus('betty',['Wood'],'coins',delivery);
assert.equal(100*betty.multiplier,data.orders[0].projectedReward?.coins);
const grimbly=deliveryRewardBonus('grimbly',['Duende Shirt'],'flower',delivery);
assert.equal(5*grimbly.multiplier,data.orders[4].projectedReward?.flower);
assert.equal(deliveryRewardBonus('finley',['Wood'],'tickets',{...delivery,ticketHoliday:true}).blocked,true);
const noBonusFarm=buildFarmOperations({island:{type:'basic'},inventory:{},npcs:{}},buildReadiness({},now),now).deliveryBonuses!;
assert.equal(noBonusFarm.vip,false);assert.equal(noBonusFarm.chapterItems.length,0);
assert.deepEqual(noBonusFarm.doubleNpcs,[]);
assert.equal(deliveryRewardBonus('finley',['Wood'],'tickets',noBonusFarm).add,0);
assert.equal(deliveryRewardBonus('finley',['Wood'],'tickets',noBonusFarm).multiplier,1);
console.log('automatic delivery bonuses: selected-farm VIP, chapter outfit, personal NPC double, cash reward, no-bonus farm passed');
