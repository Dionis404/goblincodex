import assert from 'node:assert/strict';
import {deliverySeason,ticketVariantDays,ticketVariantFrequency,ticketNpcCosts,ticketCostSummaries} from '../src/lib/delivery-variants';
const a={Stone:25,Axe:20,Acorn:3},b={Wood:4};
const row=(at:string,items:typeof a|typeof b,variants:unknown)=>({npc:'bert',items,variants,reward:2,at:new Date(at)});
const variants=ticketVariantDays([
 row('2026-12-27T23:00Z',a,[{items:a,votes:100}]),
 row('2026-12-28T00:00Z',a,[{items:a,votes:100},{items:b,votes:2}]),
 row('2026-12-28T22:00Z',b,[{items:a,votes:5},{items:b,votes:100}]),
 row('2026-12-29T22:00Z',b,[{items:b,votes:100}]),
]);
assert.equal(variants.length,2);
assert.equal(variants[0].dates.length,2);assert.equal(variants[0].dates.filter(d=>d.typical).length,2);
assert.equal(variants[1].dates.length,2);assert.equal(variants[1].dates.filter(d=>d.typical).length,1);
assert.deepEqual(variants[1].dates.map(d=>d.season),['autumn','summer']);
assert.equal(deliverySeason(Date.parse('2027-01-04T00:00Z')),'winter');
assert.equal(deliverySeason(Date.parse('2027-01-03T23:59Z')),'autumn');
console.log('Ticket variants: distinct UTC days, all variants, daily consensus, seasonal boundaries passed');

const f=ticketVariantFrequency(variants[1].dates,4);assert.deepEqual(f,{main:1,seen:2,mainPercent:25,seenPercent:50,coveredDays:4});
console.log('Ticket variant frequencies: denominator is covered NPC days');

// A repeated basket uses the historical cost on each primary day, not the
// number of sampled farms, snapshots, or alternate baskets.
const costs=ticketNpcCosts(variants,(v,d)=>d.day==='2026-12-27'?3:d.day==='2026-12-28'?9:null);
assert.deepEqual(costs.bert,{avgCost:6,pricedDays:2,coveredDays:3});
assert.deepEqual(ticketNpcCosts(variants,()=>null).bert,{avgCost:null,pricedDays:0,coveredDays:3});
assert.equal(ticketNpcCosts(variants,()=>0).bert.avgCost,0);
assert.equal(variants[0].dates.find(d=>d.day==='2026-12-28')?.observedAt,'2026-12-28T22:00:00.000Z');
assert.equal(variants[1].dates.find(d=>d.day==='2026-12-28')?.observedAt,undefined);
console.log('Historical delivery cost: daily primary order weight and missing price coverage passed');

let calls=0;
const priced=ticketCostSummaries(variants,(_v,d)=>{calls++;return d.day==='2026-12-27'?3:d.day==='2026-12-28'?9:null;});
assert.equal(calls,3);
assert.deepEqual(priced.variants[0].cost,{avgCost:9,pricedDays:1,coveredDays:2});
assert.deepEqual(priced.variants[1].cost,{avgCost:3,pricedDays:1,coveredDays:1});
assert.deepEqual(priced.npcCosts.bert,{avgCost:6,pricedDays:2,coveredDays:3});
const weighted=ticketCostSummaries(variants,(_v,d)=>d.day==='2026-12-27'?3:9);
assert.equal(weighted.npcCosts.bert.avgCost,7);
assert.equal(weighted.variants[0].cost.avgCost,9);
assert.deepEqual(ticketCostSummaries(variants,()=>null).variants[0].cost,{avgCost:null,pricedDays:0,coveredDays:2});
console.log('Per-variant costs match daily-weighted NPC average and count unknown prices correctly');
