import assert from 'node:assert/strict';
import {deliveryQuoteKey,deliveryWearableName,inventoryMarketTradeable} from '../src/lib/market-item-identity';
import {deliveryUnits,discoveredCraftRecipes,saleTotal} from '../src/lib/delivery-production';
import {poppyMarket} from '../src/lib/poppy-board';
import {optimizerMarketIdentity} from '../src/lib/farm-optimizer-market';
import type {MarketQuote} from '../src/lib/farm-valuation';
const at=Date.UTC(2027,0,1);
assert.equal(deliveryQuoteKey('Axe'),'collectibles-301');
assert.equal(deliveryQuoteKey('Parsnip'),'collectibles-208');
assert.equal(deliveryQuoteKey(deliveryWearableName('Axe')),'wearables-44');
assert.equal(deliveryQuoteKey(deliveryWearableName('Parsnip')),'wearables-56');
assert.equal(inventoryMarketTradeable('Axe',at),false);
assert.equal(inventoryMarketTradeable(deliveryWearableName('Axe'),at),true);
assert.equal(inventoryMarketTradeable('Parsnip',at),true);
const quote=(item_key:string,item_name:string,floor:number,best_offer:number):MarketQuote=>({item_key,item_name,floor,best_offer,latest_sale:floor,listing_count:1,offer_count:1,captured_at:new Date(at).toISOString(),flower_price:null});
const prices=poppyMarket([
 quote('wearables-44','Axe',20.5,.0011),
 quote('wearables-56','Parsnip',489,450),
 quote('collectibles-208','Parsnip',.015399,.014),
 quote('collectibles-602','Stone',.02,.019),
]);
assert.equal(prices.buy.Parsnip,.015399);
assert.equal(prices.buy['wearable:Parsnip'],489);
assert.equal(prices.buy['wearable:Axe'],20.5);
assert.equal(prices.buy.Axe,undefined);
// Even if a caller accidentally supplies a $20.5 wardrobe quote under Axe,
// non-tradable tools must use the game recipe, not any market listing.
const unit=deliveryUnits({buy:{...prices.buy,Axe:20.5},offers:{...prices.offers,Axe:.0011}},1000,at);
assert.equal(unit('Axe').buy,.02);
assert.equal(saleTotal(unit('Axe').sale),0);
assert.equal(unit('Axe').note,'Инструмент без бонусов');
assert.equal(unit('Parsnip').buy,.015399);
assert.equal(unit('wearable:Axe').buy,20.5);
assert.equal(unit('wearable:Parsnip').buy,489);
assert.equal(optimizerMarketIdentity('Parsnip',at).key,'collectibles-208');
assert.equal(optimizerMarketIdentity('Parsnip',at).tradeable,true);
assert.equal(optimizerMarketIdentity('Axe',at).key,'wearables-44'); // a wardrobe-only optimizer entry, not a resource
assert.equal(optimizerMarketIdentity('Chef Hat',at).key,'wearables-25');
const layout=[{collectible:'Axe'},{wearable:'Axe'},null,null,null,null,null,null,null];
const craft=discoveredCraftRecipes([{name:'Doll',ingredients:layout,count:1}]);
assert.deepEqual(craft.Doll.items,{Axe:1,'wearable:Axe':1});
assert.ok(Math.abs(deliveryUnits(prices,1000,at,craft)('Doll').buy!-20.52)<1e-8);
// No fallback to a namesake wearable if the inventory quote is missing.
assert.equal(poppyMarket([quote('wearables-56','Parsnip',489,450)]).buy.Parsnip,undefined);
console.log('Inventory/wearable identity: Axe tool, Parsnip crop, mixed recipe, optimizer and Poppy/Chore market passed');
// Reproduce Bert's actual 3 Acorn + 20 Axe + 25 Stone order, including
// the mistaken wearable quotes. The plain Axe must cost 20 coins each.
import {makeDeliveryValuer,DELIVERY_PRICE_NAMES} from '../src/lib/delivery-analytics';
const basketPrices=Object.fromEntries(DELIVERY_PRICE_NAMES.map(n=>[n,.01]));
Object.assign(basketPrices,{Axe:20.5,Parsnip:.015399,Stone:.02});
const valuer=makeDeliveryValuer(basketPrices,basketPrices,at);
const bert=valuer.value({npc:'bert',kind:'tickets',at:new Date(at).toISOString(),items:{Acorn:3,Axe:20,Stone:25},reward:7,minReward:7,maxReward:7,count:1});
assert.ok(bert.cost!==null&&bert.cost>0&&bert.cost<5);
assert.ok(Math.abs(bert.perTicket!-bert.cost!/7)<1e-10);
assert.equal(bert.sale!.fixed,0);
assert.ok(bert.estimates.some(s=>s.startsWith('Axe: Инструмент')));
console.log('Bert basket: normal tool cost and no wearable sale value');
