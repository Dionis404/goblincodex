import assert from 'node:assert/strict';
import {deliveryUnits} from '../src/lib/delivery-production';
import {makeDeliveryValuer,type DeliveryObservation} from '../src/lib/delivery-analytics';
const ticket:DeliveryObservation={kind:'tickets',npc:'tywin',items:{Wood:25},at:'2026-12-30T12:00:00.000Z',count:10,reward:10,minReward:10,maxReward:10};

const dollUnits=deliveryUnits({buy:{Gold:.2,Leather:.03,Wool:.01},offers:{Gold:.15,Leather:.02,Wool:.008}},1000,Date.parse('2026-12-30T00:00:00Z'));
assert.ok(Math.abs(dollUnits('Gilded Doll').buy!-(1.6+.12+.05))<1e-8);
assert.equal(dollUnits('Sand').buy,.01);
assert.equal(dollUnits('Acorn').buy,null);
assert.equal(makeDeliveryValuer({Wood:.02}).value({...ticket,items:{Wood:10,Acorn:1}}).knownCost,.2);
console.log('doll and treasure price fallback: OK');


// Verified ordinary treasures and giant fruit NPC coin prices (without boosts).
assert.equal(dollUnits('Camel Bone').buy,.01);
assert.equal(dollUnits('Hieroglyph').buy,.25);
assert.equal(dollUnits('Cockle Shell').buy,.1);
assert.equal(dollUnits('Starfish').buy,.1125);
assert.equal(dollUnits('Giant Orange').buy,.8);
assert.equal(dollUnits('Clover Coin').buy,null);
assert.equal(dollUnits('Camel Bone').sale.bulk,0);
const missingRate=deliveryUnits({buy:{},offers:{}},null,Date.parse('2026-12-30T00:00:00Z'));
assert.equal(missingRate('Hieroglyph').buy,null);
const mushroomUnits=deliveryUnits({buy:{Wood:.02,Stone:.01},offers:{Wood:.015,Stone:.008}},1000,Date.parse('2026-12-30T00:00:00Z'));
const shovel=mushroomUnits('Sand Shovel').buy;
assert.notEqual(shovel,null);
assert.ok(Math.abs(mushroomUnits('Wild Mushroom').buy!-(10*.02+25*shovel!)/5.4)<1e-8);
assert.equal(mushroomUnits('Wild Mushroom').sale.bulk,0);
assert.equal(mushroomUnits('Wild Mushroom').sale.fixed,0);
assert.equal(missingRate('Wild Mushroom').buy,null);
assert.equal(missingRate('Red Snapper').buy,null);
console.log('Delivery treasure proxy and cave mushroom reference costs passed; unpriced fish remain unknown');
