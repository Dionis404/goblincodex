import assert from 'node:assert/strict';
import {aggregateMoneySample,makeDeliveryValuer,type DeliveryObservation} from '../src/lib/delivery-analytics';
const at='2026-12-30T12:00:00.000Z';
const observations=aggregateMoneySample([
 {npc:'blacksmith',items:{Wood:25},coins:100,flower:null,count:2},
 {npc:'blacksmith',items:{Wood:25},coins:200,flower:null,count:1},
 {npc:'blacksmith',items:{Wood:30},coins:400,flower:null,count:1},
],at);
const valuer=makeDeliveryValuer({Wood:0.02,Sunflower:.001,Potato:.002,Carrot:.01});
const ticket:DeliveryObservation={kind:'tickets',npc:'tywin',items:{Wood:25},at,count:10,reward:10,minReward:10,maxReward:10};
const missing=valuer.value({...ticket,items:{Iron:1}});
const legacy=valuer.value({...observations[0],items:null});
// A daily total is one order per NPC, not the sum of all farm observations.
// Counts influence variants within one NPC, never weight one NPC over another.
import {summarizeDeliveryRows,summarizeDailyDeliveries,evaluateDeliveryTotal,summarizeCompletedDeliveryCosts} from '../src/lib/delivery-totals';
const tywin=valuer.value(ticket);
const finley=valuer.value({...ticket,npc:'finley',count:200,reward:2,items:{Wood:10}});
const total=summarizeDeliveryRows([tywin,finley]);
assert.equal(total.npcs,2);assert.equal(total.observations,210);
assert.equal(total.reward,12);assert.ok(Math.abs(total.buyCost!-.7)<1e-8);
assert.ok(Math.abs(evaluateDeliveryTotal(total,'tickets','buy').pricePerTicket!-.7/12)<1e-8);
const boosts=summarizeDeliveryRows([tywin,finley],r=>({reward:r.reward+5,rewardFlower:null}));
assert.equal(boosts.reward,22);assert.equal(boosts.buyCost,total.buyCost);
const buyPartial=summarizeDeliveryRows([tywin,{...missing,npc:'finley'}]);
assert.equal(buyPartial.buyCost,null);assert.equal(buyPartial.buyKnownCost,.5);assert.equal(buyPartial.buyPricedNpcs,1);
assert.equal(evaluateDeliveryTotal(buyPartial,'tickets','buy').pricePerTicket,null);
const onlyLegacy=summarizeDeliveryRows([legacy]);
assert.equal(onlyLegacy.buyCost,null);assert.equal(onlyLegacy.buyKnownCost,null);assert.ok(onlyLegacy.reward!>0);
const coins=observations.filter(o=>o.kind==='coins').map(valuer.value);
const monetary=summarizeDeliveryRows(coins);
assert.equal(monetary.npcs,1);assert.equal(monetary.reward,200);assert.ok(Math.abs(monetary.buyCost!-.525)<1e-8);
const monetaryOther=summarizeDeliveryRows([...coins,{...coins[0],npc:'betty',count:50}]);
assert.equal(monetaryOther.npcs,2);assert.ok(Math.abs(monetaryOther.reward!-(200+400/3))<1e-8);
const later={...tywin,at:'2026-12-31T12:00:00Z'};
assert.deepEqual(summarizeDailyDeliveries([tywin,finley,later]).map(r=>[r.day,r.reward,r.npcs]),[['2026-12-31',10,1],['2026-12-30',12,2]]);
const sales={...tywin,sellValue:1.75,sale:{bulk:1,fixed:1,excluded:[],missing:[]}};
assert.ok(Math.abs(evaluateDeliveryTotal(summarizeDeliveryRows([sales]),'tickets','sell',.075).cost!-1.825)<1e-8);
console.log('daily totals: one order per NPC, weighted variants, personal rewards, fee, partial/legacy and days passed');
assert.equal(evaluateDeliveryTotal(buyPartial,'tickets','buy').knownPricePerTicket,.5/20);
assert.equal(evaluateDeliveryTotal(onlyLegacy,'tickets','buy').knownPricePerTicket,null);
assert.equal(evaluateDeliveryTotal({...buyPartial,reward:0},'tickets','buy').knownPricePerTicket,null);
assert.equal(evaluateDeliveryTotal(total,'tickets','buy').knownPricePerTicket,evaluateDeliveryTotal(total,'tickets','buy').pricePerTicket);
console.log('Known minimum ticket price: full reward denominator, never divide by zero');

// Actual completed orders should sum, not average, even for the same NPC.
const repeated=summarizeCompletedDeliveryCosts([tywin,tywin],'tickets','buy');
assert.equal(repeated.cost,1);assert.equal(repeated.priced,2);assert.equal(repeated.count,2);
const completedPartial=summarizeCompletedDeliveryCosts([tywin,missing,null],'tickets','buy');
assert.equal(completedPartial.cost,null);assert.equal(completedPartial.knownCost,.5);assert.equal(completedPartial.priced,1);assert.equal(completedPartial.count,3);
assert.equal(summarizeCompletedDeliveryCosts([null],'tickets','buy').knownCost,null);
assert.equal(summarizeCompletedDeliveryCosts([],'tickets','buy').cost,null);
assert.ok(Math.abs(summarizeCompletedDeliveryCosts([sales,sales],'tickets','sell',.075).cost!-3.65)<1e-8);
console.log('Completed delivery costs: repeated NPCs, actual row count, partial coverage and commission passed');

import {personalBoardTotals} from '../src/lib/delivery-totals';
import type {FarmDeliveryCurrent,FarmDeliveryHistory} from '../src/lib/personal-deliveries';
const open=(r:typeof tywin,has:boolean,blocked=false):FarmDeliveryCurrent=>({...r,available:{Wood:has?30:0},readyAt:1,blocked,boosts:[],ticket:'Duende Cap'});
const finished=(value:typeof tywin|null,base=2):FarmDeliveryHistory=>({key:'completed',npc:'tywin',kind:'tickets',items:{Wood:25},base,ticket:'Duende Cap',from:null,at,source:'completed',count:1,value});
const board=[open(tywin,true),open(finley,false),open(tywin,true,true)];
const past=[finished({...tywin,reward:2})];
const check=(filter:'all'|'available'|'open'|'completed',history=past)=>personalBoardTotals(board,history,filter,100,'tickets','Duende Cap','buy',.075);
assert.equal(check('all').count,3);assert.equal(check('all').total.reward,14);assert.ok(Math.abs(check('all').evaluated.cost!-1.2)<1e-8);
assert.equal(check('available').count,1);assert.equal(check('available').total.reward,10);assert.equal(check('available').evaluated.cost,.5);
assert.equal(check('open').count,2);assert.equal(check('open').total.reward,12);assert.ok(Math.abs(check('open').evaluated.cost!-.7)<1e-8);
assert.equal(check('completed').count,1);assert.equal(check('completed').total.reward,2);assert.equal(check('completed').evaluated.cost,.5);
assert.equal(check('all',[finished(null)]).evaluated.cost,null);assert.equal(check('all',[finished(null)]).total.reward,14);assert.ok(Math.abs(check('all',[finished(null)]).evaluated.knownCost!-.7)<1e-8);
assert.equal(check('completed',[]).evaluated.cost,0);assert.equal(check('completed',[]).total.reward,0);assert.equal(check('completed',[]).evaluated.pricePerTicket,null);
assert.equal(check('all',[{...past[0],ticket:'Other Cap'}]).total.reward,null);
assert.equal(check('open').excluded,1);assert.equal(check('all').visibleCompleted.length,1);assert.equal(check('open').visibleCompleted.length,0);
console.log('Personal order filters: matching totals, blocked orders, historical reward, missing valuation and chapter currency passed');
