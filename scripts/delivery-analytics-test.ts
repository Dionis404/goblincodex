import assert from 'node:assert/strict';
import {aggregateMoneySample,makeDeliveryValuer,dailyDeliveryHistory,normalizeBasket,type DeliveryObservation} from '../src/lib/delivery-analytics';
const at='2026-12-30T12:00:00.000Z';
const observations=aggregateMoneySample([
 {npc:'blacksmith',items:{Wood:25},coins:100,flower:null,count:2},
 {npc:'blacksmith',items:{Wood:25},coins:200,flower:null,count:1},
 {npc:'blacksmith',items:{Wood:30},coins:400,flower:null,count:1},
 {npc:'grimbly',items:{Wood:25},coins:null,flower:1,count:2},
 {npc:'invalid',items:{Wood:-1},coins:1,flower:null,count:1},
 {npc:'mixed',items:{Wood:1},coins:1,flower:1,count:1},
],at);
assert.equal(observations.length,3); assert.equal(observations[0].count,3);assert.ok(Math.abs(observations[0].reward-400/3)<1e-8);
assert.equal(normalizeBasket({Wood:0}),null);
const valuer=makeDeliveryValuer({Wood:0.02,Sunflower:.001,Potato:.002,Carrot:.01});
const ticket:DeliveryObservation={kind:'tickets',npc:'tywin',items:{Wood:25},at,count:10,reward:10,minReward:10,maxReward:10};
assert.equal(valuer.value(ticket).cost,.5);assert.equal(valuer.value(ticket).perTicket,.05);
const missing=valuer.value({...ticket,items:{Iron:1}});assert.equal(missing.cost,null);assert.equal(missing.perTicket,null);
const f=valuer.value(observations[2]);assert.equal(f.cost,.5);assert.equal(f.profit,.5);
const hist=dailyDeliveryHistory([valuer.value(ticket),missing]);assert.equal(hist[0].priced,10);assert.equal(hist[0].count,20);assert.equal(hist[0].perTicket,.05);
const legacy=valuer.value({...observations[0],items:null});assert.equal(legacy.cost,null);assert.equal(legacy.profit,null);
console.log('delivery analytics regression: OK');

import fs from 'node:fs';
import {NPC_PORTRAITS,NPC_PORTRAIT_RENDER_URLS} from '../src/lib/npc-portraits.generated';
for(const npc of ['bert','betty','blacksmith','corale','cornwell','finley','finn','gambit','gordo','grimbly','grimtooth','grubnuk','guria','jester','miranda','old salty','peggy','pharaoh',"pumpkin' pete",'raven','tango','timmy','tywin','victoria']) assert.ok(NPC_PORTRAITS[npc],npc);
for(const [npc,stem] of Object.entries(NPC_PORTRAITS)){const url=NPC_PORTRAIT_RENDER_URLS[npc];assert.match(url,/^https:\/\/animations\.sunflower-land\.com\/bumpkin_image\/0_v1_0_[0-9_]+\/100$/);const file=fs.readFileSync(new URL('../public/sprites/npcs/'+stem+'.webp',import.meta.url));assert.equal(file.subarray(8,12).toString(),'WEBP');}
console.log('delivery NPC portrait assets: OK');
import {deliveryUnits,discoveredCraftRecipes,saleTotal} from '../src/lib/delivery-production';
const layout=[{collectible:'Doll'},{collectible:'Gold'},null,null,null,null,null,null,null];
const craft=discoveredCraftRecipes([{name:'Gilded Doll',ingredients:layout,count:3}]);
assert.deepEqual(craft['Gilded Doll'].items,{Doll:1,Gold:1});
assert.deepEqual(discoveredCraftRecipes([{name:'Gilded Doll',ingredients:layout,count:3},{name:'Gilded Doll',ingredients:[{collectible:'Wood'},...layout.slice(1)],count:1}]),{});
const units=deliveryUnits({buy:{Feather:.01,Wool:.03,'Merino Wool':.05,Grape:.02,Rice:.04,Dewberry:.1,Duskberry:.3,Lemon:.2,Apple:.1,Gold:.25},
offers:{Feather:.008,Wool:.02,'Merino Wool':.04,Grape:.015,Rice:.03,Dewberry:.08,Duskberry:.25,Lemon:.15,Apple:.08,Gold:.2}},1000,Date.parse('2026-12-30T00:00:00Z'),craft);
assert.ok(units('Hermit Crab').buy!==null);
assert.ok(Math.abs(units('Hermit Crab').buy!-(.25+.05+.09+.1))<1e-8);
assert.ok(Math.abs(units('Garden Eel').buy!-(.5+.1+.5+.3))<1e-8);
assert.ok(saleTotal(units('Hermit Crab').sale)!>0);
assert.equal(units('Acorn').buy,null);
assert.equal(saleTotal(units('Acorn').sale),null);
assert.ok(units('Acorn').sale.missing.length);
assert.ok(Math.abs(saleTotal({bulk:1,fixed:1,missing:[],excluded:[]},.075)!-1.825)<1e-10);
console.log('delivery production and sale scenario: OK');

