import {FISH_RECORDS} from './fishData.generated';
import type {FishTier} from './fishYield';
import {PIG_FEEDS} from './animalData.generated';

export const FISH_INVENTORY_NAMES=FISH_RECORDS.map(f=>f.name);
export const FISHING_STOCK_NAMES=[...FISH_INVENTORY_NAMES,'Earthworm','Grub','Red Wiggler'];
export const PIG_FISH_NAMES={
 'Rich Slop':FISH_INVENTORY_NAMES.filter(n=>Object.hasOwn(PIG_FEEDS['Rich Slop'].ingredients,n)),
 'Gourmet Slop':FISH_INVENTORY_NAMES.filter(n=>Object.hasOwn(PIG_FEEDS['Gourmet Slop'].ingredients,n)),
};
export type FishingObserved={casts:number;missed:number|null;retried:number|null;caught:Record<FishTier,number>};
const count=(v:unknown):number|null=>{if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return null;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;};
export function projectFishingObserved(activity:unknown):FishingObserved|null{
 if(!activity||typeof activity!=='object'||Array.isArray(activity))return null;
 const a=activity as Record<string,unknown>,casts=count(a['Rod Casted']);if(casts===null)return null;
 const caught:Record<FishTier,number>={basic:0,advanced:0,expert:0};let seen=false;
 for(const f of FISH_RECORDS){const n=a[`${f.name} Caught`];if(n===undefined)continue;seen=true;const q=count(n);if(q===null)return null;caught[f.type as FishTier]+=q;}
 if(casts>0&&!seen)return null;
 // Counters record cumulative catches, not individual bait choice or odds.
 return {casts,missed:count(a['Fish Missed']),retried:count(a['Fish Retried']),caught};
}
export function observedFishingDelta(previous:FishingObserved,current:FishingObserved):FishingObserved|null{
 const casts=current.casts-previous.casts;
 if(casts<=0)return null;
 const caught=Object.fromEntries(Object.keys(current.caught).map(k=>[k,current.caught[k as FishTier]-previous.caught[k as FishTier]])) as FishingObserved['caught'];
 if(Object.values(caught).some(n=>n<0))return null;
 const diff=(a:number|null,b:number|null)=>a===null||b===null||b<a?null:b-a;
 return {casts,missed:diff(previous.missed,current.missed),retried:diff(previous.retried,current.retried),caught};
}
export function fishStock(stocks:Record<string,number|null>|null|undefined){
 if(!stocks||FISH_INVENTORY_NAMES.some(n=>typeof stocks[n]!=='number'||!Number.isFinite(stocks[n])))return null;
 return Object.fromEntries(FISH_INVENTORY_NAMES.map(n=>[n,Math.max(0,stocks[n]??0)]));
}
export function stockBySlop(stocks:Record<string,number>){return Object.fromEntries(Object.entries(PIG_FISH_NAMES).map(([food,names])=>[food,names.reduce((sum,n)=>sum+(stocks[n]??0),0)])) as Record<keyof typeof PIG_FISH_NAMES,number>;}
