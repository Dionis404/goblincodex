/** Deterministic production/basket alternatives for non-market deliveries.
 * Game inputs: crustaceans.ts, composter recipes and season.ts.
 * Crafted dolls use discovered ingredient layouts, never a guessed static recipe.
 */
import {COMPOSTERS,COMPOST_RECIPES,WORM_AMOUNTS} from './composterData.generated';
import {CRUSTACEAN_LOOKUP,WATER_TRAPS,CRAB_SELL_COINS,BAIT_RECIPES} from './fishData.generated';
import {FERMENTATION_RECIPES,SPICE_RACK_RECIPES} from './fermentationData.generated';
import {RECIPE_BY_NAME,NO_PRICE_RECIPES} from './food';
import {TOOLS,TOOL_PRICE_NAMES,toolIngredients,toolUnitPrice,NO_TOOL_BOOSTS,oilUnitCost,NO_OIL_BOOSTS} from './toolCosts';
import {FLOWER_RECIPES,FLOWER_SEEDS,CROSSBREED_AMOUNTS} from './flowerData.generated';
import {FLOWER_PRICE_NAMES,seedOfFlower} from './flowers';
import {COMPOSTER_PRICE_NAMES} from './composter';
import {CHUM_PRICE_NAMES} from './crustaceans';
import {isTradeResource} from './tradeable';
import {deliveryWearableName,inventoryMarketTradeable} from './market-item-identity';
import {publishedWorkshopBasket,PUBLISHED_WORKSHOP_INGREDIENTS} from './workshop-published';
import {PET_FOODS,petFeed,petFetchYield,DEFAULT_PET_BOOSTS} from './pet-economics';
import {PET_FETCH_COSTS,type PetResource} from './pet-mechanics-data';
import {CAVE_RECIPES} from './sfl-cave';
import {CAVE_DRILL_COVERAGE,caveExpectedHarvest,NO_CAVE_BOOSTS} from './cave-economics';

export type ProductionRecipe={items:Record<string,number>;output:number;note:string};
export type CraftLayout={name:string;ingredients:unknown;count:number};
export type SaleAmounts={bulk:number;fixed:number;excluded:string[];missing:string[]};
export type DeliveryMarket={buy:Record<string,number|null>;offers:Record<string,number|null>};
// The public client exposes timing, not undiscovered grid layouts. The
// following baskets were published by the community by 2026-12-09; prefer
// observed complete recipe layouts when available. Internal provenance:
// https://sflfarmhand.com/guias/artesania (updated 2026-12-09)
// https://primerascripto.com/en/sunflower-land/crafting/
const COMMUNITY_CRAFT_AT=Date.UTC(2026,11,9);
const COMMUNITY_BASKETS:Record<string,Record<string,number>>={
 Doll:{Leather:4,Wool:5},
 'Gilded Doll':{Gold:8,Doll:1},
 'Cluck Doll':{Feather:8,Doll:1},
 'Buzz Doll':{Honey:8,Doll:1},
 'Harvest Doll':{Turnip:8,Doll:1},
 'Juicy Doll':{Tomato:8,Doll:1},
 'Moo Doll':{Leather:8,Doll:1},
 'Wooly Doll':{'Merino Wool':8,Doll:1},
 'Lumber Doll':{Timber:8,Doll:1},
 Timber:{Wood:9},
 'Sizzle Doll':{'Synthetic Fabric':8,Doll:1},
 'Synthetic Fabric':{Oil:6,Wool:3},
 'Crude Doll':{Oil:8,Doll:1},
 'Ember Doll':{Crimsteel:8,Doll:1},
 Crimsteel:{Crimstone:3,Iron:3},
 'Frosty Doll':{'Celestial Frostbloom':8,'Harvest Doll':1},
 'Lunar Doll':{Lunara:3,Duskberry:2,Celestine:3,Doll:1},
 'Angler Doll':{'Kelp Fibre':8,Doll:1},
 'Kelp Fibre':{Seaweed:9},
 'Bigfin Doll':{'Angler Doll':8,'Gilded Doll':1},
 'Mouse Doll':{'Hardened Leather':8,'Cluck Doll':1},
 'Hardened Leather':{Leather:9},
 'Dune Doll':{Coral:8,'Lumber Doll':1},
 'Royal Ornament':{Gold:5,Crimstone:4},
 'Nefari Doll':{Vase:7,'Royal Ornament':1,'Gilded Doll':1},
};
// NPC treasure sale in coins is an in-game value proxy, not a buy quote.
// Official v3.2.3-nye types/treasure.ts and beans.ts, ordinary
// treasures and giant fruits. Chapter artefacts have separate sale rules.
const NPC_TREASURE_COINS:Record<string,number>={
 Sand:10,'Camel Bone':10,Crab:CRAB_SELL_COINS,'Old Bottle':22.5,'Sea Cucumber':22.5,Vase:50,Seaweed:75,'Cockle Shell':100,
 Starfish:112.5,'Wooden Compass':131.25,'Iron Compass':187.5,'Emerald Compass':187.5,Pipi:187.5,Hieroglyph:250,'Clam Shell':375,Coral:1500,Pearl:3750,'Pirate Bounty':7500,
 'Giant Orange':800,'Giant Apple':2000,'Giant Banana':5000,
};
export const DELIVERY_EXTRA_PRICE_NAMES=[...new Set([...COMPOSTER_PRICE_NAMES,...CHUM_PRICE_NAMES,...TOOL_PRICE_NAMES,...FLOWER_PRICE_NAMES,...Object.values(COMMUNITY_BASKETS).flatMap(Object.keys),...Object.keys(PET_FETCH_COSTS),...PUBLISHED_WORKSHOP_INGREDIENTS])];
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const validQuote=(n:unknown):n is number=>finite(n)&&n>0;
const season=(at:number)=>['spring','summer','autumn','winter'][Math.max(0,Math.floor((at-Date.UTC(2024,11,16))/(7*86400000)))%4];
export const directlyTradeable=inventoryMarketTradeable;
export const DEFAULT_DELIVERY_RESOURCE_FEE=.15;
export const DELIVERY_FIXED_FEE=.1;
export const saleTotal=(s:SaleAmounts,fee=DEFAULT_DELIVERY_RESOURCE_FEE)=>s.missing.length?null:s.bulk*(1-fee)+s.fixed*(1-DELIVERY_FIXED_FEE);

function mergeItems(entries:Iterable<[string,number]>):Record<string,number>{
 const m=new Map<string,number>();for(const [n,q] of entries)m.set(n,(m.get(n)??0)+q);
 return Object.fromEntries([...m].sort(([a],[b])=>a.localeCompare(b)));
}
/** A discovered recipe has up to nine grid slots (the game pads the tail). Empty slots are allowed; never
 * infer a recipe from an undiscovered or incomplete layout. Normalize order. */
export function discoveredCraftRecipes(rows:CraftLayout[]):Record<string,ProductionRecipe>{
 const groups=new Map<string,Map<string,{items:Record<string,number>;count:number}>>();
 for(const row of rows){
  if(typeof row.name!=='string'||!row.name||!Array.isArray(row.ingredients)||!row.ingredients.length||row.ingredients.length>9||!Number.isInteger(row.count)||row.count<=0)continue;
  const entries:[string,number][]=[];let invalid=false;
  for(const slot of row.ingredients){
   if(slot===null)continue;
   if(typeof slot!=='object'||Array.isArray(slot)){invalid=true;break;}
   const s=slot as {collectible?:unknown;wearable?:unknown};
   const names=[s.collectible,s.wearable].filter((v):v is string=>typeof v==='string'&&v.length>0);
   if(names.length!==1){invalid=true;break;}entries.push([typeof s.wearable==='string'&&s.wearable===names[0]?deliveryWearableName(names[0]):names[0],1]);
  }
  if(invalid||!entries.length)continue;
  const items=mergeItems(entries),key=JSON.stringify(items),map=groups.get(row.name)??new Map();
  const old=map.get(key);map.set(key,{items,count:row.count+(old?.count??0)});groups.set(row.name,map);
 }
 const result:Record<string,ProductionRecipe>={};
 // If differing ingredient layouts imply different baskets, don't invent a common recipe.
 for(const [name,variants] of groups)if(variants.size===1){const v=[...variants.values()][0];result[name]={items:v.items,output:1,note:'Найденный рецепт мастерской'};}
 return result;
}
export function publishedCraftRecipe(name:string,at:number):ProductionRecipe|null {
 const grid=publishedWorkshopBasket(name,at);if(grid)return {items:grid,output:1,note:'Опубликованная схема, проверка 01.01.2027'};
 return at>=COMMUNITY_CRAFT_AT&&Object.hasOwn(COMMUNITY_BASKETS,name)?{items:COMMUNITY_BASKETS[name],output:1,note:'Рецепт сообщества от 09.12.2026'}:null;
}
function choices(name:string,at:number,craft:Record<string,ProductionRecipe>):ProductionRecipe[]{
 if(Object.hasOwn(craft,name))return [craft[name]];
 const published=publishedCraftRecipe(name,at);if(published)return [published];
 if(name==='Oil'){const oil=oilUnitCost(NO_TOOL_BOOSTS,NO_OIL_BOOSTS);return [{items:{...(oil.resources as Record<string,number>),coins:oil.coins},output:1,note:'Нефть: средний выход бура'}];}
 if(Object.hasOwn(BAIT_RECIPES,name)){const r=BAIT_RECIPES[name];return [{items:{...r.base,...r.seasonal[season(at)]},output:1,note:'Рецепт приманки'}];}
 const tool=TOOLS.find(t=>t.name===name);
 if(tool)return [{items:{...(toolIngredients(tool,NO_TOOL_BOOSTS) as Record<string,number>),coins:toolUnitPrice(tool,NO_TOOL_BOOSTS)},output:1,note:'Инструмент без бонусов'}];
 const food=RECIPE_BY_NAME.get(name)??RECIPE_BY_NAME.get(name.replace(/'/g,"’"));
 if(food&&!NO_PRICE_RECIPES.has(name))return [{items:mergeItems(food.ingredients),output:1,note:'Рецепт блюда'}];
 const comp=Object.entries(COMPOSTERS).find(([,v])=>v.worm===name||v.produce===name);
 if(comp){const [pot,v]=comp,amounts=WORM_AMOUNTS[v.worm],avg=amounts.reduce((s,n)=>s+n,0)/amounts.length;return [{items:COMPOST_RECIPES[pot][season(at)],output:name===v.worm?avg:v.produceAmount,note:name===v.worm?'Компостер: средний выход червей, без вычета компоста':'Компостер: весь расход на компост'}];}
 const result:ProductionRecipe[]=[];
 for(const [pot,lookup] of Object.entries(CRUSTACEAN_LOOKUP))for(const [chum,output] of Object.entries(lookup))if(name===output){
  result.push({items:{[pot]:1,...(chum==='none'?{}:{[chum]:WATER_TRAPS[pot].chums[chum]})},output:1,note:pot+(chum==='none'?' без приманки':' + '+chum)});
 }
 if(result.length)return result;
 for(const recipe of [...FERMENTATION_RECIPES,...SPICE_RACK_RECIPES])if(name in recipe.outputs&&recipe.outputs[name]>0)result.push({items:recipe.ingredients,output:recipe.outputs[name],note:'Рецепт Aging Shed'});
 if(result.length)return result;
 if(name in FLOWER_RECIPES){
  const seed=seedOfFlower(name);if(seed){const def=FLOWER_SEEDS[seed];for(const item of FLOWER_RECIPES[name]){const n=CROSSBREED_AMOUNTS[def.set][item];if(n>0)result.push({items:{[item]:n,coins:def.price},output:1,note:'Выращивание цветка'});}}
 }
 return result;
}
type Unit={buy:number|null;sale:SaleAmounts;note:string|null};
const emptySale=():SaleAmounts=>({bulk:0,fixed:0,excluded:[],missing:[]});
function addSale(a:SaleAmounts,b:SaleAmounts,n:number){
 a.bulk+=b.bulk*n;a.fixed+=b.fixed*n;a.excluded.push(...b.excluded);a.missing.push(...b.missing);
}
const PET_REFERENCE_LEVEL=20;
const PET_REFERENCE_ACORN_YIELD=petFetchYield('Acorn',PET_REFERENCE_LEVEL,DEFAULT_PET_BOOSTS);
/** Reference common pet: one request per easy/medium/hard tier.
 * Average the fully-priced possibilities within each tier, then divide the
 * combined daily cost by combined energy. Not a forecast of the actual request. */
export function referencePetEnergy(foodCost:(food:string)=>number|null){
 let total=0,energy=0,priced=0,foods=0;
 for(const tier of ['easy','medium','hard'] as const){
  const all=PET_FOODS.filter(f=>f.tier===tier);foods+=all.length;
  const rows=all.flatMap(f=>{const cost=foodCost(f.name),feed=petFeed(f.name,PET_REFERENCE_LEVEL,DEFAULT_PET_BOOSTS);return cost!==null&&finite(cost)&&feed&&feed.energy>0?[{cost,energy:feed.energy}]:[]});
  if(rows.length<3||rows.length<all.length/2)return {per100:null,priced:priced+rows.length,foods};
  priced+=rows.length;total+=rows.reduce((n,r)=>n+r.cost,0)/rows.length;energy+=rows.reduce((n,r)=>n+r.energy,0)/rows.length;
 }
 return {per100:energy>0?total*100/energy:null,priced,foods};
}
export function referencePetEnergySale(offers:Record<string,number|null>,at:number){
 const rows=Object.entries(PET_FETCH_COSTS).flatMap(([name,cost])=>{
  if(['Acorn','Fossil Shell','Moonfur'].includes(name)||!isTradeResource(name)||!directlyTradeable(name,at)||!validQuote(offers[name]))return [];
  return [offers[name]!*petFetchYield(name as PetResource,PET_REFERENCE_LEVEL,DEFAULT_PET_BOOSTS)*100/cost];
 }).sort((a,b)=>a-b);
 if(rows.length<3)return null;
 const n=rows.length,m=Math.floor(n/2);return n%2?rows[m]:(rows[m-1]+rows[m])/2;
}
export function deliveryUnits(market:DeliveryMarket,coinRate:number|null,at:number,craft:Record<string,ProductionRecipe>={}){
 const memo=new Map<string,Unit>();
 let flowerUnits:Map<string,Unit>|null=null;
 // Flower crossbreeding is a cyclic directed graph. A recursive exhaustive
 // search visits exponentially many paths when a quote is missing. Relax
 // buy and sale paths iteratively, starting at real crop/fruit ingredients.
 // Costs are nonnegative and each crossbreed consumes at least one unit.
 function solveFlowerUnits(){
  if(flowerUnits)return flowerUnits;
  const buyBest=new Map<string,Unit>(),saleBest=new Map<string,Unit>();
  const entries=Object.entries(FLOWER_RECIPES).flatMap(([name,ingredients])=>{
   const seed=seedOfFlower(name);if(!seed)return [];
   const def=FLOWER_SEEDS[seed];return [{name,coins:def.price,ingredients:ingredients.flatMap(item=>{const amount=CROSSBREED_AMOUNTS[def.set][item];return amount>0?[{item,amount}]:[];})}];
  });
  const isFlower=(name:string)=>Object.hasOwn(FLOWER_RECIPES,name)&&!directlyTradeable(name,at);
  for(let pass=0;pass<=entries.length;pass++){
   let changed=false;
   for(const {name,coins,ingredients} of entries){
    if(!isFlower(name))continue;
    for(const {item,amount} of ingredients){
     const isChild=isFlower(item),buyChild=isChild?buyBest.get(item):unit(item),sellChild=isChild?saleBest.get(item):buyChild;
     if(coinRate&&buyChild?.buy!=null){
      const cost=coins/coinRate+buyChild.buy*amount;
      const before=buyBest.get(name);
      if(before?.buy==null||cost<before.buy-1e-10){
       const sale=emptySale();addSale(sale,buyChild.sale,amount);sale.excluded.push('Монеты');
       buyBest.set(name,{buy:cost,sale,note:'Выращивание цветка без бонусов'});changed=true;
      }
     }
     if(sellChild&&!sellChild.sale.missing.length){
      const sale=emptySale();addSale(sale,sellChild.sale,amount);sale.excluded.push('Монеты');
      const cost=saleTotal(sale),before=saleBest.get(name);
      if(cost!==null&&(!before||cost<saleTotal(before.sale)!-1e-10)){
       saleBest.set(name,{buy:null,sale,note:'Выращивание цветка без бонусов'});changed=true;
      }
     }
    }
   }
   if(!changed)break;
  }
  flowerUnits=new Map(entries.map(({name})=>[name,buyBest.get(name)??saleBest.get(name)??{buy:null,sale:{...emptySale(),missing:[name]},note:null}]));
  return flowerUnits;
 }
 function unit(name:string,seen=new Set<string>()):Unit{
  const cached=memo.get(name);if(cached)return cached;
  const sale=emptySale();
  if(seen.has(name)){sale.missing.push(name);return {buy:null,sale,note:null};}
  if(name==='coins'){sale.excluded.push('Монеты');return {buy:coinRate?1/coinRate:null,sale,note:'Монеты по расчётному курсу'};}
  if(name==='Acorn'){
   const chain=new Set(seen);chain.add(name);
   const energy=referencePetEnergy(food=>unit(food,chain).buy),alternative=referencePetEnergySale(market.offers,at);
   const factor=PET_FETCH_COSTS.Acorn/100/PET_REFERENCE_ACORN_YIELD;
   if(alternative===null)sale.missing.push('цена энергии питомцев');else sale.bulk=alternative*factor;
   const note='Обычный питомец ур. 20: 100 энергии → '+PET_REFERENCE_ACORN_YIELD.toLocaleString('ru-RU')+' Acorn. Покупка — средняя стоимость кормления ('+energy.priced+' оценённых блюд); продажа — медиана цены энергии через другие продаваемые ресурсы питомцев';
   const v={buy:energy.per100===null?null:energy.per100*factor,sale,note};if(!seen.size||v.buy!==null)memo.set(name,v);return v;
  }

  if(directlyTradeable(name,at)){
   const q=market.buy[name],bid=market.offers[name];
   if(validQuote(bid)){if(isTradeResource(name))sale.bulk=bid;else sale.fixed=bid;}
   else if(Object.hasOwn(market.offers,name))sale.excluded.push(name+' (нет заявки)');
   else sale.missing.push(name);
   const v={buy:validQuote(q)?q:null,sale,note:null};memo.set(name,v);return v;
  }
  if(Object.hasOwn(FLOWER_RECIPES,name)&&!Object.hasOwn(craft,name)){const v=solveFlowerUnits().get(name)!;memo.set(name,v);return v;}
  if(Object.hasOwn(NPC_TREASURE_COINS,name)){
   const coins=NPC_TREASURE_COINS[name];sale.excluded.push(name+' (продажа NPC за '+coins+' монет/шт., не FLOWER)');
   const v={buy:coinRate?coins/coinRate:null,sale,note:'Оценка по базовой продаже NPC: '+coins+' монет/шт. (без бонусов), не себестоимость добычи'};
   memo.set(name,v);return v;
  }
  if(name==='Wild Mushroom'&&at>=Date.UTC(2026,10,2)){
   // Targeted replacement reference: fully dig a Mushroom patch, with all
   // of the tool + recipe cost assigned to its expected wild mushroom yield.
   // No credit for the mud, magic mushrooms or beetles, no farm buffs.
   const chain=new Set(seen);chain.add(name);
   const wood=unit('Wood',chain).buy,shovel=unit('Sand Shovel',chain).buy,drill=unit('Sand Drill',chain).buy;
   const options=CAVE_DRILL_COVERAGE.flatMap((coverage,drills)=>{
    const shovels=25-coverage;
    if(shovels>0&&shovel===null||drills>0&&drill===null)return [];
    return [{shovels,drills,cost:shovels*(shovel??0)+drills*(drill??0)}];
   }).sort((a,b)=>a.cost-b.cost||a.shovels+a.drills-b.shovels-b.drills);
   const plan=options[0],yieldAmount=caveExpectedHarvest('Mushroom','all',NO_CAVE_BOOSTS,at).yields[name];
   sale.excluded.push(name+' (не продаётся)');
   const v={buy:wood!==null&&plan&&yieldAmount>0?(CAVE_RECIPES.Mushroom.ingredients.Wood*wood+plan.cost)/yieldAmount:null,sale,
    note:plan?'Пещера: 10 Wood, '+plan.shovels+' лопат, '+plan.drills+' буров на участок, средний выход '+yieldAmount.toLocaleString('ru-RU')+' Wild Mushroom. Весь расход отнесён на грибы, без бонусов и вычета побочных находок.':'Пещера: нет полной цены инструментов'};
   memo.set(name,v);return v;
  }
  const options=choices(name,at,craft);
  if(!options.length){sale.excluded.push(name+' (не продаётся)');return {buy:null,sale,note:null};}
  const chain=new Set(seen);chain.add(name);
  const candidates:Unit[]=options.filter(p=>p.output>0).map(p=>{
   let buy=0,complete=true;const sale=emptySale();
   for(const [n,q] of Object.entries(p.items)){if(!finite(q)||!q)continue;const sub=unit(n,chain);if(sub.buy===null)complete=false;else buy+=sub.buy*q;addSale(sale,sub.sale,q/p.output);}
   return {buy:complete?buy/p.output:null,sale,note:p.note};
  });
  const priced=candidates.filter(c=>c.buy!==null).sort((a,b)=>a.buy!-b.buy!);
  // Same cheapest feasible recipe for both scenarios; if buying is unpriced,
  // still show the sellable portion of a fully observed ingredient basket.
  const sold=candidates.filter(c=>!c.sale.missing.length).sort((a,b)=>(saleTotal(a.sale)??Infinity)-(saleTotal(b.sale)??Infinity));
  const result=priced[0]??sold[0]??candidates[0]??{buy:null,sale,note:null};
  // Cycle-dependent partial answers must not poison future top-level evaluations.
  if(!seen.size||result.buy!==null)memo.set(name,result);
  return result;
 }
 return unit;
}
