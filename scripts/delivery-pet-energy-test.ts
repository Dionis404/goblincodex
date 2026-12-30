import assert from 'node:assert/strict';

import {referencePetEnergy,referencePetEnergySale} from '../src/lib/delivery-production';
import {PET_FOODS,petFeed,DEFAULT_PET_BOOSTS,petFetchYield} from '../src/lib/pet-economics';
const refEnergy=referencePetEnergy(()=>1);const expectedEnergy=['easy','medium','hard'].reduce((sum,t)=>{const a=PET_FOODS.filter(f=>f.tier===t);return sum+a.reduce((n,f)=>n+petFeed(f.name,20,DEFAULT_PET_BOOSTS)!.energy,0)/a.length;},0);
assert.ok(Math.abs(refEnergy.per100!-300/expectedEnergy)<1e-10);assert.equal(petFetchYield('Acorn',20,DEFAULT_PET_BOOSTS),2.1);
assert.ok(Math.abs(referencePetEnergySale({'Chewed Bone':.2,Ribbon:.2,Dewberry:.2},Date.parse('2026-12-30T00:00:00Z'))!-.11)<1e-10);
assert.equal(referencePetEnergy(()=>null).per100,null);
console.log('pet Acorn energy valuation: OK');
