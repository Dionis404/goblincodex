import assert from 'node:assert/strict';
import { buildFarmAnalysis } from '../src/lib/farm-economy';
import { FARM_COLLECTIBLE_IDS } from '../src/lib/farm-market-ids.generated';
import { farmUsdValue } from '../src/lib/farm-fx';
import type { MarketQuote } from '../src/lib/farm-valuation';
const now=Date.parse('2026-12-26T20:00:00Z'),at=new Date(now).toISOString();
const quote=(name:string,floor:number,sale:number):MarketQuote=>({item_key:'collectibles-'+FARM_COLLECTIBLE_IDS[name],item_name:name,captured_at:at,floor,latest_sale:sale,best_offer:null,listing_count:1,offer_count:0,flower_price:0.085});
const q=[quote('Wood',0.1,0.1),quote('Stone',0.1,0.1),quote('Potato',0.001,0.001)];
const farm={
  inventory:{Wood:10,Oil:2,Logger:1,'Basic Land':5},wardrobe:{'Goblin Shield':1},
  bumpkin:{skills:{"Lumberjack's Extra":1,'Tough Tree':1},equipped:{},sessionId:'PRIVATE'},
  farmHands:{bumpkins:{a:{equipped:{secondaryTool:'Goblin Shield'}}}},
  faction:{name:'goblins',points:10},island:{type:'volcano'},
  collectibles:{'Foreman Beaver':[{coordinates:{x:1,y:1}}], 'Tiki Totem':[{readyAt:now+1000,coordinates:{x:1,y:2}}]},
  buds:{'1':{coordinates:{x:0,y:0},type:'Woodlands',stem:'No Stem',aura:'No Aura'},'2':{type:'Woodlands',stem:'Tree Hat',aura:'Mythical'}},
  trees:{a:{x:0,y:0,tier:2,multiplier:4,wood:{baseDurationMs:7200000}},b:{x:1,y:1,removedAt:now,wood:{baseDurationMs:7200000}},c:{x:2,y:2,wood:{baseDurationMs:0}}},
  stones:{a:{x:0,y:0,stone:{baseDurationMs:14400000}}},
  crops:{a:{x:0,y:0,crop:{name:'Potato'}},b:{x:1,y:1}},barn:{animals:{a:{type:'Cow'}}},henHouse:{animals:{b:{type:'Chicken'}}},
  beehives:{a:{x:0,y:0,removedAt:now}},choreBoard:{chores:{a:{name:'Harvest',completedAt:now}}},
  delivery:{fulfilledCount:14,orders:[{from:'gambit',readyAt:now-1,items:{Wood:2},reward:{sfl:1}},{from:'gambit',readyAt:now-1,items:{'Unknown Fish':1},reward:{sfl:5}}]},
  farmActivity:{'SFL Earned':123,'FLOWER Spent':5}
};
const catalog=[{name:'Foreman Beaver',type:'collectible',boosts:[{shortDescriptionRu:'Бесплатная рубка'}]},{name:'Goblin Shield',type:'wearable',boosts:[{shortDescriptionRu:'+0,25 ресурсов'}]},{name:'Tiki Totem',type:'collectible',boosts:[{shortDescriptionRu:'+0,1 дерева'}]}];
const a=buildFarmAnalysis(farm,q,catalog,.075,now);
const wood=a.economy.production[0];
assert.equal(wood.nodes,2);assert.equal(wood.covered,2);
assert.ok(Math.abs((wood.quantity??0)-274.8)<1e-8,JSON.stringify(wood));
assert.equal(wood.boosts.normalHours,1);assert.equal(wood.boosts.regular,1.75);assert.equal(wood.boosts.expected,2.19);assert.equal(wood.cost,0);assert.ok(Math.abs((wood.net??0)-25.419)<1e-8);
assert.ok(a.bonuses.some(b=>b.name==='Goblin Shield'&&b.kind==='wearable'));
assert.ok(!a.bonuses.some(b=>b.name==='Tiki Totem'));
assert.equal(a.bonuses.find(b=>b.kind==='bud'&&b.name==='Древесина')?.label,'Bud #1 · Woodlands');
assert.equal(a.economy.tracked.flowerEarned,123);
assert.equal(a.economy.delivery[0].ready,true);
assert.ok(Math.abs((a.economy.delivery[0].profit??0)-.8)<1e-8);
assert.equal(a.economy.delivery[1].profit,null);
assert.equal(a.world.fields[0].name,'Potato');assert.equal(a.world.emptyPlots,1);
assert.equal(a.world.animals.length,2);assert.equal(a.world.chores[0].done,true);
assert.ok(a.otherInventory.some(x=>x.name==='Oil'));
assert.equal(a.economy.infrastructure.find(x=>x.label==='Ульи')?.count,0);
assert.ok(!JSON.stringify(a).includes('PRIVATE'));
assert.equal(farmUsdValue(-10,{usdPerFlower:.1,capturedAt:at}),-1);
console.log('farm economy: global & ranked boosts, equipped helpers, placed Bud, excluded removed nodes, instant cycles use normal model, tool costs, deliveries, world and inventory OK');
