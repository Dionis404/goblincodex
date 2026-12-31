import {FISHING_STOCK_NAMES,projectFishingObserved} from './fishing-observed';
import {projectFarmFriendship} from './farm-friendship';
import {projectCave} from './sfl-cave';
import {projectDigging} from './sfl-digging';
import {sflItemIcon} from './item-icons';
import {projectPrngCounters} from './farm-prng-data';
import {miningAreaBonus} from './farm-mine-area';
import {MECHANIC_BOOST_NAMES} from './mechanic-boost-catalog';
import { SKILLS, SKILL_TREE_LABELS, liveSkillDescription } from './skills';
import { BUD_BOOST_CATEGORIES, computeBudCategoryValue, isBudCategoryActive, formatBudCategoryValue, type BudBoostTraits } from './budBoosts';
import { TOOLS, NO_TOOL_BOOSTS, toolUnitPrice, toolIngredients, type ToolName, type SkillRank } from './toolCosts';
import { coinRateRows, coinRateSummary } from './coinRate';
import { createValuer } from './rewardValue';
import { FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS } from './farm-market-ids.generated';
import { isCollectibleTradeable, isMarketResource, isWearableTradeable, isPetTradeable } from './tradeable';
import { RESOURCE_FILTERS, matchesResourceBoost } from './catalog-resource-filters';
import { buildReadiness, type FarmReadiness } from './farm-readiness';
import { ANIMAL_LEVELS } from './animalData.generated';
import { RESOURCE_ORDER } from './expansions';
import { TOOL_RESOURCE_ORDER } from './toolCosts';
import { mechanicSnapshot } from './sfl-mechanic-snapshot';
import { PRODUCE } from './sfl-produce-data';
import type { FarmCalculatorData } from './farm-calculator-data';
import {valueChoreBoard,type MiningReference} from './chore-economics';
import type {FarmCalculatorSnapshot} from './farm-calculator-data';
import type {PotionAverage} from './poppy-potion';
import {valuePoppy,poppyMarket,poppyBoard} from './poppy-board';
import {discoveredCraftRecipes} from './delivery-production';
import { buildFarmOperations,type FarmOperations } from './farm-operations';
import {projectPetEconomy} from './pet-economics';
import {getCurrentChapter} from './chapters';
import { miningBreakdown,miningTier,type MiningBreakdown } from './farm-mining-boosts';
import type { MarketQuote } from './farm-valuation';

type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const n=(x:unknown):number|null=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null;};
const str=(x:unknown)=>typeof x==='string'?x.slice(0,120):'';
const P=86400000;
export const BONUS_KINDS=['placed','wearable','skill','bud','badge','temporary'] as const;
export type BonusKind=typeof BONUS_KINDS[number];
export type FarmBonus={id:string;name:string;kind:BonusKind;label:string;effects:string[];icon?:string;count?:number;resourceIds?:string[]};
export type CatalogBoost={name:string;type:string;sprite?:string|null;boosts?:{shortDescription?:string;shortDescriptionRu?:string;isDebuff?:boolean;affectedStat?:string|null}[]};
export type ProductionRow={boosts:MiningBreakdown;name:string;label:string;nodes:number;covered:number;legacy:number;cycles:number|null;quantity:number|null;baseQuantity:number|null;unitSale:number|null;gross:number|null;afterFee:number|null;tools:number|null;toolName:ToolName;cost:number|null;net:number|null;coins:number|null};
export type DeliveryRow={name:string;items:{name:string;quantity:number;available:number}[];ready:boolean;reward:number;cost:number|null;profit:number|null;missing:string[]};
export type FarmEconomy={tracked:{flowerEarned:number|null;sflSpent:number|null;flowerSpent:number|null;coinsEarned:number|null;coinsSpent:number|null;marketFee:number|null;flowerOrders:number|null;coinOrders:number|null;ticketOrders:number|null;fulfilledOrders:number|null};production:ProductionRow[];coinRate:number|null;delivery:DeliveryRow[];infrastructure:{label:string;count:number}[]};
export type WorldGroup={name:string;count:number};
export type FarmWorld={land:number|null;faction:string;factionPoints:number|null;season:string;farmHands:number;fields:WorldGroup[];fruit:WorldGroup[];greenhouse:WorldGroup[];animals:WorldGroup[];pets:{name:string;type:string;xp:number|null}[];buildings:WorldGroup[];nodes:WorldGroup[];chores:{name:string;done:boolean}[];bounties:number;fulfilledBounties:number;emptyPlots:number;greenhouseOil:number|null;saltLevel:number|null};
export type FarmOtherItem={name:string;quantity:number;group:string};
export type FarmAnalysis={calculator:FarmCalculatorData;operations:FarmOperations;readiness:FarmReadiness;bonuses:FarmBonus[];bonusCounts:Record<BonusKind,number>;economy:FarmEconomy;world:FarmWorld;otherInventory:FarmOtherItem[]};
const labelMap:Record<string,string>={bumpkins:'Bumpkin',goblins:'Goblin',nightshades:'Nightshade',sunflorians:'Sunflorian'};
const skillMap=new Map(SKILLS.map(s=>[s.name,s]));
const sprites=(s:string|null|undefined)=>s&&/^[a-zA-Z0-9_./ -]+\.(?:png|webp|svg)$/i.test(s)&&!s.includes('..')?'/sprites/'+s:undefined;
function rank(sk:Obj,name:string):SkillRank {return Math.min(3,Math.max(0,Math.floor(n(sk[name])??0))) as SkillRank;}
function skillNumber(sk:Obj,name:string,field:'ranks'|'buff'|'debuff'='ranks') {
  const r=rank(sk,name);if(!r)return 0;
  const e=skillMap.get(name)?.upgrade?.effect as unknown as Record<string,unknown>|undefined;
  const values=e?.[field];return Array.isArray(values)&&Number.isFinite(values[r-1])?Number(values[r-1]):0;
}
function placementMap(f:Obj,now:number) {
  const i=obj(f.interior);
  const surface=[f.collectibles,obj(f.home).collectibles,obj(i.ground).collectibles,obj(i.level_one).collectibles,obj(f.petHouse).pets];
  const result=new Map<string,number>();
  for(const s of surface)for(const [name,list] of Object.entries(obj(s)))if(Array.isArray(list)){
    const count=list.filter(raw=>{const p=obj(raw);return !!p.coordinates&&!p.used&&(n(p.readyAt)??0)<=now;}).length;
    if(count)result.set(name,(result.get(name)??0)+count);
  }
  return result;
}
const equipment=(f:Obj)=>{
  const sets=[obj(obj(f.bumpkin).equipped),...Object.values(obj(obj(f.farmHands).bumpkins)).map(v=>obj(obj(v).equipped))];
  return new Set(sets.flatMap(s=>Object.values(s).filter((x):x is string=>typeof x==='string')));
};
const H=3600000;
const PET_SHRINES=['Boar Shrine','Hound Shrine','Sparrow Shrine','Fox Shrine','Toucan Shrine','Collie Shrine','Moth Shrine','Badger Shrine','Mole Shrine','Tortoise Shrine','Stag Shrine','Bear Shrine','Bantam Shrine'];
const TEMPORARY_DURATION:Record<string,number>={...Object.fromEntries(PET_SHRINES.map(n=>[n,7*24*H])),'Time Warp Totem':4*H,'Gourmet Hourglass':6*H,'Harvest Hourglass':9*H,'Timber Hourglass':4*H,'Ore Hourglass':5*H,'Orchard Hourglass':8*H,'Blossom Hourglass':12*H,"Fisher's Hourglass":4*H,'Super Totem':7*24*H,'Legendary Shrine':24*H,'Obsidian Shrine':14*24*H,'Trading Shrine':30*24*H};
function activePeriods(f:Obj,now:number){
  const res=new Map<string,number>();
  const add=(name:string,from:number|null,to:number|null)=>{if(from!=null&&to!=null&&from<=now&&now<to)res.set(name,Math.max(res.get(name)??0,to));};
  for(const [name,v] of Object.entries(obj(f.boostHistory)))if(Array.isArray(v))for(const raw of v){
    const from=n(obj(raw).from),to=n(obj(raw).to);add(name,from,to);
  }
  for(const [name,raw] of Object.entries(obj(f.buffs))){
    const b=obj(raw),start=n(b.startedAt),length=n(b.durationMS);
    if(start!=null&&length!=null)add(name,start,start+length);
  }
  // Live placed hourglasses/shrines usually do not enter boostHistory until
  // removed or renewed. Read their actual expiry (including extensions).
  const i=obj(f.interior);
  const surfaces=[f.collectibles,obj(f.home).collectibles,obj(i.ground).collectibles,obj(i.level_one).collectibles];
  for(const surface of surfaces)for(const [name,list] of Object.entries(obj(surface))){
    if(!Array.isArray(list))continue;
    for(const raw of list){
      const p=obj(raw),start=n(p.createdAt);if(p.used||p.removedAt||!p.coordinates)continue;
      if(name==='Golden Shrine'&&n(p.placedAt)!=null&&n(p.placedAt)!<=now){
        for(const covered of [...PET_SHRINES,'Obsidian Shrine'])res.set(covered,Number.MAX_SAFE_INTEGER);
      }
      if(start!=null&&Object.hasOwn(TEMPORARY_DURATION,name))add(name,start,start+TEMPORARY_DURATION[name]+(n(p.extendedMs)??0));
    }
  }
  return res;
}
const MINING_SKILLS:Record<string,string[]>={"Lumberjack's Extra":['wood'],'Tree Charge':['wood'],'Tree Turnaround':['wood'],'Tough Tree':['wood'],"Feller's Discount":['wood'],"Rock'N'Roll":['stone'],'Speed Miner':['stone'],'Rocky Favor':['stone','iron'],'Ferrous Favor':['iron','stone'],'Iron Bumpkin':['iron'],'Iron Hustle':['iron'],'Golden Touch':['gold'],'Midas Sprint':['gold'],'Midas Rush':['gold'],'Fire Kissed':['crimstone'],'Fireside Alchemist':['crimstone'],'Frugal Miner':['stone','iron','gold','crimstone']};
const BADGE_RESOURCES:Record<string,string[]>={'Discord Mod':['wood'],Lumberjack:['wood'],Logger:['wood'],Prospector:['stone'],'Gold Rush':['gold'],Artist:['coins']};
const BADGES:Record<string,string>={'Discord Mod':'×1,35 к добыче древесины','Lumberjack':'×1,1 к добыче древесины','Logger':'−50% расхода топоров','Prospector':'+0,2 камня','Gold Rush':'+0,5 золота','Artist':'−10% стоимости инструментов в монетах'};
function calcBonuses(f:Obj,catalog:CatalogBoost[],now:number) {
  const list:FarmBonus[]=[], placed=placementMap(f,now),worn=equipment(f), skills=obj(obj(f.bumpkin).skills),inventory=obj(f.inventory);
  const byType=new Map(catalog.map(i=>[`${i.type}:${i.name}`,i]));
  const cd=(kind:string,name:string)=>byType.get(`${kind}:${name}`);
  const effects=(item:CatalogBoost|undefined)=> [...new Set((item?.boosts??[]).map(b=>{
    const ru=str(b.shortDescriptionRu),en=str(b.shortDescription);
    return /\d/.test(en)&&!/\d/.test(ru)&&ru ? ru+' ('+en+')' : ru||en;
  }).filter(Boolean))].slice(0,8);
  const addItem=(name:string,kind:'placed'|'wearable',count?:number)=>{
    const item=cd(kind==='placed'?'collectible':'wearable',name);
    const eff=effects(item);if(!eff.length)return;
    const resourceIds=RESOURCE_FILTERS.filter(r=>(item?.boosts??[]).some(b=>matchesResourceBoost({affectedStat:b.affectedStat??null,shortDescription:b.shortDescription??'',shortDescriptionRu:b.shortDescriptionRu??''},r))).map(r=>r.id);
    list.push({id:`${kind}:${name}`,name,kind,label:kind==='placed'?'Размещено':'Надето (Bumpkin или помощник)',effects:eff,icon:sflItemIcon(name,kind==='wearable'?'wearable':'inventory')??sprites(item?.sprite),count,resourceIds});
  };
  for(const [name,count] of placed)if(!Object.hasOwn(TEMPORARY_DURATION,name))addItem(name,'placed',count);
  for(const name of worn)addItem(name,'wearable');
  for(const [name,val] of Object.entries(skills)){
    const r=n(val);if(r==null||r<1)continue;
    const def=skillMap.get(name),d=def?liveSkillDescription(def,r):null;
    list.push({id:'skill:'+name,name,kind:'skill',label:`${def?SKILL_TREE_LABELS[def.tree]:'Навык'} · ур. ${r}`,effects:d?[d.description,...(d.debuffDescription?[d.debuffDescription]:[])]:['Описание пока отсутствует в справочнике.'],resourceIds:MINING_SKILLS[name]??(def?.tree==='Trees'?['wood']:[])});
  }
  for(const [name,desc] of Object.entries(BADGES))if((n(inventory[name])??0)>0)list.push({id:'badge:'+name,name,kind:'badge',label:'Бейдж в инвентаре',effects:[desc],resourceIds:BADGE_RESOURCES[name]});
  const buds=Object.entries(obj(f.buds)).flatMap(([id,raw])=>{const b=obj(raw);return b.coordinates?[{id,traits:{type:str(b.type),stem:str(b.stem),aura:str(b.aura)}}]:[];});
  // Bud bonuses do not stack; pick the strongest placed Bud for each actual category.
  for(const cat of BUD_BOOST_CATEGORIES){
    const candidates=buds.map(b=>({...b,value:computeBudCategoryValue(b.traits,cat)})).filter(b=>isBudCategoryActive(cat.kind,b.value)).sort((a,b)=>cat.kind==='speed'?a.value-b.value:b.value-a.value);
    const best=candidates[0];if(!best)continue;
    const text=cat.kind==='yield'?`+${best.value.toLocaleString('ru-RU',{maximumFractionDigits:4})} ед. за действие`:cat.kind==='chance'?'Подходящий тип или стем; шанс не оценивается':formatBudCategoryValue(cat.kind,best.value);
    list.push({id:'bud:'+cat.key,name:cat.label,kind:'bud',label:'Bud #'+best.id+' · '+best.traits.type,effects:[text],resourceIds:[cat.key,...(cat.key.includes('crop')?['crop']:[])]});
  }
  for(const [name,until] of activePeriods(f,now)){
    const item=cd('collectible',name);
    list.push({id:'temporary:'+name,name,kind:'temporary',label:until===Number.MAX_SAFE_INTEGER?'Через Golden Shrine':'До '+new Date(until).toLocaleString('ru-RU',{timeZone:'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' UTC',effects:effects(item),icon:sflItemIcon(name,'inventory')??sprites(item?.sprite),resourceIds:RESOURCE_FILTERS.filter(r=>(item?.boosts??[]).some(b=>matchesResourceBoost({affectedStat:b.affectedStat??null,shortDescription:b.shortDescription??'',shortDescriptionRu:b.shortDescriptionRu??''},r))).map(r=>r.id)});
  }
  const order:BonusKind[]=['placed','wearable','bud','temporary','skill','badge'];
  list.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||a.name.localeCompare(b.name));
  return list;
}
function isOnFarm(raw:unknown) {
  const x=obj(raw);return !x.removedAt&&typeof x.x==='number'&&Number.isFinite(x.x)&&typeof x.y==='number'&&Number.isFinite(x.y);
}
const activeNodes=(raw:unknown)=>Object.values(obj(raw)).filter(isOnFarm);
const groupNames=(values:string[]):WorldGroup[]=>{
  const groups=new Map<string,number>();for(const name of values)if(name)groups.set(name,(groups.get(name)??0)+1);
  return [...groups].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
};
function farmWorld(f:Obj):FarmWorld {
  const plots=activeNodes(f.crops),fruits=activeNodes(f.fruitPatches),pots=Object.values(obj(obj(f.greenhouse).pots));
  const fields=groupNames(plots.map(raw=>str(obj(obj(raw).crop).name)));
  const fruit=groupNames(fruits.map(raw=>str(obj(obj(raw).fruit).name)));
  const greenhouse=groupNames(pots.map(raw=>str(obj(obj(raw).plant).name)));
  const animals=groupNames([f.barn,f.henHouse,f.pigpen].flatMap(b=>Object.values(obj(obj(b).animals))).map(raw=>str(obj(raw).type)));
  const petsObj=obj(f.pets);
  const pets=[...Object.entries(obj(petsObj.common)).map(([name,raw])=>({name,type:str(obj(raw).name)||'Обычный питомец',xp:n(obj(raw).experience)})),...Object.entries(obj(petsObj.nfts)).map(([id,raw])=>({name:'Pet #'+id,type:str(obj(raw).type)||'NFT-питомец',xp:n(obj(raw).experience)}))].slice(0,100);
  const buildings=Object.entries(obj(f.buildings)).flatMap(([name,list])=>Array.isArray(list)?[{name,count:list.filter(raw=>!!obj(raw).coordinates&&!obj(raw).removedAt).length}]:[]).filter(b=>b.count>0);
  const nodes=PROD.map(r=>({name:r.label,count:activeNodes(f[r.field]).length}));
  const chores=Object.values(obj(obj(f.choreBoard).chores)).flatMap(raw=>{const c=obj(raw);const name=str(c.name);return name?[{name,done:!!c.completedAt}]:[];}).slice(0,50);
  const bounty=obj(f.bounties);
  return {land:n(obj(f.inventory)['Basic Land']),faction:str(obj(f.faction).name),factionPoints:n(obj(f.faction).points),season:str(obj(f.season).season)||str(obj(f.season).name)||str(f.season),farmHands:Object.keys(obj(obj(f.farmHands).bumpkins)).length,fields,fruit,greenhouse,animals,pets,buildings,nodes,chores,bounties:Array.isArray(bounty.requests)?bounty.requests.length:0,fulfilledBounties:Array.isArray(bounty.completed)?bounty.completed.length:Object.keys(obj(bounty.completed)).length,emptyPlots:plots.filter(p=>!obj(p).crop).length,greenhouseOil:n(obj(f.greenhouse).oil),saltLevel:n(obj(f.saltFarm).level)};
}
function calculatorData(f:Obj,now:number,world:FarmWorld):FarmCalculatorData {
  const ranks=obj(obj(f.bumpkin).skills),inv=obj(f.inventory);
  const skills=Object.fromEntries(Object.entries(ranks).flatMap(([name,value])=>{
    const rank=n(value);return rank!=null&&rank>=1&&skillMap.has(name)?[[name,Math.min(3,Math.floor(rank))]]:[];
  }));
  const placed=[...placementMap(f,now).keys()].filter(name=>!Object.hasOwn(TEMPORARY_DURATION,name));
  const equipped=[...equipment(f)];
  const ownedBoosts=[...MECHANIC_BOOST_NAMES].filter(name=>(n(inv[name])??0)>0||(n(obj(f.wardrobe)[name])??0)>0||placed.includes(name)||equipped.includes(name));
  const equipmentSets=[obj(obj(f.bumpkin).equipped),...Object.values(obj(obj(f.farmHands).bumpkins)).map(v=>obj(obj(v).equipped))].slice(0,30).map(set=>Object.fromEntries(Object.entries(set).filter(([slot,value])=>/^[a-zA-Z]+$/.test(slot)&&typeof value==='string'&&Object.hasOwn(FARM_WEARABLE_IDS,value))) as Record<string,string>);

  const badges=['Artist','Green Thumb','Bale Economy','Buckaroo','Coder','Seed Specialist','Discord Mod','Lumberjack','Prospector','Gold Rush','Logger','Barn Manager','Wrangler'].filter(name=>(n(inv[name])??0)>0);
  const buds=Object.values(obj(f.buds)).flatMap(raw=>{const b=obj(raw);return b.coordinates?[{type:str(b.type),stem:str(b.stem),aura:str(b.aura)}]:[];}).slice(0,100);
  const stockNames=[...new Set([...RESOURCE_ORDER,...TOOL_RESOURCE_ORDER,...TOOLS.map(t=>t.name),'Gem','Salt','Honey',...FISHING_STOCK_NAMES,...PRODUCE.flatMap(x=>[x.name,x.seed])])];
  const stocks=Object.fromEntries(stockNames.map(name=>[name,n(inv[name])??(f.inventory?0:null)]));
  const animalLevels:Record<string,Record<string,number>>={};
  for(const building of ['barn','henHouse','pigpen'])for(const raw of Object.values(obj(obj(f[building]).animals))){
    const a=obj(raw),type=str(a.type),xp=n(a.experience);
    if(!Object.hasOwn(ANIMAL_LEVELS,type)||xp===null)continue;
    const levels=ANIMAL_LEVELS[type as keyof typeof ANIMAL_LEVELS];
    const level=Math.max(0,...Object.entries(levels).filter(([_,threshold])=>xp>=Number(threshold)).map(([level])=>Number(level)));
    const counts=animalLevels[type]??(animalLevels[type]={});counts[String(level)]=(counts[String(level)]??0)+1;
  }
  const buildingLevels=Object.fromEntries(['barn','henHouse','pigpen','agingShed','saltFarm','petHouse'].flatMap(key=>{const level=n(obj(f[key]).level);return level===null?[]:[[key,level]];}));
  const chapter=getCurrentChapter(new Date(now));
  const chapterState=chapter?{name:chapter.name,ticket:chapter.ticket,balance:n(inv[chapter.ticket])??(f.inventory?0:null),points:n(obj(f.farmActivity)[chapter.name+' Points Earned'])}:undefined;
  return {friendship:projectFarmFriendship(f),pets:projectPetEconomy(f,placed,now),chapter:chapterState,mechanics:mechanicSnapshot(f),digging:projectDigging(f,placed,equipped),cave:projectCave(f),skills,placed,equipped,badges,ownedBoosts,equipmentSets,prngCounters:projectPrngCounters(f),fishingObserved:projectFishingObserved(f.farmActivity),stocks,animalLevels,buildingLevels,temporary:[...activePeriods(f,now).keys()],buds,land:world.land,season:world.season,faction:world.faction,saltSculptureLevel:Math.min(6,Math.floor(n(obj(obj(f.sculptures)['Salt Sculpture']).level)??0)),
    animalCounts:Object.fromEntries(world.animals.map(a=>[a.name,a.count])),
    buildingCounts:Object.fromEntries(world.buildings.map(a=>[a.name,a.count]))};
}
function otherInventory(f:Obj,now:number):FarmOtherItem[]{
  const items:FarmOtherItem[]=[];
  for(const [name,v] of Object.entries(obj(f.inventory))){const q=n(v);if(q&& !isMarketResource(name)&&!isCollectibleTradeable(name,now))items.push({name,quantity:q,group:'Инвентарь'});}
  for(const [name,v] of Object.entries(obj(f.wardrobe))){const q=n(v);if(q&&!isWearableTradeable(name,now))items.push({name,quantity:q,group:'Одежда'});}
  for(const id of Object.keys(obj(obj(f.pets).nfts)))if(/^\d+$/.test(id)&&!isPetTradeable(Number(id),now))items.push({name:'Pet #'+id,quantity:1,group:'Питомцы'});
  return items.sort((a,b)=>a.name.localeCompare(b.name)||a.group.localeCompare(b.group));
}
const PROD=[
  {field:'trees',sub:'wood',name:'Wood',label:'Древесина',tool:'Axe',hours:2},
  {field:'stones',sub:'stone',name:'Stone',label:'Камень',tool:'Pickaxe',hours:4},
  {field:'iron',sub:'stone',name:'Iron',label:'Железо',tool:'Stone Pickaxe',hours:8},
  {field:'gold',sub:'stone',name:'Gold',label:'Золото',tool:'Iron Pickaxe',hours:24},
  {field:'crimstones',sub:'stone',name:'Crimstone',label:'Кримстоун',tool:'Gold Pickaxe',hours:24}
] as const;
function quoteValue(q:MarketQuote|undefined,mode:'floor'|'latest_sale'):number|null {
  const value=n(q?.[mode]);return (value??0)>0&&(mode!=='floor'||q?.listing_count!==0)?value:null;
}
export function buildFarmAnalysis(f:Obj,quotes:MarketQuote[],catalog:CatalogBoost[],fee:number|null,now=Date.now(),farmId?:number,capturedAt=now,potionAverage?:PotionAverage):FarmAnalysis {
  const bonuses=calcBonuses(f,catalog,now);
  const bonusCounts=Object.fromEntries(BONUS_KINDS.map(k=>[k,bonuses.filter(b=>b.kind===k).length])) as FarmAnalysis['bonusCounts'];
  const quoteMap=new Map(quotes.map(q=>[q.item_key,q]));
  const quoteByName=(name:string)=>quoteMap.get('collectibles-'+FARM_COLLECTIBLE_IDS[name]);
  const floor=(name:string)=>isMarketResource(name)||isCollectibleTradeable(name,now)?quoteValue(quoteByName(name),'floor'):null;
  const sale=(name:string)=>quoteValue(quoteByName(name),'latest_sale');
  const floorByName:Record<string,number|null>={};
  for(const name of Object.keys(FARM_COLLECTIBLE_IDS))floorByName[name]=floor(name);
  const sk=obj(obj(f.bumpkin).skills),inv=obj(f.inventory),worn=equipment(f),placed=placementMap(f,now);
  const owns=(name:string)=>(n(inv[name])??0)>0;
  const has=(name:string)=>placed.has(name);
  const budTraits=Object.values(obj(f.buds)).flatMap(raw=>{const b=obj(raw);return b.coordinates?[{type:str(b.type),stem:str(b.stem),aura:str(b.aura)} as BudBoostTraits]:[];});
  const bud=(name:string)=>{
    const c=BUD_BOOST_CATEGORIES.find(c=>c.key===name.toLowerCase()&&c.kind==='yield');
    return c?Math.max(0,...budTraits.map(b=>computeBudCategoryValue(b,c))):0;
  };
  const faction=labelMap[str(obj(f.faction).name)];
  const shieldName=faction&&worn.has(faction+' Shield')?faction+' Shield':null;
  const volcano=['volcano','swamp','spooky','crystal','galaxy','marble'].includes(str(obj(f.island).type));
  const b={...NO_TOOL_BOOSTS,fellersDiscount:rank(sk,"Feller's Discount"),frugalMiner:rank(sk,'Frugal Miner'),artist:owns('Artist')};
  const coinRate=coinRateSummary(coinRateRows(floorByName,{coinSwindler:rank(sk,'Coin Swindler'),greenThumbLegacy:owns('Green Thumb')})).rate;
  const valuer=createValuer(floorByName,coinRate);
  // The mining game checks the adjacent eight anchors on the farm.
  // Continuous harvests assume the per-cycle AoE is available.
  const ctx={has,owns,worn:(name:string)=>worn.has(name),skill:(name:string,field?:'ranks'|'buff'|'debuff')=>skillNumber(sk,name,field),bud,shieldName,volcano};
  const production=PROD.map<ProductionRow>(def=>{
    const nodes=activeNodes(f[def.field]);
    const boosts=miningBreakdown(def.name,ctx);
    let cycles=0,quantity=0,baseQuantity=0,tools=0,covered=0,legacy=0;
    let emerald=0,tin=0;
    for(const raw of nodes){
      const node=obj(raw),state=obj(node[def.sub]);
      const recorded=n(state.baseDurationMs),duration=boosts.meanHours*3600000;
      if(duration<60000||!Number.isFinite(duration))continue;
      if(recorded==null)legacy++;
      const multiplier=def.name==='Crimstone'?1:n(node.multiplier)??1;
      const tier=def.name==='Crimstone'?1:n(node.tier)??1;
      const areaBonus=miningAreaBonus(f,node,def.name,now);
      if(areaBonus>=.5)emerald++;if(def.name==='Stone'&&areaBonus% .5>.05)tin++;
      const perNode=miningTier(boosts,def.name,tier,multiplier,areaBonus);
      const group=boosts.tiers.find(t=>t.tier===tier&&t.multiplier===multiplier&&t.areaBonus===areaBonus);
      if(group)group.count++;else boosts.tiers.push(perNode);
      const c=P/duration;cycles+=c;quantity+=c*perNode.expected;baseQuantity+=c*perNode.expectedBase;covered++;
      let itemCount=multiplier;
      if(def.name==='Wood')itemCount=has('Foreman Beaver')?0:owns('Logger')?multiplier*.5:multiplier;
      if(def.name==='Stone'&&has('Quarry'))itemCount=0;
      if(def.name==='Crimstone')itemCount=worn.has('Crimstone Spikes Hair')?0:1;
      tools+=c*itemCount;
    }
    if(emerald)boosts.effects.push({name:'Emerald Turtle',value:'+0,5 · '+emerald+' соседних нод',kind:'area'});
    if(tin)boosts.effects.push({name:'Tin Turtle',value:'+0,1 · '+tin+' соседних нод',kind:'area'});
    boosts.tiers.sort((a,b)=>a.tier-b.tier||a.areaBonus-b.areaBonus);
    const unitSale=sale(def.name), gross=covered&&unitSale!=null?quantity*unitSale:null;
    const afterFee=gross!=null&&fee!=null?gross*(1-fee):null;
    const tool=TOOLS.find(t=>t.name===def.tool)!;
    const coins=covered?tools*toolUnitPrice(tool,b):null;
    let cost:number|null=null;
    if(covered) {
      if(tools===0)cost=0;
      else {
        const ingredients=Object.entries(toolIngredients(tool,b));
        const values=ingredients.map(([name,count])=>{const price=floor(name);return price==null?null:price*Number(count);});
        if(values.every(v=>v!=null)&&(coinRate!=null||coins===0))cost=tools*values.reduce<number>((s,v)=>s+(v??0),0)+(coins===0?0:coins!/coinRate!);
      }
    }
    return {boosts,name:def.name,label:def.label,nodes:nodes.length,covered,legacy,cycles:covered?cycles:null,quantity:covered?quantity:null,baseQuantity:covered?baseQuantity:null,unitSale,gross,afterFee,tools:covered?tools:null,toolName:def.tool,cost,net:afterFee!=null&&cost!=null?afterFee-cost:null,coins};
  });
  const a=obj(f.farmActivity),d=obj(f.delivery);
  const plotCount=activeNodes(f.crops).length;
  const infrastructure=[{label:'Грядки',count:plotCount},{label:'Засажено грядок',count:activeNodes(f.crops).filter(p=>!!obj(p).crop).length},{label:'Фруктовые участки',count:activeNodes(f.fruitPatches).length},{label:'Ульи',count:activeNodes(f.beehives).length},{label:'Поты теплицы',count:Object.keys(obj(obj(f.greenhouse).pots)).length},...production.map(r=>({label:r.label,count:r.nodes}))];
  const tracked={flowerEarned:n(a['SFL Earned']),sflSpent:n(a['SFL Spent']),flowerSpent:n(a['FLOWER Spent']),coinsEarned:n(a['Coins Earned']),coinsSpent:n(a['Coins Spent']),marketFee:n(a['Marketplace FLOWER Fee']),flowerOrders:n(a['FLOWER Order Delivered']),coinOrders:n(a['Coins Order Delivered']),ticketOrders:n(a['Ticket Order Delivered']),fulfilledOrders:n(d.fulfilledCount)};
  const world=farmWorld(f),calculator=calculatorData(f,now,world),v=obj(f.vip);
  const vip=(n(v.trialStartedAt)??0)>now-7*86400000||(n(v.expiresAt)??0)>now||(n(obj(f.inventory)['Lifetime Farmer Banner'])??0)>0;
  const readiness=buildReadiness(f,now,{items:[...new Set([...calculator.placed,...calculator.equipped])],skills:calculator.skills,badges:calculator.badges,buds:calculator.buds,season:calculator.season.toLowerCase(),faction:calculator.faction,sculpture:calculator.saltSculptureLevel,vip},farmId);
  const operations=buildFarmOperations(f,readiness,now,{price:name=>valuer.unit(name).unit,coinRate});
  if(operations.poppy){
    const b=operations.poppy;
    if(b.week!==poppyBoard(f.bounties,capturedAt)?.week)operations.poppy=null;
    else{const craft=discoveredCraftRecipes(Object.entries(obj(obj(f.craftingBox).recipes)).map(([name,value])=>({name,ingredients:obj(value).ingredients,count:1})));operations.poppy=valuePoppy({...b,at:capturedAt},poppyMarket(quotes),now,craft,potionAverage,worn.has('Alchemist Apron'));}
  }
  if(operations.chores?.some(r=>r.kind==='npc')){
    const refs:Record<string,MiningReference>=Object.fromEntries(production.filter(p=>p.cycles!==null&&p.cycles>0).map(p=>[p.name,{cost:p.cost!==null?p.cost/p.cycles!:null,yield:p.quantity!==null?p.quantity/p.cycles!:null}]));
    const snapshot:FarmCalculatorSnapshot={...calculator,id:String(farmId??''),name:'',capturedAt:new Date(capturedAt).toISOString(),vip,island:str(obj(f.island).type),xp:null,level:null,ascension:0,coins:n(f.coins),resourceFee:fee};
    operations.choreEconomics=valueChoreBoard(operations.chores,poppyMarket(quotes),now,now,snapshot,refs);
  }
  const delivery:DeliveryRow[]=operations.orders.flatMap(order=>{const reward=order.projectedReward?.flower??order.reward.flower;if(order.status!=='open'||reward===null||reward<=0)return [];const v=order.value;return [{name:order.npc,items:order.items.map(i=>({name:i.name,quantity:i.required,available:i.available??0})),ready:!order.blocked&&order.readyAt!==null&&order.readyAt<=now&&order.items.every(i=>i.available!==null&&i.available>=i.required),reward,cost:v?.cost??null,profit:v?.cost!==null&&v?.cost!==undefined?reward-v.cost:null,missing:v?.missingPrices??[]}];});
  return {calculator,operations,readiness,bonuses,bonusCounts,economy:{tracked,production,coinRate,delivery:delivery.slice(0,12),infrastructure},world,otherInventory:otherInventory(f,now)};
}
