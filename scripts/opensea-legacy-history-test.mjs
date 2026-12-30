import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {normalizeSale, mergeSales, buildCandidates, pendingCandidates, archiveCoverage, retryDelay, BEFORE, CONTRACTS} from './collect-opensea-history.mjs';
const seed=JSON.parse(await readFile(new URL('../src/data/opensea-legacy-sales.json',import.meta.url),'utf8'));
const items=seed.items;
assert.equal(seed.before, BEFORE);
assert.equal(typeof items['wearable:164'].complete,'boolean');
const persisted=items['wearable:164'].sales.find(s=>s.tx==='0x88af7d26e36472768d47f0c8d0fb8fd5cfec561ac9abf5a35ca105dd0fef4efe');
assert.ok(persisted);
const {o,...sale}=persisted;
assert.equal(sale.p,'60000000'); assert.equal(sale.q,1);
assert.ok(items['wearable:164'].sales.length>=9);
const item = { type:'wearable', id:164, name:'Cattlegrim' };
const event = {event_type:'sale', event_timestamp: sale.t, quantity: 1, transaction:sale.tx, nft:{identifier:'164', contract:CONTRACTS.wearable, chain:'polygon'}, payment:{quantity:'60000000',decimals:6,symbol:'USDC.e',token_address:sale.a}};
assert.deepEqual(normalizeSale(event,item),sale);
assert.equal(normalizeSale({...event,event_type:'transfer'},item),null);
assert.equal(normalizeSale({...event,event_timestamp:BEFORE},item),null);
assert.equal(normalizeSale({...event,quantity:0},item),null);
assert.equal(normalizeSale({...event,bundle:true},item),null);
assert.equal(normalizeSale({...event,nft:{...event.nft,identifier:165}},item),null);
assert.equal(normalizeSale({...event,nft:{...event.nft,contract:CONTRACTS.collectible}},item),null);
assert.equal(normalizeSale({...event,payment:{...event.payment,quantity:'0'}},item),null);
assert.equal(mergeSales([sale],[sale]).length,1);
const sameTxDistinct={...sale,p:'70000000'};
assert.equal(mergeSales([sale],[sameTxDistinct]).length,2);
const orderA = {...sale,o:'0x'+'1'.repeat(64)}, orderB={...sale,o:'0x'+'2'.repeat(64)};
assert.deepEqual(mergeSales([sale],[orderA]),[orderA]);
assert.equal(mergeSales([orderA],[orderB]).length,2);
assert.equal(retryDelay('5'),5000);
assert.equal(retryDelay(null),60000);
const origin={data:{'wearable:Cattlegrim':[{chapter:3}],'wearable:Unknown':[{chapter:0}],'collectible:Current':[{chapter:16}],'collectible:Old':[{chapter:8}]}};
const maps={wearable:{Cattlegrim:164,Unknown:165},collectible:{Current:1,Old:2}};
assert.deepEqual(buildCandidates(origin,maps).map(i=>i.key),['wearable:164','collectible:2']);
assert.equal(buildCandidates(origin,maps,true).length,3);
console.log('OpenSea legacy snapshot and normalization tests passed');

// Regression: archival auction lots can identify genuine older NFTs omitted
// from item-origins, but inconsistent IDs/currency sources are never guessed.
const oldLot = {type:'wearable',name:'Missing Old',tokenId:166,chapter:2,startAt:'2023-06-15T01:00:00Z'};
const origin2 = { data:{'wearable:Cattlegrim':[{chapter:3,method:'auctioneer'}],'wearable:Uncertain Old':[{chapter:0,method:'auctioneer'}],'collectible:Cosmetic':[{chapter:1,method:'craft'}]} };
const maps2 = {wearable:{Cattlegrim:164,'Missing Old':166,'Uncertain Old':167},collectible:{Cosmetic:1}};
const candidates = buildCandidates(origin2,maps2,false,[oldLot,{...oldLot,name:'Uncertain Old',tokenId:167,chapter:3},{...oldLot,tokenId:9999},{...oldLot,chapter:9},{...oldLot,startAt:'2025-01-01T00:00:00Z'}]);
assert.deepEqual(candidates.map(x=>x.key),['wearable:166','wearable:164','wearable:167','collectible:1']);
assert.equal(candidates.filter(i=>i.auction).length,3);
const snapshot = {items:{'wearable:164':{name:'Cattlegrim',complete:false,sales:[sale]},'wearable:166':{complete:true,sales:[]},'collectible:1':{unavailable:true,sales:[]}}};
assert.deepEqual(pendingCandidates(candidates,snapshot).map(x=>x.key),['wearable:164','wearable:167']);
assert.deepEqual(pendingCandidates(candidates,snapshot,{'wearable:167':{cursor:'opaque'}}).map(x=>x.key),['wearable:167','wearable:164']);
assert.deepEqual(archiveCoverage(candidates,snapshot),{candidates:4,auctionCandidates:3,complete:1,empty:1,unavailable:1,partial:1,sales:1,excluded:0,unattempted:1,pending:2,next:'wearable:164'});
console.log('Backfill queue and coverage checks passed');

// Exercise the real CLI with a mocked fetch so the test cannot spend a key or
// contact OpenSea. An HTTP 429 must leave the archive untouched and exit after
// exactly one fetch, even when three sale requests were allowed.
const cli = fileURLToPath(new URL('collect-opensea-history.mjs',import.meta.url));
const fetchMock = 'data:text/javascript,'+encodeURIComponent(`let calls=0; globalThis.fetch=async()=>{calls++;return new Response('',{status:429,headers:{'retry-after':'120'}})}; process.on('exit',()=>console.log('MOCK_FETCHES='+calls))`);
const cliEnv = {...process.env,OPENSEA_API_KEY:'synthetic-test-key'};
const limited = spawnSync(process.execPath,['--import',fetchMock,cli,'--ids=wearable:164','--max-requests=3'],{encoding:'utf8',env:cliEnv,timeout:10000});
assert.equal(limited.status,75,limited.stderr);
assert.match(limited.stdout,/MOCK_FETCHES=1/);
assert.match(limited.stderr,/Stopped safely/);
assert.deepEqual(JSON.parse(await readFile(new URL('../src/data/opensea-legacy-sales.json',import.meta.url),'utf8')),seed);
const reporting = spawnSync(process.execPath,['--import',fetchMock,cli,'--report','--anonymous'],{encoding:'utf8',env:cliEnv,timeout:10000});
assert.equal(reporting.status,0,reporting.stderr); assert.match(reporting.stdout,/MOCK_FETCHES=0/);
console.log('CLI rate-limit and offline report checks passed');
