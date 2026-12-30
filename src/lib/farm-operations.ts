import {sflItemIcon} from './item-icons';
import {rewardContext,deliveryBonusSnapshot,parseReward,projectOrder,projectTicketReward,projectBounty,choreDefinition,activityProgress,projectedKingdomMarks,animalBountyLevel,type FarmReward,type RewardBoost} from './farm-order-mechanics';
import {poppyBoard,type PoppyBoard,type PoppyValued} from './poppy-board';
import type {ChoreBoard} from './chore-economics';
import {poppyWeek} from './poppy-board';
import type {DeliveryBonuses} from './delivery-bonuses';
export type {FarmReward,RewardBoost} from './farm-order-mechanics';
/** Public, sanitized operational snapshot: never expose raw challenge codes,
 * account metadata, order IDs, locations, or the game's full saved state. */
import { SELLABLES } from './coinRate';
import type { FarmReadiness } from './farm-readiness';
type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const arr=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const n=(x:unknown):number|null=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null;};
const str=(x:unknown)=>typeof x==='string'?x.slice(0,100):'';
export type FarmRequirement={name:string;required:number;available:number|null};
export type FarmTaskValuation={cost:number|null;knownCost:number;missingPrices:string[];rewardFlower:number|null;profit:number|null;nonCash:boolean;replacementCost:number|null};
export type FarmOperationValuer={price:(name:string)=>number|null;coinRate:number|null};
export type FarmOrder={npc:string;status:'completed'|'skipped'|'open';readyAt:number|null;items:FarmRequirement[];reward:FarmReward;projectedReward?:FarmReward;boosts?:RewardBoost[];note?:string;blocked?:boolean;value?:FarmTaskValuation};
export type FarmChore={kind:'npc'|'faction';npc:string;name:string;status:'open'|'completed'|'skipped'|'pending';progress:number|null;requirement:number|null;resetsAt:number|null;startedAt?:number|null;baseReward?:FarmReward;reward:FarmReward;boosts:RewardBoost[];icon?:string;note?:string};
export type FarmBounty={name:string;status:'open'|'completed';items:FarmRequirement[];reward:FarmReward;boosts:RewardBoost[];level?:number;eligibleHealthy?:number|null;eligibleSick?:number|null;sickReward?:FarmReward;note?:string;value?:FarmTaskValuation};
export type FarmOperations={stock:{name:string;count:number;category:'seeds'|'tools'|'other'}[];resources:{name:string;label:string;icon?:string;count:number|null}[];orders:FarmOrder[];daily:{chestCollectedAt:number|null;streak:number|null;fishingAttempts:number|null;fishingDate:string};chores?:FarmChore[];bounties?:FarmBounty[];chapterTicket?:string;deliveryBonuses?:DeliveryBonuses;poppy?:PoppyBoard|PoppyValued|null;choreEconomics?:ChoreBoard|null;};
export function valueOperation(items:FarmRequirement[],reward:FarmReward,valuation:FarmOperationValuer):FarmTaskValuation {
 const price=(name:string)=>name.toLowerCase()==='sfl'||name.toLowerCase()==='flower'?1:name.toLowerCase()==='coins'?valuation.coinRate&&valuation.coinRate>0?1/valuation.coinRate:null:valuation.price(name);
 let knownCost=0,replacementCost:number|null=0;const missingPrices:string[]=[];
 for(const i of items){const p=price(i.name);if(p===null||!Number.isFinite(p)||p<0){missingPrices.push(i.name);if(i.available===null||i.available<i.required)replacementCost=null;}else {knownCost+=i.required*p;if(i.available===null)replacementCost=null;else if(replacementCost!==null)replacementCost+=Math.max(0,i.required-i.available)*p;}}
 const coins=reward.coins??0,coinValue=coins===0?0:valuation.coinRate&&valuation.coinRate>0?coins/valuation.coinRate:null;
 const rewardFlower=coins===0&&(reward.flower===null||reward.flower===0)?null:coinValue===null?null:coinValue+(reward.flower??0);
 const cost=missingPrices.length?null:knownCost,nonCash=reward.items.some(i=>i.count>0);
 return {cost,knownCost,missingPrices,rewardFlower,profit:cost===null||rewardFlower===null?null:rewardFlower-cost,nonCash,replacementCost};
}
const resourceNames:Record<string,string>={Wood:'Древесина',Stone:'Камень',Iron:'Железо',Gold:'Золото',Crimstone:'Кримстоун',Oil:'Нефть',Salt:'Соль',Honey:'Мёд'};
const animalStock=['Egg','Milk','Wool','Feather','Leather','Pig Bristles'];
const known=new Map(SELLABLES.map(x=>[x.name,x]));
export function buildFarmOperations(f:Obj,readiness:FarmReadiness,now:number,valuation?:FarmOperationValuer):FarmOperations {
 const inv=obj(f.inventory),wardrobe=obj(f.wardrobe),ctx=rewardContext(f,now);
 const interior=obj(f.interior),surfaces=[f.collectibles,obj(f.home).collectibles,obj(interior.ground).collectibles,obj(interior.level_one).collectibles,obj(f.petHouse).pets,f.buildings];
 const equipment=[obj(obj(f.bumpkin).equipped),...Object.values(obj(obj(f.farmHands).bumpkins)).map(v=>obj(obj(v).equipped))].flatMap(Object.values);
 const available=(name:string)=>{
  if(name.toLowerCase()==='coins')return n(f.coins);if(name.toLowerCase()==='sfl')return n(f.balance);
  const stored=n(inv[name]),worn=n(wardrobe[name]);
  if(stored!==null)return Math.max(0,stored-surfaces.reduce<number>((sum,s)=>sum+arr(obj(s)[name]).filter(raw=>!!obj(raw).coordinates).length,0));
  if(worn!==null)return Math.max(0,worn-equipment.filter(w=>w===name).length);
  return f.inventory?0:null;
 };
 const stock=Object.entries(obj(f.stock)).flatMap(([name,value])=>{
  const count=n(value);if(count===null)return [];
  const category:'seeds'|'tools'|'other'=/(?:Seed|Plant)$/.test(name)?'seeds':/(?:Axe|Pickaxe|Shovel|Drill|Rake|Pot|Rod)$/i.test(name)?'tools':'other';
  return [{name,count,category}];
 }).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
 const names=new Set([...Object.keys(resourceNames),...animalStock,...readiness.timers.filter(t=>['crops','fruit','greenhouse','mining'].includes(t.group)).map(t=>t.name)]);
 const resources=[...names].map(name=>({name,label:known.get(name)?.labelRu??resourceNames[name]??name,icon:known.get(name)?.icon??sflItemIcon(name),count:available(name)})).sort((a,b)=>a.label.localeCompare(b.label));
 const orders=arr(obj(f.delivery).orders).flatMap(raw=>{
  const o=obj(raw),npc=str(o.from);if(!npc)return [];
  const items=Object.entries(obj(o.items)).flatMap(([name,v])=>{const required=n(v);return required!==null&&required>0?[{name,required,available:available(name)}]:[]});
  const status:FarmOrder['status']=o.skippedAt?'skipped':o.completedAt?'completed':'open';
  const base=parseReward(o.reward),projection=status==='open'&&items.length?projectOrder(o,ctx,now):null;
  const note=projection?.note??(status==='open'&&['grimtooth','grubnuk','gordo','guria','gambit'].includes(npc)&&!ctx.fullVip?'NPC требует Cropkeeper; право сдачи проверьте в игре':undefined);
  return [{npc,status,readyAt:n(o.readyAt),items,reward:base,projectedReward:projection?.reward,boosts:projection?.boosts,note,blocked:projection?.blocked,value:valuation&&items.length&&projection?valueOperation(items,projection.reward,valuation):undefined}];
 }).slice(0,100);
 const chores:FarmChore[]=[];
 if(f.choreBoard)for(const [npc,raw] of Object.entries(obj(obj(f.choreBoard).chores))){
  const c=obj(raw),name=str(c.name);if(!name)continue;const def=choreDefinition(name),status=c.completedAt?'completed':'open',base=parseReward(c.reward),p=status==='open'?projectTicketReward(base,ctx,true):{reward:base,boosts:[]};
  const progress=def?activityProgress(f,def.activity,c.initialProgress):null;
  chores.push({kind:'npc',npc,name,status,progress,requirement:def?.requirement??null,resetsAt:n(c.startedAt)!==null?poppyWeek(n(c.startedAt)!)+7*86400000:null,startedAt:n(c.startedAt),baseReward:base,reward:p.reward,boosts:p.boosts,note:def?undefined:'Нет проверенного правила расчёта прогресса'});
 }
 const kingdom=obj(f.kingdomChores);
 if(f.kingdomChores)for(const raw of arr(kingdom.chores)){
  const c=obj(raw),activity=str(c.activity),name=str(c.description)||activity;if(!name)continue;
  const status=c.completedAt?'completed':c.skippedAt?'skipped':n(c.startedAt)===null?'pending':'open',marks=n(c.marks),p=status==='open'&&marks!==null?projectedKingdomMarks(f,marks,ctx):{reward:{coins:null,flower:null,items:marks===null?[]:[{name:'Mark',count:marks}]},boosts:[],note:undefined};
  chores.push({kind:'faction',npc:'Фракция',name,status,progress:status==='pending'?null:activityProgress(f,activity,c.startCount),requirement:n(c.requirement),resetsAt:n(kingdom.resetsAt),reward:p.reward,boosts:p.boosts,icon:sflItemIcon(str(c.image)),note:p.note});
 }
 const bounties:FarmBounty[]=[];
 const bounty=obj(f.bounties),completed=new Set(arr(bounty.completed).map(x=>obj(x).id)),buildings:Record<string,string>={Chicken:'henHouse',Cow:'barn',Sheep:'barn',Pig:'pigpen'};
 for(const raw of arr(bounty.requests)){
  const b=obj(raw),name=str(b.name);if(!name)continue;
  const status=completed.has(b.id)?'completed':'open',base=parseReward(b),p=status==='open'?projectBounty(b,ctx):{reward:base,boosts:[]},level=n(b.level);
  if(name in buildings){
   // Conservative confirmation: the no-shrine duration is an upper bound;
   // readyAt cache may be stale if a shrine is added or removed.
   const herd=obj(f[buildings[name]]).animals;
   let healthy=0,sick=0,unknown=false;
   for(const aRaw of Object.values(obj(herd))){const a=obj(aRaw);if(a.type!==name)continue;
    const value=animalBountyLevel(a),start=n(a.asleepAt),work=n(a.baseDurationMs),awake=n(a.awakeAt);
    if(value===null||level===null||awake===null&&!(start!==null&&work!==null)){unknown=true;continue;}
    const readinessAt=start!==null&&work!==null?start+work:awake!;
    if(value>=level&&readinessAt<=now){if(a.state==='sick')sick++;else healthy++;}
   }
   bounties.push({name,status,items:[],reward:p.reward,boosts:p.boosts,level:level??undefined,eligibleHealthy:herd&&level!==null&&!unknown?healthy:null,eligibleSick:herd&&level!==null&&!unknown?sick:null,sickReward:{coins:p.reward.coins===null?null:Math.floor(p.reward.coins*.75),flower:null,items:p.reward.items.map(i=>({...i,count:Math.floor(i.count*.75)}))},note:'Продажа животного целиком; сон со святынями и блокировки зданий могут изменить доступность. Больное: 75% награды с округлением вниз, здоровое: полная. Стоимость выращивания и Pig Bristles не оценены.'});
  }else{
   const required=name==='Mark'?n(b.quantity):1,items:FarmRequirement[]=required!==null&&required>0?[{name,required,available:available(name)}]:[];
   bounties.push({name,status,items,reward:p.reward,boosts:p.boosts,value:valuation&&status==='open'&&items.length?valueOperation(items,p.reward,valuation):undefined,note:required===null?'Нет количества для сдачи':undefined});
  }
 }
 const day=new Date(now).toISOString().slice(0,10),daily=obj(f.dailyRewards),chest=obj(daily.chest);
 return {stock,resources,orders,chores:f.choreBoard||f.kingdomChores?chores.slice(0,100):undefined,bounties:f.bounties?bounties.slice(0,100):undefined,chapterTicket:ctx.chapter?.ticket,poppy:poppyBoard(f.bounties,now,available,ctx.chapterItems.length),deliveryBonuses:deliveryBonusSnapshot(f,ctx,now),daily:{chestCollectedAt:n(chest.collectedAt),streak:n(daily.streaks),fishingAttempts:n(obj(obj(f.fishing).dailyAttempts)[day]),fishingDate:day}};
}
