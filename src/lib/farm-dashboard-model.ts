import type {FarmReadiness,FarmTimer,TimerGroup} from './farm-readiness';
import type {OptimizerMarket} from './farm-optimizer-market';
import {isMarketResource} from './tradeable';

// The timer projection reports quantities independent of how many nodes, jobs,
// or slots are involved. Never turn a node count into a guessed harvest.
export type DashboardTimer=FarmTimer&{quantity?:number|null;quantityType?:'exact'|'base'|'expected'|'charges'|'tiles';facility?:string};
export type DashboardIdle={group:TimerGroup;name:string;label:string;count:number;icon?:string;facility?:string};
export type DashboardReadiness=FarmReadiness&{idle?:DashboardIdle[]};
export const DASHBOARD_GROUP_LABEL:Record<TimerGroup,string>={crops:'Урожай',fruit:'Фрукты',greenhouse:'Теплица',mining:'Ресурсы',animals:'Животные',flowers:'Цветы',production:'Производство',deliveries:'Задания'};
const MINUTE=60_000;
const validAmount=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
export const dashboardQuantity=(t:DashboardTimer)=>validAmount(t.quantity)?t.quantity:null;
export function packDashboardTimers(timers:DashboardTimer[],now:number):DashboardTimer[]{
 const map=new Map<string,DashboardTimer>();
 for(const row of timers){
  const at=row.at===null?null:row.at<=now?0:Math.ceil(row.at/MINUTE)*MINUTE;
  const key=JSON.stringify([row.group,row.name,row.label,row.action,row.facility,row.quantityType,row.approx,row.confirmOnly,at]);
  const old=map.get(key),q=dashboardQuantity(row);
  if(old){old.count+=row.count;old.quantity=dashboardQuantity(old)!==null&&q!==null?dashboardQuantity(old)!+q:null;}
  else map.set(key,{...row,at,quantity:q});
 }
 return [...map.values()].sort((a,b)=>(a.at??Infinity)-(b.at??Infinity)||a.label.localeCompare(b.label));
}
export function dashboardSections(data:DashboardReadiness,now:number,hours:number,filter:TimerGroup|'all'){
 const rows=(data.timers as DashboardTimer[]).filter(t=>filter==='all'||filter===t.group);
 const ready=packDashboardTimers(rows.filter(t=>t.at!==null&&t.at<=now),now);
 const future=packDashboardTimers(rows.filter(t=>t.at!==null&&t.at>now),now);
 const soon=packDashboardTimers(rows.filter(t=>t.at!==null&&t.at>now&&t.at<=now+hours*60*MINUTE),now);
 const unknown=packDashboardTimers(rows.filter(t=>t.at===null),now);
 // New projection includes all idle capacities. Keep backward compatibility
 // for old snapshots, which expose only the three planting capacities.
 const fallback:DashboardIdle[]=[{group:'crops',name:'Sunflower',label:'Свободные грядки',count:data.emptyPlots,icon:'/sprites/crops/sunflower/crop.png'},{group:'fruit',name:'Apple',label:'Свободные фруктовые участки',count:data.emptyFruit},{group:'greenhouse',name:'Rice',label:'Свободные горшки',count:data.emptyPots}];
 const idle=(data.idle??fallback).filter(x=>x.count>0&&(filter==='all'||filter===x.group));
 return {ready,future,soon,unknown,idle};
}
// Valuation of a harvest is NOT profit, and not a promise of market access.
// Seven-day median of actual sales, never a silently substituted current peak.
export function dashboardHarvestValue(row:DashboardTimer,market:OptimizerMarket|null):number|null{
 const q=dashboardQuantity(row);
 if(q===null||!['exact','base','expected'].includes(row.quantityType??'')||!isMarketResource(row.name))return null;
 const quote=market?.[row.name],price=quote?.average;
 return quote?.tradeable===true&&typeof price==='number'&&Number.isFinite(price)&&price>0?q*price:null;
}
export function dashboardValueTotal(rows:DashboardTimer[],market:OptimizerMarket|null){
 let value=0,priced=0,unknown=0;
 for(const row of rows){const v=dashboardHarvestValue(row,market);if(v!==null){value+=v;priced++;}else if(isMarketResource(row.name)&&!['charges','tiles'].includes(row.quantityType??''))unknown++;}
 return {value:priced?value:null,priced,unknown};
}
