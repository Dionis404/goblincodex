import assert from 'node:assert/strict';
import {buildMarketNftIndex,searchMarketNfts} from '../src/lib/market-nft-search';
const effect=(en:string,ru:string,boostType='yield',affectedStat:string|null=null,isDebuff=false)=>({shortDescription:en,shortDescriptionRu:ru,boostType,affectedStat,isDebuff});
const index=buildMarketNftIndex([
  {name:'Scarecrow',type:'collectible',boosts:[effect('x0.85 Crop Growth Time','x0.85 времени роста урожая','speed','crop'),effect('x1.2 Crop Yield','x1.2 урожая с грядок','yield','crop')]},
  {name:'2026 Tiara',type:'wearable',boosts:[]},
  {name:'404 Chic Boots',type:'wearable',boosts:[]},
  {name:'Salt Crystal Flower',type:'collectible',boosts:[effect('5% chance for +1 Flower','5% шанс получить +1 цветок','misc')]},
  {name:'Goblin Crown',type:'wearable',boosts:[effect('+25% FLOWER & Coin Deliveries','+25% FLOWER и монет от доставок')]},
]);
const all=searchMarketNfts(index);
assert.equal(all.items.length,8);assert(all.total>500);
assert.equal(searchMarketNfts(index,{query:'2026 tiara'}).items[0].bonus,'without');
assert.equal(searchMarketNfts(index,{query:'2026 tiara',bonus:'with'}).total,0);
assert.equal(searchMarketNfts(index,{query:'404',kind:'wearables',bonus:'without'}).items[0].kind,'wearables');
assert.equal(searchMarketNfts(index,{query:'crop growth speed',bonus:'with'}).items[0].name,'Scarecrow');
assert.equal(searchMarketNfts(index,{query:'скорость роста урожая'}).items[0].name,'Scarecrow');
assert.match(searchMarketNfts(index,{query:'урожай грядок'}).items[0].effects[0].text,/урожая с грядок/);
for(const x of searchMarketNfts(index,{query:'Goblin Crown'}).items)if(x.kind==='collectibles')assert.equal(x.bonus,'unknown');
assert(searchMarketNfts(index,{bonus:'without'}).items.every(x=>x.bonus==='without'));
assert(searchMarketNfts(index,{bonus:'with'}).items.every(x=>x.bonus==='with'));
const find=searchMarketNfts(index,{query:'Salt Crystal Flower'}).items[0];
assert(searchMarketNfts(index,{reveal:find.key}).items.some(x=>x.key===find.key));
assert.equal(searchMarketNfts(index,{query:'nonexistent 1234'}).total,0);
assert.equal(searchMarketNfts(index,{page:9999}).page,all.pages-1);
console.log('PASS: tradeable IDs, separate item types, bonus statuses, aliases, relevant effects and pagination/reveal.');
