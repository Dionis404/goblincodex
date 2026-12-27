import {sflItemIcon} from './item-icons';
/** Public, sanitized operational snapshot: never expose raw challenge codes,
 * account metadata, order IDs, locations, or the game's full saved state. */
import { SELLABLES } from './coinRate';
import type { FarmReadiness } from './farm-readiness';
type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const arr=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const n=(x:unknown):number|null=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null;};
const str=(x:unknown)=>typeof x==='string'?x.slice(0,100):'';
export type FarmOrder={npc:string;status:'completed'|'skipped'|'open';readyAt:number|null;items:{name:string;required:number;available:number|null}[];reward:{coins:number|null;flower:number|null;items:{name:string;count:number}[]}};
export type FarmOperations={stock:{name:string;count:number;category:'seeds'|'tools'|'other'}[];resources:{name:string;label:string;icon?:string;count:number|null}[];orders:FarmOrder[];daily:{chestCollectedAt:number|null;streak:number|null;fishingAttempts:number|null;fishingDate:string}};
const resourceNames:Record<string,string>={Wood:'Древесина',Stone:'Камень',Iron:'Железо',Gold:'Золото',Crimstone:'Кримстоун',Oil:'Нефть',Salt:'Соль',Honey:'Мёд'};
const animalStock=['Egg','Milk','Wool','Feather','Leather','Pig Bristles'];
const known=new Map(SELLABLES.map(x=>[x.name,x]));
export function buildFarmOperations(f:Obj,readiness:FarmReadiness,now:number):FarmOperations {
 const inv=obj(f.inventory),wardrobe=obj(f.wardrobe);
 const available=(name:string)=>name.toLowerCase()==='coins'?n(f.coins):n(inv[name])??n(wardrobe[name])??(f.inventory?0:null);
 const stock=Object.entries(obj(f.stock)).flatMap(([name,value])=>{
  const count=n(value);if(count===null)return [];
  const category:'seeds'|'tools'|'other'=/(?:Seed|Plant)$/.test(name)?'seeds':/(?:Axe|Pickaxe|Shovel|Drill|Rake|Pot|Rod)$/i.test(name)?'tools':'other';
  return [{name,count,category}];
 }).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
 const names=new Set([...Object.keys(resourceNames),...animalStock,...readiness.timers.filter(t=>['crops','fruit','greenhouse','mining'].includes(t.group)).map(t=>t.name)]);
 const resources=[...names].map(name=>({name,label:known.get(name)?.labelRu??resourceNames[name]??name,icon:known.get(name)?.icon??sflItemIcon(name),count:available(name)})).sort((a,b)=>a.label.localeCompare(b.label));
 const orders=arr(obj(f.delivery).orders).flatMap(raw=>{
  const o=obj(raw),npc=str(o.from);if(!npc)return [];
  const reward=obj(o.reward),items=Object.entries(obj(o.items)).flatMap(([name,v])=>{const required=n(v);return required!==null&&required>0?[{name,required,available:available(name)}]:[]});
  const rewardItems=Object.entries(obj(reward.items)).flatMap(([name,v])=>{const count=n(v);return count!==null&&count>0?[{name,count}]:[]});
  const status:FarmOrder['status']=o.skippedAt?'skipped':o.completedAt?'completed':'open';
  return [{npc,status,readyAt:n(o.readyAt),items,reward:{coins:n(reward.coins),flower:n(reward.sfl??reward.flower),items:rewardItems}}];
 }).slice(0,100);
 const day=new Date(now).toISOString().slice(0,10),daily=obj(f.dailyRewards),chest=obj(daily.chest);
 return {stock,resources,orders,daily:{chestCollectedAt:n(chest.collectedAt),streak:n(daily.streaks),fishingAttempts:n(obj(obj(f.fishing).dailyAttempts)[day]),fishingDate:day}};
}
