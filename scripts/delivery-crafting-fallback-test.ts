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

