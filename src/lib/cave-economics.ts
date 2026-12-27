/** Cave full-batch mean model. Source: SFL 32a0a47af83610f2fe7ff142948ac9ec006d7183:
 * cave.ts, caveRecipes.ts, cavePatch.ts, digCaveTile.ts, drillCaveTiles.ts,
 * mushrooms.ts, getBudYieldBoosts.ts, bumpkinSkills.ts, vipAccess.ts, flags.ts,
 * tools.ts, craftTool.ts. No hidden seeds or future trade projections. */
import {CAVE_RECIPES,CAVE_MUD_CROPS,CAVE_BEETLES,caveComposition,type CaveRecipe} from './sfl-cave';
import {TOOLS,toolUnitPrice,toolIngredients,NO_TOOL_BOOSTS} from './toolCosts';
import {BUD_BOOST_CATEGORIES,computeBudCategoryValue,type BudBoostTraits} from './budBoosts';
import type {FarmCalculatorSnapshot} from './farm-calculator-data';

export const CAVE_SKILLS = ['Lean Compost','Rapid Mycelium','Mushroom Bloom','Beetle Nest','Muddy Bounty','Fungal Harvest','Rare Breeds','Twin Beetles','Sturdy Shovel','Sturdy Drill'] as const;
export type CaveEconomicSkill=typeof CAVE_SKILLS[number];
export type CaveBoosts={
 ranks:Partial<Record<CaveEconomicSkill,number>>;
 artist:boolean;mushroomHouse:boolean;fairyCircle:boolean;mushroomHat:boolean;wildBud:number;magicBud:number;vip:boolean
};
export const NO_CAVE_BOOSTS:CaveBoosts={ranks:{},artist:false,mushroomHouse:false,fairyCircle:false,mushroomHat:false,wildBud:0,magicBud:0,vip:false};
export const vipCaveWindow=(now:number)=>now>=Date.parse('2026-11-09T00:00:00Z')&&now<Date.parse('2027-02-01T00:00:00Z');
const rank=(b:CaveBoosts,n:CaveEconomicSkill)=>Math.min(3,Math.max(0,Math.floor(b.ranks[n]??0)));
const round=(n:number)=>Math.round(n*1e8)/1e8;
export function caveBudBoost(buds:BudBoostTraits[],kind:'wild-mushroom'|'magic-mushroom'){
 const category=BUD_BOOST_CATEGORIES.find(c=>c.key===kind)!;
 return Math.round(Math.max(0,...buds.map(b=>computeBudCategoryValue(b,category)))*10000)/10000;
}
export function caveBoostsFromFarm(s:FarmCalculatorSnapshot):CaveBoosts{
 return {ranks:Object.fromEntries(CAVE_SKILLS.map(n=>[n,s.skills[n]??0])),
 artist:s.badges.includes('Artist'),mushroomHouse:s.placed.includes('Mushroom House'),fairyCircle:s.placed.includes('Fairy Circle'),mushroomHat:s.equipped.includes('Mushroom Hat'),wildBud:caveBudBoost(s.buds,'wild-mushroom'),magicBud:caveBudBoost(s.buds,'magic-mushroom'),vip:s.vip};
}
export type CaveEconomyPrices={coinRate:number|null;buy:(n:string)=>number|null;sale:(n:string)=>number|null;oil:number|null;fee:number|null};
export type CaveCollect='all'|'beetles';
export type CaveToolMode='shovel'|'mixed'|'drill'|'cheapest';
export type CaveToolCost={name:'Sand Shovel'|'Sand Drill';coins:number;ingredients:Record<string,number>;flower:number|null;missing:string[]};
const positive=(n:number|null|undefined):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const finite=(n:number|null|undefined):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const sum=(values:(number|null)[])=>values.every(finite)?values.reduce<number>((s,n)=>s+n!,0):null;
export function caveToolCost(name:CaveToolCost['name'],b:CaveBoosts,p:CaveEconomyPrices):CaveToolCost{
 const t=TOOLS.find(t=>t.name===name)!;
 const boosts={...NO_TOOL_BOOSTS,artist:b.artist},coins=toolUnitPrice(t,boosts),ingredients=toolIngredients(t,boosts) as Record<string,number>;
 const missing:string[]=[];
 let total=0;
 if(coins>0){if(positive(p.coinRate))total+=coins/p.coinRate;else missing.push('Курс монет');}
 for(const [item,q] of Object.entries(ingredients)){
  // Oil has no direct market: use established production opportunity cost.
  const price=item==='Oil'?p.oil:p.buy(item);
  if(!finite(price)||(price===0&&item!=='Oil'))missing.push(item);else total+=q*price;
 }
 // Ancient Shovel applies on the beach, never to craftTool/digCaveTile.
 return {name,coins,ingredients,flower:missing.length?null:round(total),missing};
}
export type CaveToolPlan={shovels:number;drills:number;spentShovels:number;spentDrills:number;cost:number|null;mode:CaveToolMode};
// Maximum distinct cells covered by k distinct 2x2 drill squares in a 5x5
// patch; exhaustive enumeration of all 2^16 subsets verified by unit test.
export const CAVE_DRILL_COVERAGE=[0,4,8,12,16,19,22,23,24,25] as const;
export function caveToolPlan(beetles:number,collect:CaveCollect,mode:CaveToolMode,b:CaveBoosts,shovel:CaveToolCost,drill:CaveToolCost):CaveToolPlan{
 const make=(shovels:number,drills:number,kind:CaveToolMode):CaveToolPlan=>{
  const spentShovels=shovels*(1-.1*rank(b,'Sturdy Shovel'));
  const r=rank(b,'Sturdy Drill'),spentDrills=drills*(1-(r?(.1+.1*r):0));
  const cost=sum([spentShovels?shovel.flower!==null?shovel.flower*spentShovels:null:0,spentDrills?drill.flower!==null?drill.flower*spentDrills:null:0]);
  return {shovels:round(shovels),drills,spentShovels:round(spentShovels),spentDrills:round(spentDrills),cost:cost===null?null:round(cost),mode:kind};
 };
 // Uniform random order of individual cells, not clue-assisted digging.
 // E[max of B positions chosen among 25] = B*(25+1)/(B+1).
 if(collect==='beetles')return make(beetles*26/(beetles+1),0,'shovel');
 if(mode==='shovel')return make(25,0,mode);
 if(mode==='mixed')return make(9,4,mode); // four disjoint 2x2 squares, 9 cells remain
 if(mode==='drill')return make(0,9,mode); // nine 2x2 squares cover all 25 with overlap
 const choices=CAVE_DRILL_COVERAGE.map((cover,k)=>make(25-cover,k,mode));
 // Cannot assert optimal when one tool's unit cost is unknown. Use explicit
 // shovel baseline only as a transparent fallback, never a false optimum.
 if(shovel.flower===null||drill.flower===null)return make(25,0,'shovel');
 return choices.sort((a,b)=>a.cost!-b.cost!||(a.shovels+a.drills)-(b.shovels+b.drills))[0];
}
const BEETLE_WEIGHTS=[[.4,.3,.2,.1],[.35,.35,.15,.15],[.3,.3,.2,.2],[.25,.25,.25,.25]] as const;
const FUNGAL=[0,.2,.3,.4] as const;
export function caveExpectedHarvest(recipe:CaveRecipe,collect:CaveCollect,b:CaveBoosts,now=Date.now()){
 const composition=caveComposition(recipe,rank(b,'Mushroom Bloom'),recipe==='Beetle'?rank(b,'Beetle Nest'):0);
 // If random digging stops once every beetle is found, each non-beetle
 // position precedes the final beetle with probability B/(B+1).
 const ratio=collect==='beetles'?composition.Beetle/(composition.Beetle+1):1;
 const wildYield=1+FUNGAL[rank(b,'Fungal Harvest')]+(b.mushroomHouse?.2:0)+(b.fairyCircle?.2:0)+(b.mushroomHat?.1:0)+b.wildBud;
 const magicYield=1+FUNGAL[rank(b,'Fungal Harvest')]+b.magicBud;
 const beetleMultiplier=1+.05*rank(b,'Twin Beetles')+(b.vip&&vipCaveWindow(now)?.1:0);
 const yields:Record<string,number>={
 'Wild Mushroom':round(composition.Mushroom*.9*wildYield*ratio),
 'Magic Mushroom':round(composition.Mushroom*.1*magicYield*ratio),
 Mud:round(composition.Mud*CAVE_RECIPES[recipe].multiplier*(1+.1*rank(b,'Muddy Bounty'))*ratio),
 };
 CAVE_BEETLES.forEach((name,i)=>{yields[name]=round(composition.Beetle*BEETLE_WEIGHTS[rank(b,'Rare Breeds')][i]*beetleMultiplier);});
 return {composition,yields,wildYield:round(wildYield),magicYield:round(magicYield),beetleMultiplier:round(beetleMultiplier),ratio,hours:round(12*(1-.05*rank(b,'Rapid Mycelium'))),weights:BEETLE_WEIGHTS[rank(b,'Rare Breeds')]};
}
export function caveRecipeEconomy(recipe:CaveRecipe,crop:string,collect:CaveCollect,mode:CaveToolMode,b:CaveBoosts,p:CaveEconomyPrices,now=Date.now()){
 const harvest=caveExpectedHarvest(recipe,collect,b,now),costMultiplier=1-.05*rank(b,'Lean Compost');
 const base:Record<string,number>=recipe==='Mud'?(Object.hasOwn(CAVE_MUD_CROPS,crop)?{[crop]:CAVE_MUD_CROPS[crop]}:{}):CAVE_RECIPES[recipe].ingredients;
 const ingredients=Object.fromEntries(Object.entries(base).map(([name,q])=>[name,round(q*costMultiplier)]));
 const missingInputs=Object.keys(ingredients).filter(n=>!positive(p.buy(n)));
 const rawCost=Object.keys(ingredients).length===0||missingInputs.length?null:round(Object.entries(ingredients).reduce((s,[n,q])=>s+q*p.buy(n)!,0));
 const shovel=caveToolCost('Sand Shovel',b,p),drill=caveToolCost('Sand Drill',b,p),plan=caveToolPlan(harvest.composition.Beetle,collect,mode,b,shovel,drill);
 const expenses=sum([rawCost,plan.cost]);
 const missingSales:string[]=CAVE_BEETLES.filter(n=>!positive(p.sale(n)));
 const knownGross=round(CAVE_BEETLES.reduce((n,name)=>n+(positive(p.sale(name))?harvest.yields[name]*p.sale(name)!:0),0));
 const gross=missingSales.length?null:knownGross;
 const fee=finite(p.fee)&&p.fee<=1?p.fee:null;
 const revenue=gross!==null&&fee!==null?round(gross*(1-fee)):null;
 // Cash margin counts only tradeable beetles, not the value of internal
 // products (mushrooms and mud). It is not the full economic value.
 const net=revenue!==null&&expenses!==null?round(revenue-expenses):null;
 const internal=['Wild Mushroom','Magic Mushroom','Mud'].map(name=>({name,amount:harvest.yields[name]}));
 return {...harvest,recipe,ingredients,rawCost,missingInputs,shovel,drill,plan,expenses:expenses===null?null:round(expenses),gross,knownGross,missingSales,revenue,net,internal,fee};
}
