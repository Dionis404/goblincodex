import assert from 'node:assert/strict';
import { analyzeAuctionForecast, legacyForecastLots, availabilityAfterReserve, auctionBonusIndex, lowReturnLikelihood, type SupplyCap, type ForecastLot } from '../src/lib/auction-forecast';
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
assert.equal(result.rows[0].window,null);
assert.equal(result.rows[0].lowReturnLikelihood,true);
assert.equal(result.rows[0].possibleTeamReserve,false);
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
assert.deepEqual(old.rows[0].likelyAvailable,{min:0,max:5});
assert.equal(old.rows[0].possibleTeamReserve,true);
assert.equal(old.rows[0].lowReturnLikelihood,true);
assert.equal(old.rows[0].window,null);
assert.equal(lowReturnLikelihood(20,'wearable'),true);
assert.equal(lowReturnLikelihood(25,'wearable'),true);
assert.equal(lowReturnLikelihood(26,'wearable'),false);
assert.equal(lowReturnLikelihood(5,'nft'),false);
assert.deepEqual(availabilityAfterReserve(50,'wearable'),{min:40,max:45});
assert.deepEqual(availabilityAfterReserve(4,'collectible'),{min:0,max:0});
assert.deepEqual(availabilityAfterReserve(750,'nft'),{min:750,max:750});
assert.equal(old.rows[0].legacyOnly,true);
assert.equal(old.rows[0].knownLots,8);
const mismatch=analyzeAuctionForecast([cap('Shared',50)],[lot('1','Shared',11,5),lot('2','Shared',15,10,1,'wearable')],[],now);
assert.equal(mismatch.rows.length,0);
assert.equal(mismatch.inconsistent,1);
const boost = {shortDescriptionRu:'+1 ресурс',shortDescription:'',isDebuff:false};
const drawback = {shortDescriptionRu:'-1 ресурс',shortDescription:'',isDebuff:true};
const index = auctionBonusIndex([
  {type:'collectible',name:'Summer Guardian',sprite:null,boosts:[boost]},
  {type:'collectible',name:'Golden Sheep',sprite:null,boosts:[boost,drawback]},
  {type:'wearable',name:'Big Bonus',sprite:null,boosts:[{...boost,shortDescriptionRu:' ',shortDescription:'+2 XP'}]},
  {type:'collectible',name:'Cosmetic',sprite:null,boosts:[]},
  {type:'collectible',name:'Debuff Only',sprite:null,boosts:[drawback]},
  {type:'collectible',name:'Unknown',sprite:null,boosts:[{...boost,shortDescriptionRu:' '}]},
]);
assert.deepEqual(index.get('collectible:Golden Sheep')?.boosts,['+1 ресурс','-1 ресурс']);
assert.deepEqual(index.get('wearable:Big Bonus')?.boosts,['+2 XP']);
const filtered=analyzeAuctionForecast([cap('Summer Guardian',125),cap('Golden Sheep',125),cap('Big Bonus',126),cap('Cosmetic',150),cap('Debuff Only',150),cap('Unknown',150),cap('Pet',3000)],
  [lot('sg','Summer Guardian',13,100),lot('gs','Golden Sheep',14,100),lot('bb1','Big Bonus',12,50,1,'wearable'),lot('bb2','Big Bonus',14,50,1,'wearable'),lot('cos','Cosmetic',13,100),lot('debuff','Debuff Only',14,100),lot('unk','Unknown',14,100),lot('pet','Pet',15,250,1,'nft')], [],now,new Set(index.keys()));
assert.deepEqual(filtered.rows.map(x=>x.name),['Big Bonus','Golden Sheep','Summer Guardian']);
assert.deepEqual(filtered.rows[0].window,{from:16,to:16});
assert.equal(filtered.rows[0].remaining,26);
assert.deepEqual(filtered.rows[1].likelyAvailable,{min:15,max:20});
assert.deepEqual(filtered.rows[2].likelyAvailable,{min:15,max:20});
assert.equal(filtered.rows[0].lowReturnLikelihood,false);
assert.ok(filtered.rows.slice(1).every(x=>x.lowReturnLikelihood&&!x.possibleTeamReserve&&x.window===null));
assert.equal(filtered.noConfirmedBonus,4);
console.log('auction forecast regression: OK');
