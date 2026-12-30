import type {APIRoute} from 'astro';
import {cachedJsonResponse,errorJsonResponse,withTtlCache} from '../../../lib/cache';
import {getWeeklyChoreHistory,getDeliveryObservedPrices} from '../../../lib/db';
import {farmMarketQuotes} from '../../../lib/farm-market-quotes';
import {poppyMarket,poppyWeek} from '../../../lib/poppy-board';
import {valueChoreBoard,choreRowsFromArchive,type ChoreBoard} from '../../../lib/chore-economics';
import {DELIVERY_PRICE_NAMES} from '../../../lib/delivery-analytics';
import type {DeliveryMarket} from '../../../lib/delivery-production';
import {FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS} from '../../../lib/farm-market-ids.generated';
import {choreDefinition} from '../../../lib/farm-order-mechanics';
export const prerender=false;
async function load(){
 const now=Date.now(),week=poppyWeek(now),[raw,quotes]=await Promise.all([getWeeklyChoreHistory(),farmMarketQuotes().catch(()=>[])]);
 const groups=new Map<number,typeof raw>();for(const r of raw){const w=poppyWeek(r.started_at.getTime()),a=groups.get(w)??[];a.push(r);groups.set(w,a);}
 const boards=[...groups].map(([week,list])=>{const at=Math.min(...list.map(r=>r.first_seen.getTime()));const npcs=new Map<string,(typeof list)[number]>();for(const r of list){const prev=npcs.get(r.npc);if(!prev||r.started_at>prev.started_at)npcs.set(r.npc,r);}return {week,at,rows:choreRowsFromArchive([...npcs.values()].map(r=>({npc:r.npc,task:r.task,reward:r.reward,startedAt:r.started_at.getTime()})))};}).sort((a,b)=>b.week-a.week);
 const currentRaw=boards.find(b=>b.week===week),current=currentRaw?valueChoreBoard(currentRaw.rows,poppyMarket(quotes),now,now):null;
 const past=boards.filter(b=>b.week<week).slice(0,12);
 const names=[...new Set([...DELIVERY_PRICE_NAMES,...past.flatMap(b=>b.rows.map(r=>choreDefinition(r.name)?.activity.replace(/ (?:Harvested|Cooked|Fed|Crafted|Mined|Collected)$/, '')??''))])];
 const keys=new Map(names.flatMap(name=>Object.hasOwn(FARM_COLLECTIBLE_IDS,name)?[['collectibles-'+FARM_COLLECTIBLE_IDS[name],name] as const]:Object.hasOwn(FARM_WEARABLE_IDS,name)?[['wearables-'+FARM_WEARABLE_IDS[name],name] as const]:[]));
 const historyQuotes=await getDeliveryObservedPrices([...keys.keys()],past.map(b=>new Date(b.at).toISOString()));const markets=new Map<number,DeliveryMarket>();
 for(const q of historyQuotes){const name=keys.get(q.item_key);if(!name)continue;const at=q.at.getTime(),m=markets.get(at)??{buy:{},offers:{}};m.buy[name]=q.floor;m.offers[name]=q.offer;markets.set(at,m);}
 const history=past.map(b=>valueChoreBoard(b.rows,markets.get(b.at)??{buy:{},offers:{}},b.week,b.at)).filter((b):b is ChoreBoard=>!!b);
 return {current,history};
}
export const GET:APIRoute=async()=>{try{const {data,cached}=await withTtlCache('chore-analytics:v1',15*60_000,load,{swr:true});return cachedJsonResponse(data,cached,600);}catch(e){return errorJsonResponse(e,'[chore-analytics]');}};
