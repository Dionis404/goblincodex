import assert from 'node:assert/strict';
import {deliverySeason,ticketVariantDays,ticketVariantFrequency} from '../src/lib/delivery-variants';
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
