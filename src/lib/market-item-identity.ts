import {FARM_COLLECTIBLE_IDS,FARM_WEARABLE_IDS} from './farm-market-ids.generated';
import {isMarketResource,isCollectibleTradeable,isWearableTradeable} from './tradeable';

const WEARABLE_PREFIX='wearable:';
/** Plain delivery/recipe names come from inventory, not the wardrobe. A
 * discovered crafting slot explicitly typed wearable keeps that identity
 * even if its display name also exists in inventory (Axe, Parsnip, etc.). */
export function deliveryWearableName(name:string):string {
 return Object.hasOwn(FARM_COLLECTIBLE_IDS,name)?WEARABLE_PREFIX+name:name;
}
export function deliveryQuoteKey(name:string):string|null {
 if(name.startsWith(WEARABLE_PREFIX)){
  const wearable=name.slice(WEARABLE_PREFIX.length);
  return Object.hasOwn(FARM_WEARABLE_IDS,wearable)?'wearables-'+FARM_WEARABLE_IDS[wearable]:null;
 }
 if(Object.hasOwn(FARM_COLLECTIBLE_IDS,name))return 'collectibles-'+FARM_COLLECTIBLE_IDS[name];
 return Object.hasOwn(FARM_WEARABLE_IDS,name)?'wearables-'+FARM_WEARABLE_IDS[name]:null;
}
export function inventoryMarketTradeable(name:string,at:number):boolean {
 if(name.startsWith(WEARABLE_PREFIX))return isWearableTradeable(name.slice(WEARABLE_PREFIX.length),at);
 if(isMarketResource(name)||isCollectibleTradeable(name,at))return true;
 return !Object.hasOwn(FARM_COLLECTIBLE_IDS,name)&&isWearableTradeable(name,at);
}
