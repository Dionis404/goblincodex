import assert from 'node:assert/strict';
import { FARM_COLLECTIBLE_IDS } from '../src/lib/farm-market-ids.generated';
import { makeMarketRanking, type MarketRankingRow } from '../src/lib/market-ranking';
const now=Date.now();
const start=new Date(now-86400000).toISOString();
const end=new Date(now).toISOString();
const row=(item_key:string,item_name:string,trades:number,quantity:number|null=100,volume:number|null=4):MarketRankingRow=>({start_at:start,end_at:end,item_key,item_name,trades,quantity,volume});
const data=makeMarketRanking([
  row('collectibles-601','Wood',14,1000,8),
  row('collectibles-602','Stone',20),
  row('collectibles-601','Wood',0),
  row('collectibles-601','Wood',-1),
  row('collectibles-1223','Abandoned Bear',9,null,3),
  row('economies-1','unknown',5000),
  row('buds-1','unknown',1),
  row('pets-1','unknown',2),
  row('pets-999999','unreleased',9999),
  row('collectibles-'+FARM_COLLECTIBLE_IDS['Stone Beetle'],'Stone Beetle',9999),
  row('collectibles-'+FARM_COLLECTIBLE_IDS['CluckCoin'],'CluckCoin',9998),
]);
assert.deepEqual(data.resources.map(r=>r.trades),[20,14]);
assert(Number.isInteger(FARM_COLLECTIBLE_IDS['Stone Beetle']));
assert(Number.isInteger(FARM_COLLECTIBLE_IDS['CluckCoin']));
assert(![...data.resources,...data.nfts].some(r=>['Stone Beetle','CluckCoin'].includes(r.name)));
assert.equal(data.buds[0]?.key,'buds-1');
assert.equal(data.pets[0]?.key,'pets-1');
assert.equal(data.pets.length,1);
assert(data.nfts.every(r=>r.category==='items'));
assert(!data.nfts.find(r=>r.key==='economies-1'));
assert.equal(data.startAt,start);
assert.equal(data.endAt,end);
assert.deepEqual(makeMarketRanking([]),{startAt:null,endAt:null,nfts:[],resources:[],pets:[],buds:[],rising:{resources:[],nfts:[],pets:[],buds:[]},falling:{resources:[],nfts:[],pets:[],buds:[]}});
assert.equal(makeMarketRanking([row('collectibles-601','Wood',5)],now+7200000).endAt,null);
assert.equal(makeMarketRanking([row('collectibles-601','Wood',5),row('collectibles-602','Stone',1,null,null)]).resources[1].quantity,null);
const price=(name:string,start_price:number|null,end_price:number|null,trades:number|null=null):MarketRankingRow=>({
  ...row('collectibles-'+FARM_COLLECTIBLE_IDS[name],name,trades??0),trades,start_price,end_price
});
const moves=makeMarketRanking([
  price('Wood',0.01,0.02),price('Iron',0.1,0.15),price('Stone',0.03,0.015),
  price('Gold',0.4,0.3),price('Crimstone',0,1),price('Obsidian',1,null),price('Salt',1,1),
  price('Stone Beetle',0.001,100,9999),price('CluckCoin',100,0.001,9999),
  price('Salt Crystal Flower',5,15),{...row('buds-1','unknown',1),start_price:99,end_price:33},{...row('pets-1','unknown',2),start_price:2,end_price:4},
]);
assert.deepEqual(moves.rising.resources.map(r=>r.name),['Wood','Iron']);
assert.equal(moves.rising.resources[0].changePct,100);
assert.deepEqual(moves.falling.resources.map(r=>r.name),['Stone','Gold']);
assert.equal(moves.falling.resources[0].changePct,-50);
assert(!moves.resources.length); // floor movements are not sales
assert.equal(moves.rising.nfts[0]?.name,'Salt Crystal Flower');
assert.equal(moves.falling.buds[0]?.key,'buds-1');
assert.equal(moves.rising.pets[0]?.key,'pets-1');
assert.equal(moves.rising.pets[0]?.changePct,100);
assert(!moves.falling.nfts.some(r=>r.category==='buds'));
assert(![...moves.rising.nfts,...moves.falling.nfts,...moves.nfts].some(r=>['Stone Beetle','CluckCoin'].includes(r.name)));
console.log('rank classification, count, sorting, price movements, exclusions, missing data and freshness checks passed');
