import assert from 'node:assert/strict';
import {CAVE_DRILL_COVERAGE,NO_CAVE_BOOSTS,caveRecipeEconomy,caveExpectedHarvest,caveToolCost,caveBudBoost,caveToolPlan,vipCaveWindow,type CaveBoosts,type CaveEconomyPrices} from '../src/lib/cave-economics';
const now=Date.parse('2026-12-27T13:00:00Z'),near=(a:number|null,b:number)=>assert(a!==null&&Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const p:CaveEconomyPrices={coinRate:100,buy:()=>.1,sale:()=>.4,oil:.2,fee:.075};
const a=caveRecipeEconomy('Mushroom','Carrot','all','shovel',NO_CAVE_BOOSTS,p,now);
assert.equal(a.hours,12);assert.equal(a.yields['Wild Mushroom'],5.4);assert.equal(a.yields['Magic Mushroom'],.6);assert.equal(a.yields.Mud,17);assert.equal(a.yields['Green Beetle'],.8);assert.equal(a.expenses,13.5);assert.equal(a.gross,.8);assert.equal(a.revenue,.74);assert.equal(a.net,-12.76);
const b:CaveBoosts={...NO_CAVE_BOOSTS,ranks:{'Lean Compost':3,'Rapid Mycelium':3,'Mushroom Bloom':3,'Beetle Nest':3,'Muddy Bounty':3,'Fungal Harvest':3,'Rare Breeds':3,'Twin Beetles':3,'Sturdy Shovel':3,'Sturdy Drill':3},vip:true,artist:true,mushroomHouse:true,fairyCircle:true,mushroomHat:true,wildBud:.6,magicBud:1};
const beetles=caveRecipeEconomy('Beetle','Carrot','all','mixed',b,p,now);
assert.deepEqual(beetles.composition,{Mushroom:6,Beetle:8,Mud:11});near(beetles.hours,10.2);near(beetles.rawCost,2.55);near(beetles.yields['Green Beetle'],2.5);
near(beetles.wildYield,2.5);near(beetles.magicYield,2.4);near(beetles.yields['Wild Mushroom'],13.5);near(beetles.yields['Magic Mushroom'],1.44);near(beetles.yields.Mud,14.3);
near(beetles.plan.spentShovels,6.3);near(beetles.plan.spentDrills,2.4);near(beetles.shovel.coins,18);near(beetles.drill.coins,36);near(beetles.gross,4);
near(beetles.expenses,2.55+6.3*.48+2.4*1.06);
near(beetles.net,3.7-(2.55+6.3*.48+2.4*1.06));
// Beetle Nest only for Beetle recipe, VIP window end inclusive-exclusive.
assert.equal(caveExpectedHarvest('Mud','all',b,now).composition.Beetle,2);
assert.equal(caveExpectedHarvest('Beetle','all',b,Date.parse('2027-02-01')).beetleMultiplier,1.15);
assert(vipCaveWindow(Date.parse('2026-11-09')));assert(!vipCaveWindow(Date.parse('2027-02-01')));
near(caveRecipeEconomy('Mud','Carrot','all','shovel',b,p,now).yields.Mud,17*2*1.3);
const early=caveRecipeEconomy('Beetle','Carrot','beetles','drill',NO_CAVE_BOOSTS,p,now);
near(early.plan.shovels,5*26/6);assert.equal(early.plan.drills,0);near(early.yields.Mud,17*5/6);near(early.yields['Wild Mushroom'],2.7*5/6);assert.equal(early.yields['Green Beetle'],2);
// Missing quote and fee cannot be mistaken for zero revenue.
let missing=caveRecipeEconomy('Beetle','Carrot','all','shovel',NO_CAVE_BOOSTS,{...p,sale:n=>n==='Amber Beetle'?null:.4},now);
assert.equal(missing.gross,null);assert.equal(missing.revenue,null);assert.equal(missing.net,null);near(missing.knownGross,1.8);assert.deepEqual(missing.missingSales,['Amber Beetle']);
missing=caveRecipeEconomy('Beetle','Carrot','all','shovel',NO_CAVE_BOOSTS,{...p,fee:null},now);assert.equal(missing.net,null);
missing=caveRecipeEconomy('Mud','Carrot','all','cheapest',NO_CAVE_BOOSTS,{...p,oil:null,buy:n=>n==='Carrot'?null:.1},now);assert.equal(missing.plan.mode,'shovel');assert.equal(missing.rawCost,null);assert.equal(missing.net,null);
// Verify coverage table by exhaustive subsets of 16 possible 2x2 positions.
const masks=Array.from({length:16},(_,i)=>{const x=i%4,y=Math.floor(i/4);return (1<<(y*5+x))|(1<<(y*5+x+1))|(1<<((y+1)*5+x))|(1<<((y+1)*5+x+1));});
const pop=(n:number)=>{let r=0;while(n){r+=n&1;n>>>=1;}return r;};const max=Array(17).fill(0);
for(let subset=0;subset<65536;subset++){let covered=0;for(let i=0;i<16;i++)if(subset&(1<<i))covered|=masks[i];const k=pop(subset);max[k]=Math.max(max[k],pop(covered));}
assert.deepEqual(max.slice(0,10),[...CAVE_DRILL_COVERAGE]);
const shovel=caveToolCost('Sand Shovel',NO_CAVE_BOOSTS,p),drill=caveToolCost('Sand Drill',NO_CAVE_BOOSTS,p);
const min=caveToolPlan(5,'all','cheapest',NO_CAVE_BOOSTS,shovel,drill);assert.equal(min.shovels,3);assert.equal(min.drills,6);near(min.cost,8.1);
assert.equal(caveBudBoost([{type:'Cave',stem:'Mushroom',aura:'Mythical'},{type:'Cave',stem:'Mushroom',aura:'Rare'},{type:'Cave',stem:'Magic Mushroom',aura:'Rare'}],'wild-mushroom'),1.5);
assert.equal(caveBudBoost([{type:'Cave',stem:'Mushroom',aura:'Mythical'},{type:'Cave',stem:'Magic Mushroom',aura:'Rare'}],'magic-mushroom'),.4);
console.log('cave economics: drops, skills and NFT, Bud/VIP, cost, unknown quotes, early stop and all drill covers passed');
