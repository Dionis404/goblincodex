/** Mega Board: official game v3.2.3-nye claimBountyBonus.ts and sellBounty.ts.
 * Animals never count toward the mega bonus. VIP/Double Delivery do not apply. */
import {getCurrentChapter} from './chapters';
import {deliveryUnits,saleTotal,type DeliveryMarket,type ProductionRecipe,type SaleAmounts} from './delivery-production';
import {coinRateRows,coinRateSummary,NO_COIN_SELL_BOOSTS} from './coinRate';
import {FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS} from './farm-market-ids.generated';
import {deliveryWearableName} from './market-item-identity';
import type {MarketQuote} from './farm-valuation';
import {FISH_RECORDS,CRUSTACEAN_LOOKUP} from './fishData.generated';
import {FLOWER_RECIPES} from './flowerData.generated';
import {POTION_TICKET_COST,POTION_REFERENCE,potionCropCost,type PotionAverage} from './poppy-potion';
const WEEK=7*86400000,ANCHOR=Date.UTC(2024,5,24);
export const poppyWeek=(at:number)=>ANCHOR+Math.floor((at-ANCHOR)/WEEK)*WEEK;
const NO_BONUS=new Set(['2025-04-28','2025-06-23','2025-07-28','2025-08-04','2025-10-06','2025-11-03','2026-01-05','2026-02-02','2026-04-06','2026-05-04','2026-07-06','2026-08-03','2026-10-05','2026-11-02','2027-01-04']);
// Official v3.2.3-nye types/beans.ts EXOTIC_CROPS and treasureSold.ts.
// These are NPC coin-sale values, not market listings or production costs.
export const POPPY_EXOTIC_COINS:Readonly<Record<string,number>>={
 'Black Magic':32000,'Golden Helios':16000,Chiogga:8000,'Purple Cauliflower':3200,
 'Adirondack Potato':2400,'Warty Goblin Pumpkin':1600,'White Carrot':800,
 'Giant Orange':800,'Giant Apple':2000,'Giant Banana':5000,
};
const ANIMALS=new Set(['Chicken','Cow','Sheep','Pig']);
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const num=(x:unknown):number|null=>typeof x==='number'||typeof x==='string'&&x.trim()?Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null:null;
export type PoppyRequest={name:string;quantity:number|null;ticket:number;coins:number;flower:number|null;other:{name:string;count:number}[];done:boolean;available:number|null};
export type PoppyBoard={at:number;week:number;ticketName:string;bonus:number;claimed:boolean|null;requests:PoppyRequest[]};
export type PoppyValue=PoppyRequest&{buy:number|null;sale:SaleAmounts|null;note:string|null;category:string;npcCoins?:number;estimate?:boolean;potionTickets?:number;potionCoins?:number};
export type PoppyValued=Omit<PoppyBoard,'requests'>&{requests:PoppyValue[];coinRate:number|null;pricedAt:number;potionAverage?:PotionAverage;potionApron?:boolean};
export function poppyBoard(raw:unknown,at:number,available?:(name:string)=>number|null,personalItems=0,historical=false):PoppyBoard|null{
 const b=obj(raw),chapter=getCurrentChapter(new Date(at)),week=poppyWeek(at);if(!chapter||!Array.isArray(b.requests)||!b.requests.length)return null;
 const completed=Array.isArray(b.completed)?b.completed.map(obj):null;
 if(completed?.some(c=>{const t=num(c.soldAt);return t!==null&&t>0&&t<week;}))return null;
 const done=new Set(completed?.map(c=>c.id)),seen=new Set<unknown>(),requests:PoppyRequest[]=[];
 for(const row of b.requests){const r=obj(row),name=typeof r.name==='string'?r.name:'';if(!name||name.length>100||ANIMALS.has(name)||!r.id||seen.has(r.id))continue;seen.add(r.id);
  const base=num(obj(r.items)[chapter.ticket])??0,wasDone=done.has(r.id);
  const quantity=name==='Mark'?num(r.quantity):1;
  requests.push({name,quantity:quantity!==null&&quantity>0?quantity:null,ticket:base+(base>0&&!wasDone?personalItems:0),coins:num(r.coins)??0,flower:name==='Obsidian'?(historical?null:num(r.sfl)??0):0,other:Object.entries(obj(r.items)).flatMap(([name,value])=>{const count=num(value);return name!==chapter.ticket&&count&&count>0?[{name,count}]:[]}),done:wasDone,available:available?available(name):null});
 }
 if(!requests.length)return null;
 const claimedAt=num(b.bonusClaimedAt)??0;
 return {at,week,ticketName:chapter.ticket,bonus:NO_BONUS.has(new Date(week).toISOString().slice(0,10))?0:chapter.order>=15?100:50,claimed:completed?claimedAt>=week&&claimedAt<week+WEEK:null,requests};
}
export function poppyMarket(quotes:MarketQuote[]):DeliveryMarket{
 const byKey=new Map(quotes.map(q=>[q.item_key,q])),buy:DeliveryMarket['buy']={},offers:DeliveryMarket['offers']={};
 for(const [collection,ids] of [['collectibles',FARM_COLLECTIBLE_IDS],['wearables',FARM_WEARABLE_IDS]] as const)for(const [name,id] of Object.entries(ids)){const q=byKey.get(collection+'-'+id);if(!q)continue;const key=collection==='wearables'?deliveryWearableName(name):name;buy[key]=q.listing_count===0?null:num(q.floor);offers[key]=q.offer_count===0?null:num(q.best_offer);}
 return {buy,offers};
}
function category(name:string){return name==='Obsidian'?'Обсидиан':name==='Mark'?'Марки':name==='Doll'||name.endsWith(' Doll')?'Куклы':['Giant Apple','Giant Orange','Giant Banana'].includes(name)?'Гигантские фрукты':Object.hasOwn(POPPY_EXOTIC_COINS,name)?'Редкие овощи':Object.hasOwn(FLOWER_RECIPES,name)?'Цветы':FISH_RECORDS.some(f=>f.name===name)?'Рыба':Object.values(CRUSTACEAN_LOOKUP).some(m=>Object.values(m).includes(name))?'Морские находки':'Другие находки';}
export function valuePoppy(board:PoppyBoard,market:DeliveryMarket,pricedAt:number,craft:Record<string,ProductionRecipe>={},potionAverage= POTION_REFERENCE,potionApron=false):PoppyValued{
 const rate=coinRateSummary(coinRateRows(market.buy,NO_COIN_SELL_BOOSTS)),coinRate=rate.top.length===3?rate.rate:null;
 // Use a reference one-cast recipe also for fish consumed inside Fish Stick
 // (and other processed bait), otherwise recursive valuation stops at fish.
 // Only ordinary baits: processed guaranteed-catch baits could form a cycle.
 const baseUnit=deliveryUnits(market,coinRate,pricedAt,craft);
 const fishRecipes:Record<string,ProductionRecipe>={};
 const ordinary=new Set(['Earthworm','Grub','Red Wiggler','Fishing Lure']);
 for(const fish of FISH_RECORDS){
  const baits=fish.baits.filter(b=>ordinary.has(b)).map(name=>({name,buy:baseUnit(name).buy})).filter(b=>b.buy!==null).sort((a,b)=>a.buy!-b.buy!);
  if(baits.length&&baseUnit('Rod').buy!==null){const bait=baits[0].name;fishRecipes[fish.name]={items:{Rod:1,[bait]:1},output:1,note:'Ориентир: обычный заброс + '+bait+' без бонусов. Шанс именно этой рыбы и дополнительные забросы не учтены.'};}
 }
 const unit=deliveryUnits(market,coinRate,pricedAt,{...craft,...fishRecipes});
 return {...board,pricedAt,coinRate,potionAverage,potionApron,requests:board.requests.map(r=>{
  const npc=Object.hasOwn(POPPY_EXOTIC_COINS,r.name)?POPPY_EXOTIC_COINS[r.name]:undefined;
  if(npc!==undefined){const npcCoins=r.quantity===null?undefined:npc*r.quantity;
   if(Object.hasOwn(POTION_TICKET_COST,r.name)&&r.quantity!==null){
    const cost=potionCropCost(r.name,r.quantity,coinRate,potionAverage,potionApron);
    const avg=potionAverage.mean.toLocaleString('ru-RU',{maximumFractionDigits:2});
    return {...r,category:category(r.name),npcCoins,buy:cost?.flower??null,sale:null,estimate:true,potionTickets:cost?.tickets,potionCoins:cost?.coins,note:'Potion House: '+(cost?.tickets??POTION_TICKET_COST[r.name])+' Potion Ticket · '+(cost?.fee??320)+' монет за игру'+(potionApron?' (Alchemist Apron)':'')+' · средний выигрыш '+avg+' билета (×1). Расчёт: '+(cost?.coins.toLocaleString('ru-RU',{maximumFractionDigits:1})??'—')+' монет.'};
   }
   return {...r,category:category(r.name),npcCoins,buy:npcCoins!==undefined&&coinRate?npcCoins/coinRate:null,sale:null,estimate:true,note:'Цена продажи NPC: '+npc.toLocaleString('ru-RU')+' монет за шт. · '+(coinRate?'средний курс: '+coinRate.toLocaleString('ru-RU',{maximumFractionDigits:2})+' монет за FLOWER':'курс не определён')+'. Оценка, не рыночная цена.'};
  }
  const u=unit(r.name);let note=u.note;
  if(r.name==='Sea Urchin'&&u.buy!==null)note='Mariner Pot + 2 Fish Stick (6 Red Snapper и 4 сезонные рыбы на каждый). Рыба — ориентир по стоимости заброса, без бонусов.';
  return {...r,category:category(r.name),buy:u.buy!==null&&r.quantity!==null?u.buy*r.quantity:null,sale:r.quantity===null?null:{...u.sale,bulk:u.sale.bulk*r.quantity,fixed:u.sale.fixed*r.quantity},note,estimate:!!note};
 })};
}

export function poppyTotals(board:PoppyValued,scope:'all'|'remaining',mode:'buy'|'sell',fee:number,manualBonus=0){
 const rows=board.requests.filter(r=>scope==='all'||!r.done).sort((a,b)=>a.name.localeCompare(b.name)||Number(a.done)-Number(b.done)||b.ticket-a.ticket),stock=new Map<string,number|null>();
 let known=0,priced=0,tickets=0,cash=0,cashKnown=true,ready=0,missingKnown=0,missingPriced=true,unknownStock=false,obsidianUsed=false;
 const details=rows.map(r=>{
  const reward=r.ticket+(r.ticket>0&&!r.done?manualBonus:0);tickets+=reward;
  if(r.flower===null||r.coins>0&&!board.coinRate)cashKnown=false;else cash+=(r.flower??0)+(r.coins>0?r.coins/board.coinRate!:0);
  const sell=r.npcCoins!==undefined?(board.coinRate?r.npcCoins/board.coinRate:null):r.sale?saleTotal(r.sale,fee):null;
  // Only one Obsidian may be sold per week. The second/third have no
  // additional immediate market-sale proceeds; this is a maximum scenario.
  let cost=mode==='buy'?r.buy:sell;
  if(mode==='sell'&&r.name==='Obsidian'){if(obsidianUsed)cost=0;obsidianUsed=true;}
  if(cost!==null){known+=cost;priced++;}
  let deficit:number|null=null;
  if(!r.done){const have=stock.has(r.name)?stock.get(r.name)!:r.available;if(have===null||r.quantity===null){unknownStock=true;missingPriced=false;stock.set(r.name,null);}else{deficit=Math.max(0,r.quantity-have);stock.set(r.name,Math.max(0,have-r.quantity));if(!deficit)ready++;else if(r.buy===null)missingPriced=false;else missingKnown+=r.buy*deficit/r.quantity;}}
  return {...r,reward,cost,deficit};
 });
 const bonus=scope==='all'?board.bonus:board.claimed===false?board.bonus:0;
 const totalTickets=tickets+bonus,total=priced===rows.length?known:null,net=total!==null&&cashKnown?total-cash:null;
 return {details,known,priced,total,net,baseTickets:tickets,bonus,totalTickets,perTicket:net!==null&&totalTickets>0?net/totalTickets:null,cash:cashKnown?cash:null,ready,missingKnown,missingPriced,unknownStock};
}
/** Legacy snapshots omit some cash rewards. Gross cost per ticket remains
 * useful, but must be labeled before cash rewards and lower-bound if partial. */
export function poppyHistoricalTicketCost(t:ReturnType<typeof poppyTotals>):number|null{
 return t.totalTickets>0&&(t.total!==null||t.priced>0)?(t.total??t.known)/t.totalTickets:null;
}
