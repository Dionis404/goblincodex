import assert from 'node:assert/strict';
import {EMPTY_SETUP} from '../src/lib/sfl-growing';
import {DEFAULT_OPTIONS,evaluatePortfolio,farmPlan,plannedCycles,type PlanEntry} from '../src/lib/farm-optimizer';
import {cycleRow,NO_ANIMAL_BOOSTS,type AnimalType} from '../src/lib/animals';
import type {OptimizerMarket} from '../src/lib/farm-optimizer-market';
import type {FarmCalculatorSnapshot} from '../src/lib/farm-calculator-data';
import {buildFarmAnalysis} from '../src/lib/farm-economy';
const stamp=Date.parse('2026-12-30T12:00:00Z');
const q=(v:number)=>({floor:v,sale:v,offer:v,average:v,averageFloor:v,capturedAt:new Date(stamp).toISOString(),tradeable:true});
const market:OptimizerMarket=Object.fromEntries(['Sunflower','Potato','Corn','Wheat','Barley','Egg','Feather','Milk','Leather','Wool','Merino Wool','Truffle','Pig Bristles','Rice','Apple','Lemon'].map((n,i)=>[n,q(i===0?.002:i===1?.01:1)]));
const prices=Object.fromEntries(Object.entries(market).map(([n,m])=>[n,m.floor]));
const opts={...DEFAULT_OPTIONS,visits:0,schedule:undefined,restock:undefined,animalLoves:0,fee:.075,coinRate:100};
const groups=[{level:0,count:2},{level:7,count:1},{level:15,count:3}];
const near=(x:number|null,y:number)=>assert.ok(x!==null&&Math.abs(x-y)<1e-8,`${x} != ${y}`);
for(const animal of ['Chicken','Cow','Sheep','Pig'] as AnimalType[]){
 const entry:PlanEntry={id:animal,group:'animal',name:animal,count:6,animalLevels:groups};
 const row=evaluatePortfolio([entry],EMPTY_SETUP,market,opts).rows[0];
 const projections=groups.map(g=>({g,p:cycleRow(animal,g.level,NO_ANIMAL_BOOSTS,prices,null,undefined,0)}));
 const output:Record<string,number>={};let cost=0,allCostKnown=true;
 for(const {g,p} of projections){const cycles=plannedCycles(p.sleepHours,opts)*g.count;for(const item of p.produce)output[item.name]=(output[item.name]??0)+item.amount*cycles;if(p.feedCost===null)allCostKnown=false;else cost+=p.feedCost*cycles;}
 for(const [name,quantity] of Object.entries(output))near(row.output[name],quantity);
 assert.ok(allCostKnown,animal+' fixture must have feed prices');near(row.cost,cost);
 const revenue=Object.entries(output).reduce((a,[n,v])=>a+prices[n]! * v,0)*(1-opts.fee!);near(row.revenue,revenue);near(row.net,revenue-cost);
 const cheap=evaluatePortfolio([entry],EMPTY_SETUP,market,{...opts,animalFeedMode:'best'}).rows[0];assert.ok(cheap.cost!==null&&row.cost!==null&&cheap.cost<=row.cost+1e-8);assert.deepEqual(cheap.output,row.output);
 const manual=evaluatePortfolio([{...entry,animalLevels:undefined}],EMPTY_SETUP,market,opts).rows[0];
 assert.notDeepEqual(row.output,manual.output);
 if(animal==='Pig'){assert.equal(row.output['Pig Bristles'],undefined);assert.equal(manual.output['Pig Bristles'],undefined);}
 const level0=evaluatePortfolio([{...entry,animalLevels:undefined,animalLevel:0}],EMPTY_SETUP,market,opts).rows[0];
 const pure=evaluatePortfolio([{...entry,animalLevels:[{level:0,count:6}]}],EMPTY_SETUP,market,opts).rows[0];
 assert.deepEqual(level0.output,pure.output);assert.equal(level0.cost,pure.cost);
 const partial=evaluatePortfolio([{...entry,animalLevels:[{level:7,count:1}]}],EMPTY_SETUP,market,opts);
 assert.equal(partial.missing,1);assert.equal(partial.total,null);assert.equal(partial.rows[0].cost,null);assert.deepEqual(partial.rows[0].output,{});
}
const analysis=buildFarmAnalysis({inventory:{},barn:{animals:{new:{type:'Cow',experience:0},seven:{type:'Cow',experience:2520}}},pigpen:{animals:{max:{type:'Pig',experience:8160},noXp:{type:'Pig'}}}},[],[],.075,stamp);
assert.deepEqual(analysis.calculator.animalLevels.Cow,{'0':1,'7':1});
assert.deepEqual(analysis.calculator.animalLevels.Pig,{'15':1});
const imported=farmPlan({...analysis.calculator,economy:analysis.economy} as FarmCalculatorSnapshot);
assert.deepEqual(imported.find(e=>e.name==='Cow')?.animalLevels,[{level:0,count:1},{level:7,count:1}]);
assert.equal(imported.find(e=>e.name==='Pig')?.count,2);
assert.deepEqual(imported.find(e=>e.name==='Pig')?.animalLevels,[{level:15,count:1}]);
console.log('Farm animal levels: all species, mixed levels including newborns, manual scenario, unknown levels and bristle exclusion passed');
