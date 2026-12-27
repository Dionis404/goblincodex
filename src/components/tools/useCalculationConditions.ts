import {useSyncExternalStore, useMemo} from 'react';
import {useFarmCalculator} from '../FarmCalculatorContext';
import {useMarketFx} from '../../lib/useMarketFx';
import {CONDITIONS_KEY,EMPTY_CONDITIONS,parseConditionStore,resolveConditions,saveConditions,resetConditions,type Conditions,type ConditionStore} from '../../lib/farm-conditions';
import type {OptimizerOptions} from '../../lib/farm-optimizer';

let cached:ConditionStore=EMPTY_CONDITIONS;
let lastRaw:string|null|undefined;
const listeners=new Set<()=>void>();
function read(){
 if(typeof window==='undefined')return EMPTY_CONDITIONS;
 try{const raw=window.localStorage.getItem(CONDITIONS_KEY);if(raw!==lastRaw){lastRaw=raw;cached=parseConditionStore(raw);}}catch{}
 return cached;
}
function subscribe(fn:()=>void){
 listeners.add(fn);const listener=(event:StorageEvent)=>{if(event.key===CONDITIONS_KEY||event.key===null)fn();};
 window.addEventListener('storage',listener);return()=>{listeners.delete(fn);window.removeEventListener('storage',listener);};
}
function write(value:ConditionStore){
 cached=value;try{lastRaw=JSON.stringify(value);window.localStorage.setItem(CONDITIONS_KEY,lastRaw);}catch{}
 for(const fn of listeners)fn();
}
export function useCalculationConditions(){
 const ctx=useFarmCalculator(),snapshot=ctx?.selection.mode==='farm'?ctx.snapshot:null;
 const store=useSyncExternalStore(subscribe,read,()=>EMPTY_CONDITIONS);
 const {rate:fx}=useMarketFx(snapshot?.flowerRate);
 const current=useMemo(()=>resolveConditions(store,snapshot,fx),[store,snapshot,fx]);
 const save=(value:Conditions,resetFirst=false)=>write(saveConditions(resetFirst?resetConditions(read(),snapshot):read(),snapshot,value,fx));
 const update=<K extends keyof OptimizerOptions>(key:K,value:OptimizerOptions[K])=>{
  const before=resolveConditions(read(),snapshot,fx);save({...before,options:{...before.options,[key]:value}});
 };
 const setPeriod=(period:number)=>{const before=resolveConditions(read(),snapshot,fx);save({...before,period});};
 const reset=()=>write(resetConditions(read(),snapshot));
 return {...current,snapshot,fx,save,update,setPeriod,reset,defaults:()=>resolveConditions(EMPTY_CONDITIONS,snapshot,fx),loadingFarm:ctx?.selection.mode==='farm'&&!ctx.snapshot};
}
export function openCalculationConditions(){window.dispatchEvent(new Event('gc:calculation-conditions'));}
