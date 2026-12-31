import {pigStockPlan} from './pig-feed-stock';
import {isMarketResource,limitedSaleAmount,LIMITED_MARKETPLACE_FEE} from './tradeable';
import {applyRestocks,dailyShopStock,DEFAULT_RESTOCK,type RestockOptions,type RestockReport} from './farm-restock';
import {lavaPitModel,obsidianOwnUse} from './sfl-lava-pit';
import {READY_VISITS,DEFAULT_SCHEDULE,scheduledCyclesPerDay,scheduledSaltCharges,scheduledMachineRuntime,scheduledCrimstoneRate,scheduledAnimalLoves,type FarmSchedule} from './farm-schedule';
import {PRODUCE,PRODUCE_BY_NAME,type ProduceFamily,type ProduceDef} from './sfl-produce-data';
import {EMPTY_SCENARIO,growModel,growPlan,mechanicRank,mechanicSkill,type MechanicSetup,type GrowModel} from './sfl-growing';
import {saltModel,honeyModel,machineModel,MACHINE_CROPS,SALT_FARM_COSTS,SALT_SCULPTURE_COSTS,SALT_NODES} from './sfl-production';
import {miningTier,type MiningName,type MiningTier} from './farm-mining-boosts';
import {miningScenario,MINING_TOOLS,miningToolsPerHarvest,mechanicToolBoosts} from './mechanic-relevance';
import {TOOLS,oilUnitCost,oilFlowerPrice,NO_OIL_BOOSTS,toolUnitPrice,toolIngredients,type SkillRank,type ToolName} from './toolCosts';
import {cycleRow,cheapestAnimalCycle,sleepHours,MAX_LEVEL,NO_ANIMAL_BOOSTS,ITEM_BOOSTS,BUD_AURA,type AnimalBoosts,type BudAura,type SkillName} from './animals';
import {COMPOSTER_NAMES,compostAmount,composterHours,wormStats,runCost,type ComposterName} from './composter';
import {COMPOSTERS} from './composterData.generated';
import {recipeRows,type Rack} from './fermentation';
import {expectedFishPerCast,expectedRandomFishPerCast,fishingDailyLimit,NO_FISHING_BOOSTS,type FishTier} from './fishYield';
import {CRUSTACEAN_LOOKUP,WATER_TRAPS} from './fishData.generated';
import {readyHours as trapHours,expectedYield as trapYield,type PotName} from './crustaceans';
import type {SeasonName} from './baitCosts';
import {ANIMAL_SKILL_EFFECTS} from './animalData.generated';
import {MECHANIC_BOOST_FALLBACK,type MechanicBoostEntry} from './mechanic-boost-catalog';
import {SKILLS,costForSkillRank} from './skills';
import type {FarmCalculatorSnapshot} from './farm-calculator-data';
import type {OptimizerMarket,OptimizerSaleMode} from './farm-optimizer-market';

export const OPT_GROUPS=['crop','fruit','greenhouse','mining','salt','honey','machine','animal','compost','fermentation','spice','fishing','traps','lava'] as const;
export type OptGroup=typeof OPT_GROUPS[number];
export type AnimalLevelGroup={level:number;count:number};
export type PlanEntry={id:string;group:OptGroup;name:string;count:number;animalLevels?:AnimalLevelGroup[];animalLevel?:number;tiers?:Pick<MiningTier,'tier'|'multiplier'|'count'|'areaBonus'>[];budOverride?:number|null;batchSize?:number};
export type OptimizerOptions={visits:number;schedule?:FarmSchedule;fee:number|null;coinRate:number|null;saleMode:OptimizerSaleMode;honeyDuty:number;honeyCost:number;animalLoves:number;animalFeedMode?:'favorite'|'best';volcano:boolean;level:number|null;ascended:boolean;season:string;saltLevel:number;restock?:RestockOptions};
export const DEFAULT_OPTIONS:OptimizerOptions={visits:READY_VISITS,schedule:DEFAULT_SCHEDULE,fee:.15,coinRate:null,saleMode:'average',honeyDuty:1,honeyCost:0,animalLoves:2,animalFeedMode:'favorite',volcano:false,level:null,ascended:false,season:'winter',saltLevel:0,restock:DEFAULT_RESTOCK};
export const OPT_GROUP_LABELS:Record<OptGroup,string>={crop:'Грядки',fruit:'Фрукты',greenhouse:'Теплица',mining:'Добыча',salt:'Соль',honey:'Мёд',machine:'Crop Machine',animal:'Животные',compost:'Компостеры',fermentation:'Ферментация',spice:'Специи',fishing:'Рыбалка',traps:'Раколовки',lava:'Обсидиан'};
export type OptRow=PlanEntry&{hours:number;perUnit:number|null;expectedPerUnit:number|null;perDay:number|null;unitLabel:string;gross:number|null;revenue:number|null;cost:number|null;net:number|null;note:string;output:Record<string,number>;oil:number;toolsUsed?:number;toolName?:ToolName;toolUnitCost?:number|null;cycles?:number;batchCost?:number|null;batchOutput?:number;bonusCoins?:number;shopDemand?:Record<string,number>;restockCost?:number|null;sellablePerDay?:number;ownUse?:ReturnType<typeof obsidianOwnUse>;requestedCasts?:number};
export type OptResult={rows:OptRow[];knownNet:number;missing:number;internal:number;total:number|null;oilCost:number|null;oilDemand:number;restock?:RestockReport};
// Internal production has no market sale. Do not treat it as an unpriced
// market position or use stale/fictional market quotes for it.
export function isInternalProduction(r:Pick<OptRow,'group'|'output'>):boolean{
 return ['compost','fishing','traps','fermentation','spice'].includes(r.group)&&Object.keys(r.output).every(n=>!isMarketResource(n));
}
const finite=(n:number|null|undefined):n is number=>typeof n==='number'&&Number.isFinite(n);
const positive=(n:number|null|undefined):n is number=>finite(n)&&n>0;
const rank=(s:MechanicSetup,n:string)=>mechanicRank(s,n) as SkillRank;
const has=(s:MechanicSetup,n:string)=>s.items.includes(n);
export const optimizerBuyPrice=(m:OptimizerMarket,n:string,mode:OptimizerSaleMode='floor')=>{const v=mode==='average'?m[n]?.averageFloor:m[n]?.floor;return m[n]?.tradeable!==false&&positive(v)?v:null;};
const buy=optimizerBuyPrice;
export const optimizerSalePrice=(m:OptimizerMarket,n:string,mode:OptimizerSaleMode)=>m[n]?.tradeable!==false&&positive(m[n]?.[mode])?m[n][mode]:null;
const cost=(n:number,p:number|null)=>n===0?0:positive(p)?n*p:null;
const sum=(values:(number|null)[])=>values.every(finite)?values.reduce<number>((a,v)=>a+v!,0):null;
const coins=(n:number,r:number|null)=>n===0?0:positive(r)?n/r:null;
const basket=(items:Record<string,number|undefined>,m:OptimizerMarket,mode:OptimizerSaleMode='floor')=>sum(Object.entries(items).map(([k,v])=>cost(v??0,buy(m,k,mode))));
/** At evenly spaced visits one harvest occurs on the next visit after readiness.
 * Fractional cycles are a long-term mean, not today’s exact timer. 0 = instant collection. */
export function cyclesPerDay(hours:number,visits:number):number{
 if(!positive(hours))return 0;if(visits<=0)return 24/hours;
 const gap=24/visits;return 24/(Math.max(1,Math.ceil(hours/gap-1e-10))*gap);
}
export function plannedCycles(hours:number,o:OptimizerOptions,instantPct=0){return o.schedule||o.visits===READY_VISITS?scheduledCyclesPerDay(hours,o.visits,o.schedule??DEFAULT_SCHEDULE,instantPct):cyclesPerDay(hours,o.visits)/(1-instantPct/100);}
function row(entry:PlanEntry,hours:number,normal:number|null,mean:number|null,output:Record<string,number>,costValue:number|null,m:OptimizerMarket,o:OptimizerOptions,note:string,unitLabel='шт.',oil=0):OptRow{
 const perDay=Object.hasOwn(output,entry.name)?output[entry.name]:Object.keys(output).length===1?Object.values(output)[0]:null,gross=isInternalProduction({...entry,output})?null:sum(Object.entries(output).map(([n,q])=>cost(q,optimizerSalePrice(m,n,o.saleMode))));
 const revenue=gross!==null&&o.fee!==null?gross*(1-o.fee):null,net=revenue!==null&&costValue!==null?revenue-costValue:null;
 return {...entry,hours,perUnit:normal,expectedPerUnit:mean,perDay,unitLabel,gross,revenue,cost:costValue,net,note,output,oil};
}
export function optimizerToolCost(name:ToolName,s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions){
 const t=TOOLS.find(x=>x.name===name)!,b=mechanicToolBoosts(s);return sum([coins(toolUnitPrice(t,b),o.coinRate),basket(toolIngredients(t,b),m,o.saleMode)]);
}
export function optimizerOilUnit(s:MechanicSetup){
 const b={...NO_OIL_BOOSTS,oilCan:has(s,'Oil Can'),oilOveralls:has(s,'Oil Overalls'),oilGallon:has(s,'Oil Gallon'),knightChicken:has(s,'Knight Chicken'),battleFish:has(s,'Battle Fish'),oilExtraction:rank(s,'Oil Extraction'),infernalDrill:has(s,'Infernal Drill')};
 return oilUnitCost(mechanicToolBoosts(s),b);
}
export function optimizerOilCost(s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions){
 const unit=optimizerOilUnit(s);
 const p=Object.fromEntries(Object.keys(unit.resources).map(n=>[n,buy(m,n,o.saleMode)]));
 return sum([oilFlowerPrice(unit,p),coins(unit.coins,o.coinRate)]);
}
/** Same daily shop budget for the detailed cultivation view, including the
 * user-selected fertiliser and local bonus scenario. Period is a scaled mean. */
export function budgetedGrowPlan(d:ProduceDef,md:GrowModel,count:number,period:number,s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions,extraCost=0){
 const dailyHours=plannedCycles(md.hours,o)*md.hours,price=optimizerSalePrice(m,d.name,o.saleMode),gold=optimizerSalePrice(m,'Gold',o.saleMode),oilPrice=optimizerOilCost(s,m,o);
 const make=(h:number)=>growPlan(d,md,count,h,o.fee,price,o.coinRate,oilPrice,extraCost,gold);
 const daily=make(dailyHours),factor=period/24;
 if(!o.restock)return {...make(dailyHours*factor),restockCost:0 as number|null,stockFactor:1,stockSpecial:false};
 const costs=sum([coins(daily.coins,o.coinRate),daily.oil===0?0:oilPrice===null?null:daily.oil*oilPrice,extraCost*daily.collections/md.harvestMean]);
 const raw={...row({id:'grow',group:d.family,name:d.name,count},md.hours,md.normal,md.expected,{[d.name]:daily.output,...(daily.bonusGold?{Gold:daily.bonusGold}:{})},costs,m,o,'Семена','шт.',daily.oil),shopDemand:{[d.seed]:daily.seedCount},cycles:daily.collections};
 const oil=optimizerOilUnit(s);if(daily.oil>0&&!oil.free&&oil.perDrill>0)raw.shopDemand['Oil Drill']=daily.oil/oil.perDrill;
 const {rows,report}=applyRestocks([raw],s,o.restock),actual=rows[0],stockFactor=daily.collections>0?(actual.cycles??0)/daily.collections:1;
 return {...make(dailyHours*stockFactor*factor),margin:actual.net===null?null:actual.net*factor,restockCost:report.cost===null?null:report.cost*factor,stockFactor,stockSpecial:report.special};
}
function animalBoosts(s:MechanicSetup,o:OptimizerOptions):AnimalBoosts{
 const items=Object.fromEntries(ITEM_BOOSTS.filter(b=>!b.temporary&&b.name!=='Bale'&&(has(s,b.name)||s.badges.includes(b.name))).map(b=>[b.name,true]));
 const skills=Object.fromEntries(Object.keys(ANIMAL_SKILL_EFFECTS).map(n=>[n,rank(s,n)])) as Partial<Record<SkillName,SkillRank>>;
 const budYield=(egg:boolean)=>Math.max(0,...s.buds.map(b=>(BUD_AURA[b.aura as BudAura]??1)*((b.type==='Retreat'?.2:0)+(egg&&b.stem==='Egg Head'?.2:0))));
 return {...NO_ANIMAL_BOOSTS,items,skills,loves:Math.max(0,Math.min(2,Math.floor(o.animalLoves))) as 0|1|2,baleEconomy:rank(s,'Bale Economy')>0,importedBudYields:{egg:budYield(true),other:budYield(false)}};
}
/** One-time alternative using inventory; never included in recurring net. */
export function optimizerPigStockPlan(entries:PlanEntry[],s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions,stocks:FarmCalculatorSnapshot['stocks']|undefined){
 const pigs=entries.filter(e=>e.group==='animal'&&e.name==='Pig'&&positive(e.count));
 if(!pigs.length||pigs.some(e=>e.animalLevels&&e.animalLevels.reduce((a,g)=>a+g.count,0)!==e.count))return null;
 const groups=pigs.flatMap(e=>e.animalLevels??[{level:e.animalLevel??MAX_LEVEL,count:e.count}]);
 const boosts=animalBoosts(s,o),hours=sleepHours('Pig',boosts),loves=o.schedule||o.visits===READY_VISITS?scheduledAnimalLoves(hours,o.visits,o.schedule??DEFAULT_SCHEDULE,o.animalLoves):o.animalLoves;
 const prices=Object.fromEntries(Object.keys(m).map(n=>[n,buy(m,n,o.saleMode)]));
 return pigStockPlan(groups,boosts,prices,stocks,loves,o.animalFeedMode);
}
const composterBoosts=(s:MechanicSetup)=>({turdTopper:has(s,'Turd Topper'),bucketOWorms:has(s,"Bucket O' Worms"),sawFish:has(s,'Saw Fish'),deepSeaSlug:has(s,'Deep Sea Slug'),soilKrabby:has(s,'Soil Krabby'),strawHouse:has(s,'Straw House'),efficientBin:rank(s,'Efficient Bin'),turboCharged:rank(s,'Turbo Charged'),premiumWorms:rank(s,'Premium Worms'),compostingRevamp:rank(s,'Composting Revamp'),wormyTreat:rank(s,'Wormy Treat'),compostingOverhaul:rank(s,'Composting Overhaul'),swiftDecomposer:rank(s,'Swift Decomposer'),featheryBusiness:rank(s,'Feathery Business'),compostingBonanza:rank(s,'Composting Bonanza')});
function evaluateEntry(e:PlanEntry,s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions,oil:number|null):OptRow|null{
 const count=e.count;if(!positive(count))return null;
 if(['crop','fruit','greenhouse'].includes(e.group)){
  const d=PRODUCE_BY_NAME.get(e.name);if(!d||d.family!==e.group)return null;
  const md=growModel(d,s,EMPTY_SCENARIO),cycles=plannedCycles(md.hours,o);
  const p=growPlan(d,md,count,cycles*md.hours,o.fee??0,optimizerSalePrice(m,d.name,o.saleMode),o.coinRate,oil,0,optimizerSalePrice(m,'Gold',o.saleMode));
  return {...row(e,md.hours,md.normal,md.expected,{[d.name]:p.output,...(p.bonusGold?{Gold:p.bonusGold}:{})},sum([coins(p.coins,o.coinRate),p.oil===0?0:oil===null?null:oil*p.oil]),m,o,d.family==='fruit'?'Цена растения распределена на серию сборов':d.family==='greenhouse'?'Семена и нефть':'Семена и время роста','шт.',p.oil),shopDemand:{[d.seed]:p.seedCount},cycles:p.collections};
 }
 if(e.group==='mining'){
  const n=e.name as MiningName;if(!Object.hasOwn(MINING_TOOLS,n))return null;
  const b=miningScenario(s,n,o.volcano,e.budOverride??null);
  const tiers=e.tiers&&e.tiers.reduce((a,t)=>a+t.count,0)===count?e.tiers:[{tier:1,multiplier:1,count,areaBonus:0}];
  let total=0,normal=0,mean=0,toolCount=0,bonusCoins=0;
  // Instant refresh is an independent geometric retry within a visit, then the
  // ordinary cooldown governs the next visit. This avoids applying boost twice.
  const streak=n==='Crimstone'&&(o.schedule||o.visits===READY_VISITS)?scheduledCrimstoneRate(b.normalHours,o.visits,o.schedule??DEFAULT_SCHEDULE,b.instantChance):null;
  const cycles=streak?.cycles??plannedCycles(b.normalHours,o,b.instantChance);
  for(const g of tiers){const t=miningTier(b,n,g.tier,g.multiplier,g.areaBonus);const expected=streak&&t.fifth!==null?t.normal+(t.fifth-t.normal)*streak.fifthFraction:t.expected;normal+=t.normal*g.count;mean+=expected*g.count;total+=expected*g.count*cycles;
   const uses=miningToolsPerHarvest(s,n,g.multiplier);toolCount+=uses*g.count*cycles;
   if(n==='Wood')bonusCoins+=200*g.multiplier*g.count*cycles*mechanicSkill(s,'Money Tree')/100;
  }
  const tc=optimizerToolCost(MINING_TOOLS[n],s,m,o),res=row(e,b.normalHours,normal/count,mean/count,{[n]:total},toolCount===0?0:tc===null?null:toolCount*tc,m,o,e.tiers&&tiers===e.tiers?'Уровни нод и зоны действия':'Ноды 1-го уровня; инструменты учтены'),cv=coins(bonusCoins,o.coinRate);return {...res,gross:sum([res.gross,cv]),revenue:sum([res.revenue,cv]),net:sum([res.net,cv]),bonusCoins,toolsUsed:toolCount,toolName:MINING_TOOLS[n],toolUnitCost:tc,cycles,shopDemand:{[MINING_TOOLS[n]]:toolCount}};
 }
 if(e.group==='salt'){
  const sm=saltModel(s,o.saltLevel),cycles=o.schedule||o.visits===READY_VISITS?scheduledSaltCharges(sm.hours,sm.maxCharges,o.visits,o.schedule??DEFAULT_SCHEDULE):Math.min(24/sm.hours,o.visits<=0?Infinity:o.visits*sm.maxCharges),rakes=cycles*count,tc=optimizerToolCost('Salt Rake',s,m,o);
  return {...row(e,sm.hours,sm.perRake,sm.perRake,{Salt:rakes*sm.perRake},rakes===0?0:tc===null?null:rakes*tc,m,o,'Заряды, грабли; Sea Blessed не включён в среднее'),toolsUsed:rakes,toolName:'Salt Rake',toolUnitCost:tc,cycles,shopDemand:{'Salt Rake':rakes}};
 }
 if(e.group==='honey'){
  const hm=honeyModel(s,count,o.honeyDuty),cycles=o.honeyDuty>0?plannedCycles(hm.hours/o.honeyDuty,o):0;
  return row(e,hm.hours,hm.yieldPerHive,hm.yieldPerHive,{Honey:cycles*hm.yieldPerHive*count},o.honeyCost*count,m,o,'Доля времени с цветами; дополнительная стоимость цветов задаётся вручную');
 }
 if(e.group==='machine'){
  const d=PRODUCE_BY_NAME.get(e.name);if(!d)return null;const md=machineModel(s,d,e.batchSize??100);if(!md.allowed||!positive(md.hours))return null;
  const runtime=o.schedule||o.visits===READY_VISITS?scheduledMachineRuntime(md.tankHours,o.visits,o.schedule??DEFAULT_SCHEDULE):o.visits>0?Math.min(24,o.visits*md.tankHours):24,cycles=runtime/md.hours*count;
  const oilUsed=cycles*md.totalOil;
  const g=growModel(d,s);return {...row(e,md.hours,g.normal,g.expected,{[d.name]:cycles*md.output},sum([coins(cycles*md.seedCoins,o.coinRate),oilUsed===0?0:oil===null?null:oilUsed*oil]),m,o,'Партия '+(e.batchSize??100)+' семян, достаточная очередь и заправка','шт./семя',oilUsed),cycles,batchCost:sum([coins(md.seedCoins,o.coinRate),md.totalOil===0?0:oil===null?null:md.totalOil*oil]),batchOutput:md.output,shopDemand:{[d.seed]:cycles*(e.batchSize??100)}};
 }
 if(e.group==='animal'){
  if(!['Chicken','Sheep','Cow','Pig'].includes(e.name))return null;
  const a=e.name as 'Chicken'|'Sheep'|'Cow'|'Pig',boosts=animalBoosts(s,o),hours=sleepHours(a,boosts),prices=Object.fromEntries(Object.keys(m).map(n=>[n,buy(m,n,o.saleMode)])),loves=o.schedule||o.visits===READY_VISITS?scheduledAnimalLoves(hours,o.visits,o.schedule??DEFAULT_SCHEDULE,o.animalLoves):o.animalLoves;
  // A farm entry always carries its level histogram, even if the snapshot
  // is incomplete. Only explicitly manual scenarios default to max level.
  const groups=e.animalLevels??[{level:e.animalLevel??MAX_LEVEL,count}];
  const known=groups.reduce((total,g)=>total+g.count,0);
  if(known!==count||groups.some(g=>!Number.isInteger(g.level)||g.level<0||g.level>MAX_LEVEL||!Number.isInteger(g.count)||g.count<=0)){
   return {...row(e,hours,null,null,{},null,m,o,'Нет полных данных об уровнях животных. Обновите снимок или явно задайте уровень в ручном сценарии.'),gross:null,revenue:null,net:null};
  }
  const cycles=plannedCycles(hours,o),output:Record<string,number>={},oneCycle:Record<string,number>={};
  const parts=groups.map(g=>({g,p:o.animalFeedMode==='best'?cheapestAnimalCycle(a,g.level,boosts,prices,loves):cycleRow(a,g.level,boosts,prices,null,undefined,loves)}));
  for(const {g,p} of parts)for(const x of p.produce){
   oneCycle[x.name]=(oneCycle[x.name]??0)+x.amount*g.count;
   output[x.name]=(output[x.name]??0)+x.amount*g.count*cycles;
  }
  const totalCost=sum(parts.map(({g,p})=>p.feedCost===null?null:p.feedCost*g.count*cycles));
  const perUnit=Object.keys(oneCycle).length===1?Object.values(oneCycle)[0]/count:null;
  const levels=e.animalLevels?'Уровни из снимка: '+groups.map(g=>g.count+'×'+g.level).join(', '):'Ручной уровень '+groups[0].level;
  const foods=[...new Set(parts.map(({p})=>p.food))].join(', ');
  return row(e,hours,perUnit,perUnit,output,totalCost,m,o,levels+' · '+foods+' · поглаживаний '+loves.toFixed(2)+' / цикл'+(a==='Pig'?' · Щетина при сдаче отдельно':'')+(o.animalFeedMode==='best'?' · самый дешёвый корм с ценой':''));
 }
 if(e.group==='lava'){
  const model=lavaPitModel(o.season,s.items);if(!model.recipe)return null;
  const cycles=plannedCycles(model.hours,o,model.instantPct)*count,oilUsed=(model.ingredients.Oil??0)*cycles,inputs={...model.ingredients};delete inputs.Oil;
  const materials=basket(inputs,m,o.saleMode),perCycle=sum([materials,model.ingredients.Oil?oil===null?null:oil*model.ingredients.Oil:0]);
  return {...row(e,model.hours,model.output,model.output,{Obsidian:model.output*cycles},perCycle===null?null:perCycle*cycles,m,o,'Ограниченная торговля: 1 обсидиан в неделю на ферму, комиссия 10%; остаток для развития','шт.',oilUsed),cycles};
 }
 if(e.group==='compost'){
  if(!COMPOSTER_NAMES.includes(e.name as ComposterName))return null;
  const n=e.name as ComposterName,b=composterBoosts(s);
  const h=composterHours(n,b),cycles=plannedCycles(h,o)*count,prices=Object.fromEntries(Object.keys(m).map(n=>[n,buy(m,n,o.saleMode)])),p=runCost(n,o.season as SeasonName,prices,b),w=wormStats(n,b),q=compostAmount(n,b);
  return {...row(e,h,q,q,{[COMPOSTERS[n].produce]:q*cycles,[w.worm]:w.avg*cycles},p.total===null?null:p.total*cycles,m,o,'Внутреннее производство: расход сырья и среднее число червей'),cycles};
 }
 if(e.group==='fishing'){
  const tier=e.name as FishTier;if(!['basic','advanced','expert'].includes(tier))return null;
  const b={...NO_FISHING_BOOSTS,ancientRod:has(s,'Ancient Rod'),artist:s.badges.includes('Artist'),reelDeal:rank(s,'Reel Deal'),walrus:has(s,'Walrus'),alba:has(s,'Alba'),sunflowerRod:has(s,'Sunflower Rod'),trident:has(s,'Trident'),otty:has(s,'Otty the Otter'),fishyChance:rank(s,'Fishy Chance'),fishyRoll:rank(s,'Fishy Roll'),fishyGamble:rank(s,'Fishy Gamble'),pinkDolphin:has(s,'Pink Dolphin'),jellyfish:has(s,'Jellyfish'),poseidon:has(s,'Poseidon'),superStar:has(s,'Super Star')};
  const cb=composterBoosts(s),cn=COMPOSTER_NAMES[{basic:0,advanced:1,expert:2}[tier]],prices=Object.fromEntries(Object.keys(m).map(n=>[n,buy(m,n,o.saleMode)])),p=runCost(cn,o.season as SeasonName,prices,cb),fish=expectedFishPerCast(tier,o.season as SeasonName,b),rod=b.ancientRod?0:optimizerToolCost('Rod',s,m,o);
  const c=sum([rod,p.perWorm]),random=expectedRandomFishPerCast(b);
  return {...row(e,0,1,fish,{['Рыба ('+({basic:'обычная',advanced:'продвинутая',expert:'экспертная'}[tier])+')']:count*fish,...(random>0?{'Случайная рыба':count*random}:{})},c===null?null:count*c,m,o,'Внутреннее производство: общий бесплатный лимит забросов за сутки; черви по себестоимости компостера, прикормка и платные попытки не включены','шт./заброс'),perDay:count*fish,cycles:count,shopDemand:{Rod:b.ancientRod?0:count}};
 }
 if(e.group==='traps'){
  const [pot,chum]=e.name.split(' | ') as [PotName,string],out=CRUSTACEAN_LOOKUP[pot]?.[chum];if(!out)return null;
  const b={royalCrabPot:has(s,'Royal Crab Pot'),artist:s.badges.includes('Artist'),speedTrap:has(s,'Speed Trap'),crystalAltar:false /* temporary monument activation is not in the snapshot */,crabHouse:has(s,'Crab House'),pistolShrimp:has(s,'Pistol Shrimp')};
  const hours=trapHours(pot,b),q=trapYield(b),cycles=plannedCycles(hours,o)*count,tc=b.royalCrabPot?0:optimizerToolCost(pot,s,m,o),chumCost=chum==='none'?0:cost(WATER_TRAPS[pot].chums[chum],buy(m,chum,o.saleMode)),c=sum([tc,chumCost]);
  return {...row(e,hours,1+(b.crabHouse?2:0),q,{[out]:cycles*q},c===null?null:c*cycles,m,o,'Ловушка и приманка; без цены вида улова не заявляем прибыль'),cycles,shopDemand:{[pot]:b.royalCrabPot?0:cycles}};
 }
 if(e.group==='fermentation'||e.group==='spice'){
  const b={ager:rank(s,'Ager'),refiner:rank(s,'Refiner'),bacalhau:rank(s,'Bacalhau'),astrolabe:has(s,'Astrolabe'),saltBottleOnesie:has(s,'Salt Bottle Onesie')};
  const prices=Object.fromEntries(Object.keys(m).map(n=>[n,buy(m,n,o.saleMode)])),r=recipeRows(e.group as Rack,prices,o.coinRate,b).find(r=>r.recipe.name===e.name);
  if(!r||r.recipe.seconds<=0)return null;
  const h=r.recipe.seconds/3600,cycles=plannedCycles(h,o)*count;
  return {...row(e,h,r.baseOutput,r.output_,{[r.output]:cycles*r.output_},r.cost.total===null?null:r.cost.total*cycles,m,o,'Рецепт повторяется в выделенных слотах; собственные ингредиенты оценены по себестоимости цепочки'),cycles};
 }
 return null;
}
export function evaluatePortfolio(entries:PlanEntry[],s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions):OptResult{
 const unit=optimizerOilCost(s,m,o),oil=optimizerOilUnit(s);
 const fishingDemand=entries.filter(e=>e.group==='fishing'&&positive(e.count)).reduce((a,e)=>a+e.count,0),freeCasts=fishingDailyLimit(s).expectedCasts;
 const fishingFactor=fishingDemand>0?Math.min(1,freeCasts/fishingDemand):1;
 const raw=entries.flatMap(e=>{const requested=e.group==='fishing'?e.count:null;const r=evaluateEntry(requested!==null?{...e,count:e.count*fishingFactor}:e,s,m,o,unit);if(!r)return [];if(requested!==null){r.requestedCasts=requested;if(fishingFactor<1)r.note+=' · общий лимит '+freeCasts+' (среднее) вместо '+fishingDemand+' запрошенных.';}if(r.oil>0&&!oil.free&&oil.perDrill>0){r.shopDemand={...r.shopDemand,'Oil Drill':r.oil/oil.perDrill};}return [r];});
 const capped=o.restock?applyRestocks(raw,s,o.restock):null,actual=capped?.rows??raw;
 // Share one weekly sale allowance across all Lava Pits, after stock caps.
 const obsidian=actual.filter(r=>r.group==='lava').reduce((a,r)=>a+(r.output.Obsidian??0),0),sellable=limitedSaleAmount('Obsidian',obsidian,24);
 const rows=actual.map(r=>{
  if(r.group!=='lava')return r;
  const sold=obsidian>0?sellable*(r.output.Obsidian??0)/obsidian:0;
  const gross=cost(sold,optimizerSalePrice(m,'Obsidian',o.saleMode)),revenue=gross!==null?gross*(1-LIMITED_MARKETPLACE_FEE):null;
  return {...r,sellablePerDay:sold,gross,revenue,net:revenue!==null&&r.cost!==null?revenue-r.cost:null,ownUse:obsidianOwnUse(r.output.Obsidian??0,r.cost,optimizerBuyPrice(m,'Obsidian',o.saleMode))};
 });
 const saleRows=rows.filter(r=>!isInternalProduction(r)),knownNet=saleRows.reduce((a,r)=>a+(r.net??0),0),missing=saleRows.filter(r=>r.net===null).length,internal=rows.length-saleRows.length;
 return {rows,knownNet,missing,internal,total:missing||!saleRows.length?null:knownNet,oilCost:unit,oilDemand:rows.reduce((a,r)=>a+r.oil,0),restock:capped?.report};
}
export function farmPlan(s:FarmCalculatorSnapshot):PlanEntry[]{
 const m=s.mechanics;const groups:PlanEntry[]=[...(['crop','fruit','greenhouse'] as const).flatMap(group=>(group==='crop'?m.crops:group==='fruit'?m.fruits:m.greenhouse).filter(g=>PRODUCE_BY_NAME.has(g.name)).map(g=>({id:group+':'+g.name,group,name:g.name,count:g.count}))),...(s.economy?.production??[]).filter(r=>r.nodes>0).map(r=>({id:'mine:'+r.name,group:'mining' as const,name:r.name,count:r.nodes,tiers:r.boosts.tiers.map(t=>({tier:t.tier,multiplier:t.multiplier,count:t.count,areaBonus:t.areaBonus}))})),{id:'salt',group:'salt',name:'Salt',count:SALT_NODES[m.saltLevel]??0},{id:'honey',group:'honey',name:'Honey',count:m.hives.length},{id:'machine',group:'machine',name:m.machine.queue[0]?.crop??'Potato',count:m.machine.placed},...['Chicken','Sheep','Cow','Pig'].map(name=>({id:'animal:'+name,group:'animal' as const,name,count:s.animalCounts[name]??0,animalLevels:Object.entries(s.animalLevels?.[name]??{}).map(([level,count])=>({level:Number(level),count})).sort((a,b)=>a.level-b.level)})),...COMPOSTER_NAMES.map(name=>({id:'compost:'+name,group:'compost' as const,name,count:s.buildingCounts?.[name]??0})),{id:'lava',group:'lava',name:'Obsidian',count:m.lavaPitCount??0}];
 return groups.filter(e=>e.count>0);
}
export function compareCrops(group:ProduceFamily|'machine',count:number,s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions){
 const defs=group==='machine'?MACHINE_CROPS:PRODUCE.filter(d=>d.family===group);
 const valid=defs.filter(d=>!d.limited&&d.season.includes(o.season)&&(o.ascended||o.level===null||d.level<=o.level)&&(group!=='machine'||machineModel(s,d,100).allowed));
 return valid.map(d=>{const e:PlanEntry={id:group+':'+d.name,group,name:d.name,count};return {entry:e,row:evaluatePortfolio([e],s,m,o).rows[0]};}).filter(x=>x.row).sort((a,b)=>(b.row.net??-Infinity)-(a.row.net??-Infinity));
}
export function bestCrop(group:ProduceFamily|'machine',count:number,s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions){return compareCrops(group,count,s,m,o).filter(x=>x.row.net!==null);
}
export function optimizedPlan(entries:PlanEntry[],snapshot:FarmCalculatorSnapshot|null,s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions){
 if(o.restock&&o.restock.extra>=0){
  // Allocate slots by marginal profit while using the same stock pool across
  // open plots, fruit, greenhouse and Crop Machine. Several crops may be better
  // than repeatedly planting a single crop whose stock has already run out.
  const groups=['crop','fruit','greenhouse','machine'] as const;
  const counts=Object.fromEntries(groups.map(group=>[group,snapshot?(group==='crop'?snapshot.mechanics.plotCount:group==='fruit'?snapshot.mechanics.fruitCount:group==='greenhouse'?snapshot.mechanics.potCount:snapshot.mechanics.machine.placed):entries.filter(e=>e.group===group).reduce((a,e)=>a+e.count,0)])) as Record<typeof groups[number],number>;
  const base=entries.filter(e=>!groups.includes(e.group as typeof groups[number])),choices=groups.flatMap(g=>compareCrops(g,1,s,m,{...o,restock:undefined}).filter(x=>x.row.net!==null&&x.row.net>0));
  const remaining=new Map<string,number>(),cap=(n:string)=>{if(!remaining.has(n)){const stock=dailyShopStock(n,s,o.restock!);remaining.set(n,stock===null?Infinity:stock*(1+Math.max(0,Math.floor(o.restock!.extra))));}return remaining.get(n)!;};
  const use=(r:OptRow,k:number)=>{for(const [n,q] of Object.entries(r.shopDemand??{})){const left=cap(n);if(Number.isFinite(left))remaining.set(n,Math.max(0,left-q*k));}};
  for(const row of evaluatePortfolio(base,s,m,o).rows)use(row,1);
  const selected=new Map<string,PlanEntry>();
  for(let i=0,total=Math.min(10000,Object.values(counts).reduce((a,b)=>a+b,0));i<total;i++){
   let best:typeof choices[number]|undefined,score=0,ratio=0;
   for(const c of choices){const group=c.entry.group as typeof groups[number];if(counts[group]<=0)continue;
    const k=Math.min(1,...Object.entries(c.row.shopDemand??{}).filter(([,q])=>q>1e-10).map(([n,q])=>cap(n)/q)),net=(c.row.net??0)*k;
    if(net>score+1e-10){best=c;score=net;ratio=k;}
   }
   if(!best)break;
   const group=best.entry.group as typeof groups[number];counts[group]--;use(best.row,ratio);
   const item=selected.get(best.entry.id);if(item)item.count++;else selected.set(best.entry.id,{...best.entry,count:1});
  }
  // With missing market data keep the original group visible, rather than
  // taking unavailable prices as evidence that the activity is unprofitable.
  for(const g of groups)if(!choices.some(c=>c.entry.group===g)&&counts[g]>0)base.push(...entries.filter(e=>e.group===g));
  return [...base,...selected.values()];
 }
 const changes:PlanEntry[]=[];
 for(const group of ['crop','fruit','greenhouse','machine'] as const){
  const count=snapshot?(group==='crop'?snapshot.mechanics.plotCount:group==='fruit'?snapshot.mechanics.fruitCount:group==='greenhouse'?snapshot.mechanics.potCount:snapshot.mechanics.machine.placed):entries.filter(e=>e.group===group).reduce((a,e)=>a+e.count,0);
  if(count>0){const best=bestCrop(group,count,s,m,o)[0];if(best)changes.push(best.entry);else changes.push(...entries.filter(e=>e.group===group));}
 }
 return [...entries.filter(e=>!['crop','fruit','greenhouse','machine'].includes(e.group)),...changes];
}
/** Virtual sale-only plan: optimize cultures and feed, then leave out
 * repeatable activities with a verified negative margin. Keep unknown prices
 * and internal production visible, instead of treating them as zero revenue. */
export function profitOnlyPlan(entries:PlanEntry[],snapshot:FarmCalculatorSnapshot|null,s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions){
 const options={...o,animalFeedMode:'best' as const};
 let best=optimizedPlan(entries,snapshot,s,m,options),result=evaluatePortfolio(best,s,m,options);
 const original=evaluatePortfolio(entries,s,m,options);
 // The greedy crop search shares finite seeds and tools. Never replace the
 // original allocation with a lower-scoring comparable sale plan.
 const originalDelta=comparableProfitDelta(original,result);
 if(originalDelta!==null&&originalDelta<0){best=[...entries];result=original;}
 const excluded:OptRow[]=[];
 // A row's allocated overhead and limited-market revenue depend on the other
 // rows. Remove one negative row at a time, recomputing the whole portfolio.
 // Removing all negative rows simultaneously can discard a profitable pit
 // once the shared weekly sale allowance is no longer split.
 while(best.length){
  let candidate:{row:OptRow;entries:PlanEntry[];result:OptResult;gain:number}|null=null;
  for(const row of result.rows){
   if(isInternalProduction(row)||row.net===null||row.net>=0||(row.ownUse?.savings??0)>0)continue;
   // A group of identical pits shares a single cap as well. Test reducing
   // the group to the smallest count that can cover that cap, not just 0.
   const productionPerPit=row.group==='lava'?(row.output.Obsidian??0)/row.count:0;
   const retained=productionPerPit>0?Math.ceil((1/7)/productionPerPit-1e-10):0;
   const counts=[0,...(retained>0&&retained<row.count?[retained]:[])];
   for(const count of counts){
    const next=best.flatMap(e=>e.id!==row.id?[e]:count>0?[{...e,count}]:[]),after=evaluatePortfolio(next,s,m,options);
    const gain=comparableProfitDelta(result,after);
    if(gain!==null&&gain>1e-10&&(!candidate||gain>candidate.gain))candidate={row:{...row,count:row.count-count},entries:next,result:after,gain};
   }
  }
  if(!candidate)break;
  excluded.push(candidate.row);best=candidate.entries;result=candidate.result;
 }
 return {entries:best,excluded};
}
export function comparableProfitDelta(before:OptResult,after:OptResult):number|null{
 const missing=(r:OptResult)=>r.rows.filter(x=>x.net===null&&!isInternalProduction(x)).map(x=>x.id).sort().join('|');
 const observed=(r:OptResult)=>r.rows.some(x=>x.net!==null&&!isInternalProduction(x));
 // A plan with no sale rows has zero sale profit, not an unknown quote.
 const comparable=(r:OptResult)=>observed(r)||r.rows.every(isInternalProduction);
 return missing(before)===missing(after)&&comparable(before)&&comparable(after)&&(observed(before)||observed(after))?after.knownNet-before.knownNet:null;
}
export type UpgradeNext={setup:MechanicSetup;entries:PlanEntry[];saltLevel:number;equipment?:Record<string,string>[]};
export type UpgradeSuggestion={next:UpgradeNext;impacts:{name:string;before:number|null;after:number|null}[];name:string;kind:'buy'|'activate'|'skill'|'infrastructure'|'unknown';cost:number|null;delta:number;payback:number|null;affected:string[];removed:string|null;partial:boolean;note:string;rank?:number};
export function portfolioUpgradeDelta(a:OptResult,b:OptResult){
 const byId=new Map(a.rows.map(r=>[r.id,r]));let delta=0,partial=false;const affected:string[]=[];
 for(const r of b.rows){const prev=byId.get(r.id);if(!prev)continue;
  const changed=JSON.stringify(prev.output)!==JSON.stringify(r.output)||prev.cost!==r.cost||prev.oil!==r.oil||prev.hours!==r.hours||prev.revenue!==r.revenue||prev.net!==r.net||prev.sellablePerDay!==r.sellablePerDay;
  if(!changed)continue;affected.push(r.name);if(prev.net===null||r.net===null){partial=true;continue;}delta+=r.net-prev.net;
 }
 return {delta,partial,affected:[...new Set(affected)]};
};
function equipmentVariants(entry:MechanicBoostEntry,s:MechanicSetup,equipped:Record<string,string>[]|undefined):{setup:MechanicSetup;removed:string|null;equipment?:Record<string,string>[]}[]{
 if(entry.type!=='wearable')return [{setup:{...s,items:[...s.items,entry.name]},removed:null,equipment:equipped}];
 if(!entry.slot)return [];
 if(equipped?.length){const variants=equipped.map((outfit,i)=>{const prev=outfit[entry.slot!],stillWorn=prev&&equipped.some((other,j)=>i!==j&&Object.values(other).includes(prev));return {setup:{...s,items:[...s.items.filter(n=>!prev||stillWorn||n!==prev),entry.name]},removed:prev||null,equipment:equipped.map((other,j)=>j===i?{...other,[entry.slot!]:entry.name}:other)};});return [...new Map(variants.map(v=>[v.setup.items.slice().sort().join('|'),v])).values()];}
 // Manual scenario: at most one item per slot; existing slots are read from
 // canonical catalogue rather than blindly adding incompatible wearables.
 const same=MECHANIC_BOOST_FALLBACK.filter(x=>x.type==='wearable'&&x.slot===entry.slot&&s.items.includes(x.name)).map(x=>x.name);
 return [{setup:{...s,items:[...s.items.filter(n=>!same.includes(n)),entry.name]},removed:same.join(', ')||null,equipment:undefined}];
}
export function suggestUpgrades(entries:PlanEntry[],s:MechanicSetup,m:OptimizerMarket,o:OptimizerOptions,owned:string[]|undefined,equipment:Record<string,string>[]|undefined,budget:number|null,now=Date.now()):UpgradeSuggestion[]{
 const baseline=evaluatePortfolio(entries,s,m,o),out:UpgradeSuggestion[]=[];
 const push=(name:string,kind:UpgradeSuggestion['kind'],price:number|null,after:OptResult,removed:string|null,note:string,next:UpgradeNext,rank?:number)=>{
  const d=portfolioUpgradeDelta(baseline,after);if(d.delta<=.000001)return;if(budget!==null&&price!==null&&price>budget)return;
  const impacts=after.rows.filter(r=>d.affected.includes(r.name)).map(r=>({name:r.name,before:baseline.rows.find(b=>b.id===r.id)?.net??null,after:r.net}));
  out.push({next,impacts,name,kind,cost:price,delta:d.delta,payback:price!==null&&!d.partial?price/d.delta:null,affected:d.affected,removed,partial:d.partial,note,rank});
 };
 for(const item of MECHANIC_BOOST_FALLBACK){
  if(!['collectible','wearable'].includes(item.type)||s.items.includes(item.name)||item.name==='Bale')continue;
  const already=owned?.includes(item.name)??false,quote=m[item.name],fresh=quote?.capturedAt&&now-Date.parse(quote.capturedAt)>=0&&now-Date.parse(quote.capturedAt)<=48*3600000;
  const price=already?0:fresh?buy(m,item.name):null,kind:UpgradeSuggestion['kind']=already?'activate':price!==null?'buy':'unknown';
  if(!already&&!quote?.tradeable)continue;
  const variants=equipmentVariants(item,s,equipment);
  let best:{after:OptResult;removed:string|null;delta:number;next:UpgradeNext}|null=null;
  for(const v of variants){const after=evaluatePortfolio(entries,v.setup,m,o),d=portfolioUpgradeDelta(baseline,after);if(!best||d.delta>best.delta)best={after,removed:v.removed,delta:d.delta,next:{setup:v.setup,entries,saltLevel:o.saltLevel,equipment:v.equipment}};}
  if(best)push(item.name,kind,price,best.after,best.removed,already?'Есть на ферме, но бонус не активирован':price===null?'Нет актуального лота по floor':'Цена покупки по floor; нужна возможность разместить/экипировать',best.next);
 }
 for(const skill of SKILLS){const r=mechanicRank(s,skill.name),max=skill.upgrade?.maxLevel??1;if(r>=max)continue;
  const next=r+1,prevCost=costForSkillRank(skill,r),nextCost=costForSkillRank(skill,next);
  const nextSetup={...s,skills:{...s.skills,[skill.name]:next}};push(skill.name,'skill',null,evaluatePortfolio(entries,nextSetup,m,o),null,(nextCost.points-prevCost.points)+' очк. навыков, '+(nextCost.shards-prevCost.shards)+' осколков; требования ветки проверяй в игре',{setup:nextSetup,entries,saltLevel:o.saltLevel,equipment},next);
 }
 if(o.saltLevel>=1&&o.saltLevel<4&&entries.some(e=>e.group==='salt')){const next=SALT_FARM_COSTS.find(x=>x.level===o.saltLevel+1)!;const price=sum([coins(next.coins,o.coinRate),basket(next.items,m)]);push('Соляная ферма · уровень '+next.level,'infrastructure',price,evaluatePortfolio(entries.map(e=>e.group==='salt'?{...e,count:SALT_NODES[next.level]}:e),s,m,{...o,saltLevel:next.level}),null,'Ресурсы и монеты для следующего уровня',{setup:s,entries:entries.map(e=>e.group==='salt'?{...e,count:SALT_NODES[next.level]}:e),saltLevel:next.level,equipment});}
 if(o.saltLevel>0&&s.sculpture>=1&&s.sculpture<6&&entries.some(e=>e.group==='salt')){const next=SALT_SCULPTURE_COSTS.find(x=>x.level===s.sculpture+1)!;const price=sum([coins(next.coins,o.coinRate),basket(next.items,m)]);push('Salt Sculpture · уровень '+next.level,'infrastructure',price,evaluatePortfolio(entries,{...s,sculpture:next.level},m,o),null,'Ресурсы и монеты для следующего уровня',{setup:{...s,sculpture:next.level},entries,saltLevel:o.saltLevel,equipment});}
 return out.sort((a,b)=>(a.payback??Infinity)-(b.payback??Infinity)||b.delta-a.delta);
}
