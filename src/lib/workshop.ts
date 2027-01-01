/** Crafting Box metadata from SFL v3.2.3-nye, features/game/lib/crafting.ts.
 * The upstream client lists names/times, but does not publish slot layouts.
 * Layouts must come from discovered game snapshots, with positions preserved. */
import {deliveryWearableName,inventoryMarketTradeable} from './market-item-identity';
import {FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS} from './farm-market-ids.generated';
import {deliveryUnits,discoveredCraftRecipes,publishedCraftRecipe,type CraftLayout,type DeliveryMarket,type ProductionRecipe} from './delivery-production';
import {coinRateRows,coinRateSummary,NO_COIN_SELL_BOOSTS} from './coinRate';
import {getCurrentChapter} from './chapters';
import {publishedWorkshopSlots} from './workshop-published';

export type WorkshopCategory='materials'|'dolls'|'beds'|'bears';
type Meta={name:string;category:WorkshopCategory;time:number;chapter?:string};
const H=3600000;
const materialNames=['Cushion','Timber','Bee Box','Crimsteel','Merino Cushion','Kelp Fibre','Hardened Leather','Synthetic Fabric',"Ocean's Treasure",'Royal Bedding','Royal Ornament'];
const dollNames=['Doll','Buzz Doll','Lunar Doll','Juicy Doll','Crude Doll','Cluck Doll','Wooly Doll','Moo Doll','Bloom Doll','Shadow Doll','Ember Doll','Gilded Doll','Lumber Doll','Harvest Doll','Sizzle Doll','Angler Doll','Dune Doll','Mouse Doll','Grubby Doll','Nefari Doll','Frosty Doll','Cosmo Doll','Bigfin Doll','Solar Doll','Salt Doll','Pig Doll'];
const beds=['Basic Bed','Fisher Bed','Floral Bed','Sturdy Bed','Desert Bed','Cow Bed','Pirate Bed','Royal Bed'];
const bears=['Basic Bear','Jacuzzi Bear','Pig Plush'];
const chapterFor:Record<string,string>={'Salt Doll':'Salt Awakening','Jacuzzi Bear':'Salt Awakening','Pig Doll':'Cave Dwellers','Pig Plush':'Cave Dwellers'};
const meta=(names:string[],category:WorkshopCategory,time:(name:string)=>number):Meta[]=>names.map(name=>({name,category,time:time(name),...(chapterFor[name]?{chapter:chapterFor[name]}:{})}));
export const WORKSHOP_ITEMS=[...meta(materialNames,'materials',()=>0),...meta(dollNames,'dolls',n=>n==='Doll'?2*H:8*H),...meta(beds,'beds',()=>8*H),...meta(bears,'bears',n=>n==='Basic Bear'?600000:8*H)];
export const WORKSHOP_NAMES=WORKSHOP_ITEMS.map(r=>r.name);
const knownNames=new Set(WORKSHOP_NAMES);
export type WorkshopIngredient={name:string;kind:'inventory'|'wearable'};
export type WorkshopSlots=(WorkshopIngredient|null)[];
type Counts=Record<string,number>;
type FarmStock={inventory:Counts|null;wardrobe:Counts|null;placed:Counts;equipped:Counts};
export type WorkshopFarm={recipes:CraftLayout[];stock:FarmStock;built:boolean|null};
type Variant={slots:WorkshopSlots|null;basket:Record<string,number>;source:'farm'|'community'|'published';count:number};
export type WorkshopPart=WorkshopIngredient&{key:string;quantity:number;available:number|null;unitCost:number|null;note:string|null};
export type WorkshopVariant=Omit<Variant,'basket'>&{parts:WorkshopPart[];cost:number|null;knownCost:number|null};
export type WorkshopItem=Meta&{available:boolean;discovered:boolean;stock:number|null;marketPrice:number|null;variantCount:number;variants:WorkshopVariant[]};
export type WorkshopResult={id:string|null;capturedAt:string|null;built:boolean|null;pricedAt:string;communityAvailable:boolean;recipes:WorkshopItem[];known:number};
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const record=(x:unknown)=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const number=(x:unknown)=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const n=Number(x);return Number.isFinite(n)&&n>=0?n:null;};
const increment=(m:Counts,name:string,n:number)=>{m[name]=(m[name]??0)+n;};
const isInv=(name:string)=>Object.hasOwn(FARM_COLLECTIBLE_IDS,name);
const isWear=(name:string)=>Object.hasOwn(FARM_WEARABLE_IDS,name);
const partKey=(p:WorkshopIngredient)=>p.kind==='wearable'?deliveryWearableName(p.name):p.name;
const fromKey=(key:string):WorkshopIngredient=>key.startsWith('wearable:')?{name:key.slice(9),kind:'wearable'}:!isInv(key)&&isWear(key)?{name:key,kind:'wearable'}:{name:key,kind:'inventory'};
/** Game padRecipeIngredients accepts shorter arrays and pads only the tail.
 * Reject empty or malformed arrays rather than inventing the undiscovered grid. */
export function workshopSlots(raw:unknown):WorkshopSlots|null{
 if(!Array.isArray(raw)||!raw.length||raw.length>9)return null;
 const slots:WorkshopSlots=[];
 for(const slot of raw){
  if(slot===null){slots.push(null);continue;}
  if(!record(slot))return null;
  const s=obj(slot),names=[s.collectible,s.wearable].filter(x=>typeof x==='string'&&x.length>0);
  if(names.length!==1)return null;
  const name=names[0] as string,kind=s.wearable===name?'wearable':'inventory';
  if(name.length>100||!(kind==='inventory'?isInv(name):isWear(name)))return null;
  slots.push({name,kind});
 }
 if(!slots.some(Boolean))return null;
 while(slots.length<9)slots.push(null);
 return slots;
}
const slotKey=(s:WorkshopSlots)=>JSON.stringify(s);
function basketFor(slots:WorkshopSlots):Record<string,number>{
 const basket:Counts=Object.create(null);for(const p of slots)if(p)increment(basket,partKey(p),1);return basket;
}
function counts(raw:unknown):Counts|null{
 if(!record(raw))return null;const result:Counts=Object.create(null);
 for(const [name,value] of Object.entries(obj(raw))){if(!isInv(name)&&!isWear(name))continue;const n=number(value);if(n!==null)result[name]=n;}
 return result;
}
export function readWorkshopFarm(raw:unknown):WorkshopFarm{
 const f=obj(raw),box=obj(f.craftingBox),recipes:CraftLayout[]=[];
 for(const [name,recipe] of Object.entries(obj(box.recipes))){if(!knownNames.has(name))continue;const ingredients=obj(recipe).ingredients;if(workshopSlots(ingredients))recipes.push({name,ingredients,count:1});}
 const placed:Counts=Object.create(null),equipped:Counts=Object.create(null),inside=obj(f.interior);
 // Same placement surfaces and equipment groups as the game's chest/wardrobe
 // counting. Count any placed instance, not only active boosts.
 for(const surface of [f.collectibles,obj(f.home).collectibles,obj(inside.ground).collectibles,obj(inside.level_one).collectibles,obj(f.petHouse).pets,f.buildings])for(const [name,list] of Object.entries(obj(surface))){
  if(isInv(name)&&Array.isArray(list))increment(placed,name,list.filter(x=>!!obj(x).coordinates).length);
 }
 for(const parts of [obj(obj(f.bumpkin).equipped),...Object.values(obj(obj(f.farmHands).bumpkins)).map(v=>obj(obj(v).equipped))])for(const v of Object.values(parts))if(typeof v==='string'&&isWear(v))increment(equipped,v,1);
 const built=record(f.buildings)?Array.isArray(obj(f.buildings)['Crafting Box'])&&(obj(f.buildings)['Crafting Box'] as unknown[]).some(x=>!!obj(x).coordinates):null;
 return {recipes,stock:{inventory:counts(f.inventory),wardrobe:counts(f.wardrobe),placed,equipped},built};
}
function stockOf(f:WorkshopFarm|null,p:WorkshopIngredient):number|null{
 if(!f)return null;const source=p.kind==='wearable'?f.stock.wardrobe:f.stock.inventory;
 if(!source)return null;
 const reserved=p.kind==='wearable'?f.stock.equipped:f.stock.placed;
 return Math.max(0,(source[p.name]??0)-(reserved[p.name]??0));
}
function variantsFor(name:string,community:CraftLayout[],farm:WorkshopFarm|null,at:number):Variant[]{
 const byGrid=new Map<string,Variant>();
 const add=(row:CraftLayout,source:'farm'|'community')=>{
  if(row.name!==name||!Number.isSafeInteger(row.count)||row.count<1)return;
  const slots=workshopSlots(row.ingredients);if(!slots)return;
  const key=slotKey(slots),existing=byGrid.get(key);
  if(existing){if(source==='community')existing.count+=row.count;if(source==='farm')existing.source='farm';}
  else byGrid.set(key,{slots,basket:basketFor(slots),source,count:source==='community'?row.count:0});
 };
 for(const row of community)add(row,'community');for(const row of farm?.recipes??[])add(row,'farm');
 const variants=[...byGrid.values()].sort((a,b)=>Number(b.source==='farm')-Number(a.source==='farm')||b.count-a.count);
 if(!variants.length){const recipe=publishedCraftRecipe(name,at),published=publishedWorkshopSlots(name,at),slots=published?workshopSlots(published.map(n=>n?{collectible:n}:null)):null;if(recipe)variants.push({slots,basket:recipe.items,source:'published',count:0});}
 return variants;
}
export function buildWorkshop(community:CraftLayout[],market:DeliveryMarket,at:number,farm:WorkshopFarm|null=null,id:string|null=null,capturedAt:string|null=null,communityAvailable=true):WorkshopResult{
 const variants=new Map(WORKSHOP_NAMES.map(name=>[name,variantsFor(name,community,farm,at)]));
 // For intermediate production, do not choose a made-up recipe when different
 // baskets exist. An exact personal recipe takes priority over community data.
 const production:Record<string,ProductionRecipe>={...discoveredCraftRecipes(community),...discoveredCraftRecipes(farm?.recipes??[])};
 const rate=coinRateSummary(coinRateRows(market.buy,NO_COIN_SELL_BOOSTS));
 const unit=deliveryUnits(market,rate.top.length===3?rate.rate:null,at,production),current=getCurrentChapter(new Date(at))?.name;
 const recipes=WORKSHOP_ITEMS.map(m=>{
  const all=variants.get(m.name)??[],discovered=all.some(v=>v.source==='farm');
  const output=market.buy[m.name];
  const valued=all.slice(0,12).map(v=>{
   const parts=Object.entries(v.basket).map(([key,quantity])=>{const part=fromKey(key),u=unit(key);return {...part,key,quantity,unitCost:u.buy,note:u.note,available:stockOf(farm,part)};});
   const priced=parts.filter(p=>p.unitCost!==null),knownCost=priced.length?priced.reduce((sum,p)=>sum+p.unitCost!*p.quantity,0):null;
   return {slots:v.slots,source:v.source,count:v.count,parts,cost:priced.length===parts.length?knownCost:null,knownCost};
  });
  return {...m,available:!m.chapter||m.chapter===current,discovered,stock:stockOf(farm,{name:m.name,kind:'inventory'}),marketPrice:inventoryMarketTradeable(m.name,at)&&typeof output==='number'&&Number.isFinite(output)&&output>0?output:null,variantCount:all.length,variants:valued};
 });
 return {id,capturedAt,built:farm?.built??null,pricedAt:new Date(at).toISOString(),communityAvailable,recipes,known:recipes.filter(r=>r.variants.length).length};
}
export function workshopPlan(variant:WorkshopVariant,qty:number){
 const quantity=Math.max(1,Math.min(999,Math.floor(qty)||1));
 const parts=variant.parts.map(p=>{const need=p.quantity*quantity,missing=p.available===null?null:Math.max(0,need-p.available);return {...p,need,missing};});
 const allStock=parts.every(p=>p.available!==null),max=allStock&&parts.length?Math.min(...parts.map(p=>Math.floor(p.available!/p.quantity))):null;
 const lacking=parts.filter(p=>p.missing!==null&&p.missing>0);
 const missingCost=allStock&&lacking.every(p=>p.unitCost!==null)?lacking.reduce((sum,p)=>sum+p.missing!*p.unitCost!,0):null;
 return {parts,max,missingCost,cost:variant.cost===null?null:variant.cost*quantity,knownCost:variant.knownCost===null?null:variant.knownCost*quantity};
}
