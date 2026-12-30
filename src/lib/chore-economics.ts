/** NPC Chores, not faction chores. Based on official v3.2.3-nye
 * choreBoard.ts/completeNPCChore.ts and individual farm-activity events.
 * Actions are not their yield (Honey Harvested and Coins Spent are quantities). */
import type {FarmChore} from './farm-operations';
import {choreDefinition,parseReward} from './farm-order-mechanics';
import {getCurrentChapter} from './chapters';
import {poppyWeek} from './poppy-board';
import {deliveryUnits,directlyTradeable,type DeliveryMarket,type ProductionRecipe} from './delivery-production';
import {coinRateRows,coinRateSummary,NO_COIN_SELL_BOOSTS} from './coinRate';
import {PRODUCE_BY_NAME} from './sfl-produce-data';
import {EMPTY_SETUP,growModel,setupFromFarm} from './sfl-growing';
import {miningScenario,miningToolSignature,MINING_TOOLS} from './mechanic-relevance';
import type {MiningName} from './farm-mining-boosts';
import {TOOLS,toolIngredients,toolUnitPrice,oilUnitCost,NO_TOOL_BOOSTS,NO_OIL_BOOSTS} from './toolCosts';
import {RECIPE_BY_NAME} from './food';
import {FLOWER_RECIPES} from './flowerData.generated';
import {flowerCosts,flowerTimes,flowerRow,expectedFlowers,NO_FLOWER_BOOSTS} from './flowers';
import {cheapestAnimalCycle,NO_ANIMAL_BOOSTS,type AnimalType} from './animals';
import {FISH_RECORDS} from './fishData.generated';
import {isTradeResource} from './tradeable';
import {animalsFromFarm,toolsFromFarm,oilFromFarm,fishingFromFarm,flowersFromFarm,seasonFromFarm,coinsFromFarm} from './farm-presets';
import type {FarmCalculatorSnapshot} from './farm-calculator-data';
export type ChoreValue={cost:number|null;proceeds:number|null;coins:number|null;output:Record<string,number>;inputs:Record<string,number>;note:string;category:string;icon:string;estimated:boolean};
export type ChoreRow=FarmChore&{activity:string|null;baseTickets:number;ticket:number;remaining:number|null;full:ChoreValue;rest:ChoreValue|null};
export type ChoreBoard={week:number;at:number;pricedAt:number;ticketName:string;rows:ChoreRow[];coinRate:number|null;fee:number;personal:boolean};
export type MiningReference={cost:number|null;yield:number|null};
const WEEK=7*86400000;
const pos=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0;
export function choreRowsFromArchive(entries:{npc:string;task:string;reward:unknown;startedAt:number}[]):FarmChore[]{return entries.flatMap(r=>{const def=choreDefinition(r.task),reward=parseReward(r.reward);return r.npc&&r.task?[{kind:'npc' as const,npc:r.npc,name:r.task,status:'open' as const,progress:null,requirement:def?.requirement??null,resetsAt:poppyWeek(r.startedAt)+WEEK,startedAt:r.startedAt,reward,baseReward:reward,boosts:[]}]:[];});}
const empty=(note:string,category='Другое',icon='Scroll'):ChoreValue=>({cost:null,proceeds:null,coins:null,inputs:{},output:{},note,category,icon,estimated:true});
function multi(map:Record<string,number>,n:number){return Object.fromEntries(Object.entries(map).filter(([,v])=>v>0).map(([k,v])=>[k,v*n]));}
const sum=(values:(number|null)[])=>values.some(v=>v===null)?null:values.reduce<number>((s,v)=>s+(v??0),0);
// The reference list excludes these fish-based dishes, but their public
// game recipes are present in v3.2.3-nye consumables.ts.
const FISH_DISHES:Record<string,Record<string,number>>={
 'Fried Calamari':{Sunflower:200,Wheat:15,Squid:1},
 Gumbo:{Potato:50,Pumpkin:30,Carrot:20,'Red Snapper':3},
 Chowder:{Beetroot:10,Wheat:10,Parsnip:5,Anchovy:3},
};
const recipe=(n:string)=>RECIPE_BY_NAME.get(n)??RECIPE_BY_NAME.get(n.replace(/'/g,'’'))??(Object.hasOwn(FISH_DISHES,n)?{ingredients:Object.entries(FISH_DISHES[n])}:undefined);
export function valueChoreBoard(rows:FarmChore[],market:DeliveryMarket,at:number,pricedAt:number,farm?:FarmCalculatorSnapshot,miningRefs:Record<string,MiningReference>={},feeOverride?:number):ChoreBoard|null{
 const chapter=getCurrentChapter(new Date(at));if(!chapter)return null;
 const week=poppyWeek(at),fee=feeOverride??farm?.resourceFee??.15,setup=farm?setupFromFarm(farm):EMPTY_SETUP;
 const season=farm?seasonFromFarm(farm)??'winter':(['spring','summer','autumn','winter'] as const)[Math.max(0,Math.floor((at-Date.UTC(2024,11,16))/WEEK))%4];
 const rate=coinRateSummary(coinRateRows(market.buy,farm?coinsFromFarm(farm):NO_COIN_SELL_BOOSTS)),coinRate=rate.top.length===3?rate.rate:null;
 const base=deliveryUnits(market,coinRate,pricedAt);
 const tools=farm?toolsFromFarm(farm):NO_TOOL_BOOSTS,fishing=farm?fishingFromFarm(farm):null,animal=farm?animalsFromFarm(farm):NO_ANIMAL_BOOSTS;
 const tool=(name:string)=>{const t=TOOLS.find(t=>t.name===name);return t?{...toolIngredients(t,tools),coins:toolUnitPrice(t,tools)} as Record<string,number>:null;};
 const fishRecipes:Record<string,ProductionRecipe>={};
 for(const f of FISH_RECORDS){const baits=f.baits.filter(b=>['Earthworm','Grub','Red Wiggler','Fishing Lure'].includes(b)).map(name=>({name,cost:base(name).buy})).filter(b=>b.cost!==null).sort((a,b)=>a.cost!-b.cost!);if(!baits.length)continue;const basket={...(fishing?.ancientRod?{}:tool('Rod')??{}),[baits[0].name]:1};fishRecipes[f.name]={items:basket,output:1,note:'Ориентир одного заброса'};}
 const dishRecipes=Object.fromEntries(Object.entries(FISH_DISHES).map(([name,items])=>[name,{items,output:1,note:'Рецепт рыбного блюда'}]));
 const unit=deliveryUnits(market,coinRate,pricedAt,{...fishRecipes,...dishRecipes});
 const price=(name:string)=>name==='coins'?coinRate?1/coinRate:null:unit(name).buy;
 const basketValue=(items:Record<string,number>)=>sum(Object.entries(items).filter(([,q])=>q>0).map(([n,q])=>{const p=price(n);return p===null?null:p*q;}));
 const proceeds=(outputs:Record<string,number>)=>sum(Object.entries(outputs).filter(([,q])=>q>0).map(([n,q])=>{if(!directlyTradeable(n,pricedAt))return 0;const bid=market.offers[n];return pos(bid)?bid*q*(isTradeResource(n)?1-fee:.9):Object.hasOwn(market.offers,n)?0:null;}));
 const from=(category:string,icon:string,inputs:Record<string,number>,output:Record<string,number>,note:string,n:number,costOverride?:number|null,proceedsOverride?:number|null):ChoreValue=>{const i=multi(inputs,n),o=multi(output,n);return {category,icon,inputs:i,output:o,cost:costOverride===undefined?basketValue(i):costOverride===null?null:costOverride*n,coins:i.coins??0,proceeds:proceedsOverride===undefined?proceeds(o):proceedsOverride===null?null:proceedsOverride*n,note,estimated:true};};
 const flowerBoost=farm?flowersFromFarm(farm):NO_FLOWER_BOOSTS,flowerPrices=flowerCosts(market.buy,coinRate,flowerBoost),flowerTime=flowerTimes(flowerBoost);
 const get=(activity:string,count:number):ChoreValue=>{
  const [name,verb]=[activity.slice(0,activity.lastIndexOf(' ')),activity.slice(activity.lastIndexOf(' ')+1)];
  if(count===0)return {...empty('Требование выполнено; можно забрать награду.'),cost:0,coins:0,proceeds:0,estimated:false};
  if(verb==='Harvested'){
   const d=PRODUCE_BY_NAME.get(name);
   if(d){const m=growModel(d,{...setup,season}),seeds=Math.max(0,m.seedsPerPlant/m.harvestMean-(d.family==='crop'?.125:0));const inputs={coins:seeds*m.seedPrice,Oil:m.oil};const o={[name]:m.expected,...(m.goldPerHarvest?{Gold:m.goldPerHarvest}:{})};
    const oil=oilUnitCost(tools,farm?oilFromFarm(farm):NO_OIL_BOOSTS),oilCost=basketValue({...oil.resources,coins:oil.coins} as Record<string,number>);const seedCost=inputs.coins===0?0:coinRate?inputs.coins/coinRate:null;const fullCost=seedCost===null||m.oil>0&&oilCost===null?null:seedCost+m.oil*(oilCost??0);
    return from(d.family==='crop'?'Урожай':d.family==='fruit'?'Фрукты':'Теплица',name,inputs,o,d.family==='fruit'?'Цена семян распределена на среднее число сборов с куста. Урожай остаётся.':'Семена и масло по модели выращивания; урожай остаётся.'+(d.family==='crop'&&!d.season.includes(season)?' Сейчас вне сезона; проверь доступность.':''),count,fullCost);
   }
   if(name==='Honey')return from('Мёд','Honey',{}, {Honey:1},'Задание считает единицы мёда, не количество ульев. Затраты на цветы и ульи не включены.',count);
   if(Object.hasOwn(FLOWER_RECIPES,name)){
    const r=flowerRow(name,market.buy,{costs:flowerPrices,times:flowerTime,coinRate,boosts:flowerBoost,sort:'cheap'});const best=r.cheapest;
    return from('Цветы',name,{}, {[name]:expectedFlowers(flowerBoost)},best?'Себестоимость опыления и семени на один цикл. Цветок остаётся.':'Нет полной цены опыления.',count,best?.cost==null?null:best.cost*expectedFlowers(flowerBoost));
   }
  }
  if(verb==='Cooked'||verb==='Fed'){
   const r=recipe(name);if(verb==='Cooked'&&r){const i=Object.fromEntries(r.ingredients);return from('Кулинария',name,i,{[name]:1},'Ингредиенты рецепта; результат остаётся у игрока. Приготовление без дополнительного масла, один продукт за цикл.',count);}
   if(verb==='Fed')return from('Еда',name,{[name]:1},{},'Еда расходуется; опыт не переводим в FLOWER.',count);
  }
  if(verb==='Crafted'){const i=tool(name);if(i)return from('Инструменты',name,i,{[name]:1},'Крафт инструмента; он остаётся в инвентаре, даже если его нельзя продать.',count);}
  if(verb==='Mined'||verb==='Chopped'){
   const resource=(verb==='Chopped'?'Wood':name) as MiningName;if(Object.hasOwn(MINING_TOOLS,resource)){const p=miningScenario(setup,resource,!!farm&&['volcano','swamp','spooky','crystal','galaxy','marble'].includes(farm.island));const sig=miningToolSignature(setup,resource);const ref=miningRefs[resource];return from('Добыча',resource,{...sig.resources,coins:sig.coins},{[resource]:ref?.yield??p.expected},ref?'Средний сбор на узлах выбранной фермы с их уровнями и бонусами.':'Обычный узел, без ковки и временных бонусов.',count,ref?.cost!==undefined?ref.cost:undefined);}
  }
  if(activity==='Oil Drilled'){const o=oilUnitCost(tools,farm?oilFromFarm(farm):NO_OIL_BOOSTS);const i={...multi(o.resources as Record<string,number>,o.perDrill),coins:o.coins*o.perDrill};return from('Добыча','Oil',i,{Oil:o.perDrill},'Стоимость установки бура; нефтяная продукция не торгуется напрямую.',count);}
  if(verb==='Collected'&&['Egg','Milk','Wool'].includes(name)){
   const type:AnimalType=name==='Egg'?'Chicken':name==='Milk'?'Cow':'Sheep';const entries=Object.entries(farm?.animalLevels[type]??{}).map(([l,q])=>[Math.max(0,Math.min(15,Number(l))),q] as const).filter(([l,q])=>Number.isFinite(l)&&q>0);const levels=entries.length?entries:[[15,1] as const];const n=levels.reduce((s,[,q])=>s+q,0);const cycles=levels.map(([l,q])=>({w:q/n,row:cheapestAnimalCycle(type,l,animal,market.buy)}));const output:Record<string,number>={},inputs:Record<string,number>={};for(const {w,row} of cycles){for(const x of row.produce)output[x.name]=(output[x.name]??0)+x.amount*w;inputs[row.food]=(inputs[row.food]??0)+row.foodUnits*w;}
   const cost=sum(cycles.map(({w,row})=>row.feedCost===null?null:row.feedCost*w));return from('Животные',name,inputs,output,entries.length?'Средние затраты корма на цикл по уровням животных фермы; продукция остаётся.':'Ориентир для животного 15 уровня, без бонусов.',count,cost);
  }
  if(activity==='Rod Casted'){
   const baits=['Earthworm','Grub','Red Wiggler'].map(name=>({name,cost:price(name)})).filter(b=>b.cost!==null).sort((a,b)=>a.cost!-b.cost!);const bait=baits[0];if(!bait)return empty('Не хватает цены наживки.','Рыбалка','Rod');return from('Рыбалка','Rod',{...(fishing?.ancientRod?{}:tool('Rod')!),[bait.name]:1},{},'Обычный заброс с самой дешёвой оценённой наживкой. Рыба не продаётся за FLOWER; улов не вычитаем.',count);
  }
  if(activity==='Treasure Dug')return from('Раскопки','Sand Shovel',tool('Sand Shovel')!,{},'Только лопаты: Treasure Drilled отдельно. Консервативно не начисляем выручку от случайных находок.',count,undefined,0);
  if(activity==='Coins Spent')return from('Монеты','coins',{coins:1},{},'Сам расход монет, не чистый убыток; покупки могут засчитываться и в другие задания.',count,undefined,null);
  return empty('Механика пока не оценена — стоимость неизвестна.','Другое',name);
 };
 const selected=rows.filter(r=>r.kind==='npc'&&(r.startedAt==null||poppyWeek(r.startedAt)===week));
 if(!selected.length)return null;
 return {week,at,pricedAt,ticketName:chapter.ticket,coinRate,fee,personal:!!farm,rows:selected.map(r=>{
  const d=choreDefinition(r.name),activity=d?.activity??null,required=d?.requirement??r.requirement,remaining=r.status==='completed'?0:required!==null&&r.progress!==null?Math.max(0,required-r.progress):null;
  const ticket=(r.reward.items.find(i=>i.name===chapter.ticket)?.count??0),baseTickets=((r.baseReward??r.reward).items.find(i=>i.name===chapter.ticket)?.count??0);
  return {...r,activity,requirement:required,ticket,baseTickets,remaining,full:activity&&required!==null?get(activity,required):empty('Нет проверенной нормы задания.'),rest:activity&&remaining!==null?get(activity,remaining):null};
 })};
}
export function choreTotals(board:ChoreBoard,scope:'all'|'remaining',mode:'gross'|'net',manualBonus=0){
 const rows=board.rows.filter(r=>scope==='all'||r.status!=='completed').map(r=>{const v=scope==='all'?r.full:r.rest??empty('Прогресс неизвестен.'),tickets=r.ticket+(r.ticket&&r.status!=='completed'?manualBonus:0),cost=mode==='gross'?v.cost:v.cost!==null&&v.proceeds!==null?v.cost-v.proceeds:null;return {...r,v,tickets,cost,perTicket:cost!==null&&tickets>0?cost/tickets:null};});
 // A new harvest/fishing action advances every open chore for that activity.
 // Do not add two costs for the same action; keep the larger requirement.
 const groups=new Map<string,(typeof rows)[number]>();for(const r of rows){const key=r.activity??r.npc+'|'+r.name,prev=groups.get(key),target=scope==='all'?r.requirement:r.remaining,p=prev?(scope==='all'?prev.requirement:prev.remaining):null;if(!prev||target!==null&&(p===null||target>p))groups.set(key,r);}
 const unique=[...groups.values()],tickets=rows.reduce((s,r)=>s+r.tickets,0),known=unique.reduce((s,r)=>s+(r.cost??0),0),priced=unique.filter(r=>r.cost!==null).length;
 // A coin-spending goal may overlap every other activity: do not claim a
 // precisely optimized budget when the future spending itself is unspecified.
 const overlap=unique.some(r=>r.activity==='Coins Spent');const cost=priced===unique.length?known:null;
 return {rows,unique:unique.length,tickets,known,priced,cost,perTicket:cost!==null&&tickets>0?cost/tickets:null,overlap};
}
