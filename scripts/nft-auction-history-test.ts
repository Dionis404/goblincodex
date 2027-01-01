import assert from 'node:assert/strict';
import { estimateNftAuctionToday, summarizeNftAuction, type AuctionArchiveRow } from '../src/lib/nft-auction-history';
import { chapterForOrigin, MARKETPLACE_LAUNCH } from '../src/lib/chapters';
import { getOrigins } from '../src/lib/item-origins';
const base: AuctionArchiveRow = { auction_id: 'sample', start_at: '2026-12-01T00:00:00Z', end_at: '2026-12-01T00:10:00Z', supply: 2, sfl_price: '1', ingredients: {}, my_status: 'complete', result_supply: 2, participant_count: 3, historical_usd: '.1', leaderboard: [{ rank: 3, sfl: 100 }, { rank: 1, sfl: 200 }, { rank: 2, sfl: 150 }] };
const result = summarizeNftAuction(base);
assert.equal(result.winningRank, 2);
assert.deepEqual(result.winning, [{ currency: 'SFL / FLOWER', amount: 150 }]);
assert.equal(result.historicalUsd, 15);
assert.deepEqual(result.opening, [{ currency: 'SFL / FLOWER', amount: 1 }]);
assert.equal(summarizeNftAuction({ ...base, my_status: null }).result, 'missing');
assert.equal(summarizeNftAuction({ ...base, participant_count: 0 }).result, 'no-bids');
assert.equal(summarizeNftAuction({ ...base, leaderboard: [{ rank: 1, sfl: 200 }] }).result, 'incomplete');
assert.equal(summarizeNftAuction({ ...base, historical_usd: null }).historicalUsd, null);
assert.equal(summarizeNftAuction({ ...base, participant_count: 1 }).winningRank, 1);
const gems = summarizeNftAuction({ ...base, sfl_price: 0, ingredients: { Gem: 1 }, leaderboard: [{ rank: 2, sfl: 0, items: { Gem: 100 }, tickets: 100 }] });
assert.deepEqual(gems.winning, [{ currency: 'Gem', amount: 100 }]);
assert.equal(gems.historicalUsd, null);
assert.ok(estimateNftAuctionToday(gems.winning!)! > 0);
const tickets = summarizeNftAuction({ ...base, sfl_price: 0, ingredients: { 'Duende Cap': 1 }, leaderboard: [{ rank: 2, items: { 'Duende Cap': 1200 }, tickets: 1200 }] });
assert.equal(estimateNftAuctionToday(tickets.winning!, 0.1), null);
assert.equal(tickets.historicalUsd, null);
assert.equal(estimateNftAuctionToday(result.winning!, 0.08), 12);
assert.equal(estimateNftAuctionToday(result.winning!), null);
const cattlegrim = getOrigins('wearable', 'Cattlegrim');
assert.equal(cattlegrim[0].method, 'auctioneer');
assert.equal(chapterForOrigin(cattlegrim[0].chapter)?.order, 3);
assert.equal(chapterForOrigin('chapter-bull-run')?.order, MARKETPLACE_LAUNCH.chapter);
assert.equal(MARKETPLACE_LAUNCH.date, '2024-12-16');
console.log('NFT auction archive: 20 checks passed');

import { getLegacyAuctions, legacyAuctionSource } from '../src/lib/nft-legacy-history';
import { getOpenSeaArchive, normalizeOpenSeaSale } from '../src/lib/nft-opensea-history';
const legacyCattlegrim = getLegacyAuctions('wearable','Cattlegrim');
assert.equal(legacyCattlegrim.length,8);
assert.equal(legacyCattlegrim.reduce((n,r)=>n+r.supply,0),200);
assert.equal(legacyCattlegrim.filter(r=>r.minimum!==null).length,0);
assert.equal(legacyCattlegrim.filter(r=>r.currency==='SFL').length,4);
assert.equal(legacyAuctionSource(3),'https://sfl.world/info/auctions/s03');
assert.equal(getLegacyAuctions('collectible','Cattlegrim').length,0);
const pan = getLegacyAuctions('wearable','Pan');
assert.deepEqual(pan.filter(a=>a.currency==='SFL').map(a=>a.minimum),[5082,4578,4185,3636,2800]);
assert.ok(pan.filter(a=>a.currency==='SFL').every(a=>a.historicalUsd!==null&&a.fxTimestamp!==null));
assert.equal(getLegacyAuctions('wearable','Cattlegrim',[{...result,startAt:legacyCattlegrim[0].startAt,supply:25}]).length,7);
const sea = getOpenSeaArchive('wearable','Cattlegrim')!;
assert.ok(sea.count>=9);
const firstKnown = sea.sales.find(a=>a.tx==='0x88af7d26e36472768d47f0c8d0fb8fd5cfec561ac9abf5a35ca105dd0fef4efe')!;
assert.equal(firstKnown.perItem,60);
assert.ok(firstKnown.historicalUsd!==null&&Math.abs(firstKnown.historicalUsd!-60)<1);
assert.ok(sea.sales.some(a=>a.currency==='WETH'&&a.historicalUsd!>0));
assert.ok(sea.sales.some(a=>a.currency==='MATIC'&&a.historicalUsd!>0));
assert.equal(getOpenSeaArchive('collectible','Cattlegrim'),null);
assert.equal(normalizeOpenSeaSale({t:1734307200,tx:sea.sales[0].tx,q:1,p:'1',d:6,s:'USDC.e'}),null);
assert.equal(normalizeOpenSeaSale({t:1696096233,tx:sea.sales[0].tx,q:2,p:'1000000',d:6,s:'USDC.e',a:'0x2791bca1f2de4661ed88a30c99a7a9449aa84174'})?.perItem,.5);
console.log('Legacy auction and OpenSea archive checks passed');
import legacySnapshot from '../src/data/legacy-auctions.json';
assert.equal(legacySnapshot.items.length,498);
assert.equal(legacySnapshot.items.filter(a=>a.minimum!==null).length,124);
assert.equal(legacySnapshot.items.filter(a=>a.historicalUsd!==null).length,54);
assert.equal(new Set(legacySnapshot.items.map(a=>[a.type,a.tokenId,a.startAt,a.supply].join(':'))).size,498);
assert.ok(legacySnapshot.items.every(a=>a.minimum===null || a.minimum>0));
assert.ok(legacySnapshot.items.filter(a=>a.historicalUsd!==null).every(a=>a.currency==='SFL' && a.fxTimestamp!==null && Math.abs(a.fxTimestamp-Date.parse(a.startAt)/1000)<86400));

await import('./auction-treasury-test');
// A fully issued collectible can still have treasury stock after historical
// auctions: never treat on-chain issuance as an auction sale or subtract it
// from verified historical lots.
const { polygonSupply, polygonMintHeadroom, treasuryBalance, seededTreasurySnapshot } = await import('../src/lib/auction-treasury');
const cattlegrimSupply = { type:'wearable', name:'Cattlegrim', total:210 };
assert.equal(polygonSupply(cattlegrimSupply,seededTreasurySnapshot),210);
assert.equal(polygonMintHeadroom(cattlegrimSupply,seededTreasurySnapshot),0);
assert.equal(treasuryBalance(cattlegrimSupply,seededTreasurySnapshot),1);
assert.equal(legacySnapshot.items.filter(a=>a.type==='wearable'&&a.name==='Cattlegrim').reduce((n,a)=>n+a.supply,0),200);

// Run the compact card regression in CI, including removal of the speculative reserve estimate.
await import("./auction-forecast-card-test");

await import("./auction-raffles-test");
await import("./delivery-analytics-test");
await import("./delivery-crafting-fallback-test");
await import("./delivery-pet-energy-test");
await import("./delivery-market-identity-test");
await import("./workshop-test");
await import("./farm-operations-test");
await import("./delivery-totals-test");
await import("./delivery-npc-history-test");
await import("./delivery-variants-test");

// Includes historical gross cost per ticket when old cash rewards are incomplete.
await import("./poppy-board-test");

// Poppy NPC coin values and recursive fish processing are covered above.

// Potion House historical-score calibration regression included above.

// Digging costs stay in the net estimate; no guaranteed random loot revenue.
await import("./chore-economics-test");

// Delivery and Chore share a portrait manifest. Validate that no asset
// filename or rendered outfit is accidentally reused for a different NPC.
const {NPC_PORTRAITS,NPC_PORTRAIT_RENDER_URLS}=await import('../src/lib/npc-portraits.generated');
assert.deepEqual(Object.keys(NPC_PORTRAITS).sort(),Object.keys(NPC_PORTRAIT_RENDER_URLS).sort());
assert.equal(new Set(Object.values(NPC_PORTRAITS)).size,Object.keys(NPC_PORTRAITS).length);
assert.equal(new Set(Object.values(NPC_PORTRAIT_RENDER_URLS)).size,Object.keys(NPC_PORTRAITS).length);

// Cave plot statuses and exact solver regressions.
await import("./cave-test");
await import("./cave-manual-marks-test");
await import("./cave-mark-picker-test");
await import("./farm-auto-import-test");
