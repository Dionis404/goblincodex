import {DEFAULT_OPTIONS,type OptimizerOptions} from './farm-optimizer';
import {localSchedule,normalizeSchedule,type FarmSchedule} from './farm-schedule';
import {GEM_PACKS} from './gemPacks';
import {restockDefaults,type RestockOptions} from './farm-restock';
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
export function resolveConditions(store:ConditionStore,farm:FarmCalculatorSnapshot|null):Conditions{
 const base=defaultConditions(farm),{period,...common}=store.shared,{faction,restock,...scope}=store.scopes[conditionScope(farm)]??{};
 return {period:period??base.period,faction:faction??base.faction,options:{...base.options,...common,...scope,restock:{...base.options.restock!,...restock}}};
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Store only edited values, never freeze auto-imported season, level, buildings,
 * commission or inferred restock price when the snapshot changes. */
export function saveConditions(store:ConditionStore,farm:FarmCalculatorSnapshot|null,next:Conditions):ConditionStore{
 const prev=resolveConditions(store,farm),base=defaultConditions(farm),key=conditionScope(farm);
 const shared={...store.shared},scope={...store.scopes[key]},restock={...scope.restock};
 const set=(target:Record<string,unknown>,k:string,v:unknown,old:unknown,def:unknown)=>{if(!same(v,old)){if(same(v,def))delete target[k];else target[k]=v;}};
 for(const k of ['visits','schedule','saleMode'] as const)set(shared,k,next.options[k],prev.options[k],base.options[k]);
 set(shared,'period',next.period,prev.period,base.period);
 for(const k of ['fee','coinRate','honeyDuty','honeyCost','animalLoves','animalFeedMode','volcano','level','season'] as const)set(scope,k,next.options[k],prev.options[k],base.options[k]);
 set(scope,'faction',next.faction,prev.faction,base.faction);
 for(const k of ['extra','priceFlower','warehouse','toolshed','gemPack','payFlower'] as const)set(restock,k,next.options.restock?.[k],prev.options.restock?.[k],base.options.restock?.[k]);
 scope.restock=restock;
 return parseConditionStore(JSON.stringify({shared,scopes:{...store.scopes,[key]:scope}}));
}
export function resetConditions(store:ConditionStore,farm:FarmCalculatorSnapshot|null):ConditionStore{
 const scopes={...store.scopes};delete scopes[conditionScope(farm)];return {shared:{},scopes};
}
