import assert from 'node:assert/strict';
import {aggregateMoneySample,makeDeliveryValuer,dailyDeliveryHistory,normalizeBasket,type DeliveryObservation} from '../src/lib/delivery-analytics';
const at='2026-12-30T12:00:00.000Z';
const observations=aggregateMoneySample([
 {npc:'blacksmith',items:{Wood:25},coins:100,flower:null,count:2},
 {npc:'blacksmith',items:{Wood:25},coins:200,flower:null,count:1},
 {npc:'blacksmith',items:{Wood:30},coins:400,flower:null,count:1},
 {npc:'grimbly',items:{Wood:25},coins:null,flower:1,count:2},
 {npc:'invalid',items:{Wood:-1},coins:1,flower:null,count:1},
 {npc:'mixed',items:{Wood:1},coins:1,flower:1,count:1},
],at);
assert.equal(observations.length,3); assert.equal(observations[0].count,3);assert.ok(Math.abs(observations[0].reward-400/3)<1e-8);
assert.equal(normalizeBasket({Wood:0}),null);
const valuer=makeDeliveryValuer({Wood:0.02,Sunflower:.001,Potato:.002,Carrot:.01});
const ticket:DeliveryObservation={kind:'tickets',npc:'tywin',items:{Wood:25},at,count:10,reward:10,minReward:10,maxReward:10};
assert.equal(valuer.value(ticket).cost,.5);assert.equal(valuer.value(ticket).perTicket,.05);
const missing=valuer.value({...ticket,items:{Iron:1}});assert.equal(missing.cost,null);assert.equal(missing.perTicket,null);
const f=valuer.value(observations[2]);assert.equal(f.cost,.5);assert.equal(f.profit,.5);
const hist=dailyDeliveryHistory([valuer.value(ticket),missing]);assert.equal(hist[0].priced,10);assert.equal(hist[0].count,20);assert.equal(hist[0].perTicket,.05);
const legacy=valuer.value({...observations[0],items:null});assert.equal(legacy.cost,null);assert.equal(legacy.profit,null);
console.log('delivery analytics regression: OK');
