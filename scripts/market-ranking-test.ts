import assert from 'node:assert/strict';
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
]);
assert.deepEqual(data.resources.map(r=>r.trades),[20,14]);
assert(data.nfts.find(r=>r.key==='buds-1'));
assert(!data.nfts.find(r=>r.key==='economies-1'));
assert.equal(data.startAt,start);
assert.equal(data.endAt,end);
assert.deepEqual(makeMarketRanking([]),{startAt:null,endAt:null,nfts:[],resources:[]});
assert.equal(makeMarketRanking([row('collectibles-601','Wood',5)],now+7200000).endAt,null);
assert.equal(makeMarketRanking([row('collectibles-601','Wood',5),row('collectibles-602','Stone',1,null,null)]).resources[1].quantity,null);
console.log('rank classification, count, sorting, missing data and freshness checks passed');
