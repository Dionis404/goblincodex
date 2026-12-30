import assert from 'node:assert/strict';
import { analyzeAuctionForecast, legacyForecastLots, type SupplyCap, type ForecastLot } from '../src/lib/auction-forecast';
import { CHAPTERS } from '../src/lib/chapters';
const now=Date.parse('2026-12-30T06:00:00Z');
const cap=(name:string,total:number):SupplyCap=>({name,total,updatedAt:'2026-12-29T11:29:00Z'});
const lot=(id:string,name:string,ch:number,quantity:number,offset=1,type='collectible'):ForecastLot=>{
  const startAt=Date.parse(CHAPTERS.find(c=>c.order===ch)!.startDate)+offset*86400000;
  return {id,name,type,supply:quantity,startAt,endAt:startAt+600000};
};
const a=lot('a','Sample',10,10),b=lot('b','Sample',12,10),c=lot('c','Sample',14,10),d=lot('d','Sample',16,5,85);
const result=analyzeAuctionForecast([cap('Sample',50),cap('NoLots',20),cap('Exhausted',10),cap('Contradiction',5),cap('Gem',10000000)],
  [a,b,c,d,lot('e','Exhausted',10,10),lot('f','Contradiction',13,10)],
  [{...a,id:'old-a'},{...a,id:'old-a2',supply:99}],now);
assert.equal(result.rows.length,1);
assert.deepEqual(result.rows[0].gaps,[2,2]);
assert.deepEqual(result.rows[0].window,{from:18,to:18});
assert.equal(result.rows[0].ended,30);
assert.equal(result.rows[0].upcoming,5);
assert.equal(result.rows[0].remaining,15);
assert.equal(result.rows[0].knownLots,4);
assert.equal(result.exhausted,1);
assert.equal(result.inconsistent,1);
assert.equal(result.nonLimited,1);
assert.equal(result.unmatched,1);
const same=analyzeAuctionForecast([cap('Same',50)],[lot('1','Same',16,5,1),lot('2','Same',16,5,2)],[],now);
assert.equal(same.rows[0].gaps.length,0);
const repeat=analyzeAuctionForecast([cap('Repeat',100)],[lot('1','Repeat',11,5),lot('2','Repeat',15,10)],[],now);
assert.deepEqual(repeat.rows[0].window,{from:19,to:19});
assert.deepEqual(repeat.rows[0].gaps,[4]);
const old=analyzeAuctionForecast([cap('Cattlegrim',210)],[],legacyForecastLots(),now);
assert.equal(old.rows[0].remaining,10);
assert.equal(old.rows[0].legacyOnly,true);
assert.equal(old.rows[0].knownLots,8);
const mismatch=analyzeAuctionForecast([cap('Shared',50)],[lot('1','Shared',11,5),lot('2','Shared',15,10,1,'wearable')],[],now);
assert.equal(mismatch.rows.length,0);
assert.equal(mismatch.inconsistent,1);
console.log('auction forecast regression: OK');
