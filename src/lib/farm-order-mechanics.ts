/** Public projection formulas pinned to SFL v3.2.2 (42fd202d):
 * deliver.ts, completeNPCChore.ts, sellBounty.ts, sellAnimal.ts,
 * choreBoard.ts, completeKingdomChore.ts, factionRanks.ts and weatherOverlays.ts.
 */
import {getCurrentChapter} from './chapters';
import {RECIPE_BY_NAME} from './food';
import {PRODUCE_BY_NAME} from './sfl-produce-data';
import {SKILLS} from './skills';
import {ANIMAL_LEVELS} from './animalData.generated';
import choreData from './npc-chore-data.generated.json';
type Obj=Record<string,unknown>;
export const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
export const arr=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
export const num=(x:unknown):number|null=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null;};
const str=(x:unknown)=>typeof x==='string'?x.slice(0,100):'';
const map=new Map(SKILLS.map(s=>[s.name,s]));
const day=86400000;
export type FarmReward={coins:number|null;flower:number|null;items:{name:string;count:number}[]};
export type RewardBoost={name:string;value:string};
export type OrderProjection={reward:FarmReward;boosts:RewardBoost[];note?:string;blocked?:boolean};
const ticketNpcs:Record<string,number>={"pumpkin' pete":1,bert:2,miranda:2,finley:2,raven:4,finn:5,timmy:5,cornwell:3,tywin:10,jester:4,pharaoh:6};
const chapterBoosts:Record<string,string[]>={'Bull Run':['Cowboy Hat','Cowboy Shirt','Cowboy Trouser'],'Winds of Change':['Acorn Hat','Igloo','Hammock'],'Great Bloom':['Flower Mask','Love Charm Shirt','Heart Air Balloon'],'Better Together':['Garbage Bin Hat','Raccoon Onesie','Recycle Shirt'],'Paw Prints':['Pet Specialist Hat','Pet Specialist Pants','Pet Specialist Shirt'],'Crabs and Traps':['Fish Hook Hat','Fish Hook Vest','Fish Hook Waders'],'Salt Awakening':['Spa Hat','Spa Robe','Spa Slippers'],'Ascension Age':['Swamp Lily Hat','Swamp Armor','Swamp Pants'],'Cave Dwellers':['Duende Shoes','Duende Pants','Duende Shirt']};
const factionLabels:Record<string,string>={bumpkins:'Bumpkin',goblins:'Goblin',sunflorians:'Sunflorian',nightshades:'Nightshade'};
const rankThresholds:Record<string,number[]>={bumpkins:[0,25,300,2500,5200,9700,23300],nightshades:[0,20,290,2700,5500,8700,16850],goblins:[0,20,500,4200,8000,13300,23500],sunflorians:[0,15,250,3000,6000,11000,24000]};
const rankBoost=[0,.05,1.5,3,3.5,3.8,4];
const legacyHoliday=new Set(['2024-11-01','2024-11-02','2024-11-03','2024-11-04','2024-11-05','2025-02-01','2025-02-02','2025-02-03','2025-02-04','2025-02-05','2025-02-06','2025-02-07','2025-02-08','2025-02-09','2025-05-01','2025-05-02','2025-05-03','2025-05-04','2025-08-04','2025-08-05','2025-08-06','2025-08-07','2025-08-08','2025-08-09','2025-08-10','2025-11-03','2025-11-04','2025-11-05','2025-11-06','2025-11-07','2025-11-08','2025-11-09','2026-02-02','2026-02-03','2026-02-04','2026-02-05','2026-02-06','2026-02-07','2026-02-08']);
export function ticketHoliday(now:number){const c=getCurrentChapter(new Date(now));if(!c||c.order<14)return legacyHoliday.has(new Date(now).toISOString().slice(0,10));const start=new Date(c.startDate),first=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth(),1));const end=Date.UTC(start.getUTCFullYear(),start.getUTCMonth(),8+(1-first.getUTCDay()+7)%7);return now<end;}
export function rewardContext(f:Obj,now:number){
 const chapter=getCurrentChapter(new Date(now)),inv=obj(f.inventory),vip=obj(f.vip),sk=obj(obj(f.bumpkin).skills),faction=str(obj(f.faction).name);
 const fullVip=(num(vip.expiresAt)??0)>now||(num(inv['Lifetime Farmer Banner'])??0)>0;
 const hasVip=fullVip||((num(vip.trialStartedAt)??0)>0&&(num(vip.trialStartedAt)??0)>now-7*day);
 const equipment=new Set([obj(obj(f.bumpkin).equipped),...Object.values(obj(obj(f.farmHands).bumpkins)).map(v=>obj(obj(v).equipped))].flatMap(Object.values).filter(v=>typeof v==='string'));
 const interior=obj(f.interior),surfaces=[f.collectibles,obj(f.home).collectibles,obj(interior.ground).collectibles,obj(interior.level_one).collectibles];
 const active=(name:string)=>equipment.has(name)||surfaces.some(s=>arr(obj(s)[name]).some(raw=>{const p=obj(raw);return !!p.coordinates&&!p.removedAt&&(num(p.readyAt)??0)<=now;}));
 const rank=(name:string)=>Math.min(3,Math.floor(num(sk[name])??0));
 const skill=(name:string)=>{const e=map.get(name)?.upgrade?.effect as {ranks?:number[]}|undefined;return e?.ranks?.[rank(name)-1]??0;};
 const chapterItems=(chapter?chapterBoosts[chapter.name]??(chapter.order<8?['Cow Scratcher','Cow Scratcher','Cow Scratcher']:[]):[]).filter(active);
 const doubleDelivery=()=>{
  const island=str(obj(f.island).type),weather=obj(f.weather);
  if(!island||island==='basic')return false;
  // Since 7 Dec 2026 weather is live for everyone; no inferred weather flags.
  if(now>=Date.parse('2026-12-07T00:00:00Z'))return [...arr(weather.forecast),...arr(weather.overlays)].map(obj).some(e=>e.name==='doubleDelivery'&&num(e.startAt)!==null&&num(e.endAt)!==null&&num(e.startAt)!<=now&&now<num(e.endAt)!);
  return false; // legacy calendar/early-access priority cannot be recovered reliably
 };
 const freshDouble=(npc:string)=>!!f.npcs&&doubleDelivery()&&((num(obj(obj(f.npcs)[npc]).deliveryCompletedAt)??0)<Math.floor(now/day)*day);
 return {chapter,chapterItems,hasVip,fullVip,faction,equipment,active,rank,skill,freshDouble};
}
type Context=ReturnType<typeof rewardContext>;
export function parseReward(raw:unknown):FarmReward{const r=obj(raw);return {coins:num(r.coins),flower:num(r.sfl??r.flower),items:Object.entries(obj(r.items)).flatMap(([name,value])=>{const count=num(value);return count!==null&&count>0?[{name,count}]:[];})};}
const addItem=(r:FarmReward,name:string,count:number)=>{const found=r.items.find(i=>i.name===name);if(found)found.count+=count;else r.items.push({name,count});};
export function projectOrder(o:Obj,c:Context,now:number):OrderProjection{
 const reward=parseReward(o.reward),boosts:RewardBoost[]=[],npc=str(o.from),items=Object.keys(obj(o.items)),ticket=ticketNpcs[npc]??0,holiday=ticketHoliday(now);
 const pct=(name:string,value:number)=>{if(value>0)boosts.push({name,value:'+'+Math.round(value*100)+'%'});return value;};
 let mul=1;
 if((reward.coins??0)>0){const bonus:Record<string,string>={betty:"Betty's Friend",victoria:"Victoria's Secretary",blacksmith:'Forge-Ward Profits',corale:'Fishy Fortune'};
  if(bonus[npc])mul+=pct(bonus[npc],c.skill(bonus[npc]));
  if(npc==='tango'&&items.some(n=>PRODUCE_BY_NAME.get(n)?.family==='fruit'))mul+=pct('Fruity Profit',c.skill('Fruity Profit'));
 }
 if((reward.coins??0)>0||(reward.flower??0)>0){
  if(items.some(n=>RECIPE_BY_NAME.has(n)))mul+=pct('Nom Nom',c.skill('Nom Nom'));
  if(items.some(n=>RECIPE_BY_NAME.get(n)?.isCake)&&c.equipment.has('Chef Apron'))mul+=pct('Chef Apron',.2);
  const crown=factionLabels[c.faction]+' Crown';if(factionLabels[c.faction]&&c.equipment.has(crown))mul+=pct(crown,.25);
 }
 let tickets=ticket;
 if(ticket&&c.chapter&&!holiday){if(c.hasVip){tickets+=2;boosts.push({name:'VIP Access',value:'+2 тикета'});}for(const name of c.chapterItems){tickets++;boosts.push({name,value:'+1 тикет'});}}
 if(c.freshDouble(npc)&&(ticket||(reward.coins??0)>0||(reward.flower??0)>0)){mul*=2;tickets*=2;boosts.push({name:'Double Delivery',value:'×2 (первая сдача NPC за UTC-день)'});}
 if(reward.coins!==null)reward.coins*=mul;
 if(reward.flower!==null)reward.flower*=mul;
 if(ticket&&c.chapter&&!holiday)addItem(reward,c.chapter.ticket,tickets);
 return {reward,boosts,blocked:ticket>0&&holiday,note:ticket>0&&holiday?'На каникулах тикетные задания закрыты':ticket&&!c.chapter?'Неизвестная глава; тикетная награда не оценена':(num(o.readyAt)??0)>now?'Награда по текущим условиям; к сроку сдачи бонусы могут измениться':undefined};
}
export function projectTicketReward(base:FarmReward,c:Context,vip:boolean):OrderProjection{
 const reward={...base,items:base.items.map(i=>({...i}))},boosts:RewardBoost[]=[];
 const ticket=reward.items.find(i=>i.name===c.chapter?.ticket);
 if(ticket){if(vip&&c.hasVip){ticket.count+=2;boosts.push({name:'VIP Access',value:'+2 тикета'});}for(const name of c.chapterItems){ticket.count++;boosts.push({name,value:'+1 тикет'});}}
 return {reward,boosts};
}
export function projectBounty(raw:Obj,c:Context):OrderProjection{
 const p=projectTicketReward(parseReward(raw),c,false),name=str(raw.name);
 if(name in ANIMAL_LEVELS&&(p.reward.coins??0)>0){const b=c.skill('Bountiful Bounties');if(b>0){p.reward.coins=p.reward.coins!*(1+b);p.boosts.push({name:'Bountiful Bounties',value:'+'+Math.round(b*100)+'%'});}}
 return p;
}
export function choreDefinition(name:string):{activity:string;requirement:number}|null{const value=(choreData as unknown as Record<string,[string,number]>)[name];return Array.isArray(value)?{activity:value[0],requirement:value[1]}:null;}
export function activityProgress(f:Obj,activity:string,initial:unknown){const start=num(initial);if(!f.farmActivity||start===null)return null;return Math.max(0,(num(obj(f.farmActivity)[activity])??0)-start);}
export function projectedKingdomMarks(f:Obj,base:number,c:Context):OrderProjection{
 const boost:RewardBoost[]=[],label=factionLabels[c.faction],coin:FarmReward={coins:null,flower:null,items:[]};if(!label)return {reward:coin,boosts:boost,note:'Фракция не подтверждена'};
 let multiplier=1;
 const crown=label+' Crown';
 const parts:[[string,number],[string,number],[string,number],[string,number],[string,number],[string,number]]=[[label+' Pants',.05],[label+' Sabatons',.05],[label+(c.faction==='goblins'?' Axe':' Sword'),.1],[label+' Helmet',.1],[crown,.1],[label+' Armor',.2]];
 for(const [name,v] of parts)if(c.equipment.has(name)&&!(name.endsWith('Helmet')&&c.equipment.has(crown))){multiplier+=v;boost.push({name,value:'+'+Math.round(v*100)+'%'});}
 if(f.inventory){const emblems=num(obj(f.inventory)[label+' Emblem'])??0,threshold=rankThresholds[c.faction]??[],rank=Math.max(0,...threshold.map((x,i)=>emblems>=x?i:0)),b=rankBoost[rank];if(b>0){multiplier+=b;boost.push({name:'Ранг фракции',value:'+'+Math.round(b*100)+'%'});}}
 coin.items.push({name:'Mark',count:base*multiplier});
 return {reward:coin,boosts:boost,note:f.inventory?undefined:'Ранг фракции не подтверждён'};
}
export function animalBountyLevel(a:Obj):number|null{
 const type=str(a.type) as keyof typeof ANIMAL_LEVELS,levels=ANIMAL_LEVELS[type] as Record<string,number>|undefined,xp=num(a.experience);if(!levels||xp===null)return null;
 const max=Math.max(...Object.keys(levels).map(Number)),maxXp=levels[max],cycle=maxXp-levels[max-1],mark=(v:number)=>v>=maxXp&&cycle>0?max+Math.floor((v-maxXp)/cycle):Math.max(0,...Object.entries(levels).filter(([_,q])=>v>=q).map(([k])=>Number(k)));
 const earned=mark(xp),claim=num(a.claimedExperience),paid=claim===null?Math.max(0,earned-(a.state==='ready'?1:0)):mark(claim);
 const next=paid<earned?Math.min(max,paid+1):Math.min(max,earned);
 return paid<earned&&next<max?Math.max(0,next-1):next;
}
