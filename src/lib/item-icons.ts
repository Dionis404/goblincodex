import registry from './item-icons.generated.json';
/** The registry keeps inventory and wearable namespaces separate: e.g. Axe
 * and Parsnip are both tools/produce and wearable cosmetics in the game. */
export type ItemIconKind='inventory'|'wearable'|'any';
const inventory:Record<string,string>=registry.inventory;
const clothing:Record<string,string>=registry.clothing;
const missingWearables=new Set(registry.missingWearables);
export const hasMissingWearableArt=(name:string)=>missingWearables.has(name);
const aliases:Record<string,string>={
 'FLOWER':'icons/flower_token.webp','Flower':'icons/flower_token.webp','SFL':'icons/flower_token.webp',
 'Coins':'ui/coins.png','coins':'ui/coins.png','Gems':'icons/gem.webp',
 'Pig Bristle':'resources/pig_bristles.webp',
 'basic':'composters/earthworm.png','advanced':'composters/grub.png','expert':'composters/red_wiggler.png',
 'Delivery':'icons/scroll.webp',
};
const lookup=(map:Record<string,string>,name:string)=>Object.hasOwn(map,name)?map[name]:undefined;
export function sflItemIcon(name:string,kind:ItemIconKind='any'):string|undefined{
 const path=kind==='wearable'?lookup(clothing,name):lookup(inventory,name)??lookup(aliases,name)??(kind==='any'?lookup(clothing,name):undefined);
 return path?'/sprites/'+path:undefined;
}
/** Use a real local sprite for named item, not an unrelated fallback image.
 * Recipe variants are labelled by their output; trap variants by their pot. */
export function sflProductionIcon(name:string):string|undefined{
 return sflItemIcon(name,'inventory')??sflItemIcon(name.split(': ')[0].split(' | ')[0],'inventory');
}
