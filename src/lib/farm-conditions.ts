import {DEFAULT_OPTIONS,type OptimizerOptions} from './farm-optimizer';
import {localSchedule,normalizeSchedule,type FarmSchedule} from './farm-schedule';
import {GEM_PACKS,DEFAULT_GEM_PACK,gemUsd} from './gemPacks';
import type {FarmFx} from './farm-fx';
import {restockDefaults,RESTOCK_GEMS,type RestockOptions} from './farm-restock';
import type {FarmCalculatorSnapshot} from './farm-calculator-data';

export const CONDITIONS_KEY='gc.farm-conditions.v1';
export const PERIODS=[[1,'1 час'],[8,'8 часов'],[12,'12 часов'],[24,'24 часа'],[48,'2 дня'],[168,'7 дней']] as const;
export type Conditions={options:OptimizerOptions;period:number;faction:string};
type Shared=Pick<OptimizerOptions,'visits'|'schedule'|'saleMode'>;
type Scoped=Partial<Omit<OptimizerOptions,keyof Shared|'restock'|'saltLevel'|'ascended'>> & {restock?:Partial<RestockOptions>;faction?:string};
export type ConditionStore={shared:Partial<Shared>&{period?:number};scopes:Record<string,Scoped>};
export const EMPTY_CONDITIONS:ConditionStore={shared:{},scopes:{}};
export function conditionScope(farm:FarmCalculatorSnapshot|null){return farm?'farm:'+farm.id:'manual';}
export function defaultConditions(farm:FarmCalculatorSnapshot|null):Conditions{
 return {options:{...DEFAULT_OPTIONS,schedule:localSchedule(),restock:restockDefaults(farm),...(farm?{fee:farm.resourceFee??null,volcano:['volcano','swamp','spooky','crystal','galaxy','marble'].includes(farm.island),level:farm.level,ascended:farm.ascension>0,season:farm.season.toLowerCase(),saltLevel:farm.mechanics.saltLevel}:{})},period:24,faction:farm?.faction??''};
}
const object=(x:unknown):Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const finite=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
export function parseConditionStore(raw:string|null):ConditionStore{
 try{
  const x=object(JSON.parse(raw??'{}')),a=object(x.shared),shared:ConditionStore['shared']={};
  if(a.visits===0||a.visits===-1)shared.visits=a.visits;
  if(['average','sale','floor','offer'].includes(String(a.saleMode)))shared.saleMode=a.saleMode as Shared['saleMode'];
  if(PERIODS.some(([n])=>n===a.period))shared.period=a.period as number;
  const schedule=object(a.schedule);
  if(['wakeHour','sleepHours','delayMinutes','utcOffsetMinutes'].every(k=>typeof schedule[k]==='number')&&typeof schedule.repeatInstant==='boolean')shared.schedule=normalizeSchedule(schedule as unknown as FarmSchedule);
  const scopes:Record<string,Scoped>={};
  for(const [key,value] of Object.entries(object(x.scopes)).slice(-50)){
   if(!/^(manual|farm:[1-9]\d{0,15})$/.test(key))continue;
   const o=object(value),p:Scoped={};
   if(o.fee===null||finite(o.fee,0,1))p.fee=o.fee;
   if(o.coinRate===null||finite(o.coinRate,.01,1e12))p.coinRate=o.coinRate;
   if(finite(o.honeyDuty,0,1))p.honeyDuty=o.honeyDuty;
   if(finite(o.honeyCost,0,1e9))p.honeyCost=o.honeyCost;
   if([0,1,2].includes(o.animalLoves as number))p.animalLoves=o.animalLoves as number;
   if(o.animalFeedMode==='favorite'||o.animalFeedMode==='best')p.animalFeedMode=o.animalFeedMode;
   if(typeof o.volcano==='boolean')p.volcano=o.volcano;
   if(o.level===null||finite(o.level,1,10000))p.level=o.level;
   if(['spring','summer','autumn','winter'].includes(String(o.season)))p.season=o.season as string;
   if(['','goblins','bumpkins','sunflorians','nightshades'].includes(String(o.faction)))p.faction=o.faction as string;
   const r=object(o.restock),restock:Partial<RestockOptions>={};
   if(finite(r.extra,-1,1000)&&Number.isInteger(r.extra))restock.extra=r.extra;
   if(r.priceFlower===null||finite(r.priceFlower,0,1e9))restock.priceFlower=r.priceFlower;
   if(r.priceMode==='auto'||r.priceMode==='manual')restock.priceMode=r.priceMode;
   else if(Object.hasOwn(restock,'priceFlower'))restock.priceMode='manual';
   if(typeof r.warehouse==='boolean')restock.warehouse=r.warehouse;
   if(typeof r.toolshed==='boolean')restock.toolshed=r.toolshed;
   if(GEM_PACKS.some(p=>p.gems===r.gemPack))restock.gemPack=r.gemPack as number;
   if(typeof r.payFlower==='boolean')restock.payFlower=r.payFlower;
   if(Object.keys(restock).length)p.restock=restock;
   scopes[key]=p;
  }
  return {shared,scopes};
 }catch{return EMPTY_CONDITIONS;}
}
export function resolveConditions(store:ConditionStore,farm:FarmCalculatorSnapshot|null,liveFx?:FarmFx|null):Conditions{
 const base=defaultConditions(farm),{period,...common}=store.shared,{faction,restock,...scope}=store.scopes[conditionScope(farm)]??{};
 const resolvedRestock={...base.options.restock!,...restock};
 if(resolvedRestock.priceMode!=='manual'){
  const fx=liveFx===undefined?farm?.flowerRate:liveFx;
  resolvedRestock.priceFlower=fx&&fx.usdPerFlower>0?RESTOCK_GEMS*gemUsd(resolvedRestock.gemPack??DEFAULT_GEM_PACK,resolvedRestock.payFlower??true)/fx.usdPerFlower:null;
 }
 return {period:period??base.period,faction:faction??base.faction,options:{...base.options,...common,...scope,restock:resolvedRestock}};
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Store only edited values, never freeze auto-imported season, level, buildings,
 * commission or inferred restock price when the snapshot changes. */
export function saveConditions(store:ConditionStore,farm:FarmCalculatorSnapshot|null,next:Conditions,liveFx?:FarmFx|null):ConditionStore{
 const prev=resolveConditions(store,farm,liveFx),base=defaultConditions(farm),key=conditionScope(farm);
 const shared={...store.shared},scope={...store.scopes[key]},restock={...scope.restock};
 const set=(target:Record<string,unknown>,k:string,v:unknown,old:unknown,def:unknown)=>{if(!same(v,old)){if(same(v,def))delete target[k];else target[k]=v;}};
 for(const k of ['visits','schedule','saleMode'] as const)set(shared,k,next.options[k],prev.options[k],base.options[k]);
 set(shared,'period',next.period,prev.period,base.period);
 for(const k of ['fee','coinRate','honeyDuty','honeyCost','animalLoves','animalFeedMode','volcano','level','season'] as const)set(scope,k,next.options[k],prev.options[k],base.options[k]);
 set(scope,'faction',next.faction,prev.faction,base.faction);
 for(const k of ['extra','warehouse','toolshed','gemPack','payFlower'] as const)set(restock,k,next.options.restock?.[k],prev.options.restock?.[k],base.options.restock?.[k]);
 if(next.options.restock?.priceMode==='manual'){
  restock.priceMode='manual';restock.priceFlower=next.options.restock.priceFlower;
 }else{delete restock.priceMode;delete restock.priceFlower;}
 scope.restock=restock;
 return parseConditionStore(JSON.stringify({shared,scopes:{...store.scopes,[key]:scope}}));
}
export function resetConditions(store:ConditionStore,farm:FarmCalculatorSnapshot|null):ConditionStore{
 const scopes={...store.scopes};delete scopes[conditionScope(farm)];return {shared:{},scopes};
}
