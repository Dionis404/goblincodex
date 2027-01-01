import {getDeliveryCraftLayouts} from './db';
import {withTtlCache} from './cache';
import {farmMarketQuotes} from './farm-market-quotes';
import {poppyMarket} from './poppy-board';
import {buildWorkshop,readWorkshopFarm,WORKSHOP_NAMES,type WorkshopFarm} from './workshop';
import type {MarketQuote,FarmProfile} from './farm-valuation';
const personal=new WeakMap<FarmProfile,{farm:WorkshopFarm;quotes:MarketQuote[]}>();
export function rememberWorkshop(profile:FarmProfile,raw:unknown,quotes:MarketQuote[]){
 personal.set(profile,{farm:readWorkshopFarm(raw),quotes});
}
async function layouts(){
 try{const {data}=await withTtlCache('workshop:observed-grids:v1',30*60_000,()=>getDeliveryCraftLayouts(WORKSHOP_NAMES),{swr:true});return {data,ok:true};}
 catch{return {data:[],ok:false};}
}
export async function workshopResult(profile?:FarmProfile){
 const saved=profile?personal.get(profile):null;
 if(profile&&!saved)throw Error('workshop snapshot unavailable');
 const [catalog,quotes]=await Promise.all([layouts(),saved?Promise.resolve(saved.quotes):farmMarketQuotes().catch(()=>[])]);
 return buildWorkshop(catalog.data,poppyMarket(quotes),Date.now(),saved?.farm??null,profile?.id??null,profile?.capturedAt??null,catalog.ok);
}
