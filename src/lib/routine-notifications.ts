/** Snapshot-only routine reminders. Official SFL v3.2.2:
 * claimDailyReward.ts, shipmentRestocked.ts, pets.ts, feedPet.ts, fetchPet.ts,
 * caveMerchant.ts, buyCaveMerchantOffer.ts, completeNPCChore.ts,
 * completeKingdomChore.ts, sellBounty.ts and fishing.ts (42fd202d).
 * No game calls, hidden seeds, or promises of profitability. */
import {projectPetEconomy,petLevelInfo,petFetches,eligibleFoods} from './pet-economics';
import {PET_FETCH_COSTS} from './pet-mechanics-data';
import {projectCave} from './sfl-cave';
import {availableCaveOffers} from './cave-merchant';
import {choreDefinition,activityProgress,rewardContext} from './farm-order-mechanics';
import {buildFarmOperations} from './farm-operations';
import {fishingDailyLimit} from './fishYield';
import {projectDigging} from './sfl-digging';
import {sflItemIcon} from './item-icons';
import {farmWeather} from './farm-weather';
import {buildSmartAdvice} from './smart-farm-advice';
export const ROUTINE_CATEGORIES=['daily','restock','pet_food','pet_fetch','merchant','chores','bounties','fishing','digging','weather','smart'] as const;
export type RoutineCategory=typeof ROUTINE_CATEGORIES[number];
export type RoutineAlert={category:RoutineCategory;key:string;label:string;action:string;detail?:string;count:number;at:number;validUntil:number;icon?:string;topic:string};
type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const known=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x);
const arr=(x:unknown)=>Array.isArray(x)?x:[];
const n=(x:unknown):number|null=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null;};
const str=(x:unknown)=>typeof x==='string'?x.slice(0,100):'';
const DAY=86400000,HOUR=3600000;
const day=(t:number)=>Math.floor(t/DAY)*DAY;
const fmt=(x:number)=>Number(x.toFixed(2)).toString();
const short=(xs:string[],limit=4)=>xs.slice(0,limit).join(', ')+(xs.length>limit?' и ещё '+(xs.length-limit):'');
const petActive=(f:Obj,now:number)=>{
 const i=obj(f.interior),surfaces=[f.collectibles,obj(f.home).collectibles,obj(i.ground).collectibles,obj(i.level_one).collectibles,obj(f.petHouse).pets];
 return [...new Set(surfaces.flatMap(s=>Object.entries(obj(s)).filter(([_,items])=>arr(items).some(raw=>{const p=obj(raw);return !!p.coordinates&&!p.removedAt&&!p.used&&(n(p.readyAt)??0)<=now;})).map(([name])=>name)))];
};
const validStamp=(v:unknown,now:number)=>{const a=n(v);return a!==null&&a<=now?a:null;};
export function buildRoutineAlerts(f:Obj,now:number):RoutineAlert[]{
 if(!Number.isFinite(now)||now<0)return [];
 const today=day(now),end=today+DAY,rows:RoutineAlert[]=[],weather=farmWeather(f);
 const add=(category:RoutineCategory,key:string,label:string,action:string,topic:string,extra:Partial<Pick<RoutineAlert,'detail'|'count'|'at'|'validUntil'|'icon'>>={})=>{
  const at=extra.at??today,validUntil=extra.validUntil??end;
  if(at>now||validUntil<=now||rows.length>=200||!key)return;
  rows.push({category,key:key.slice(0,180),label:label.slice(0,100),action,topic,count:extra.count??1,at,validUntil,detail:extra.detail?.slice(0,220),icon:extra.icon});
 };
 const inv=obj(f.inventory),bumpkin=obj(f.bumpkin),xp=n(bumpkin.experience),asc=n(obj(f.island).ascensionLevel)??0;
 // isDailyRewardReady: Bumpkin level >=3 (22 accumulated XP), once per UTC day.
 if(known(f.dailyRewards)&&(asc>0||xp!==null&&xp>=22)){
  const chest=obj(obj(f.dailyRewards).chest),claimed=chest.collectedAt===undefined?0:validStamp(chest.collectedAt,now);
  if(claimed!==null&&claimed<today)add('daily','chest','Ежедневный сундук','Можно забрать награду','chests',{icon:'/sprites/icons/chest.png'});
 }
 // Shipment refill is free, optional and claimable once per UTC day; do not
 // confuse it with automatic restock or the separate paid 20 Gems action.
 if(known(f.shipments)&&known(f.stock)){
  const raw=obj(f.shipments).restockedAt,claimed=raw===undefined?0:validStamp(raw,now);
  if(claimed!==null&&claimed<today)add('restock','shipment','Бесплатная поставка','Можно пополнить магазин','operations',{detail:'Семена и инструменты; не платный ресток',icon:'/sprites/icons/chest.png'});
 }
 const placed=petActive(f,now),ctx=rewardContext(f,now),equipment=[...ctx.equipment].filter((x):x is string=>typeof x==='string');
 const pawAura=equipment.includes('Paw Aura');
 const pets=projectPetEconomy(f,placed,now);
 for(const p of pets){
  if(!p.placed||p.pettedAt===null||p.fedAt===null||p.pettedAt>now||p.fedAt>now)continue;
  const awake=now-p.pettedAt<2*HOUR,last=Math.max(p.fedAt,p.cheeredAt??0);
  const neglected=p.xp>0&&(today-day(last))/DAY>(p.nft?7:3);
  const label=p.name;
  if(neglected){add('pet_food',p.id+':neglect',label,'Требует внимания','pet-calculator',{detail:'Сначала нужно взбодрить питомца',icon:sflItemIcon(p.name)});continue;}
  if(!awake)continue;
  const level=petLevelInfo(p.xp).level;
  // Only current, still-unfed requests with sufficient food. Paw Aura is free.
  if(!p.breedAlreadyFed&&known(f.inventory)){
   const available=eligibleFoods(p.food,level,p.nft).filter(food=>!p.fed.includes(food)&&(pawAura||(p.available[food]??0)>=1));
   for(const food of new Set(available))add('pet_food',p.id+':'+food,label,'Можно покормить','pet-calculator',{detail:food,icon:sflItemIcon(food)});
  }
  // Resource alternatives spend the SAME energy pool. No simultaneous promise,
  // no notification if sleeping/neglected/insufficient level or energy.
  const fetches=petFetches(p.breed).filter(r=>r.level<=level&&p.energy>=PET_FETCH_COSTS[r.name]);
  if(fetches.length)add('pet_fetch',p.id+':'+Math.max(p.fedAt,p.cheeredAt??0),label,'Есть энергия для добычи','pet-calculator',{detail:fmt(p.energy)+' энергии · '+short(fetches.map(r=>r.name)),icon:sflItemIcon('Acorn')});
 }
 const cave=projectCave(f);
 if(weather.availableAt(0,now,'building',undefined,'Cave').at===0&&cave?.buildingPlaced&&cave.buildingReadyAt!==null&&cave.buildingReadyAt<=now&&cave.visit&&cave.visit.opensAt<=now&&now<cave.visit.closesAt){
  const deals=availableCaveOffers(cave,now).filter(o=>o.offer.left!==null&&o.offer.left>0);
  if(deals.length)add('merchant',String(cave.visit.index)+':'+cave.visit.opensAt,'Торговец пещеры','Торговец открыт','cave',{count:deals.length,at:cave.visit.opensAt,validUntil:cave.visit.closesAt,detail:'Доступно предложений: '+deals.length+'; хватает ресурсов: '+deals.filter(o=>o.readiness==='ready').length,icon:'/sprites/buildings/cave_entrance.webp'});
 }
 // NPC chore progress is only trusted for the pinned, known activity rules.
 if(known(f.farmActivity)&&known(f.choreBoard)){
  for(const [npc,raw] of Object.entries(obj(obj(f.choreBoard).chores))){
   const c=obj(raw),name=str(c.name),rule=choreDefinition(name),started=validStamp(c.startedAt,now);
   if(!rule||c.completedAt||started===null)continue;
   const progress=activityProgress(f,rule.activity,c.initialProgress);
   if(progress!==null&&progress>=rule.requirement)add('chores','npc:'+npc+':'+started+':'+name,npc,'Поручение выполнено','operations',{detail:name,icon:'/sprites/icons/scroll.webp'});
  }
 }
 if(known(f.farmActivity)&&str(obj(f.faction).name)){
  const kingdom=obj(f.kingdomChores),resets=n(kingdom.resetsAt);
  if(resets===null||resets>now)for(const raw of arr(kingdom.chores)){
   const c=obj(raw),activity=str(c.activity),started=validStamp(c.startedAt,now),need=n(c.requirement);
   if(!activity||started===null||c.completedAt||c.skippedAt||need===null||need<=0)continue;
   const progress=activityProgress(f,activity,c.startCount);
   if(progress!==null&&progress>=need)add('chores','faction:'+started+':'+activity+':'+String(c.startCount), 'Фракция','Задание выполнено','operations',{detail:str(c.description)||activity,icon:'/sprites/icons/scroll.webp'});
  }
 }
 // Non-animal bounties with a confirmed available item. They are alternatives,
 // not all guaranteed profitable or simultaneously fulfillable.
 if(known(f.bounties)&&known(f.inventory)){
  const ops=buildFarmOperations(f,{timers:[],emptyPlots:0,emptyFruit:0,emptyPots:0,unavailable:0},now);
  const available=(ops.bounties??[]).filter(o=>o.status==='open'&&o.items.length>0&&o.items.every(x=>x.available!==null&&x.available>=x.required));
  if(available.length)add('bounties','available','Баунти','Есть ресурсы для сдачи','operations',{count:available.length,detail:short(available.map(x=>x.name))+' · оцени расходы отдельно',icon:'/sprites/icons/scroll.webp'});
 }
 // A reminder about the remaining daily limit, not a claim that rods or bait
 // exist or a guarantee of how many casts the Harpoon will permit.
 if(known(f.fishing)&&known(obj(f.fishing).dailyAttempts)){
  const attemptsRaw=obj(obj(f.fishing).dailyAttempts)[new Date(now).toISOString().slice(0,10)];
  const used=attemptsRaw===undefined?0:n(attemptsRaw);
  if(used!==null){
   const skills=Object.fromEntries(Object.entries(obj(bumpkin.skills)).flatMap(([k,v])=>{const r=n(v);return r!==null?[[k,r]]:[];}));
   const limit=fishingDailyLimit({items:[...placed,...equipment],skills,vip:ctx.hasVip},now).attempts;
   const remaining=Math.max(0,limit-used);
   if(remaining>0)add('fishing','daily-limit','Рыбалка','Остались попытки','bait',{count:remaining,detail:'Дневной лимит: '+remaining+' из '+limit+'; наличие наживки и удочки проверь в игре',icon:'/sprites/tools/fishing_rod.png'});
  }
 }
 const island=str(obj(f.island).type),dig=projectDigging(f,placed,equipment);
 if(dig&&!dig.invalid&&dig.remaining>0&&['desert','volcano','swamp','spooky','crystal','galaxy','marble'].includes(island)&&
  (dig.holes.length===0||dig.lastDigAt!==null&&day(dig.lastDigAt)===today))add('digging','daily-limit','Раскопки','Остались попытки','digging',{count:dig.remaining,detail:'Доступно действий сегодня: '+dig.remaining,icon:'/sprites/tools/sand_shovel.png'});
 for(const e of buildSmartAdvice(f,now))add('smart',e.key,e.label,e.action,e.topic,{count:e.count,at:e.at,validUntil:e.validUntil,detail:e.detail,icon:e.icon});
 for(const e of weather.alerts(now))add('weather',e.key,e.label,e.action,'weather',{detail:e.detail,at:e.at,validUntil:e.validUntil,icon:'/sprites/icons/codex.webp'});
 return rows;
}
