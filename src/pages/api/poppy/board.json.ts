import type {APIRoute} from 'astro';
import {cachedJsonResponse,errorJsonResponse,withTtlCache} from '../../../lib/cache';
import {getCachedPoppyBoards,getPoppyBoardHistory,getDeliveryObservedPrices,getDeliveryCraftLayouts} from '../../../lib/db';
import {getPoppyPotionAverage} from '../../../lib/poppy-potion-server';
import {farmMarketQuotes} from '../../../lib/farm-market-quotes';
import {poppyBoard,poppyWeek,poppyMarket,valuePoppy,type PoppyBoard} from '../../../lib/poppy-board';
import {DELIVERY_PRICE_NAMES} from '../../../lib/delivery-analytics';
import {discoveredCraftRecipes,type DeliveryMarket} from '../../../lib/delivery-production';
import {FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS} from '../../../lib/farm-market-ids.generated';
export const prerender=false;
async function load(){
 const now=Date.now(),week=poppyWeek(now);
 const [samples,archives,quotes,potionAverage]=await Promise.all([getCachedPoppyBoards(new Date(week).toISOString()),getPoppyBoardHistory().catch(e=>{console.warn('[poppy-history]',e instanceof Error?e.message:'unavailable');return [];}),farmMarketQuotes().catch(()=>[]),getPoppyPotionAverage()]);
 const variants=new Map<string,{board:PoppyBoard;count:number}>();
 for(const row of samples){const b=poppyBoard(row.bounties,row.at.getTime());if(!b||b.week!==week)continue;
  const board={...b,claimed:null,requests:b.requests.map(r=>({...r,done:false,available:null}))};
  const key=JSON.stringify([...board.requests].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));const prev=variants.get(key);if(prev)prev.count++;else variants.set(key,{board,count:1});
 }
 const common=[...variants.values()].sort((a,b)=>b.count-a.count||b.board.requests.length-a.board.requests.length)[0]?.board??null;
 const craftNames=common?.requests.filter(r=>r.name.endsWith(' Doll')||r.name==='Doll').map(r=>r.name)??[];
 const layouts=discoveredCraftRecipes(await getDeliveryCraftLayouts(craftNames.length?[...new Set(['Doll',...craftNames])]:[]).catch(()=>[]));
 const current=common?valuePoppy(common,poppyMarket(quotes),now,layouts,potionAverage):null;
 // Historic cost is as of first observed board, no use of today's quotes.
 // Legacy archive never saved Mark quantity or Obsidian FLOWER reward.
 const boards=archives.flatMap(r=>{const b=poppyBoard({requests:r.requests},r.at.getTime(),undefined,0,true);return b&&b.week<week?[b]:[]});
 const names=[...new Set([...DELIVERY_PRICE_NAMES,...boards.flatMap(b=>b.requests.map(r=>r.name))])];
 const namesByKey=new Map(names.flatMap(name=>Object.hasOwn(FARM_COLLECTIBLE_IDS,name)?[['collectibles-'+FARM_COLLECTIBLE_IDS[name],name] as const]:Object.hasOwn(FARM_WEARABLE_IDS,name)?[['wearables-'+FARM_WEARABLE_IDS[name],name] as const]:[]));
 const historyQuotes=await getDeliveryObservedPrices([...namesByKey.keys()],boards.map(b=>new Date(b.at).toISOString()));
 const markets=new Map<number,DeliveryMarket>();
 for(const q of historyQuotes){const name=namesByKey.get(q.item_key);if(!name)continue;const at=q.at.getTime(),m=markets.get(at)??{buy:{},offers:{}};m.buy[name]=q.floor;m.offers[name]=q.offer;markets.set(at,m);}
 return {current,history:boards.map(b=>valuePoppy(b,markets.get(b.at)??{buy:{},offers:{}},b.at,{},potionAverage))};
}
export const GET:APIRoute=async()=>{try{const {data,cached}=await withTtlCache('poppy-board:v3',15*60_000,load,{swr:true});return cachedJsonResponse(data,cached,600);}catch(e){return errorJsonResponse(e,'[poppy-board]');}};
