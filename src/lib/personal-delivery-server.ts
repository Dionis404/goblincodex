import {createHash} from 'node:crypto';
import {getDeliveryObservedPrices,getDeliveryCraftLayouts,recordPersonalDeliveryCapture,readPersonalDeliveryArchive,getPendingPersonalDeliveryCaptures} from './db';
import {captureDeliveries,personalOpenOrders,completedCurrentDeliveries,verifiedDeliveryArchive,observation,type DeliveryCapture,type DeliveryEvent,type PersonalDeliveryResult} from './personal-deliveries';
import {makeDeliveryValuer,DELIVERY_PRICE_NAMES,type DeliveryKind} from './delivery-analytics';
import {discoveredCraftRecipes} from './delivery-production';
import {deliveryQuoteKey} from './market-item-identity';
import type {FarmProfile,MarketQuote} from './farm-valuation';

const key=(id:string)=> (order:string)=>createHash('sha256').update(id+'\0'+order).digest('hex');
type Observed={capture:DeliveryCapture;open:ReturnType<typeof personalOpenOrders>;quotes:MarketQuote[]};
const tracked=new WeakMap<FarmProfile,Observed>();
export function rememberPersonalDeliveries(profile:FarmProfile,raw:unknown,quotes:MarketQuote[]){
 const capture=captureDeliveries(raw,profile.capturedAt,key(profile.id));
 tracked.set(profile,{capture,open:personalOpenOrders(raw,profile.analysis.operations.orders,new Date().toISOString(),Date.now()),quotes});
}
let timer:ReturnType<typeof setInterval>|null=null,busy=false;
export function startPersonalDeliveryArchive(){
 if(process.env.DEV_STAND!=='true'||timer)return;
 async function tick(){
  if(busy)return;busy=true;
  try{
   for(const row of await getPendingPersonalDeliveryCaptures()){
    try{const capture=captureDeliveries({delivery:row.delivery,npcs:row.npcs},row.at.toISOString(),key(row.farm_id));await recordPersonalDeliveryCapture(row.farm_id,capture,false);}
    catch(e){console.warn('[personal-delivery-capture]',e instanceof Error?e.message:'failed');}
   }
  }catch(e){console.warn('[personal-delivery-archive]',e instanceof Error?e.message:'failed');}
  finally{busy=false;}
 }
 // Read only already-collected cache rows. No new game API calls, no trigger.
 timer=setInterval(()=>void tick(),60_000);timer.unref?.();
}
const positive=(n:number|null)=>n!==null&&Number.isFinite(n)&&n>0?n:null;
export async function personalDeliveryResult(profile:FarmProfile,kind:DeliveryKind,includeHistory=false):Promise<PersonalDeliveryResult>{
 const data=tracked.get(profile);
 if(!data)throw Error('delivery snapshot unavailable');
 let archive:PersonalDeliveryResult['archive']='unavailable',since:string|null=null,events:DeliveryEvent[]=[];
 try{
  if(process.env.DEV_STAND==='true'){
   startPersonalDeliveryArchive();
   await recordPersonalDeliveryCapture(profile.id,data.capture,true);
   const saved=await readPersonalDeliveryArchive(profile.id,kind);since=saved.since;events=saved.events;archive='ready';
  }
 }catch(e){console.warn('[personal-deliveries]',e instanceof Error?e.message:'archive unavailable');}
 // The current board is the authoritative list, even if archive persistence
 // is unavailable. Historical counter-only associations are not confirmed.
 const completedCurrent=completedCurrentDeliveries(data.capture,kind);
 const open=data.open.filter(o=>o.observation.kind===kind);
 // Value current completed orders using the exact same historical quotes as
 // the history tab. Never substitute today's market for a missing old quote.
 events=includeHistory?verifiedDeliveryArchive(events,completedCurrent):completedCurrent;
 const orderNames=[...new Set([...open.flatMap(o=>Object.keys(o.observation.items??{})),...events.flatMap(e=>Object.keys(e.items??{}))])];
 const names=[...new Set([...DELIVERY_PRICE_NAMES,...orderNames])];
 const dolls=orderNames.filter(n=>n==='Doll'||n.endsWith(' Doll'));
 const craft=discoveredCraftRecipes(await getDeliveryCraftLayouts(dolls.length?[...new Set(['Doll',...dolls])]:[]).catch(()=>[]));
 names.push(...Object.values(craft).flatMap(r=>Object.keys(r.items)));
 const keys=new Map(names.flatMap(n=>{const k=deliveryQuoteKey(n);return k?[[n,k] as const]:[]}));
 const byQuote=new Map(data.quotes.map(q=>[q.item_key,q]));
 const buy:Record<string,number|null>={},offers:Record<string,number|null>={};
 for(const [name,k] of keys){const q=byQuote.get(k);if(!q)continue;buy[name]=q.listing_count===0?null:positive(q.floor);offers[name]=q.offer_count===0?null:positive(q.best_offer);}
 const currentValuer=makeDeliveryValuer(buy,offers,Date.now(),craft);
 const times=[...new Set(events.filter(e=>e.kind&&e.items&&e.base!==null).map(e=>e.at))];
 const quotes=await getDeliveryObservedPrices([...new Set(keys.values())],times).catch(()=>[]);
 const keyNames=new Map<string,string[]>();for(const [n,k] of keys){const a=keyNames.get(k)??[];a.push(n);keyNames.set(k,a);}
 const maps=new Map<string,Record<string,number|null>>(),bids=new Map<string,Record<string,number|null>>();
 for(const q of quotes){const t=q.at.toISOString(),m=maps.get(t)??{},s=bids.get(t)??{};for(const name of keyNames.get(q.item_key)??[]){m[name]=positive(q.floor);s[name]=positive(q.offer);}maps.set(t,m);bids.set(t,s);}
 const valued=events.map(e=>{
  const value=e.kind&&e.items&&e.base!==null?makeDeliveryValuer(maps.get(e.at)??{},bids.get(e.at)??{},Date.parse(e.at)).value(observation({npc:e.npc,kind:e.kind,items:e.items},e.base,e.at)):null;
  return {...e,value};
 });
 const valuedByKey=new Map(valued.map(e=>[e.key,e]));
 return {id:profile.id,name:profile.name,capturedAt:profile.capturedAt,ticketName:profile.ticketName,kind,current:open.map(({observation:o,...meta})=>({...currentValuer.value(o),...meta})),completedCurrent:completedCurrent.map(e=>valuedByKey.get(e.key)??{...e,value:null}),history:includeHistory?valued.filter(e=>e.kind===kind):[],unmatched:includeHistory?valued.filter(e=>e.kind===null):[],archive,since};
}
