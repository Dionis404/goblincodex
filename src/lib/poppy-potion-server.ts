import {getPoppyPotionHistogram} from './db';
import {withTtlCache} from './cache';
import {potionAverage,POTION_REFERENCE} from './poppy-potion';
/** At most one bounded DB aggregate per six hours, shared by farm and board. */
export async function getPoppyPotionAverage(){
 try{const {data}=await withTtlCache('poppy-potion-average:v1',6*60*60_000,async()=>potionAverage(await getPoppyPotionHistogram(),Date.now())??POTION_REFERENCE,{swr:true});return data;}
 catch{return POTION_REFERENCE;}
}
