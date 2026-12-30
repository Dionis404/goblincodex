/** Snapshot-only farm advice. Facts from game revision 32a0a47:
 * claimBountyBonus, sellBounty, sellAnimal, startCrafting, factions.ts,
 * choreBoard.ts and skillUsed.ts. No purchases, auto-actions or invented data. */
import {obj,arr,num,animalBountyLevel,choreDefinition,activityProgress,rewardContext} from './farm-order-mechanics';
import {ANIMAL_LEVELS} from './animalData.generated';
import type {AnimalType} from './animals';
import {miningScenario} from './mechanic-relevance';
import type {MiningName} from './farm-mining-boosts';
import {RECIPE_BY_NAME,NO_TIME_BOOSTS,timeMultiplier} from './food';
import {buildReadiness,makeWindows,workReadyAt,type FarmReadiness} from './farm-readiness';
import {farmWeather} from './farm-weather';
import {EMPTY_SETUP,growModel,type MechanicSetup} from './sfl-growing';
import {PRODUCE_BY_NAME} from './sfl-produce-data';
import {getCurrentChapter} from './chapters';
import {powerNextUseAt} from './sfl-power-skills';
import {sflItemIcon} from './item-icons';

type Obj=Record<string,unknown>;
export type SmartAdvice={key:string;label:string;action:string;detail:string;count:number;at:number;validUntil:number;topic:string;icon?:string};
const H=3600000,DAY=24*H,WEEK=7*DAY,ANCHOR=Date.UTC(2024,5,24);
const animals:Record<string,string>={Chicken:'henHouse',Cow:'barn',Sheep:'barn',Pig:'pigpen'};
const buildings:Record<string,string>={Chicken:'Hen House',Cow:'Barn',Sheep:'Barn',Pig:'Pigpen'};
const names:Record<string,string>={Chicken:'Курица',Cow:'Корова',Sheep:'Овца',Pig:'Свинья'};
const russian:Record<string,string>={Wood:'Древесина',Stone:'Камень',Iron:'Железо',Gold:'Золото',Honey:'Мёд',Egg:'Яйцо',Mark:'Марка',Doll:'Кукла',Wheat:'Пшеница',Carrot:'Морковь',Pepper:'Перец',Broccoli:'Брокколи',Cauliflower:'Цветная капуста',Pumpkin:'Тыква',Kale:'Кейл',Barley:'Ячмень',Soybean:'Соя',Corn:'Кукуруза',Sunflower:'Подсолнечник',Potato:'Картофель',Rhubarb:'Ревень',Beetroot:'Свёкла',Zucchini:'Кабачок',Eggplant:'Баклажан',Onion:'Лук',Turnip:'Репа',Artichoke:'Артишок',Radish:'Редис',Parsnip:'Пастернак',Yam:'Ямс',Cabbage:'Капуста'};
const label=(s:string)=>russian[s]??s;
const stamp=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const str=(v:unknown)=>typeof v==='string'?v.slice(0,100):'';
const known=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
const weekOf=(now:number)=>ANCHOR+Math.floor((now-ANCHOR)/WEEK)*WEEK;
const countText=(n:number)=>String(Math.round(n*100)/100).replace('.',',');
const short=(xs:string[],limit=4)=>xs.slice(0,limit).join(', ')+(xs.length>limit?' и ещё '+(xs.length-limit):'');
const stage=(end:number,now:number)=>end-now<=24*H?'last-day':end-now<=48*H?'two-days':'weekly';
const blackout=new Set(['2025-04-28','2025-06-23','2025-07-28','2025-08-04','2025-10-06','2025-11-03','2026-01-05','2026-02-02','2026-04-06','2026-05-04','2026-07-06','2026-08-03','2026-10-05','2026-11-02','2027-01-04']);
function inventoryAccess(f:Obj){
 const inv=obj(f.inventory),wardrobe=obj(f.wardrobe),i=obj(f.interior);
 const surfaces=[f.collectibles,obj(f.home).collectibles,obj(i.ground).collectibles,obj(i.level_one).collectibles,obj(f.petHouse).pets,f.buildings];
 const equipment=[obj(obj(f.bumpkin).equipped),...Object.values(obj(obj(f.farmHands).bumpkins)).map(v=>obj(obj(v).equipped))].flatMap(Object.values);
 return (name:string,wearable=false):number|null=>{
  const store=wearable?wardrobe:inv;if(!(wearable?known(f.wardrobe):known(f.inventory)))return null;
  const amount=store[name]===undefined?0:num(store[name]);if(amount===null)return null;
  const used=wearable?equipment.filter(x=>x===name).length:surfaces.reduce<number>((s,m)=>s+arr(obj(m)[name]).filter(x=>!!obj(x).coordinates&&!obj(x).removedAt).length,0);
  return Math.max(0,amount-used);
 };
}
function activeItems(f:Obj,now:number){
 const i=obj(f.interior),surfaces=[f.collectibles,obj(f.home).collectibles,obj(i.ground).collectibles,obj(i.level_one).collectibles,obj(f.petHouse).pets];
 return [...new Set(surfaces.flatMap(o=>Object.entries(obj(o)).filter(([_,xs])=>arr(xs).some(x=>{const p=obj(x);return !!p.coordinates&&!p.removedAt&&!p.used&&(num(p.readyAt)??0)<=now;})).map(([name])=>name)))];
}
function setup(f:Obj,now:number):MechanicSetup{
 const ctx=rewardContext(f,now),inv=obj(f.inventory);
 return {...EMPTY_SETUP,items:[...new Set([...activeItems(f,now),...[...ctx.equipment].filter((x):x is string=>typeof x==='string')])],skills:Object.fromEntries(Object.entries(obj(obj(f.bumpkin).skills)).flatMap(([k,v])=>num(v)!==null?[[k,num(v)!]]:[])),badges:['Coder','Green Thumb','Barn Manager','Wrangler'].filter(k=>(num(inv[k])??0)>0),buds:Object.values(obj(f.buds)).flatMap(x=>{const b=obj(x);return b.coordinates?[{type:str(b.type),stem:str(b.stem),aura:str(b.aura)}]:[]}),season:str(obj(f.season).season||obj(f.season).name||f.season).toLowerCase(),faction:ctx.faction,vip:ctx.hasVip,sculpture:0};
}
const cropNodes=(f:Obj)=>Object.values(obj(f.crops)).map(obj).filter(p=>!p.removedAt&&typeof p.x==='number'&&typeof p.y==='number');
type Window={from:number;to:number;speed:number};
function workBetween(from:number,to:number,ws:Window[]){
 if(from>=to)return 0;
 const edges=[from,...new Set(ws.flatMap(w=>[w.from,w.to]).filter(t=>t>from&&t<to))].sort((a,b)=>a-b).concat(to);
 return edges.slice(0,-1).reduce((total,at,i)=>total+(edges[i+1]-at)*ws.reduce((speed,w)=>w.from<=at&&at<w.to?speed*w.speed:speed,1),0);
}
export function buildSmartAdvice(f:Obj,now:number):SmartAdvice[]{
 if(!Number.isFinite(now)||now<ANCHOR)return [];
 const week=weekOf(now),end=week+WEEK,rows:SmartAdvice[]=[],available=inventoryAccess(f),weather=farmWeather(f),s=setup(f,now),windows=makeWindows(f);
 const put=(key:string,label:string,action:string,detail:string,validUntil=end,topic='operations',count=1,icon?:string)=>{
  if(validUntil<=now||rows.length>=12)return;
  rows.push({key:'smart:'+key,label,action,detail:detail.slice(0,220),count,at:week,validUntil,topic,icon:icon??'/sprites/icons/scroll.webp'});
 };
 let readiness:FarmReadiness|undefined;
 const getReadiness=()=>readiness??(readiness=buildReadiness(f,now,s));
 const bounty=obj(f.bounties);
 if(Array.isArray(bounty.requests)&&Array.isArray(bounty.completed)&&known(f.inventory)){
  const requests=arr(bounty.requests).map(obj),completed=arr(bounty.completed).map(obj);
  const completedIds=new Set(completed.map(x=>str(x.id)).filter(Boolean));
  // A pre-reset board with previous-week sold records cannot tell us this week's goal.
  const current=!completed.some(x=>stamp(x.soldAt)!==null&&stamp(x.soldAt)!<week);
  const open=requests.filter(r=>str(r.id)&&!completedIds.has(str(r.id)));
  const mega=requests.filter(r=>str(r.id)&&str(r.name)&&!Object.hasOwn(animals,str(r.name)));
  const remaining=mega.filter(r=>!completedIds.has(str(r.id)));
  const chapter=getCurrentChapter(new Date(now)),claimed=stamp(bounty.bonusClaimedAt);
  if(current&&mega.length&&chapter&&!blackout.has(new Date(week).toISOString().slice(0,10))&&!(claimed!==null&&claimed>=week&&claimed<end)){
   const bonus=chapter.order>=15?100:50;
   if(!remaining.length)put('poppy:claim:'+week,'Доска Поппи','Забрать бонус',`Все задания закрыты! Забери ${bonus} ${chapter.ticket}.`,end,'operations');
   else{
    const needs=new Map<string,number>();let complete=true;
    for(const r of remaining){const n=str(r.name),q=n==='Mark'?num(r.quantity):1;if(!n||q===null||q<=0){complete=false;break;}needs.set(n,(needs.get(n)??0)+q);}
    const deficits=[...needs].flatMap(([n,q])=>{const have=available(n);if(have===null){complete=false;return [];}return have<q?[{name:n,need:q-have}]:[];});
    if(complete){
     const key='poppy:'+week+':'+stage(end,now);
     if(!deficits.length)put('poppy:submit:'+week,'Доска Поппи','Сдать задания',`Все необходимые предметы есть. Сдай оставшиеся задания (${remaining.length}) и забери ${bonus} ${chapter.ticket}.`,end,'operations',remaining.length);
     else{
      const craft=obj(f.craftingBox),queue=arr(craft.queue).map(obj);
      const dollNeed=deficits.filter(d=>d.name==='Doll'||d.name.endsWith(' Doll'));
      const other=deficits.filter(d=>!dollNeed.includes(d));
      const lines:string[]=[],craftTasks:number[]=[];
      const placed=arr(obj(f.buildings)['Crafting Box']).some(x=>obj(x).coordinates);
      const qKnown=Array.isArray(craft.queue);
      // Do not assume pending crafts are completed or count them twice.
      for(const d of dollNeed.slice(0,3)){
       const queued=qKnown?queue.filter(q=>q.name===d.name&&q.type==='collectible').length:0,still=Math.max(0,Math.ceil(d.need)-queued);
       const recipe=obj(obj(craft.recipes)[d.name]);
       const parts=arr(recipe.ingredients).map(obj).filter(i=>str(i.collectible)||str(i.wearable));
       const discovered=Array.isArray(recipe.ingredients)&&recipe.ingredients.length===9&&parts.length>0;
       if(queued)lines.push(`${label(d.name)} ×${countText(Math.min(queued,d.need))} уже в крафте`);
       if(still)lines.push(placed?(discovered?`Изготовь ${label(d.name)} ×${still}`:`Нужно ${label(d.name)} ×${still}, проверь рецепт`):`Нужно ${label(d.name)} ×${still}`);
       if(still&&discovered){
        const needed=new Map<string,{name:string;wearable:boolean;count:number}>();
        for(const p of parts){const wearable=!!str(p.wearable),n=str(p.wearable)||str(p.collectible),id=(wearable?'w:':'i:')+n,v=needed.get(id);needed.set(id,{name:n,wearable,count:(v?.count??0)+still});}
        const missing=[...needed.values()].flatMap(p=>{const have=available(p.name,p.wearable);return have!==null&&have<p.count?[`${label(p.name)} ×${countText(p.count-have)}`]:[]});
        if(missing.length)lines.push('Для крафта не хватает: '+short(missing,2));
        const time=num(recipe.time);
        if(time!==null)craftTasks.push(still*time*(s.items.includes('Sol & Luna')?.5:1)*(s.items.includes('Architect Ruler')?.75:1));

       }
      }
      if(dollNeed.length>3)lines.push('Ещё кукол: '+(dollNeed.length-3));
      if(craftTasks.length){
       const pending=getReadiness().timers.filter(t=>t.facility==='Crafting Box');
       const ws=[...windows.totems,...windows.per('Fox Shrine',1.35)];
       if(pending.every(t=>t.at!==null)){
        const latest=Math.max(now,...pending.map(t=>t.at??now)),work=craftTasks.reduce((a,b)=>a+b,0);
        if(workReadyAt(latest,work,ws)>end){
         const boosts=['Time Warp Totem','Super Totem','Fox Shrine'].filter(n=>(available(n)??0)>0&&!s.items.includes(n));
         lines.unshift('Крафт может не успеть'+(boosts.length?': '+short(boosts,2)+' в запасе':' до сброса'));
        }
       }
      }
      if(other.length)lines.push('Не хватает: '+short(other.map(d=>`${label(d.name)} ×${countText(d.need)}`),3));
      put(key,'Доска Поппи','План закрытия',`Осталось ${remaining.length}/${mega.length}. `+lines.join('. ') + `. Бонус: ${bonus} тикетов.`,end,'operations',remaining.length);
     }
    }
   }
  }
  // Only cows rewarded with current-chapter tickets matter for this advice.
  // Other animals still remain excluded from the independent Poppy bonus.
  const ticket=chapter?.ticket;
  if(current&&ticket)for(const type of ['Cow']){
   const wanted=open.filter(r=>r.name===type&&(num(obj(r.items)[ticket])??0)>0&&num(r.level)!==null).map(r=>num(r.level)!).filter(l=>Number.isInteger(l)&&l>0).sort((a,b)=>b-a);
   if(!wanted.length)continue;
   const herd=Object.values(obj(obj(f[animals[type]]).animals)).map(obj).filter(a=>a.type===type&&a.state!=='sick').flatMap(a=>{
    const level=animalBountyLevel(a),xp=num(a.experience),start=stamp(a.asleepAt),work=stamp(a.baseDurationMs),awake=stamp(a.awakeAt);
    const at=start!==null&&work!==null?workReadyAt(start,work,type==='Pig'?[]:windows.per(type==='Chicken'?'Bantam Shrine':'Collie Shrine',1.35)):awake;
    const availableAt=weather.availableAt(at,now,'building',undefined,buildings[type]);
    return level===null||xp===null||availableAt.at===null||availableAt.confirmOnly?[]:[{a,level,xp,at:availableAt.at}];
   });
   if(!herd.length)continue;
   const maxReady=Math.max(-1,...herd.filter(a=>a.at<=now).map(a=>a.level));
   const canSell=wanted.find(l=>l<=maxReady);
   if(canSell!==undefined){put('animal:sell:'+week+':'+type+':'+canSell,names[type], 'Можно сдать',`Есть животное для баунти уровня ${canSell}. Проверь, какое хочешь продать (оно удаляется с фермы).`,end,'animals',1,sflItemIcon(type));continue;}
   // If a healthy animal already qualifies but is asleep, target the
   // highest matching bounty, never tell the player to raise a level-15
   // animal to level 2 or suggest a low-value sale when a better fit exists.
   const asleepFit=wanted.find(l=>herd.some(a=>a.level>=l));
   if(asleepFit!==undefined){
    const fit=herd.filter(a=>a.level>=asleepFit).sort((a,b)=>a.level-b.level||a.at-b.at)[0];
    const wait=Math.max(1,Math.ceil((fit.at-now)/60000));
    const time=wait>=60?Math.ceil(wait/60)+' ч':wait+' мин';
    put('animal:wait:'+week+':'+type+':'+asleepFit+':'+stage(end,now),names[type],'Дождаться пробуждения',`Животное ур. ${fit.level} подходит для баунти ур. ${asleepFit}. До пробуждения около ${time}; забери продукцию перед сдачей.`,end,'animals',1,sflItemIcon(type));continue;
   }
   const next=wanted.at(-1)!;
   const near=[...herd].sort((a,b)=>b.level-a.level||b.xp-a.xp||a.at-b.at)[0];
   const threshold=(ANIMAL_LEVELS[type as AnimalType] as Record<string,number>|undefined)?.[String(next)];
   if(threshold===undefined)continue;
   const xpMissing=Math.max(0,threshold-near.xp);
   const detail=xpMissing>0?`Для ближайшего баунти нужен ур. ${next}. Сейчас ур. ${near.level}; ещё ${countText(xpMissing)} XP. `+(near.at>now?'Дождись пробуждения, затем корми.':'Пора покормить и повышать уровень.'):`Для баунти нужен ур. ${next}. Сейчас ур. ${near.level}; опыт уже набран. `+(near.at>now?'Дождись пробуждения и забери продукцию.':'Забери продукцию и проверь доступность сдачи.');
   put('animal:grow:'+week+':'+type+':'+next+':'+stage(end,now),names[type],'Подготовить животное',detail,end,'animals',1,sflItemIcon(type));
  }
 }
 // The deadline warning is a quantified scenario, not a guarantee of
 // impossibility. Assume continuous collections, no seed/stock limits, and
 // even replace non-target crops immediately. Count only normal beds, not
 // Crop Machine; new boosts or different strategy can still help.
 const tasks:{key:string;name:string;activity:string;remaining:number;until:number}[]=[];
 if(known(f.farmActivity)&&known(f.choreBoard))for(const [npc,raw] of Object.entries(obj(obj(f.choreBoard).chores))){
  const c=obj(raw),rule=choreDefinition(str(c.name)),start=stamp(c.startedAt);
  if(!rule||c.completedAt||start===null||start<week||start>now)continue;
  const progress=activityProgress(f,rule.activity,c.initialProgress);
  if(progress!==null&&progress<rule.requirement)tasks.push({key:'npc:'+npc+':'+start,name:str(c.name),activity:rule.activity,remaining:Math.ceil(rule.requirement-progress),until:end});
 }
 if(known(f.farmActivity))for(const raw of arr(obj(f.kingdomChores).chores)){
  const c=obj(raw),until=stamp(obj(f.kingdomChores).resetsAt),start=stamp(c.startedAt),need=num(c.requirement);
  if(c.completedAt||c.skippedAt||until===null||until<=now||until>end||start===null||start>now||need===null)continue;
  const activity=str(c.activity),progress=activityProgress(f,activity,c.startCount);
  if(progress!==null&&progress<need)tasks.push({key:'kingdom:'+start+':'+activity,name:str(c.description)||activity,activity,remaining:Math.ceil(need-progress),until});
 }
 const plots=cropNodes(f),fruits=Object.values(obj(f.fruitPatches)).map(obj).filter(p=>!p.removedAt&&typeof p.x==='number'&&typeof p.y==='number'),pots=Object.values(obj(obj(f.greenhouse).pots));
 const readyPower=(name:Parameters<typeof powerNextUseAt>[0])=>{
  const rank=num(s.skills[name]),last=stamp(obj(obj(f.bumpkin).previousPowerUseAt)[name])??(known(obj(f.bumpkin).previousPowerUseAt)?0:null);
  return rank?powerNextUseAt(name,rank,s.items,last):null;
 };
 const hints=(power:Parameters<typeof powerNextUseAt>[0]|null,boosts:string[],until:number)=>{
  const result:string[]=[],at=power?readyPower(power):null;
  if(power&&at!==null&&at<=now)result.push(power+' готов');
  else if(power&&at!==null&&at<until)result.push(power+' восстановится до сброса');
  for(const name of boosts)if((available(name)??0)>0&&!s.items.includes(name))result.push(name+' в запасе');
  return result;
 };
 const countFrom=(start:number,until:number,base:number,ws:Window[])=>start>=until?0:Math.floor(workBetween(start,until-1,ws)/base+1e-8);
 for(const task of tasks.slice(0,60)){
  if(rows.length>=12)continue;
  const cropMatch=task.activity.match(/^(.+) Harvested$/),name=cropMatch?.[1]??'',d=PRODUCE_BY_NAME.get(name);
  let possible:number|null=null,suggestions:string[]=[],topic='operations',item='',scope='',actions='действий';
  if(d&&!d.limited){
   const base=growModel(d,s).hours*H;if(!Number.isFinite(base)||base<=0)continue;
   const family=d.family,group=family==='crop'?'crop':family==='fruit'?'fruit':'greenhouse',
    slots=family==='crop'?plots.length:family==='fruit'?fruits.length:pots.length;
   if(!slots)continue;
   const ws=family==='crop'?[...windows.totems,...windows.per('Sparrow Shrine',1.35),...windows.per('Harvest Hourglass',1.35),...windows.per('Power hour',2),...weather.sun,...weather.flood]:
    family==='fruit'?[...windows.totems,...windows.per('Orchard Hourglass',1.35),...windows.per('Toucan Shrine',1.35),...weather.flood]:
    [...windows.totems,...windows.per(name==='Grape'?'Orchard Hourglass':'Harvest Hourglass',1.35),...windows.per('Tortoise Shrine',1.5)];
   const planted=getReadiness().prngNodes?.filter(n=>n.group===group&&n.name===name)??[];
   if(planted.some(n=>n.readyAt===null))continue;
   const otherPlots=Math.max(0,slots-planted.length);
   possible=otherPlots*countFrom(now,task.until,base,ws)+planted.reduce((sum,n)=>{
    const at=Math.max(now,n.readyAt!);return at>=task.until?sum:sum+1+countFrom(at,task.until,base,ws);
   },0);
   suggestions=hints(family==='crop'?'Instant Growth':family==='greenhouse'?'Greenhouse Guru':null,family==='crop'?['Harvest Hourglass','Time Warp Totem','Super Totem','Rapid Root']:family==='fruit'?['Orchard Hourglass','Time Warp Totem','Super Totem','Turbofruit Mix']:['Harvest Hourglass','Time Warp Totem','Super Totem','Greenhouse Glow'],task.until);
   if(family==='crop'&&arr(obj(f.buildings)['Crop Machine']).some(x=>obj(x).coordinates)&&['Sunflower','Potato','Pumpkin','Rhubarb','Zucchini','Carrot','Cabbage','Yam','Broccoli'].includes(name))suggestions.push('проверь Crop Machine');
   item=name;topic=family==='crop'?'crops':family==='fruit'?'fruits':'greenhouse';scope=family==='crop'?'На грядках без пауз':family==='fruit'?'В саду без пауз':'В теплице без пауз';actions='сборов';
  }else{
   const mineral:Record<string,MiningName>={'Tree Chopped':'Wood','Stone Mined':'Stone','Iron Mined':'Iron','Gold Mined':'Gold','Crimstone Mined':'Crimstone'};
   const ore=mineral[task.activity];
   if(ore){
    const nodes=getReadiness().prngNodes?.filter(n=>n.group==='mining'&&n.name===ore)??[];
    if(!nodes.length||nodes.some(n=>n.readyAt===null))continue;
    const base=miningScenario(s,ore,['volcano','swamp','spooky','crystal','galaxy','marble'].includes(str(obj(f.island).type))).normalHours*H;
    if(!Number.isFinite(base)||base<=0)continue;
    const ws=ore==='Wood'?[...windows.totems,...windows.per('Timber Hourglass',1.35),...windows.per('Badger Shrine',1.35),...weather.flood]:
     ore==='Crimstone'?[...windows.per('Mole Shrine',1.35),...weather.flood]:
     [...windows.totems,...windows.per('Ore Hourglass',2),...windows.per(ore==='Stone'?'Badger Shrine':'Mole Shrine',1.35),...weather.flood];
    possible=nodes.reduce((sum,n)=>{const at=Math.max(now,n.readyAt!);return at>=task.until?sum:sum+(1+countFrom(at,task.until,base,ws))*(ore==='Crimstone'?1:Math.max(1,n.multiplier));},0);
    suggestions=hints(ore==='Wood'?'Tree Blitz':null,ore==='Crimstone'?['Mole Shrine']:ore==='Wood'?['Timber Hourglass','Time Warp Totem','Super Totem']:['Ore Hourglass','Time Warp Totem','Super Totem'],task.until);
    item=ore;topic='mining';scope='При обычных циклах добычи';actions='действий';
   }else{
    const recipe=RECIPE_BY_NAME.get(task.activity.match(/^(.+) Cooked$/)?.[1]??'');
    if(!recipe)continue;
    const placed=arr(obj(f.buildings)[recipe.building]).map(obj).filter(b=>b.coordinates&&!b.removedAt&&(stamp(b.readyAt)??0)<=now);
    if(!placed.length)continue;
    const rank=(k:string)=>Math.min(3,Math.max(0,Math.floor(s.skills[k]??0))) as 0|1|2|3;
    const faction:Record<string,string>={bumpkins:'Bumpkin',goblins:'Goblin',nightshades:'Nightshade',sunflorians:'Sunflorian'};
    const oilAvailable=(available('Oil')??0)>0||placed.some(p=>(num(p.oil)??0)>0);
    // Favorable assumption: all existing buildings are free right now and any
    // available oil is enough for the period. Actual queues can only reduce it.
    const multiplier=timeMultiplier(recipe,{...NO_TIME_BOOSTS,fastFeastsRank:rank('Fast Feasts'),frostedCakesRank:rank('Frosted Cakes'),swiftSizzleRank:rank('Swift Sizzle'),turboFryRank:rank('Turbo Fry'),fryFrenzyRank:rank('Fry Frenzy'),oilFilled:oilAvailable,lunasHat:s.items.includes("Luna's Hat"),chefsCleaver:s.items.includes("Master Chef's Cleaver"),factionMedallion:!!faction[s.faction]&&s.items.includes(faction[s.faction]+' Medallion'),desertGnome:s.items.includes('Desert Gnome')});
    const base=recipe.cookingSeconds*1000*multiplier;if(!Number.isFinite(base)||base<=0)continue;
    const queue=getReadiness().timers.filter(t=>t.name===recipe.name&&t.facility===recipe.building&&t.action==='Готовка');
    if(queue.some(t=>t.at===null))continue;
    const already=queue.filter(t=>t.at!==null&&t.at<task.until).reduce((sum,t)=>sum+t.count,0);
    const ws=[...windows.totems,...windows.per('Gourmet Hourglass',2),...windows.per('Legendary Shrine',2),...windows.per('Boar Shrine',1.25)];
    possible=already+placed.length*countFrom(now,task.until,base,ws);
    suggestions=hints('Instant Gratification',['Gourmet Hourglass','Time Warp Totem','Super Totem'],task.until);
    if(oilAvailable)suggestions.push('проверь запас масла');
    item=recipe.name;scope='При непрерывной готовке';actions='блюд';topic='food';
   }
  }
  if(possible===null||possible>=task.remaining)continue;
  const remaining=Math.ceil((task.until-now)/H);
  put('risk:'+task.key+':'+stage(task.until,now),'Задание: '+label(item),'Риск не успеть',`До сброса ${remaining} ч. Нужно ${task.remaining} ${actions}. ${scope} расчёт даёт ${possible}. `+(suggestions.length?short(suggestions,3)+'.':'Проверь доступные ускорители.'),task.until,topic,1,sflItemIcon(item));
 }
 return rows;
}
