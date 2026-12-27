import assert from 'node:assert/strict';
import {buildResourceSummaries,MARKET_RESOURCE_KEYS,type ResourceSummaryRow} from '../src/lib/market-resource-summary';
const key=(name:string)=>MARKET_RESOURCE_KEYS.find(x=>x.name===name)!.key;
const end=new Date(),start=new Date(end.getTime()-86400000);
const row=(name:string,p:Partial<ResourceSummaryRow>={}):ResourceSummaryRow=>({
 item_key:key(name),requested_at:start,end_at:end,complete:true,start_floor:10,start_sale:9,start_listing_count:5,end_floor:12,end_sale:11,end_listing_count:5,...p,
});
const a=buildResourceSummaries([row('Wood'),row('Stone',{end_floor:8}),row('Iron',{end_floor:10}),
 row('Gold',{start_floor:null}),row('Salt',{end_floor:20,end_listing_count:0,start_sale:10,end_sale:12}),
 row('Obsidian',{end_floor:null,end_sale:null}),row('Crimstone',{start_floor:40,start_listing_count:0})],24);
const f=(name:string)=>a.items.find(r=>r.name===name)!;
assert.equal(f('Wood').changePct,20);assert.equal(f('Stone').changePct,-20);assert.equal(f('Iron').changePct,0);
assert.equal(f('Gold').changePct,null);assert.equal(f('Salt').source,'sale');assert.equal(f('Salt').price,12);assert.equal(f('Salt').changePct,20);
assert.equal(f('Obsidian').price,null);assert.equal(f('Crimstone').changePct,null);
assert.equal(buildResourceSummaries([row('Wood',{complete:false})],2160).items.find(x=>x.name==='Wood')!.changePct,null);
assert.equal(buildResourceSummaries([],24).endAt,null);
assert(a.items.length>=70);assert(MARKET_RESOURCE_KEYS.some(r=>r.name==='Obsidian'));
console.log('PASS: full catalog, matching price series, correct positive/negative/zero, unavailable coverage and weekly resources.');
