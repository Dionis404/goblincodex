import assert from 'node:assert/strict';
import {buildMarketChart,type MarketChartRow} from '../src/lib/market-chart';
const hour=3600000;
const start=Date.UTC(2026,11,26,0),end=start+24*hour;
const row=(h:number,overrides:Partial<MarketChartRow>={}):MarketChartRow=>({
  requested_at:new Date(start),start_at:new Date(start),end_at:new Date(end),captured_at:new Date(start+h*hour),
  floor:10,latest_sale:9,best_offer:8,listing_count:5,offer_count:2,trades:100,quantity:1000,volume:2000,...overrides,
});
const a=buildMarketChart([
  row(-1),row(2,{floor:12,trades:103,quantity:1005,volume:2050}),
  row(5,{floor:12,latest_sale:11,best_offer:9,trades:105,quantity:1010,volume:2110}),
  row(15,{floor:20,latest_sale:11,best_offer:9,trades:105,quantity:1010,volume:2110}),
]);
assert.deepEqual(a.activity,{n:5,q:10,v:110});
assert.deepEqual(a.current,{f:20,s:11,o:9});
assert.equal(a.change.f,100);
assert.equal(a.averageFloor,(10*2+12*13+20*9)/24);
assert.equal(a.averageCoverage,1);
assert.deepEqual(a.points[0],{t:start,f:10,s:9,o:8});
assert.equal(a.points.at(-1)?.t,end);
assert.equal(a.buckets[2].n,3);
assert.equal(a.buckets[5].v,60);
assert.equal(a.buckets[6].n,0);
const missing=buildMarketChart([row(-1),row(2,{floor:10,listing_count:0,best_offer:8,offer_count:0,trades:99,quantity:null,volume:2010}),row(5,{trades:101,quantity:10,volume:2015})]);
assert.deepEqual(missing.activity,{n:null,q:null,v:15});
assert.equal(missing.points[1].f,null);
assert.equal(missing.points[1].o,null);
assert.equal(missing.buckets[1].n,null);
assert.equal(missing.averageCoverage,21/24);
const partial=buildMarketChart([row(10,{trades:1000,quantity:2000,volume:5000}),row(12,{trades:1001,quantity:2002,volume:5010})]);
assert.equal(partial.startAt,start+10*hour);assert.deepEqual(partial.activity,{n:1,q:2,v:10});
const quiet=buildMarketChart([row(-1)]);assert.deepEqual(quiet.activity,{n:0,q:0,v:0});assert.equal(quiet.averageFloor,10);
const absent=buildMarketChart([row(-1,{captured_at:null})]);assert.equal(absent.startAt,null);assert.equal(absent.points.length,0);
const latest=buildMarketChart([row(24)]);assert.deepEqual(latest.activity,{n:null,q:null,v:null});
const huge=buildMarketChart(Array.from({length:500},(_,i)=>row(i/25,{trades:100+i,quantity:1000+i,volume:2000+i})));
assert.equal(huge.points.length,112);assert.equal(huge.activity.n,499);assert.equal(huge.points.at(-1)?.t,end);
console.log('PASS: cumulative deltas, quiet periods, resets, missing quotes, weighted average, partial coverage and sampling.');
