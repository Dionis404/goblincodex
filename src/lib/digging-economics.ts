import {DIG_FORMATIONS,type DigHole,type DigCell} from './sfl-digging';
import {TOOLS,toolUnitPrice,toolIngredients,NO_TOOL_BOOSTS,type ToolName} from './toolCosts';
// Sunflower Land treasure.ts + treasureSold.ts, revision 32a0a47af83610f2fe7ff142948ac9ec006d7183.
export const TREASURE_COINS:Readonly<Record<string,number>>={
 Sand:10,'Camel Bone':10,Crab:15,'Old Bottle':22.5,'Sea Cucumber':22.5,Vase:50,Seaweed:75,'Cockle Shell':100,Starfish:112.5,'Wooden Compass':131.25,'Iron Compass':187.5,'Emerald Compass':187.5,Pipi:187.5,Hieroglyph:250,'Clam Shell':375,Coral:1500,Pearl:3750,'Pirate Bounty':7500,
 Scarab:200,'Cow Skull':200,'Ancient Clock':200,'Broken Pillar':200,Coprolite:200,'Moon Crystal':200,'Ammonite Shell':200,'Salt Dino Egg':200,'Otter Pebble':200,'Clover Coin':200
};
export type DigEconomicBoosts={treasureMap:boolean;camel:boolean;ancientShovel:boolean;artist:boolean;potOfLuck:boolean};
export const NO_DIG_BOOSTS:DigEconomicBoosts={treasureMap:false,camel:false,ancientShovel:false,artist:false,potOfLuck:false};
export function treasureCoins(name:string,b:DigEconomicBoosts,quantity=1):number|null{
 if(!Object.hasOwn(TREASURE_COINS,name))return null;
 return TREASURE_COINS[name]*quantity*(1+(b.treasureMap ? 0.2 : 0)+(b.camel ? 0.3 : 0));
}
export type DigPriceInputs={rate:number|null;buy:(name:string)=>number|null;oil:number|null;sale:(name:string)=>number|null;fee:number|null};
export type DigTool='Sand Shovel'|'Sand Drill';
export type DigToolCost={name:DigTool;coins:number;ingredients:Record<string,number>;flower:number|null;coinEquivalent:number|null;missing:string[]};
export function digToolCost(name:DigTool,b:DigEconomicBoosts,p:DigPriceInputs):DigToolCost{
 const def=TOOLS.find(t=>t.name===name as ToolName)!;
 const free=name==='Sand Shovel'&&b.ancientShovel;
 const coins=free?0:toolUnitPrice(def,{...NO_TOOL_BOOSTS,artist:b.artist});
 const ingredients=free?{}:toolIngredients(def,{...NO_TOOL_BOOSTS,artist:b.artist}) as Record<string,number>;
 const missing:string[]=[];let flower=0;
 if(coins>0){if(p.rate&&p.rate>0)flower+=coins/p.rate;else missing.push('Курс монет');}
 for(const [item,q] of Object.entries(ingredients)){
  const value=item==='Oil'?p.oil:p.buy(item);
  if(value===null||!Number.isFinite(value)||value<0)missing.push(item);else flower+=value*q;
 }
 return {name,coins,ingredients,flower:missing.length?null:flower,coinEquivalent:missing.length?null:flower===0?0:p.rate&&p.rate>0?flower*p.rate:null,missing};
}
export type DigLoot={name:string;amount:number};
export function collectDigLoot(holes:DigHole[]):DigLoot[]{
 const totals=new Map<string,number>();
 for(const h of holes)for(const item of h.items??[{name:h.item,amount:1}])totals.set(item.name,(totals.get(item.name)??0)+item.amount);
 return [...totals].map(([name,amount])=>({name,amount}));
}
export function remainingFormationLoot(patterns:string[]|null,artifact:string|null,holes:DigHole[]):DigLoot[]|null{
 if(!patterns||!artifact||patterns.some(p=>!Object.hasOwn(DIG_FORMATIONS,p)))return null;
 const counts=new Map<string,number>();
 for(const id of patterns)for(const p of DIG_FORMATIONS[id]){const n=p.item==='Seasonal Artefact'?artifact:p.item;counts.set(n,(counts.get(n)??0)+1);}
 // One known primary hole removes one formation tile, even if a bonus
 // awarded more than one item. Sand and crab are not formation contents.
 for(const h of holes)if(counts.has(h.item))counts.set(h.item,Math.max(0,counts.get(h.item)!-1));
 return [...counts].flatMap(([name,amount])=>amount?[{name,amount}]:[]);
}
export function digLootValue(items:DigLoot[],b:DigEconomicBoosts,p:DigPriceInputs){
 let coins=0,marketFlower=0;const missing:string[]=[];
 for(const item of items){
  const c=treasureCoins(item.name,b,item.amount);
  if(c!==null){coins+=c;continue;}
  const price=p.sale(item.name);
  if(price===null||p.fee===null)missing.push(item.name);else marketFlower+=price*item.amount*(1-p.fee);
 }
 const flower=missing.length||coins>0&&!p.rate?null:marketFlower+(coins>0?coins/p.rate!:0);
 return {coins,marketFlower,flower,coinEquivalent:flower===0?0:flower!==null&&p.rate?flower*p.rate:null,missing};
}
export function estimateDigNet(loot:ReturnType<typeof digLootValue>,shovels:number,drills:number,shovel:DigToolCost,drill:DigToolCost){
 const expense=shovels>0&&shovel.flower===null||drills>0&&drill.flower===null?null:shovels*(shovel.flower??0)+drills*(drill.flower??0);
 return {expense,net:expense!==null&&loot.flower!==null?loot.flower-expense:null};
}

// A guaranteed find is a recommendation only if its known base proceeds
// exceed the full opportunity cost of a single shovel. Unpriced items and
// unknown identities stay visible on the map, but are never called profitable.
export function profitableDigTargets(cells:DigCell[],b:DigEconomicBoosts,p:DigPriceInputs,shovel:DigToolCost){
 const guaranteed=cells.filter(c=>c.status==='sure'&&!c.item);
 let unknown=0,unprofitable=0;
 const profitable=guaranteed.flatMap(cell=>{
  if(!cell.prediction||shovel.flower===null){unknown++;return [];}
  const loot=digLootValue([{name:cell.prediction,amount:1}],b,p);
  if(loot.flower===null){unknown++;return [];}
  const net=loot.flower-shovel.flower;
  if(net<=1e-10){unprofitable++;return [];}
  return [{cell,net,coinEquivalent:p.rate&&p.rate>0?net*p.rate:null}];
 }).sort((a,b)=>b.net-a.net);
 return {profitable,unknown,unprofitable};
}
