import assert from 'node:assert/strict';
import {NO_ANIMAL_BOOSTS,boostedDrop,averageLoveXp,pigBristles,skillRanks,type AnimalBoosts} from '../src/lib/animals';
import {animalsFromFarm} from '../src/lib/farm-presets';
import {LOVE_ITEM_XP,PIG_BRISTLES_PER_LEVEL} from '../src/lib/animalData.generated';
import type {FarmCalculatorSnapshot} from '../src/lib/farm-calculator-data';
// Official game getResourceDropAmount, rev 32a0a47: base multipliers then
// flat bonuses. Salt Lick must not scale Coop, Cattlegrim or placed Bud.
const chicken:AnimalBoosts={...NO_ANIMAL_BOOSTS,feedBuff:'Salt Lick',items:{'Chicken Coop':true,Cattlegrim:true,'Barn Manager':true},bud:{retreat:true,eggHead:true,aura:'Basic'}};
assert.equal(boostedDrop('Chicken','Egg',2,chicken),3.87); // 2*1.05 +1 +.25+.1+.42
const chance={...chicken,buckarooChance:30};
assert.equal(boostedDrop('Chicken','Egg',2,chance),4.5); // .7*3.87+.3*5.97
const pig:AnimalBoosts={...NO_ANIMAL_BOOSTS,skills:{'Truffle Yield':3,'Bristle Payout':3},feedBuff:'Salt Lick',items:{Cattlegrim:true,'Barn Manager':true},bud:{retreat:true,eggHead:false,aura:'Rare'},buckarooChance:50};
const truffleMult=1+skillRanks('Truffle Yield')[2],bristleMult=1+skillRanks('Bristle Payout')[2];
const round=(x:number)=>Math.round((x+1e-10)*100)/100;
assert.equal(boostedDrop('Pig','Truffle',2,pig),Number(((round(2*truffleMult*1.05+.75)+round(2*truffleMult*2*1.05+.75))/2).toFixed(6)));
const bristles=PIG_BRISTLES_PER_LEVEL[15];
assert.equal(pigBristles(15,pig),Number(((round(bristles*bristleMult*1.05+.75)+round(bristles*bristleMult*2*1.05+.75))/2).toFixed(6)));
// getAnimalXP: Heartwarming Instruments affects tool XP only, not the flat
// +10 Baby Cow or +5 Spa Sheep.
const love:AnimalBoosts={...NO_ANIMAL_BOOSTS,items:{'Baby Cow':true,'Spa Sheep':true},skills:{'Heartwarming Instruments':3}};
for(const [a,bonus] of [['Cow',10],['Sheep',5]] as const){
 const v=averageLoveXp(a,12,love);
 const expected=v.chances.reduce((sum,[name,p])=>sum+p*(LOVE_ITEM_XP[name as keyof typeof LOVE_ITEM_XP]*(1+skillRanks('Heartwarming Instruments')[2])+bonus),0);
 assert(Math.abs(v.xp-expected)<1e-9);
 const plain=averageLoveXp(a,12,{...love,items:{}});
 assert(Math.abs(v.xp-plain.xp-bonus)<1e-9);
}
const snapshot={badges:['Barn Manager','Wrangler','Bale Economy'],placed:[],equipped:[],skills:{},buds:[]} as unknown as FarmCalculatorSnapshot;
const f=animalsFromFarm(snapshot);
assert.equal(f.items['Barn Manager'],true);assert.equal(f.items.Wrangler,true);assert.equal(f.baleEconomy,false);
assert.equal(animalsFromFarm({...snapshot,skills:{'Bale Economy':1}}).baleEconomy,true);
console.log('animal source audit: multiplier ordering, Buckaroo mean rounding, love XP order, active badges / Bale Economy passed');
