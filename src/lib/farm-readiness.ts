import {sflProductionIcon,sflItemIcon} from './item-icons';
import {prngNode,nodeStream,projectPrngCounters,type PrngNode} from './farm-prng-data';
import {prngChance} from './prng';
import {miningAreaBonus} from './farm-mine-area';
import {farmWeather} from './farm-weather';
/** Read-only timeline derived from a saved farm. No game calls, IDs or coordinates
 * are returned. Windowed speed model follows SFL boostWindows.ts and snapshot weather coverage.
 */
import { baseGrowMs, PRODUCE_BY_NAME } from './sfl-produce-data';
import {EMPTY_SETUP,EMPTY_SCENARIO,growModel,mechanicSkill,type MechanicSetup} from './sfl-growing';
import {saltModel,honeyModel} from './sfl-production';
import {miningScenario,miningToolsPerHarvest} from './mechanic-relevance';
import {miningTier,type MiningName} from './farm-mining-boosts';
import {FERMENTATION_RECIPES,SPICE_RACK_RECIPES} from './fermentationData.generated';
import {POWER_SKILLS,powerNextUseAt,type PowerSkillName} from './sfl-power-skills';
import {ANIMAL_DROPS,ANIMAL_LEVELS,ANIMAL_SKILL_EFFECTS} from './animalData.generated';
import {boostedDrop,ITEM_BOOSTS,NO_ANIMAL_BOOSTS,BUD_AURA,type AnimalType,type AnimalBoosts,type BudAura,type FeedBuff} from './animals';
import {lavaPitModel} from './sfl-lava-pit';
import { SELLABLES } from './coinRate';
type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const arr=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const number=(x:unknown):number|null=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const str=(x:unknown)=>typeof x==='string'?x.slice(0,100):'';
const hour=3600000;
// Base times from types/crops.ts and types/fruits.ts for legacy snapshots
// without baseDurationMs. Unknown future crops keep an unavailable timer.

const day=24*hour;
export type TimerGroup='crops'|'fruit'|'greenhouse'|'mining'|'animals'|'flowers'|'production'|'deliveries';
export type TimerQuantityType='exact'|'base'|'expected'|'charges'|'tiles';
export type FarmIdle={group:TimerGroup;name:string;label:string;count:number;icon?:string;facility?:string};
export type FarmTimer={group:TimerGroup;name:string;label:string;icon?:string;at:number|null;count:number;approx:boolean;action?:string;quantity?:number|null;quantityType?:TimerQuantityType;facility?:string;confirmOnly?:boolean};
export type FarmReadiness={timers:FarmTimer[];emptyPlots:number;emptyFruit:number;emptyPots:number;unavailable:number;prngNodes?:PrngNode[];idle?:FarmIdle[]};
type Window={from:number;to:number;speed:number};
const duration:Record<string,number>={'Time Warp Totem':4*hour,'Super Totem':7*day,'Gourmet Hourglass':6*hour,'Harvest Hourglass':9*hour,'Timber Hourglass':4*hour,'Ore Hourglass':5*hour,'Orchard Hourglass':8*hour,'Blossom Hourglass':12*hour,'Fisher\'s Hourglass':4*hour,'Legendary Shrine':day};
const shrines=new Set(['Sparrow Shrine','Badger Shrine','Mole Shrine','Toucan Shrine','Moth Shrine','Stag Shrine','Collie Shrine','Bantam Shrine','Boar Shrine','Fox Shrine','Tortoise Shrine']);
const nodes=(x:unknown)=>Object.values(obj(x)).map(obj).filter(p=>!p.removedAt&&typeof p.x==='number'&&Number.isFinite(p.x)&&typeof p.y==='number'&&Number.isFinite(p.y));
const labels=new Map(SELLABLES.map(x=>[x.name,x]));
const merge=(ws:Window[])=>{
 const out:Window[]=[];
 for(const w of ws.filter(w=>w.to>w.from).sort((a,b)=>a.from-b.from)){const last=out.at(-1);if(last&&w.from<=last.to)last.to=Math.max(last.to,w.to);else out.push({...w});}
 return out;
};
export function workReadyAt(start:number,work:number,windows:Window[]):number {
 const points=[...new Set(windows.flatMap(w=>[w.from,w.to]).filter(p=>p>start))].sort((a,b)=>a-b);
 let cursor=start,left=work;
 for(const end of points){const speed=windows.reduce((v,w)=>w.from<=cursor&&w.to>cursor?v*w.speed:v,1);const available=(end-cursor)*speed;if(left<=available)return cursor+left/speed;left-=available;cursor=end;}
 return cursor+left;
}
export function makeWindows(f:Obj){
 const interior=obj(f.interior);
 const surfaces=[f.collectibles,obj(f.home).collectibles,obj(interior.ground).collectibles,obj(interior.level_one).collectibles,obj(f.petHouse).pets];
 const history=obj(f.boostHistory);
 const cache=new Map<string,Window[]>();
 function per(name:string,speed:number):Window[]{
  const key=name+':'+speed;if(cache.has(key))return cache.get(key)!;
  const windows:Window[]=[];
  const fromTo=(from:unknown,to:unknown)=>{const a=number(from),b=number(to);if(a!==null&&b!==null&&b>a)windows.push({from:a,to:b,speed});};
  for(const item of arr(history[name])){const w=obj(item);fromTo(w.from,w.to);}
  const life=duration[name]??(shrines.has(name)?7*day:null);
  if(life!==null)for(const surface of surfaces)for(const raw of arr(obj(surface)[name])){const p=obj(raw),start=number(p.createdAt);if(start!==null)fromTo(start,Math.min(start+life+(number(p.extendedMs)??0),number(p.removedAt)??Number.MAX_SAFE_INTEGER));}
  if(shrines.has(name)) {
   for(const surface of surfaces)for(const raw of arr(obj(surface)['Golden Shrine'])){const p=obj(raw);if(p.coordinates&&!p.removedAt)fromTo(p.placedAt,Number.MAX_SAFE_INTEGER);}
   for(const raw of arr(history['Golden Shrine'])){const w=obj(raw);fromTo(w.from,w.to);}
  }
  if(name==='Power hour'){const b=obj(obj(f.buffs)[name]),start=number(b.startedAt),length=number(b.durationMS);if(start!==null&&length!==null)fromTo(start,start+length);}
  const result=merge(windows);cache.set(key,result);return result;
 }
 const totems=merge([...per('Time Warp Totem',2),...per('Super Totem',2)]);
 return {per,totems};
}
/** Conditional near-term wood yield from actual chop counters. Each physical tree
 * is counted once; immediate Tree Turnaround repeats contribute yield, not nodes.
 * No assumed counters, no future cycles beyond the current recovery. On incomplete
 * inputs or insufficient tools the ordinary expected amount remains available.
 */
export function projectWoodWave(f:Obj,trees:{node:Obj;at:number|null}[],setup:MechanicSetup,now:number,farmId:number|undefined,legendary:(at:number)=>number):Map<Obj,number>{
 const out=new Map<Obj,number>(),counters=projectPrngCounters(f);
 if(!Number.isSafeInteger(farmId)||!farmId||farmId<1||!counters||!f.inventory)return out;
 if(trees.some(t=>t.at===null))return out;
 const candidates=trees.filter(t=>t.at!==null&&t.at<=now+5*60000).sort((a,b)=>a.at!-b.at!);
 const rawAxes=obj(f.inventory).Axe,axes=rawAxes===undefined?0:typeof rawAxes==='number'||typeof rawAxes==='string'&&rawAxes.trim()?Number(rawAxes):NaN;
 if(!Number.isFinite(axes)||axes<0)return out;
 let remaining=axes,actions=0;
 for(const {node,at} of candidates){
  const treeName=node.name??'Tree';
  if(!['Tree','Ancient Tree','Sacred Tree'].includes(String(treeName)))return new Map();
  const tier=number(node.tier)??1,mult=number(node.multiplier)??1;
  if(!Number.isInteger(tier)||tier<1||tier>3||!Number.isFinite(mult)||mult<=0)return new Map();
  const stream=nodeStream('Wood',tier,String(treeName),true),tool=miningToolsPerHarvest(setup,'Wood',mult);
  const wood=obj(node.wood),stored=wood.amount;
  const storedNumber=stored===undefined?null:typeof stored==='number'||typeof stored==='string'&&stored.trim()?Number(stored):NaN;
  if(storedNumber!==null&&(!Number.isFinite(storedNumber)||storedNumber<0))return new Map();
  let qty=0,repeat=false,first=true;
  do{
   if(++actions>512||remaining+1e-8<tool)return new Map();
   remaining-=tool;
   const c=counters[stream.counter];
   if(!Number.isSafeInteger(c)||c<0)return new Map();
   const crit=(name:string,chance:number)=>{const key=name==='Native (базовый)'?'Native':name;
    if(stream.counter==='Basic Tree Chopped'&&key==='Native'&&c<8)return c>=6;
    return prngChance({farmId:farmId!,itemId:stream.id,counter:c,chance,criticalHitName:key});
   };
   const model=miningScenario(setup,'Wood',false,null,crit);
   const v=first&&storedNumber!==null?storedNumber:miningTier(model,'Wood',tier,mult).normal+legendary(Math.max(now,at!))*mult;
   qty+=v;first=false;counters[stream.counter]=c+1;
   repeat=model.instantChance>0&&crit('Tree Turnaround',model.instantChance);
  }while(repeat);
  out.set(node,Number(qty.toFixed(4)));
 }
 return out;
}
export function buildReadiness(f:Obj,now=Date.now(),setup?:MechanicSetup,farmId?:number):FarmReadiness {
 const idle=new Map<string,FarmIdle>(),rows=new Map<string,FarmTimer>(),prngNodes:PrngNode[]=[];let unavailable=0,emptyPlots=0,emptyFruit=0,emptyPots=0;
 const {per,totems}=makeWindows(f),weather=farmWeather(f);
 const buildingAt=(at:number|null,name:string,id?:string)=>weather.availableAt(at,now,'building',id,name);
 const legendary=(at:number)=>per('Legendary Shrine',1).some(w=>w.from<=at&&at<w.to)?1:0;
 const amount=(x:unknown):number|null=>typeof x==='number'||typeof x==='string'&&x.trim()?number(Number(x)):null;
 const placed=(name:string)=>arr(obj(f.buildings)[name]).map(obj).filter(p=>p.coordinates&&!p.removedAt&&(number(p.readyAt)??0)<=now);
 const active=(name:string)=>setup?.items.includes(name)??false;
 const addIdle=(group:TimerGroup,name:string,label:string,count=1,facility?:string)=>{
  if(count<=0)return;const key=JSON.stringify([group,name,label,facility]),old=idle.get(key);
  if(old)old.count+=count;else idle.set(key,{group,name,label,count,facility,icon:sflProductionIcon(name)??sflItemIcon(name)});
 };
 const qty=(state:Obj,scenario:Obj,name:string,at:number|null)=>{
  const stored=amount(state.amount);if(stored!==null&&(stored>0||PRODUCE_BY_NAME.get(name)?.family!=='crop'))return {quantity:stored+(PRODUCE_BY_NAME.get(name)?.family==='greenhouse'&&str(obj(scenario.fertiliser).name)==='Greenhouse Goodie'?.2:0),quantityType:'exact' as const};
  const d=PRODUCE_BY_NAME.get(name);if(!d||!setup)return {quantity:null};
  const g=growModel(d,setup,{...EMPTY_SCENARIO,fertiliser:str(obj(scenario.fertiliser).name)||'none',localYield:d.family==='crop'?(.2+mechanicSkill(setup,'Pollen Power Up'))*(number(obj(scenario.beeSwarm).count)??0):0});
  const harvest=Math.max(now,at??now);
  return {quantity:weather.yieldAt(g.expected+legendary(harvest),d.family,name,harvest),quantityType:'expected' as const};
 };
 const cookingWindows=[...totems,...per('Gourmet Hourglass',2),...per('Legendary Shrine',2),...per('Boar Shrine',1.25)],craftWindows=[...totems,...per('Fox Shrine',1.35)];
 const queueTimes=(queue:Obj[],windows:Window[],craft=false)=>{
  let cursor:number|null=null;
  return queue.map(j=>{const work=number(j.baseDurationMs),start=number(j.startedAt)??cursor,stored=number(j.readyAt);
   const at:number|null=work!==null&&start!==null?workReadyAt(start,work,windows):stored;
   if(!craft||work!==0&&(work!==null||number(j.startedAt)===null||at!==number(j.startedAt)))cursor=at;
   return at;});
 };
 const put=(group:TimerGroup,name:string,at:number|null,approx=false,extra:{label?:string;icon?:string;action?:string;count?:number;quantity?:number|null;quantityType?:TimerQuantityType;facility?:string;confirmOnly?:boolean}={})=>{
  if(at!==null&&(!Number.isFinite(at)||at<0||at>now+5*365*day))at=null;
  if(at===null)unavailable+=extra.count??1;
  const def=labels.get(name);const label=extra.label??def?.labelRu??name;
  // Already elapsed at server generation still has a useful readiness time, but aggregate
  // those entries into one row per item/action to avoid giant JSON.
  const time=at!==null&&at<=now?0:at===null?null:Math.ceil(at/1000)*1000;
  const key=JSON.stringify([group,name,label,time,approx,extra.action,extra.facility,extra.quantityType,extra.confirmOnly]);
  const prev=rows.get(key);if(prev){prev.count+=extra.count??1;prev.quantity=prev.quantity!=null&&extra.quantity!=null?prev.quantity+extra.quantity:null;}
  else rows.set(key,{group,name,label,at:time,count:extra.count??1,approx,icon:extra.icon??def?.icon??sflProductionIcon(name)??(group==='deliveries'?sflItemIcon('Delivery'):extra.action?sflItemIcon(extra.action):undefined),action:extra.action,quantity:extra.quantity??null,quantityType:extra.quantityType,facility:extra.facility,confirmOnly:extra.confirmOnly});
 };
 const ready=(state:Obj,startKey:string,windows:Window[],fallback?:number)=>{const start=number(state[startKey]),work=number(state.baseDurationMs)??fallback??null;return start===null||work===null?null:workReadyAt(start,work,windows);};
 const fert=(raw:unknown,types:Record<string,number>):Window[]=>{const p=obj(raw),from=number(p.fertilisedAt),speed=types[str(p.name)];return from!==null&&speed?[{from,to:Number.MAX_SAFE_INTEGER,speed}]:[];};
 for(const [id,raw] of Object.entries(obj(f.crops))){
  const p=obj(raw);if(!nodes({p}).length)continue;
  const c=obj(p.crop),name=str(c.name);if(!name){if(weather.availableAt(0,now,'plot',id).at===0){emptyPlots++;addIdle('crops','Crop Plot','Свободные грядки');}continue;}
  const at=ready(c,'plantedAt',[...totems,...per('Sparrow Shrine',1.35),...per('Harvest Hourglass',1.35),...per('Power hour',2),...weather.sun,...weather.flood,...fert(p.fertiliser,{'Rapid Root':2,'Sproutroot Surprise':2})],baseGrowMs(name));const availability=weather.availableAt(at,now,'plot',id);put('crops',name,availability.at,true,{...qty(c,p,name,availability.at),confirmOnly:availability.confirmOnly});prngNodes.push(prngNode('crop',name,availability.at,c,p));
 }
 for(const p of nodes(f.fruitPatches)){
  const c=obj(p.fruit),name=str(c.name);if(!name){emptyFruit++;addIdle('fruit','Fruit Patch','Свободные фруктовые участки');continue;}
  if(number(c.harvestsLeft)===0){put('fruit',name,0,false,{action:'Пересадить'});continue;}
  const start=number(c.harvestedAt)||number(c.plantedAt)||0;
  const at=start?ready({...c,start},'start',[...totems,...per('Orchard Hourglass',1.35),...per('Toucan Shrine',1.35),...weather.flood,...fert(p.fertiliser,{'Turbofruit Mix':1.25})],baseGrowMs(name)):null;put('fruit',name,at,true,qty(c,p,name,at));prngNodes.push(prngNode('fruit',name,at,c,p));
 }
 for(const raw of Object.values(obj(obj(f.greenhouse).pots))){
  const p=obj(raw),c=obj(p.plant),name=str(c.name);if(!name){if(buildingAt(0,'Greenhouse').at===0){emptyPots++;addIdle('greenhouse','Greenhouse','Свободные горшки');}continue;}
  const at=ready(c,'plantedAt',[...totems,...per(name==='Grape'?'Orchard Hourglass':'Harvest Hourglass',1.35),...per('Tortoise Shrine',1.5),...fert(p.fertiliser,{'Greenhouse Glow':1.25})],baseGrowMs(name));const availability=buildingAt(at,'Greenhouse');put('greenhouse',name,availability.at,true,{...qty(c,p,name,availability.at),confirmOnly:availability.confirmOnly});prngNodes.push(prngNode('greenhouse',name,availability.at,c,p));
 }
 const ores=[
  ['trees','wood','choppedAt','Wood','Древесина','wood.png',2,[...totems,...per('Timber Hourglass',1.35),...per('Badger Shrine',1.35)]],
  ['stones','stone','minedAt','Stone','Камень','stone.png',4,[...totems,...per('Ore Hourglass',2),...per('Badger Shrine',1.35)]],
  ['iron','stone','minedAt','Iron','Железо','iron_ore.png',8,[...totems,...per('Ore Hourglass',2),...per('Mole Shrine',1.35)]],
  ['gold','stone','minedAt','Gold','Золото','gold_ore.png',24,[...totems,...per('Ore Hourglass',2),...per('Mole Shrine',1.35)]],
  ['crimstones','stone','minedAt','Crimstone','Кримстоун','crimstone.png',24,per('Mole Shrine',1.35)],
  ['oilReserves','oil','drilledAt','Oil','Нефть','oil.webp',20,per('Stag Shrine',1.35)],
 ] as const;
 for(const [field,sub,start,name,label,icon,h,windows] of ores){
 const entries=nodes(f[field]).map(node=>({node,at:ready(obj(node[sub]),start,[...windows,...weather.flood],h*hour)}));
 const wave=name==='Wood'&&setup?projectWoodWave(f,entries,setup,now,farmId,legendary):new Map<Obj,number>();
 for(const {node:p,at} of entries){const stored=amount(obj(p[sub]).amount);
 const estimate=setup&&name!=='Oil'&&name!=='Crimstone'?miningTier(miningScenario(setup,name as MiningName,['volcano','swamp','spooky','crystal','galaxy','marble'].includes(str(obj(f.island).type))),name as MiningName,number(p.tier)??1,number(p.multiplier)??1,miningAreaBonus(f,p,name,now)).expected:null;
 const estimated=estimate===null?null:estimate+(['Wood','Stone'].includes(name)?legendary(Math.max(now,at??now))*(number(p.multiplier)??1):0);
 const projected=wave.get(p),exact=name!=='Oil'&&name!=='Crimstone'&&stored!==null&&(stored>0||name==='Wood');
 put('mining',name,at,true,{label,icon:'/sprites/resources/'+icon,quantity:projected??(exact?stored:estimated),quantityType:projected!==undefined?'expected':exact?'exact':estimate!==null?'expected':undefined});if(name!=='Oil')prngNodes.push(prngNode('mining',name,at,obj(p[sub]),p,miningAreaBonus(f,p,name,now)));}
 }
 const saltSetup=setup??{...EMPTY_SETUP,sculpture:number(obj(obj(f.sculptures)['Salt Sculpture']).level)??0},salt=saltModel(saltSetup,number(obj(f.saltFarm).level)??0);
 for(const raw of Object.values(obj(obj(f.saltFarm).nodes))){
  const s=obj(obj(raw).salt),charge=number(s.storedCharges),next=number(s.nextChargeAt),interval=salt.hours*hour;
  const stored=charge===null?null:Math.min(salt.maxCharges,charge+(next!==null&&now>=next?1+Math.floor((now-next)/interval):0));
  put('mining','Salt',stored!==null&&stored>0?0:next,false,{label:'Соль',icon:'/sprites/resources/salt.webp',action:'Заряды для сбора',quantity:stored===null?null:setup?Math.max(1,stored)*salt.perRake:Math.max(1,stored),quantityType:setup?'exact':'charges'});
 }
 const flowerWindows=[...per('Blossom Hourglass',1.35),...per('Moth Shrine',1.35),...weather.flood];
 const flowerBeds=obj(obj(f.flowers).flowerBeds);
 for(const p of nodes(flowerBeds)){
  const c=obj(p.flower),name=str(c.name);if(name)put('flowers',name,ready(c,'plantedAt',flowerWindows),true,{quantity:amount(c.amount),quantityType:amount(c.amount)!==null?'exact':undefined});else addIdle('flowers','Flower Bed','Пустые клумбы');
 }
 for(const p of nodes(f.beehives)){
  const honey=obj(p.honey),produced=number(honey.produced),updated=number(honey.updatedAt);
  let progress=produced,projectedAt:number|null=null;
  if(progress!==null&&updated!==null){
   let work=progress;const attachments=arr(p.flowers).map(obj).sort((a,b)=>(number(a.attachedAt)??0)-(number(b.attachedAt)??0));
   for(const a of attachments){const flower=obj(obj(flowerBeds[str(a.id)]).flower),from=number(a.attachedAt),until=number(a.attachedUntil),end=ready(flower,'plantedAt',flowerWindows),rate=number(a.rate)??1;if(from===null||until===null||end===null||rate<=0)continue;
    const start=Math.max(updated,from),stop=Math.min(until,end);
    if(stop>start){const available=(stop-start)*rate;if(work<day&&work+available>=day&&projectedAt===null)projectedAt=start+(day-work)/rate;work+=available;progress+=Math.max(0,Math.min(now,stop)-start)*rate;}
   }
  }
  const full=progress!==null&&progress>=day;
  const at=full?0:projectedAt;
  // Stored attachment.rate already includes weather and is split at forecast boundaries by the game.
  // Reapplying flood or bee migration here would double count.
  // No unsupported extrapolation beyond stored flower attachment schedule.
  if(at===null&&arr(p.flowers).length===0&&progress===0)addIdle('production','Beehive','Ульи без цветов',1,'Beehive');
  else put('production','Honey',at,!full,{label:'Мёд',icon:'/sprites/resources/honey.png',action:'Полный улей',facility:'Beehive',quantity:setup&&at!==null?honeyModel(setup,1,1).yieldPerHive:null,quantityType:setup&&at!==null?'expected':undefined});
 }
 const animalBoosts:AnimalBoosts|null=setup?{
  ...NO_ANIMAL_BOOSTS,items:Object.fromEntries(ITEM_BOOSTS.filter(b=>!b.temporary&&(['Barn Manager','Wrangler'].includes(b.name)?setup.badges.includes(b.name):active(b.name))).map(b=>[b.name,true])),
  skills:Object.fromEntries(Object.keys(ANIMAL_SKILL_EFFECTS).filter(n=>(setup.skills[n]??0)>0).map(n=>[n,Math.min(3,setup.skills[n])])),
  baleEconomy:(setup.skills['Bale Economy']??0)>0,
  importedBudYields:{egg:Math.max(0,...setup.buds.map(b=>(BUD_AURA[b.aura as BudAura]??1)*((b.type==='Retreat'?.2:0)+(b.stem==='Egg Head'?.2:0)))),other:Math.max(0,...setup.buds.map(b=>(BUD_AURA[b.aura as BudAura]??1)*(b.type==='Retreat'?.2:0)))}
 }:null;
 const animalLabels:Record<string,string>={Chicken:'Курицы',Cow:'Коровы',Sheep:'Овцы',Pig:'Свиньи'};
 for(const building of ['barn','henHouse','pigpen'])for(const raw of Object.values(obj(obj(f[building]).animals))){
  const a=obj(raw),name=str(a.type);if(!name)continue;
  const animalPut:typeof put=(group,name,at,approx,extra={})=>{const availability=buildingAt(at,building==='henHouse'?'Hen House':building==='barn'?'Barn':'Pigpen');put(group,name,availability.at,approx||availability.confirmOnly,{...extra,confirmOnly:availability.confirmOnly});};
  const start=number(a.asleepAt),awake=number(a.awakeAt),work=number(a.baseDurationMs);
  const at=start!==null&&work!==null?workReadyAt(start,work,name==='Pig'?[]:per(name==='Chicken'?'Bantam Shrine':'Collie Shrine',1.35)):awake;
  if(a.state==='sick'){animalPut('animals',name,0,false,{label:animalLabels[name],action:'Нужно лечение'});continue;}
  const xp=amount(a.experience),type=name as AnimalType,levels=ANIMAL_LEVELS[type] as Record<string,number>|undefined;
  let found=false;
  // A ready animal may have several banked claims. The next unpaid level,
  // not its current XP level, is paid by claimProduce (getNextClaimLevel).
  if(a.state==='ready'&&levels&&xp!==null){
   const max=Math.max(...Object.keys(levels).map(Number)),maxXp=levels[max],cycle=maxXp-levels[max-1];
   const marks=(v:number)=>v>=maxXp&&cycle>0?max+Math.floor((v-maxXp)/cycle):Math.max(0,...Object.entries(levels).filter(([_,q])=>v>=q).map(([k])=>Number(k)));
   const earned=marks(xp),claimed=amount(a.claimedExperience),paid=claimed===null?Math.max(0,earned-1):marks(claimed),next=Math.min(max,paid<earned?paid+1:earned);
   const drops=(ANIMAL_DROPS[type] as Record<string,Record<string,number>>)[next]??{};
   for(const [resource,base] of Object.entries(drops)){
    found=true;const m=amount(a.multiplier)||1,feed=str(obj(a.feedBuff).name);
    const b=animalBoosts?{...animalBoosts,feedBuff:(feed==='Salt Lick'||feed==='Honey Treat'||feed==='Truffle Seasoning'?feed:'none') as FeedBuff}:null;
    animalPut('animals',resource,at,work!==null&&name!=='Pig',{action:'Собрать продукцию',facility:building,quantity:b?boostedDrop(type,resource,base*m,b):base*m,quantityType:b?'expected':'base'});
   }
  }
  if(!found)animalPut('animals',name,at,work!==null&&name!=='Pig',{label:animalLabels[name],action:'Проснутся / нужны корм и опыт',facility:building});
  const loved=number(a.lovedAt),loves=number(a.lovesThisSleep);
  if(start!==null&&start>0&&awake!==null&&awake>0&&at!==null&&at>now&&at>start&&loved!==null){
   const spent=loved<=start?0:loves??1,third=(at-start)/3,next=Math.max(start+third,loved+third);
   if(spent<2&&next<at&&buildingAt(next,building==='henHouse'?'Hen House':building==='barn'?'Barn':'Pigpen').at===next)animalPut('animals',name,next,true,{label:animalLabels[name],action:'Можно погладить',facility:building});
  }
 }
 const pets=obj(f.pets);
 for(const p of Object.values(obj(pets.common)).map(obj)){
  const name=str(p.name),petted=number(p.pettedAt);if(name&&active(name)&&petted!==null)put('animals',name,petted+2*hour,false,{action:'Погладить питомца',facility:'Pet House'});
 }
 for(const p of Object.values(obj(pets.nfts)).map(obj)){
  const petted=number(p.pettedAt);if(p.coordinates&&petted!==null)put('animals','Pet House',petted+2*hour,false,{label:'NFT-питомцы',action:'Погладить питомца',facility:'Pet House'});
 }
 const clockRates:Record<string,number>={'Fire Pit':1.25,Kitchen:6.75,'Smoothie Shack':11.5,Bakery:15.5,Deli:20};
 const workAccrued=(from:number,to:number,ws:Window[])=>{
  if(to<=from)return 0;const points=[from,...ws.flatMap(w=>[w.from,w.to]).filter(t=>t>from&&t<to),to].sort((a,b)=>a-b);
  return points.slice(1).reduce((sum,end,i)=>sum+(end-points[i])*ws.reduce((rate,w)=>w.from<=points[i]&&w.to>points[i]?rate*w.speed:rate,1),0);
 };
 const cookTimes=(jobs:Obj[],p:Obj,building:string)=>{
  let cursor:number|null=null,tank=number(p.oil)??0;
  const settled=number(p.oilSettledAt),clockRate=clockRates[building];
  return jobs.map(j=>{const work=number(j.baseDurationMs),start=number(j.startedAt)??cursor,cache=number(j.readyAt);
   if(work===null||start===null){cursor=cache;return cache;}
   const boost=number(j.oilBoost),rate=number(j.oilRate);
   let ws=cookingWindows;
   if(settled!==null&&clockRate&&boost!==null&&boost>0&&boost<1&&tank>0){
    const from=Math.max(start,settled),speed=1/(1-boost);
    if(rate===null){const fuel={from,to:from+tank/clockRate*day,speed};
     ws=[...ws,fuel];const finish=workReadyAt(start,work,ws);tank=Math.max(0,tank-Math.max(0,Math.min(finish,fuel.to)-from)*clockRate/day);
    }else if(rate>0){const fuelled=Math.min(work-workAccrued(start,from,ws),tank/rate*day);
     if(fuelled>0){const to=workReadyAt(from,fuelled,[...ws,{from,to:from+fuelled,speed}]);ws=[...ws,{from,to,speed}];tank=Math.max(0,tank-fuelled*rate/day);}
    }
   }
   const at=workReadyAt(start,work,ws);cursor=at;return at;
  });
 };
 const cooking=new Set(['Fire Pit','Bakery','Deli','Smoothie Shack','Kitchen','Fish Market']),composters=new Set(['Compost Bin','Turbo Composter','Premium Composter']);
 for(const [building,list] of Object.entries(obj(f.buildings)))for(const raw of arr(list)){
  const p=obj(raw);if(!p.coordinates||p.removedAt||(number(p.readyAt)??0)>now)continue;
  const buildingIdle=buildingAt(0,building,p.id===undefined?undefined:String(p.id)).at===0;
  const productionPut:typeof put=(group,name,at,approx,extra={})=>{const a=buildingAt(at,building,p.id===undefined?undefined:String(p.id));put(group,name,a.at,approx||a.confirmOnly,{...extra,confirmOnly:a.confirmOnly});};
  const producing=obj(p.producing),crafting=arr(p.crafting).map(obj),processing=arr(p.processing).map(obj),queue=arr(p.queue).map(obj);
  if(composters.has(building)){
   if(Object.keys(producing).length){let found=false;for(const [name,value] of Object.entries(obj(producing.items))){found=true;productionPut('production',name,number(producing.readyAt),false,{action:'Собрать',facility:building,quantity:amount(value),quantityType:'exact'});}if(!found)productionPut('production',building,number(producing.readyAt),false,{action:'Собрать',facility:building});}
   else if(buildingIdle)addIdle('production',building,'Компостер свободен',1,building);
  }
  if(cooking.has(building)){
   if(buildingIdle&&!crafting.length&&!processing.length)addIdle('production',building,'Свободно производство',1,building);
   const times=cookTimes(crafting,p,building);
   for(const [i,j] of crafting.entries()){
    const raw=obj(j.skills)['Double Nom'],doubleNom=raw===true?1:Math.max(0,Math.min(3,amount(raw)??0));
    const base=1+(building==='Fish Market'?0:doubleNom),expected=setup?base+(building==='Fire Pit'?mechanicSkill(setup,'Fiery Jackpot')/100:0)+(active("Master Chef's Cleaver")?.1:0):base;
    productionPut('production',str(j.name)||building,times[i],number(j.baseDurationMs)!==null,{action:'Готовка',facility:building,quantity:expected,quantityType:setup?'expected':'base'});
   }
   for(const j of processing)productionPut('production',str(j.name)||building,number(j.readyAt),false,{action:'Переработка',facility:building,quantity:amount(j.amount),quantityType:amount(j.amount)!==null?'base':undefined});
  }
  if(building==='Crop Machine'){
   if(buildingIdle&&!queue.length)addIdle('production',building,'Crop Machine свободна',1,building);
   let t=number(p.oilSettledAt),fuel=number(p.unallocatedOilTime);
   for(const j of queue){
    const work=number(j.baseDurationMs);let at=number(j.readyAt);
    if(work!==null&&t!==null&&fuel!==null){const finish=workReadyAt(t,work,per('Tortoise Shrine',10/9));if(finish-t<=fuel){fuel-=finish-t;t=finish;at=finish;}else{fuel=0;at=null;}}
    const n=str(j.crop)||building,stored=amount(j.amount),seeds=amount(j.seeds)??amount(j.seedCount);
    const d=PRODUCE_BY_NAME.get(n),expected=setup&&d&&seeds!==null?seeds*growModel(d,setup).expected:null;
    productionPut('production',n,at,work!==null,{action:at===null?'Нужна нефть / время неизвестно':'Собрать урожай',facility:building,quantity:(stored??0)>0?stored:expected,quantityType:(stored??0)>0?'exact':expected!==null?'expected':undefined});
   }
  }
 }
 for(const pit of nodes(f.lavaPits)){const started=number(pit.startedAt),at=number(pit.readyAt);if(started===null||started===0){addIdle('production','Lava Pit','Свободная лавовая яма',1,'Lava Pit');continue;}put('production','Obsidian',at,at===null,{action:'Собрать обсидиан',facility:'Lava Pit',quantity:setup?lavaPitModel(setup.season,setup.items).output:null,quantityType:setup?'expected':undefined,icon:'/sprites/resources/obsidian.webp'});}
 const singletonPut=(building:string,...args:Parameters<typeof put>)=>{const [group,name,at,approx,extra]=args,a=buildingAt(at,building);put(group,name,a.at,approx||a.confirmOnly,{...extra,confirmOnly:a.confirmOnly});};
 if(placed('Crafting Box').length){const queue=arr(obj(f.craftingBox).queue).map(obj),times=queueTimes(queue,craftWindows,true);
  if(!queue.length&&buildingAt(0,'Crafting Box').at===0)addIdle('production','Crafting Box','Крафт свободен',1,'Crafting Box');
  for(const [i,j] of queue.entries())singletonPut('Crafting Box','production',str(j.name)||str(j.item)||'Предмет',times[i],number(j.baseDurationMs)!==null,{action:'Крафт',facility:'Crafting Box',quantity:1,quantityType:'exact'});
 }
 if(placed('Aging Shed').length)for(const rack of ['aging','fermentation','spice']){
  const list=arr(obj(obj(f.agingShed).racks)[rack]),facility=rack==='aging'?'Aging Rack':rack==='fermentation'?'Fermentation Rack':'Spice Rack';
  if(!list.length){if(buildingAt(0,'Aging Shed').at===0)addIdle('production','Aging Shed','Свободная стойка',1,facility);continue;}
  for(const raw of list){const j=obj(raw),recipe=str(j.recipe),fish=str(j.fish),at=number(j.readyAt);
   if(rack==='aging')singletonPut('Aging Shed','production','Aging Shed',at,false,{label:fish?'Aged / Prime '+fish:facility,action:'Выдержка рыбы',facility,quantity:fish?1:null,quantityType:fish?'base':undefined});
   else{const def=(rack==='spice'?SPICE_RACK_RECIPES:FERMENTATION_RECIPES).find(x=>x.name===recipe);
    if(def)for(const [name,q] of Object.entries(def.outputs))singletonPut('Aging Shed','production',name,at,false,{action:'Ферментация / специи',facility,quantity:q,quantityType:'base'});
    else singletonPut('Aging Shed','production',recipe||facility,at,false,{action:'Ферментация / специи',facility});
   }
  }
 }
 const cave=obj(f.cave);
 if(placed('Cave').length){
  for(const raw of Object.values(obj(cave.machines))){const batch=obj(obj(raw).batch),dug=Object.keys(obj(batch.dug)).length;
   if(!Object.keys(batch).length||dug>=25){if(buildingAt(0,'Cave').at===0)addIdle('production','Myco Bin','Свободный Myco Bin',1,'Cave');continue;}
   const name=str(batch.recipe),at=number(batch.readyAt);singletonPut('Cave','production','Myco Bin',at,false,{label:name==='Mushroom'?'Грибы':name==='Beetle'?'Жуки':name==='Mud'?'Грязь':'Замес',action:'Раскопать',facility:'Cave',quantity:Math.max(0,25-dug),quantityType:'tiles'});
  }
  const construction=obj(cave.construction);if(Object.keys(construction).length)singletonPut('Cave','production','Cave',number(construction.readyAt),false,{label:'Расширение пещеры',action:'Завершить строительство',facility:'Cave'});
 }
 for(const raw of Object.values(obj(obj(f.crabTraps).trapSpots))){
  const w=obj(obj(raw).waterTrap);if(!Object.keys(w).length){addIdle('production','Crab Pot','Свободное место ловушки',1,'Crab Traps');continue;}
  const caught=Object.entries(obj(w.caught));if(!caught.length)put('production',str(w.type)||'Crab Pot',number(w.readyAt),false,{action:'Собрать ловушку',facility:'Crab Traps'});
  for(const [name,value] of caught){const base=amount(value),boosted=base===null?null:base+(active('Crab House')?2:0)+(active('Pistol Shrimp')?.2:0);
   put('production',name,number(w.readyAt),false,{action:'Собрать ловушку',facility:'Crab Traps',quantity:boosted,quantityType:setup?'expected':'base'});}
 }
 const bumpkin=obj(f.bumpkin);
 for(const [name,skill] of Object.entries(POWER_SKILLS)){
  const rank=amount(obj(bumpkin.skills)[name]);if(!rank)continue;
  const last=number(obj(bumpkin.previousPowerUseAt)[name])??0;
  put('production',name,powerNextUseAt(name as PowerSkillName,rank,setup?.items??[],last),false,{label:skill.label,action:'Кулдаун способности',facility:'Power Skills'});
 }
 const startOfDay=Math.floor(now/day)*day,nextDay=startOfDay+day;
 const budOrder=['Plaza','Woodlands','Cave','Sea','Castle','Port','Retreat','Saphiro','Snow','Beach'],buds=Object.values(obj(f.buds)).map(obj);
 if(buds.length){const held=new Set(buds.map(b=>str(b.type))),opened=number(obj(obj(f.pumpkinPlaza).budBox).openedAt);
  for(let offset=0;offset<10;offset++){const type=budOrder[(Math.floor(now/day)+offset+2)%10];if(!held.has(type)||offset===0&&opened!==null&&opened>=startOfDay&&opened<nextDay)continue;
   put('production','Bud Box',offset===0?0:startOfDay+offset*day,false,{label:'Bud Box · '+type,action:'Открыть сундук',facility:'Bud Box'});break;}
 }
 const floating=obj(f.floatingIsland),schedule=arr(floating.schedule).map(obj).filter(s=>number(s.startAt)!==null&&number(s.endAt)!==null).sort((a,b)=>number(a.startAt)!-number(b.startAt)!);
 const island=schedule.find(s=>number(s.startAt)!<=now&&number(s.endAt)!>=now),next=schedule.find(s=>number(s.startAt)!>now);
 if(island){
  put('production','Love Charm',number(island.endAt),false,{label:'Love Island',action:'Остров закроется',facility:'Love Island'});
  // Only surface personal claims if the snapshot included the claim ledger.
  if(Array.isArray(floating.prizeClaims)){
   const claims=arr(floating.prizeClaims).map(obj).filter(c=>(number(c.claimedAt)??-1)>=startOfDay&&(number(c.claimedAt)??-1)<nextDay);
   const centre=Math.floor(now/day)%2===0?'love_push':'love_buttons',crowd=['love_kraken','love_boulder','love_kraken','love_boulder','love_boulder','love_kraken','love_boulder'][new Date(now).getUTCDay()];
   for(const [key,label] of [[centre,centre==='love_push'?"Lover's Push":'Love Buttons'],[crowd,crowd==='love_boulder'?'Love Boulder':'Love Marvel']]){
    const claimed=claims.some(c=>c.game===key),at=claimed?nextDay:0;
    if(at<=number(island.endAt)!)put('production','Love Charm',at,false,{label,action:'Дневная награда',facility:'Love Island'});
   }
  }
 }
 else if(next)put('production','Love Charm',number(next.startAt),false,{label:'Love Island',action:'Остров откроется',facility:'Love Island'});
 const quest=obj(obj(f.telegram).quest);
 if(number(quest.startAt)!==null)put('deliveries','Telegram',number(quest.startAt),false,{label:'Задание Telegram',action:'Ежедневное задание',facility:'Telegram'});
 const inv=obj(f.inventory);
 for(const raw of arr(obj(f.delivery).orders)){
  const o=obj(raw);if(o.completedAt||o.skippedAt)continue;
  const items=Object.entries(obj(o.items));
  const hasItems=items.length>0&&items.every(([name,q])=>{const have=Number(name.toLowerCase()==='coins'?f.coins:inv[name]??obj(f.wardrobe)[name]??0);return Number.isFinite(have)&&have>=Number(q);});
  if(hasItems)put('deliveries',str(o.from)||'NPC',number(o.readyAt),false,{action:'Сдать заказ'});
 }
 return {timers:[...rows.values()].sort((a,b)=>(a.at??Infinity)-(b.at??Infinity)||a.label.localeCompare(b.label)),emptyPlots,emptyFruit,emptyPots,unavailable,idle:[...idle.values()],prngNodes:prngNodes.slice(0,5000)};
}
