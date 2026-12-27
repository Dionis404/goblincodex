import {TOOLS} from './toolCosts';
import {SKILLS} from './skills';
import {mechanicRank,type MechanicSetup} from './sfl-growing';
import type {FarmCalculatorSnapshot} from './farm-calculator-data';
import {DEFAULT_GEM_PACK,gemUsd} from './gemPacks';
import type {OptRow} from './farm-optimizer';
/** INITIAL_STOCK / INVENTORY_LIMIT: game/lib/constants.ts, paid restock:
 * events/landExpansion/restock.ts (20 Gems, moon berries excluded). */
export const RESTOCK_GEMS=20;
export type RestockOptions={extra:number;priceFlower:number|null;priceMode?:'auto'|'manual';warehouse:boolean;toolshed:boolean;tutorial?:boolean;gemPack?:number;payFlower?:boolean};
export const DEFAULT_RESTOCK:RestockOptions={extra:0,priceFlower:null,priceMode:'auto',warehouse:false,toolshed:false,gemPack:DEFAULT_GEM_PACK,payFlower:true};
export function restockDefaults(s?:FarmCalculatorSnapshot|null):RestockOptions{
 return {...DEFAULT_RESTOCK,warehouse:!!s?.buildingCounts?.Warehouse,toolshed:!!s?.buildingCounts?.Toolshed,tutorial:s?.island==='basic'&&(s.land??3)<=6,priceFlower:s?.flowerRate?.usdPerFlower?RESTOCK_GEMS*gemUsd(DEFAULT_GEM_PACK,true)/s.flowerRate.usdPerFlower:null};
}
export const SEED_STOCK:Record<string,number>={
 'Sunflower Seed':800,'Potato Seed':400,'Rhubarb Seed':400,'Zucchini Seed':400,'Pumpkin Seed':300,'Carrot Seed':200,'Cabbage Seed':180,'Yam Seed':180,'Soybean Seed':180,'Broccoli Seed':180,'Beetroot Seed':160,'Pepper Seed':160,'Cauliflower Seed':160,'Parsnip Seed':120,'Eggplant Seed':100,'Corn Seed':100,'Onion Seed':100,'Turnip Seed':80,'Radish Seed':80,'Wheat Seed':80,'Kale Seed':60,'Artichoke Seed':60,'Barley Seed':60,'Saltwort Seed':0,'Crystal Leaf Seed':36,
 'Grape Seed':10,'Olive Seed':10,'Rice Seed':10,'Tomato Seed':20,'Lemon Seed':20,'Blueberry Seed':20,'Orange Seed':20,'Apple Seed':20,'Banana Plant':20,'Sunpetal Seed':16,'Bloom Seed':8,'Lily Seed':4,'Edelweiss Seed':4,'Gladiolus Seed':4,'Lavender Seed':4,'Clover Seed':4,'Duskberry Seed':0,'Lunara Seed':0,'Celestine Seed':0,
};
const moonSeeds=new Set(['Duskberry Seed','Lunara Seed','Celestine Seed']);
const greenhouse=new Set(['Grape Seed','Olive Seed','Rice Seed']);
const basicFruit=new Set(['Blueberry Seed','Orange Seed']);
const advancedFruit=new Set(['Apple Seed','Banana Plant']);
function stockRank(s:MechanicSetup,skill:string,item:string){
 const r=mechanicRank(s,skill);if(!r)return 0;
 const value=SKILLS.find(x=>x.name===skill)?.upgrade?.effect as {ranks?:Record<string,number[]>}|undefined;
 return value?.ranks?.[item]?.[r-1]??0;
}
export function dailyShopStock(name:string,s:MechanicSetup,r:RestockOptions):number|null{
 if(Object.hasOwn(SEED_STOCK,name)){
  if(moonSeeds.has(name))return 0;
  return Math.ceil(SEED_STOCK[name]*(r.warehouse?1.2:1))+stockRank(s,'Crime Fruit',name);
 }
 const t=TOOLS.find(x=>x.name===name&&x.group==='workbench');
 if(!t||t.stock===undefined)return null;
 if(r.tutorial&&name==='Axe')return 0; // lifetime tutorial budget, not daily stock
 const total=Math.ceil(t.stock*(r.toolshed?1.5:1))+stockRank(s,'More Axes',name)+stockRank(s,'More Picks',name);
 return r.tutorial&&name==='Pickaxe'?Math.min(total,2):total;
}
export function seedInventoryLimit(name:string,stock:number):number|null{
 if(moonSeeds.has(name))return 10;
 if(!Object.hasOwn(SEED_STOCK,name))return null;
 return Math.ceil(stock*(greenhouse.has(name)?5:basicFruit.has(name)?2:advancedFruit.has(name)?1.5:2.5));
}
export type RestockLine={name:string;daily:number;wanted:number;used:number;available:number;inventoryLimit:number|null;special:boolean};
export type RestockReport={lines:RestockLine[];needed:number;paid:number;gems:number;cost:number|null;limited:boolean;special:boolean};
const roundBuy=(qty:number,stock:number)=>Math.max(0,Math.ceil(qty/stock-1e-9)-1);
const scaleNumber=(v:number|null,k:number)=>v===null?(k===0?0:null):v*k;
function scaleRow(r:OptRow,k:number):OptRow{
 if(k>=1-1e-10)return r;
 const scale=(v:number|undefined)=>v===undefined?undefined:v*k;
 return {...r,perDay:scaleNumber(r.perDay,k),gross:scaleNumber(r.gross,k),revenue:scaleNumber(r.revenue,k),cost:scaleNumber(r.cost,k),net:scaleNumber(r.net,k),output:Object.fromEntries(Object.entries(r.output).map(([n,q])=>[n,q*k])),oil:r.oil*k,toolsUsed:scale(r.toolsUsed),cycles:scale(r.cycles),bonusCoins:scale(r.bonusCoins),shopDemand:Object.fromEntries(Object.entries(r.shopDemand??{}).map(([n,q])=>[n,q*k])),note:r.note+' · ограничен запасом магазина'};
}
/** Shared daily pool across all rows. All rows that use the same material receive
 * a proportional share when limited, so one seed is never counted twice.
 * Non-restockable/event seed production is shown as conditional, not recurring profit. */
export function applyRestocks(input:OptRow[],s:MechanicSetup,r:RestockOptions):{rows:OptRow[];report:RestockReport}{
 const wanted:Record<string,number>={};for(const row of input)for(const [n,q] of Object.entries(row.shopDemand??{}))if(q>1e-10)wanted[n]=(wanted[n]??0)+q;
 const stocks=Object.fromEntries(Object.keys(wanted).map(n=>[n,dailyShopStock(n,s,r)]));
 const needed=Math.max(0,...Object.entries(wanted).map(([n,q])=>(stocks[n]??0)>0?roundBuy(q,stocks[n]!):0));
 const cap=r.extra===-1?needed:Math.max(0,Math.min(1000,Math.floor(r.extra)));
 let rows=input.map(row=>{
  const demand=Object.entries(row.shopDemand??{}).filter(([,q])=>q>1e-10);
  const k=Math.min(1,...demand.map(([n])=>(stocks[n]??0)>0?stocks[n]!*(1+cap)/wanted[n]:1));
  const result=scaleRow(row,k);
  if(demand.some(([n])=>stocks[n]===0))return {...result,net:null,note:result.note+' · семена/инструменты не восстанавливаются обычным рестоком; результат зависит от имеющегося запаса'};
  return result;
 });
 const used:Record<string,number>={};for(const row of rows)for(const [n,q] of Object.entries(row.shopDemand??{}))used[n]=(used[n]??0)+q;
 const paid=Math.max(0,...Object.entries(used).map(([n,q])=>(stocks[n]??0)>0?roundBuy(q,stocks[n]!):0));
 const cost=paid===0?0:r.priceFlower===null||!Number.isFinite(r.priceFlower)||r.priceFlower<0?null:paid*r.priceFlower;
 // One global restock replenishes all positions; allocate the cost only once,
 // according to each row's share of the demand for the exhausted stocks.
 const shortages=Object.keys(used).filter(n=>(stocks[n]??0)>0&&used[n]>stocks[n]!+1e-9);
 const weights=rows.map(row=>shortages.reduce((a,n)=>a+(row.shopDemand?.[n]??0)/stocks[n]!,0)),sum=weights.reduce((a,b)=>a+b,0);
 if(paid&&sum>0)rows=rows.map((row,i)=>{
  if(weights[i]===0)return row;
  const share=cost===null?null:cost*weights[i]/sum;
  return {...row,restockCost:share,cost:row.cost===null||share===null?null:row.cost+share,net:row.net===null||share===null?null:row.net-share};
 });
 const lines=Object.entries(wanted).flatMap(([name,q])=>{const daily=stocks[name];if(daily===null)return [];
  return [{name,daily,wanted:q,used:used[name]??0,available:daily*(1+cap),inventoryLimit:seedInventoryLimit(name,daily),special:daily===0}];
 }).sort((a,b)=>Number(b.special)-Number(a.special)||(b.wanted/Math.max(1,b.daily)-a.wanted/Math.max(1,a.daily)));
 return {rows,report:{lines,needed,paid,gems:paid*RESTOCK_GEMS,cost,limited:needed>cap,special:lines.some(l=>l.special)}};
}

export type ForecastRestock={needed:number;paid:number;cost:number|null;short:string[];unknown:string[]};
/** Finite forecasts use the stored inventory and remaining shop stock, plus
 * free UTC-day replenishments inside the forecast horizon. Cannot give exact
 * action order for purchases across distinct mechanics: this is a per-stream
 * aggregate feasibility check, not an instruction to spend Gems. */
export function forecastRestockBudget(demand:Record<string,number>,s:MechanicSetup,r:RestockOptions,snapshot:FarmCalculatorSnapshot,start:number,end:number):ForecastRestock|null{
 if(!snapshot.operations||!snapshot.stocks)return null;
 const stock=new Map(snapshot.operations.stock.map(x=>[x.name,x.count])),day=86400000;
 const futureDays=Math.max(0,Math.floor((end-1)/day)-Math.floor(start/day)),sameDay=Math.floor(Date.parse(snapshot.capturedAt)/day)===Math.floor(start/day);
 let needed=0;const short:string[]=[],unknown:string[]=[],rows:{name:string;remaining:number;daily:number}[]=[];
 for(const [name,q] of Object.entries(demand)){if(q<=1e-10)continue;const daily=dailyShopStock(name,s,r);if(daily===null){unknown.push(name);continue;}
  const inventory=snapshot.stocks[name];if(inventory===null||inventory===undefined){unknown.push(name);continue;}
  const available=inventory+(sameDay?(stock.get(name)??0):daily)+daily*futureDays;
  const remaining=Math.max(0,q-available);if(remaining<=1e-9)continue;
  if(daily===0){short.push(name);continue;}
  needed=Math.max(needed,Math.ceil(remaining/daily-1e-9));rows.push({name,remaining,daily});
 }
 const paid=r.extra===-1?needed:Math.min(needed,Math.max(0,Math.floor(r.extra))*(futureDays+1));
 for(const row of rows)if(row.remaining>paid*row.daily+1e-9)short.push(row.name);
 const cost=paid===0?0:r.priceFlower===null||!Number.isFinite(r.priceFlower)||r.priceFlower<0?null:paid*r.priceFlower;
 return {needed,paid,cost,short,unknown};
}
