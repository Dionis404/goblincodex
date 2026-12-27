import assert from 'node:assert/strict';
import {treasureCoins,NO_DIG_BOOSTS,digToolCost,digLootValue,collectDigLoot,remainingFormationLoot,estimateDigNet,profitableDigTargets,type DigPriceInputs} from '../src/lib/digging-economics';
import {projectDigging,type DigCell} from '../src/lib/sfl-digging';
const p:DigPriceInputs={rate:1000,buy:n=>({Wood:.01,Stone:.02,Crimstone:.5,Leather:.04}[n]??null),oil:.1,sale:n=>n==='Wood'?.008:null,fee:.075};
assert.equal(treasureCoins('Pearl',NO_DIG_BOOSTS),3750);
assert.equal(treasureCoins('Clover Coin',{...NO_DIG_BOOSTS,camel:true,treasureMap:true}),300);
assert.equal(treasureCoins('Wood',NO_DIG_BOOSTS),null);
const shovel=digToolCost('Sand Shovel',NO_DIG_BOOSTS,p),drill=digToolCost('Sand Drill',NO_DIG_BOOSTS,p);
assert.equal(shovel.coins,20);assert(Math.abs(shovel.flower!-.06)<1e-10);assert(Math.abs(shovel.coinEquivalent!-60)<1e-10);
assert(Math.abs(drill.flower!-.71)<1e-10);
assert.equal(digToolCost('Sand Shovel',{...NO_DIG_BOOSTS,artist:true},p).coins,18);
assert.equal(digToolCost('Sand Shovel',{...NO_DIG_BOOSTS,ancientShovel:true},{...p,rate:null}).flower,0);
assert.equal(digToolCost('Sand Drill',NO_DIG_BOOSTS,{...p,oil:null}).flower,null);
const d=projectDigging({desert:{digging:{patterns:['ARTEFACT_ONE'],grid:[{x:0,y:0,tool:'Sand Shovel',items:{'Clover Coin':2}},[{x:0,y:1,tool:'Sand Drill',items:{'Camel Bone':3}},{x:0,y:2,tool:'Sand Drill',items:{Wood:2}}]]}}},[],[])!;
assert.deepEqual(d.toolUses,{shovel:1,drill:1,unknown:0});
assert.deepEqual(collectDigLoot(d.holes),[{name:'Clover Coin',amount:2},{name:'Camel Bone',amount:3},{name:'Wood',amount:2}]);
const found=digLootValue(collectDigLoot(d.holes),NO_DIG_BOOSTS,p);
assert.equal(found.coins,430);assert(Math.abs(found.flower!-(.430+.016*.925))<1e-10);
assert.deepEqual(remainingFormationLoot(d.patterns,'Clover Coin',d.holes),[{name:'Camel Bone',amount:1}]);
assert(Math.abs(estimateDigNet(found,1,1,shovel,drill).net!-(found.flower!-.77))<1e-10);
assert.equal(digLootValue([{name:'Unknown',amount:1}],NO_DIG_BOOSTS,p).flower,null);
const cells:DigCell[]=[
 {x:0,y:0,status:'sure',prediction:'Clam Shell'},
 {x:1,y:0,status:'sure',prediction:'Vase'},
 {x:2,y:0,status:'sure',prediction:'Camel Bone'},
 {x:3,y:0,status:'sure'},
 {x:4,y:0,status:'sure',prediction:'Unknown'},
 {x:5,y:0,status:'found',item:'Pearl'},
 {x:6,y:0,status:'possible',prediction:'Pearl'},
 {x:7,y:0,status:'sure',prediction:'Wood'},
 {x:8,y:0,status:'sure',prediction:'Clover Coin'},
];
const boosts={...NO_DIG_BOOSTS,treasureMap:true};
const targets=profitableDigTargets(cells,boosts,p,shovel);
assert.deepEqual(targets.profitable.map(x=>x.cell.prediction),['Clam Shell','Clover Coin']);
assert.equal(targets.unprofitable,3);assert.equal(targets.unknown,2);
assert(Math.abs(targets.profitable[0].coinEquivalent!-390)<1e-10);
const free=digToolCost('Sand Shovel',{...boosts,ancientShovel:true},p);
assert.equal(profitableDigTargets(cells,{...boosts,ancientShovel:true},p,free).profitable.length,5);
const unpriced=profitableDigTargets(cells,boosts,p,{...shovel,flower:null});
assert.equal(unpriced.profitable.length,0);assert.equal(unpriced.unknown,7);
console.log('digging economics tests passed');
