import {PET_FOOD_XP,PET_BREEDS,COMMON_PET_BREED,type PetFoodTier,type PetResource} from './pet-mechanics-data';
import {RECIPE_BY_NAME} from './food';
import {FERMENTATION_RECIPES,SPICE_RACK_RECIPES} from './fermentationData.generated';
export const PET_SOURCE='42fd202dab6393b59f44de6591e7e77efa107cd7';
export const PET_FOODS=Object.entries(PET_FOOD_XP).flatMap(([tier,items])=>Object.entries(items).map(([name,xp])=>({name,tier:tier as PetFoodTier,xp})));
const map=new Map(PET_FOODS.map(f=>[f.name,f]));
const canon=(name:string)=>name.replace(/’/g,"'");
const food=(name:string)=>map.get(canon(name));
const round=(v:number)=>Math.round((v+Number.EPSILON)*100)/100;
export const petLevelXp=(level:number)=>50*(Math.max(1,Math.floor(level))-1)*Math.max(1,Math.floor(level));
export function petLevelInfo(xp:number){const total=Number.isFinite(xp)?Math.max(0,xp):0;const level=Math.floor((1+Math.sqrt(1+.08*total))/2);return {level,progress:total-petLevelXp(level),next:petLevelXp(level+1)-total,threshold:petLevelXp(level+1)-petLevelXp(level)};}
export type PetBoosts={nft:boolean;aura:string;bib:string;hound:boolean;bowls:boolean;beastShoes:boolean;walrus:boolean;pawAura:boolean;squirrel:boolean;oaken:boolean;pawPrintsVip:boolean};
export const DEFAULT_PET_BOOSTS:PetBoosts={nft:false,aura:'No Aura',bib:'Baby Bib',hound:false,bowls:false,beastShoes:false,walrus:false,pawAura:false,squirrel:false,oaken:false,pawPrintsVip:false};
export const PET_AURAS={'No Aura':1,'Common Aura':1.5,'Rare Aura':2,'Mythic Aura':3} as const;
export const PET_BIBS={'Baby Bib':0,Collar:5,'Gold Necklace':10} as const;
/** Source: events/pets/feedPet.ts, applies thresholds before each feed. */
export function petFeed(name:string,level:number,b:PetBoosts){const f=food(name);if(!f)return null;
 const energy=(f.xp+(level>=5?5:0)+(level>=35?5:0)+(level>=75?5:0))*(b.nft?(PET_AURAS[b.aura as keyof typeof PET_AURAS]??1):1)+(b.walrus?5:0)+(b.pawPrintsVip?5:0);
 const xp=f.xp*(1+(level>=27?.1:0)+(b.nft&&level>=40?.15:0)+(b.nft&&level>=85?.25:0))+(b.hound?100:0)+(b.bowls?10:0)+(b.beastShoes?(f.tier==='hard'?250:f.tier==='medium'?100:0):0)+(b.nft?(PET_BIBS[b.bib as keyof typeof PET_BIBS]??0):0);
 return {xp:round(xp),energy:round(energy),count:b.pawAura?0:1,tier:f.tier};
}
export function eligibleFoods(requests:string[],level:number,nft:boolean){const limits={easy:1,medium:nft&&level>=30?2:1,hard:nft?(level>=200?2:1):level>=10?1:0};const out:string[]=[];for(const name of requests){const tier=food(name)?.tier;if(!tier||limits[tier]<=0)continue;out.push(canon(name));limits[tier]--;}return out;}
export function petFetches(breed:string){const cats=PET_BREEDS[breed]??[];return [{name:'Acorn' as PetResource,level:1},...cats.map((name,i)=>({name,level:[3,7,25][i]})),{name:'Fossil Shell' as PetResource,level:20},...(cats.length===3?[{name:'Moonfur' as PetResource,level:12}]:[])].sort((a,b)=>a.level-b.level);}
/** Source: events/pets/fetchPet.ts, a deterministic yield for permitted fetch. */
export function petFetchYield(resource:PetResource,level:number,b:PetBoosts){let q=1;if(resource==='Acorn'){if(b.squirrel)q+=1;if(b.oaken)q+=.25;if(level>=18)q+=1;}
 if(resource!=='Fossil Shell'){q+=(level>=15?.1:0)+(level>=50?.05:0)+(level>=100?.1:0)+(b.nft&&level>=150&&resource==='Moonfur'?.25:0);}
 if(b.nft&&level>=60&&resource!=='Acorn'&&resource!=='Moonfur')q+=1;return round(q);
}
export type PetFoodCost={cost:number|null;missing:string[]};
const alternate=new Map([...RECIPE_BY_NAME].map(([n,r])=>[canon(n),r]));
const timed=new Map([...FERMENTATION_RECIPES,...SPICE_RACK_RECIPES].flatMap(r=>Object.entries(r.outputs).filter(([,n])=>n>0).map(([n,q])=>[n,{r,q}] as const)));
// Conservative ingredient opportunity cost per dish. No time, oil, inventory
// accounting or shared coproduct credits. Unknown leaves invalidate whole cost.
export function petFoodCost(name:string,prices:Record<string,number|null>,seen:string[]=[]):PetFoodCost{
 const key=canon(name);if(seen.includes(key))return {cost:null,missing:[key]};
 const r=alternate.get(key),t=timed.get(key);let ingredients:[string,number][]|null=r?r.ingredients:t?Object.entries(t.r.ingredients).map(([n,q])=>[n,q/t.q]):null;
 if(!ingredients){const p=prices[key];return typeof p==='number'&&Number.isFinite(p)&&p>=0?{cost:p,missing:[]}:{cost:null,missing:[key]};}
 let sum=0;const missing=new Set<string>();for(const [part,q] of ingredients){const x=petFoodCost(part,prices,[...seen,key]);if(x.cost===null){for(const m of x.missing)missing.add(m);}else sum+=x.cost*q;}return {cost:missing.size?null:sum,missing:[...missing]};
}
export function petRequestForecast(requests:string[],fed:string[],xp:number,boosts:PetBoosts,prices:Record<string,number|null>){
 // Food eligibility checked at current level; each actual successive feed can
 // raise XP and use the new level's boost. Future newly unlocked foods remain
 // a separate action; don't promise more requests than current snapshot allows.
 let exp=xp,energy=0,total=0;const rows=eligibleFoods(requests,petLevelInfo(xp).level,boosts.nft).map(name=>{const done=fed.map(canon).includes(name),result=petFeed(name,petLevelInfo(exp).level,boosts)!;const raw=petFoodCost(name,prices);const cost=result.count===0?0:raw.cost;if(!done){exp+=result.xp;energy+=result.energy;if(cost!==null)total+=cost;}return {name,done,...result,cost,missing:result.count===0?[]:raw.missing};});const missing=rows.filter(r=>!r.done&&r.cost===null).map(r=>r.name);return {rows,xp:round(exp-xp),energy:round(energy),cost:missing.length?null:total,missing};
}
type Obj=Record<string,unknown>;const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};const num=(x:unknown):number|null=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:typeof x==='string'&&x.trim()&&Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null;const string=(x:unknown)=>typeof x==='string'?x.slice(0,100):'';
export type PetSnapshot={id:string;name:string;breed:string;nft:boolean;xp:number;energy:number;placed:boolean;food:string[];fed:string[];available:Record<string,number|null>;pettedAt:number|null;fedAt:number|null;cheeredAt:number|null;aura:string;bib:string;breedAlreadyFed:boolean};
export function projectPetEconomy(f:Obj,placedNames:string[],now:number):PetSnapshot[]{
 const pets=obj(f.pets),inv=obj(f.inventory),common=obj(pets.common),nfts=obj(pets.nfts);const today=Math.floor(now/86400000);
 const rows:PetSnapshot[]=[];
 for(const [kind,collection] of [['common',common],['nfts',nfts]] as const)for(const [id,raw] of Object.entries(collection)){
  const p=obj(raw),traits=obj(p.traits),nft=kind==='nfts',name=nft?'Pet #'+id:string(p.name)||id,breed=nft?string(traits.type):COMMON_PET_BREED[name];
  if(!breed||!Object.hasOwn(PET_BREEDS,breed)||nft&&!/^\d+$/.test(id))continue;
  const xp=num(p.experience),energy=num(p.energy);if(xp===null||energy===null)continue;const req=obj(p.requests);
  const foodList=Array.isArray(req.food)?req.food.map(string).map(canon).filter(n=>!!food(n)).slice(0,8):[];
  const fed=Array.isArray(req.foodFed)?req.foodFed.map(string).map(canon).filter(n=>!!food(n)).slice(0,8):[];
  const available=Object.fromEntries(foodList.map(n=>[n,num(inv[n])??(f.inventory?0:null)]));
  const breedAlreadyFed=nft&&Object.entries(nfts).some(([other,r])=>{if(other===id)return false;const a=obj(r),b=obj(a.traits),fedAt=num(obj(a.requests).fedAt);return b.type===breed&&(num(a.experience)??0)>0&&fedAt!==null&&Math.floor(fedAt/86400000)===today;});
  rows.push({id:nft?'nft:'+id:'common:'+name,name,breed,nft,xp,energy,placed:nft?!!p.coordinates:placedNames.includes(name),food:foodList,fed,available,pettedAt:num(p.pettedAt),fedAt:num(req.fedAt),cheeredAt:num(p.cheeredAt),aura:string(traits.aura)||'No Aura',bib:string(traits.bib)||'Baby Bib',breedAlreadyFed});
 }
 return rows.slice(0,100);
}
export function petState(p:PetSnapshot,now:number){const last=Math.max(p.fedAt??0,p.cheeredAt??0),neglected=p.xp>0&&last>0&&Math.floor(now/86400000)-Math.floor(last/86400000)>(p.nft?7:3);return {neglected,napping:p.pettedAt!==null?now-p.pettedAt>=2*3600000:null};}
