import {sflProductionIcon,sflItemIcon} from './item-icons';
import {prngNode,type PrngNode} from './farm-prng-data';
import {miningAreaBonus} from './farm-mine-area';
/** Read-only timeline derived from a saved farm. No game calls, IDs or coordinates
 * are returned. Windowed speed model follows SFL boostWindows.ts; weather schedule
 * and weather protection are intentionally not reconstructed from private flags.
 */
import { baseGrowMs } from './sfl-produce-data';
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
export type FarmTimer={group:TimerGroup;name:string;label:string;icon?:string;at:number|null;count:number;approx:boolean;action?:string};
export type FarmReadiness={timers:FarmTimer[];emptyPlots:number;emptyFruit:number;emptyPots:number;unavailable:number;prngNodes?:PrngNode[]};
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
function makeWindows(f:Obj){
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
  // Old calendar sunshower windows are not counted: they can overlap the newer weather system.
  const result=merge(windows);cache.set(key,result);return result;
 }
 const totems=merge([...per('Time Warp Totem',2),...per('Super Totem',2)]);
 return {per,totems};
}
export function buildReadiness(f:Obj,now=Date.now()):FarmReadiness {
 const rows=new Map<string,FarmTimer>(),prngNodes:PrngNode[]=[];let unavailable=0,emptyPlots=0,emptyFruit=0,emptyPots=0;
 const {per,totems}=makeWindows(f);
 const put=(group:TimerGroup,name:string,at:number|null,approx=false,extra:{label?:string;icon?:string;action?:string;count?:number}={})=>{
  if(at!==null&&(!Number.isFinite(at)||at<0||at>now+5*365*day))at=null;
  if(at===null)unavailable+=extra.count??1;
  const def=labels.get(name);const label=extra.label??def?.labelRu??name;
  // Already elapsed at server generation still has a useful readiness time, but aggregate
  // those entries into one row per item/action to avoid giant JSON.
  const time=at!==null&&at<=now?0:at===null?null:Math.ceil(at/1000)*1000;
  const key=JSON.stringify([group,name,label,time,approx,extra.action]);
  const prev=rows.get(key);if(prev)prev.count+=extra.count??1;
  else rows.set(key,{group,name,label,at:time,count:extra.count??1,approx,icon:extra.icon??def?.icon??sflProductionIcon(name)??(group==='deliveries'?sflItemIcon('Delivery'):extra.action?sflItemIcon(extra.action):undefined),action:extra.action});
 };
 const ready=(state:Obj,startKey:string,windows:Window[],fallback?:number)=>{const start=number(state[startKey]),work=number(state.baseDurationMs)??fallback??null;return start===null||work===null?null:workReadyAt(start,work,windows);};
 const fert=(raw:unknown,types:Record<string,number>):Window[]=>{const p=obj(raw),from=number(p.fertilisedAt),speed=types[str(p.name)];return from!==null&&speed?[{from,to:Number.MAX_SAFE_INTEGER,speed}]:[];};
 for(const p of nodes(f.crops)){
  const c=obj(p.crop),name=str(c.name);if(!name){emptyPlots++;continue;}
  const at=ready(c,'plantedAt',[...totems,...per('Sparrow Shrine',1.35),...per('Harvest Hourglass',1.35),...per('Power hour',2),...fert(p.fertiliser,{'Rapid Root':2,'Sproutroot Surprise':2})],baseGrowMs(name));put('crops',name,at,true);prngNodes.push(prngNode('crop',name,at,c,p));
 }
 for(const p of nodes(f.fruitPatches)){
  const c=obj(p.fruit),name=str(c.name);if(!name){emptyFruit++;continue;}
  if(number(c.harvestsLeft)===0){put('fruit',name,0,false,{action:'Пересадить'});continue;}
  const start=number(c.harvestedAt)||number(c.plantedAt)||0;
  const at=start?ready({...c,start},'start',[...totems,...per('Orchard Hourglass',1.35),...per('Toucan Shrine',1.35),...fert(p.fertiliser,{'Turbofruit Mix':1.25})],baseGrowMs(name)):null;put('fruit',name,at,true);prngNodes.push(prngNode('fruit',name,at,c,p));
 }
 for(const raw of Object.values(obj(obj(f.greenhouse).pots))){
  const p=obj(raw),c=obj(p.plant),name=str(c.name);if(!name){emptyPots++;continue;}
  const at=ready(c,'plantedAt',[...totems,...per(name==='Grape'?'Orchard Hourglass':'Harvest Hourglass',1.35),...per('Tortoise Shrine',1.5),...fert(p.fertiliser,{'Greenhouse Glow':1.25})],baseGrowMs(name));put('greenhouse',name,at,true);prngNodes.push(prngNode('greenhouse',name,at,c,p));
 }
 const ores=[
  ['trees','wood','choppedAt','Wood','Древесина','wood.png',2,[...totems,...per('Timber Hourglass',1.35),...per('Badger Shrine',1.35)]],
  ['stones','stone','minedAt','Stone','Камень','stone.png',4,[...totems,...per('Ore Hourglass',2),...per('Badger Shrine',1.35)]],
  ['iron','stone','minedAt','Iron','Железо','iron_ore.png',8,[...totems,...per('Ore Hourglass',2),...per('Mole Shrine',1.35)]],
  ['gold','stone','minedAt','Gold','Золото','gold_ore.png',24,[...totems,...per('Ore Hourglass',2),...per('Mole Shrine',1.35)]],
  ['crimstones','stone','minedAt','Crimstone','Кримстоун','crimstone.png',24,per('Mole Shrine',1.35)],
  ['oilReserves','oil','drilledAt','Oil','Нефть','oil.webp',20,per('Stag Shrine',1.35)],
 ] as const;
 for(const [field,sub,start,name,label,icon,h,windows] of ores)for(const p of nodes(f[field])){const at=ready(obj(p[sub]),start,[...windows],h*hour);put('mining',name,at,true,{label,icon:'/sprites/resources/'+icon});if(name!=='Oil')prngNodes.push(prngNode('mining',name,at,obj(p[sub]),p,miningAreaBonus(f,p,name,now)));}
 for(const raw of Object.values(obj(obj(f.saltFarm).nodes))){
  const s=obj(obj(raw).salt),charge=number(s.storedCharges),next=number(s.nextChargeAt);
  put('mining','Salt',charge!==null&&charge>0?0:next,false,{label:'Соль',icon:'/sprites/resources/salt.webp',action:'Заряд для сбора'});
 }
 for(const p of nodes(f.beehives)){
  const produced=number(obj(p.honey).produced);
  // Dynamic flower allocation and weather cannot be derived just from its last
  // production timestamp. Only a full stored hive is known harvestable.
  put('production','Honey',produced!==null&&produced>=day?0:null,false,{label:'Мёд',icon:'/sprites/resources/honey.png',action:'Улей'});
 }
 for(const p of nodes(obj(f.flowers).flowerBeds)){
  const c=obj(p.flower),name=str(c.name);if(name)put('flowers',name,ready(c,'plantedAt',[...per('Blossom Hourglass',1.35),...per('Moth Shrine',1.35)]),true);
 }
 const animalLabels:Record<string,string>={Chicken:'Курицы',Cow:'Коровы',Sheep:'Овцы',Pig:'Свиньи'};
 for(const building of ['barn','henHouse','pigpen'])for(const raw of Object.values(obj(obj(f[building]).animals))){
  const a=obj(raw),name=str(a.type);if(!name)continue;
  const start=number(a.asleepAt),awake=number(a.awakeAt),work=number(a.baseDurationMs);
  const at=start!==null&&work!==null?workReadyAt(start,work,name==='Pig'?[]:per(name==='Chicken'?'Bantam Shrine':'Collie Shrine',1.35)):awake;
  if(a.state==='sick'){put('animals',name,0,false,{label:animalLabels[name],action:'Нужно лечение'});continue;}
  put('animals',name,at,work!==null&&name!=='Pig',{label:animalLabels[name],action:'Проснутся / доступны'});
 }
 for(const [building,list] of Object.entries(obj(f.buildings)))for(const raw of arr(list)){
  const p=obj(raw);if(!p.coordinates||p.removedAt)continue;
  const producing=obj(p.producing);
  if(producing.readyAt!==undefined)put('production',Object.keys(obj(producing.items)).join(', ')||building,number(producing.readyAt),false,{action:building});
  for(const job of [...arr(p.crafting),...arr(p.processing)]){const j=obj(job);put('production',str(j.name)||building,number(j.readyAt),j.baseDurationMs!==undefined,{action:building});}
  for(const job of arr(p.queue)){const j=obj(job);put('production',str(j.crop)||building,number(j.readyAt),j.baseDurationMs!==undefined,{action:j.growsUntil!==undefined&&j.readyAt===undefined?'Машина: нужен запас масла':building});}
 }
 for(const pit of nodes(f.lavaPits)){const started=number(pit.startedAt),ready=number(pit.readyAt);put('production',started===null?'Lava Pit':'Obsidian',started===null?0:ready,started!==null&&ready===null,{action:started===null?'Запустить Lava Pit':'Собрать обсидиан',icon:'/sprites/resources/obsidian.webp'});}
 for(const raw of arr(obj(f.craftingBox).queue)){const j=obj(raw);put('production',str(j.name)||str(j.item)||'Предмет',number(j.readyAt),j.baseDurationMs!==undefined,{action:'Крафт'});}
 for(const [rack,list] of Object.entries(obj(obj(f.agingShed).racks)))for(const raw of arr(list)){const j=obj(raw);put('production',str(j.recipe)||str(j.fish)||rack,number(j.readyAt),false,{action:'Ферментация / выдержка'});}
 const inv=obj(f.inventory);
 for(const raw of arr(obj(f.delivery).orders)){
  const o=obj(raw);if(o.completedAt||o.skippedAt)continue;
  const items=Object.entries(obj(o.items));
  const hasItems=items.length>0&&items.every(([name,q])=>{const have=Number(name.toLowerCase()==='coins'?f.coins:inv[name]??obj(f.wardrobe)[name]??0);return Number.isFinite(have)&&have>=Number(q);});
  if(hasItems)put('deliveries',str(o.from)||'NPC',number(o.readyAt),false,{action:'Сдать заказ'});
 }
 return {timers:[...rows.values()].sort((a,b)=>(a.at??Infinity)-(b.at??Infinity)||a.label.localeCompare(b.label)),emptyPlots,emptyFruit,emptyPots,unavailable,prngNodes:prngNodes.slice(0,5000)};
}
