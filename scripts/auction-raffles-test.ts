import assert from 'node:assert/strict';
import { officialRaffleSnapshot, raffleArchiveMeta, raffleHistoryIndex, supplyOutsideTreasury, type RaffleSnapshot } from '../src/lib/auction-raffles';
const now=Date.parse('2026-12-30T12:11:27.144Z');
const index=raffleHistoryIndex(officialRaffleSnapshot,now);
assert.ok(officialRaffleSnapshot.raffles.length>=78);
assert.equal(new Set(officialRaffleSnapshot.raffles.map(r=>r.id)).size,78);
assert.ok(index.size>0);
assert.equal(index.get('collectible:Vibraphone')?.ended,16);
assert.equal(index.get('wearable:Alchemist Apron')?.ended,16);
assert.equal(index.get('collectible:Brick House')?.ended,8);
assert.ok((index.get('collectible:Brick House')?.upcoming??0)>=5);
assert.equal(index.get('wearable:Antique Dress')?.ended,8);
assert.ok((index.get('wearable:Antique Dress')?.upcoming??0)>=5);
assert.equal(index.has('collectible:Antique Dress'),false);
const items=[{type:'wearable',name:'Blossom Ward'},{type:'collectible',name:'Brick House'},{type:'wearable',name:'Antique Dress'}];
assert.ok(raffleArchiveMeta(officialRaffleSnapshot,index,items).matchedItems>=2);
assert.equal(supplyOutsideTreasury(300,29),271);assert.equal(supplyOutsideTreasury(275,24),251);assert.equal(supplyOutsideTreasury(0,0),0);assert.equal(supplyOutsideTreasury(null,0),null);assert.equal(supplyOutsideTreasury(2,3),null);
const fixture:RaffleSnapshot={source:'test',capturedAt:new Date(now).toISOString(),raffles:[
  {id:'one',startAt:now-1000,endAt:now,prizes:[{type:'wearable',name:'Test',count:3}]},
  {id:'one',startAt:now-1000,endAt:now,prizes:[{type:'wearable',name:'Test',count:2},{type:'wearable',name:'Test',count:4},{type:'collectible',name:'Test',count:1}]},
  {id:'two',startAt:now,endAt:now+1000,prizes:[{type:'wearable',name:'Test',count:1},{type:'wearable',name:'Test',count:0},{type:'wearable',name:'Test',count:-3},{type:'wearable',name:'Test',count:1.5}]},
]};const test=raffleHistoryIndex(fixture,now);assert.equal(test.get('wearable:Test')?.ended,6);assert.equal(test.get('wearable:Test')?.upcoming,1);assert.equal(test.get('wearable:Test')?.events.length,2);assert.equal(test.get('collectible:Test')?.ended,1);assert.equal(raffleHistoryIndex(fixture,now+1000).get('wearable:Test')?.ended,7);
console.log('auction raffle history regression: OK');
