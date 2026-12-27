import assert from 'node:assert/strict';
import { latestFarmFx,farmUsdValue } from '../src/lib/farm-fx';
import { buildFarmProfile,validFarmId, type MarketQuote, type FarmProfile } from '../src/lib/farm-valuation';
import { FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS } from '../src/lib/farm-market-ids.generated';
const now=Date.parse('2026-12-26T20:00:00Z'),at=new Date(now).toISOString();
const quote=(key:string,name:string,floor:number|null,sale:number|null,offer:number|null,listings=1,offers=1):MarketQuote=>({item_key:key,item_name:name,captured_at:at,floor,latest_sale:sale,best_offer:offer,listing_count:listings,offer_count:offers,flower_price:0.08});
assert.equal(FARM_COLLECTIBLE_IDS.Wood,601);
const collection='Tiki Totem', wearable='Chef Apron';
assert.ok(FARM_COLLECTIBLE_IDS[collection]);assert.equal(FARM_WEARABLE_IDS[wearable],16);
const quotes=[
  quote('collectibles-601','Wood',2,3,1),
  quote(`collectibles-${FARM_COLLECTIBLE_IDS[collection]}`,collection,100,90,80),
  quote('wearables-16',wearable,50,45,40),
  quote('buds-7','Bud #7',500,400,null,1,0),
  quote('buds-8','Bud #8',999,999,999), // fulfilled listing, not owned
];
const farm={username:'Example',inventory:{Wood:'10',[collection]:'2',Oil:'5',Egg:'1', 'Duende Cap':'42'},wardrobe:{[wearable]:1},collectibles:{[collection]:[{x:1,y:1}]},bumpkin:{experience:204,skills:{Logger:1},equipped:{shirt:wearable},sessionId:'PRIVATE'},
  buds:{'7':{},'8':{}},pets:{nfts:{}},trades:{listings:{sold:{collection:'buds',fulfilledAt:now,items:{'Bud #8':1}}}},island:{type:'volcano'},vip:{expiresAt:now+1000},balance:'3',coins:100,telegram:{id:123},captcha:{secret:'PRIVATE'}};
const p=buildFarmProfile({id:'1',farm:{farm},capturedAt:at,quotes,marketAvailable:true,ticketName:'Duende Cap',now});
assert.equal(p.totals.floor.gross,770);
assert.equal(p.totals.sale.gross,655);
assert.equal(p.totals.offer.gross,210);
assert.equal(p.totals.floor.missing,1); // unpriced Egg, not Oil
assert.equal(p.totals.offer.missing,2);
assert.equal(p.assets.find(a=>a.name===collection)?.quantity,2);
assert.equal(p.assets.find(a=>a.name===wearable)?.quantity,1);
assert.ok(!p.assets.some(a=>a.name==='Oil'||a.name==='Bud #8'));
assert.equal(p.resourceFee,0.075);
assert.ok(Math.abs((p.totals.floor.net??0)-(20*.925+750*.9))<1e-8);
assert.equal(p.tickets,42);assert.equal(p.balance,3);
assert.ok(!JSON.stringify(p).includes('PRIVATE')&&!JSON.stringify(p).includes('telegram'));
const zeroOffer=buildFarmProfile({id:'1',farm:{...farm,inventory:{Wood:'10'},wardrobe:{},buds:{}},capturedAt:at,marketAvailable:true,quotes:[quote('collectibles-601','Wood',9,3,7,0,0)],now});
assert.equal(zeroOffer.assets[0].prices.floor,null);assert.equal(zeroOffer.assets[0].prices.offer,null);assert.equal(zeroOffer.assets[0].prices.sale,3);
const activeShrine={...farm,vip:{expiresAt:now+10},home:{collectibles:{'Trading Shrine':[{createdAt:now-1000}]}}};
const shrine=buildFarmProfile({id:'1',farm:activeShrine,capturedAt:at,marketAvailable:true,quotes,now});
assert.equal(shrine.resourceFee,0.05);
assert.equal(validFarmId('62559'),true);assert.equal(validFarmId('0'),false);assert.equal(validFarmId('1,2'),false);assert.equal(validFarmId('9007199254740992'),false);
console.log('farm valuation: independent prices, exclusions, no double count, fees, DTO and ID checks OK');

const fx=latestFarmFx([{captured_at:at,usd:0.085},{captured_at:new Date(now-300000).toISOString(),usd:0.07},{captured_at:at,usd:0}],now);
assert.equal(fx?.usdPerFlower,0.085);
assert.ok(Math.abs((farmUsdValue(p.totals.floor.gross,fx)??0)-65.45)<1e-8);
assert.ok(Math.abs((farmUsdValue(p.totals.floor.net,fx)??0)-((p.totals.floor.net??0)*0.085))<1e-8);
assert.equal(farmUsdValue(null,fx),null);assert.equal(farmUsdValue(0,fx),0);
assert.equal(farmUsdValue(10,null),null);
assert.equal(latestFarmFx([{captured_at:new Date(now-86400001).toISOString(),usd:0.1}],now),null);
console.log('farm USD: same current quote for all valuations, rejects missing/stale/invalid quotes');

const limited=buildFarmProfile({id:'1',farm:{...farm,inventory:{Obsidian:'6'},wardrobe:{},buds:{}},capturedAt:at,quotes:[quote('collectibles-663','Obsidian',15,14,13)],marketAvailable:true,now});
const ob=limited.assets.find(a=>a.name==='Obsidian')!;
assert.equal(ob.weeklySaleLimit,1);assert.equal(ob.quantity,6);assert.equal(ob.fee,.1);assert.equal(limited.totals.floor.gross,90);assert.equal(limited.totals.floor.net,81);
