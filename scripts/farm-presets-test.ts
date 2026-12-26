import assert from 'node:assert/strict';
import { buildFarmAnalysis } from '../src/lib/farm-economy';
import { animalsFromFarm,toolsFromFarm,oilFromFarm,fishingFromFarm,compostFromFarm,agingFromFarm,flowersFromFarm,expansionFromFarm,coinsFromFarm,xpBoostsFromFarm,cookingFromFarm,blossomFromFarm,fishAgingFromFarm,crustaceansFromFarm,marvelsFromFarm } from '../src/lib/farm-presets';
import { budBoost } from '../src/lib/animals';
import type { FarmCalculatorSnapshot } from '../src/lib/farm-calculator-data';
const now=Date.parse('2026-12-26T20:00:00Z');
const f={inventory:{Artist:'1','Green Thumb':1,Walrus:1,'Ancient Rod':1,'Bale Economy':1},wardrobe:{Pan:1,'Master Chef\'s Cleaver':1},faction:{name:'goblins'},island:{type:'volcano'},season:{season:'winter'},sculptures:{'Salt Sculpture':{level:5}},bumpkin:{sessionId:'SECRET_EXCLUDE',skills:{'Frugal Miner':3,"Feller's Discount":2,'Fishy Chance':2,'Blossom Bonding':1,'Munching Mastery':3,'Efficient Bin':2,'Ager':1,'Coin Swindler':3,'Speedy Aging':2,'Fish Smoking':1},equipped:{a:'Oil Overalls',b:'Goblin Medallion',c:'Turd Topper'},experience:1000},
 farmHands:{bumpkins:{a:{equipped:{x:'Ancient Rod',y:'Pan',z:'Salt Bottle Onesie'}}}},
 collectibles:{Walrus:[{coordinates:{x:1,y:2}}],Alba:[{coordinates:{x:0,y:0},readyAt:now+1000}],'Soil Krabby':[{coordinates:{x:0,y:1}}],'Grain Grinder':[{coordinates:{x:0,y:2}}],'Royal Crab Pot':[{coordinates:{x:0,y:3}}],'Winged Vase':[{coordinates:{x:0,y:4}}],'Navigation Table':[{coordinates:{x:0,y:5}}],'Moth Shrine':[{coordinates:{x:0,y:6},createdAt:now-1000}],Butterfly:[{coordinates:{x:0,y:7}}],'Chicken Coop':[{coordinates:{x:0,y:8}}],'Bantam Shrine':[{coordinates:{x:0,y:9},createdAt:now-1000}]},
 buds:{a:{coordinates:{x:0,y:0},type:'Retreat',stem:'No Stem',aura:'Green'},b:{coordinates:{x:1,y:0},type:'Cave',stem:'Egg Head',aura:'Mythical'},c:{type:'Retreat',stem:'Egg Head',aura:'Mythical'}},barn:{animals:{a:{type:'Cow'}}},henHouse:{animals:{a:{type:'Chicken'},b:{type:'Chicken'}}}};
const a=buildFarmAnalysis(f,[],[],.15,now);
const s:FarmCalculatorSnapshot={...a.calculator,id:'123',name:'test',capturedAt:new Date(now).toISOString(),vip:true,island:'volcano',xp:1000,level:5,ascension:0,coins:100};
assert(!JSON.stringify(s).includes('SECRET_EXCLUDE'));
assert(!JSON.stringify(s).includes('coordinates'));
assert(!s.placed.includes('Alba'));assert(!s.placed.includes('Moth Shrine'));assert(s.temporary.includes('Moth Shrine'));
assert(s.equipped.includes('Ancient Rod'));assert(s.equipped.includes('Pan'));assert.equal(s.animalCounts.Chicken,2);assert.equal(s.stocks.Wood,0);assert.equal(s.stocks.Iron,0);assert.equal(s.saltSculptureLevel,5);
assert.equal(toolsFromFarm(s).frugalMiner,3);assert.equal(toolsFromFarm(s).fellersDiscount,2);assert.equal(toolsFromFarm(s).saltSculpture,true);assert.equal(oilFromFarm(s).oilOveralls,true);
assert.equal(coinsFromFarm(s).coinSwindler,3);assert.equal(coinsFromFarm(s).greenThumbLegacy,true);
assert.equal(fishingFromFarm(s).walrus,true);assert.equal(fishingFromFarm(s).alba,false);assert.equal(fishingFromFarm(s).ancientRod,true);assert.equal(fishingFromFarm(s).fishyChance,2);
assert.equal(compostFromFarm(s).efficientBin,2);assert.equal(compostFromFarm(s).turdTopper,true);assert.equal(compostFromFarm(s).soilKrabby,true);
assert.equal(agingFromFarm(s).ager,1);assert.equal(agingFromFarm(s).saltBottleOnesie,true);
assert.equal(flowersFromFarm(s).butterfly,true);assert.equal(flowersFromFarm(s).mothShrine,false);
assert.equal(xpBoostsFromFarm(s).pan,true);assert.equal(xpBoostsFromFarm(s).munchingMasteryRank,3);assert.equal(xpBoostsFromFarm(s).grainGrinder,true);assert.equal(cookingFromFarm(s).factionMedallion,true);assert.equal(cookingFromFarm(s).chefsCleaver,false); // wardrobe alone does not count
assert.equal(expansionFromFarm(s).vip,true);assert.equal(blossomFromFarm(s),1);
assert.equal(crustaceansFromFarm(s).royalCrabPot,true);assert.equal(marvelsFromFarm(s).navigationTable,true);
assert.equal(fishAgingFromFarm(s).sculpture,5);assert.equal(fishAgingFromFarm(s).vase,true);
const animal=animalsFromFarm(s);assert.equal(animal.items['Chicken Coop'],true);assert.equal(animal.items['Bantam Shrine'],undefined);assert.equal(budBoost('Egg',animal),1);assert.equal(budBoost('Milk',animal),.24);
console.log('farm presets: permanent vs temporary, owned vs equipped, helpers, ranks, multiple Buds, private fields, existing calculators OK');
