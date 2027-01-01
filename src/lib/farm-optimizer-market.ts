import {FARM_WEARABLE_IDS} from './farm-market-ids.generated';
import {deliveryQuoteKey,inventoryMarketTradeable} from './market-item-identity';
import {isWearableTradeable} from './tradeable';
import {PET_FETCH_COSTS} from './pet-mechanics-data';
import {FOOD_PRICE_NAMES} from './food';
import {CAVE_BEETLES} from './sfl-cave';
import {LAVA_PIT_RECIPES} from './sfl-lava-pit';
import {CHUM_PRICE_NAMES} from './crustaceans';
import {CRUSTACEAN_LOOKUP} from './fishData.generated';
import {FERMENTATION_PRICE_NAMES} from './fermentation';
import {FERMENTATION_RECIPES,SPICE_RACK_RECIPES} from './fermentationData.generated';
import {COMPOSTER_PRICE_NAMES} from './composter';
import {COMPOSTERS} from './composterData.generated';
import {MECHANIC_BOOST_FALLBACK} from './mechanic-boost-catalog';
import {PRODUCE} from './sfl-produce-data';
import {ANIMAL_PRICE_NAMES} from './animals';
import {TOOL_PRICE_NAMES} from './toolCosts';
import {SELLABLE_PRICE_NAMES} from './coinRate';
import {SALT_FARM_COSTS,SALT_SCULPTURE_COSTS} from './sfl-production';
export type OptimizerQuote={floor:number|null;sale:number|null;offer:number|null;capturedAt:string|null;tradeable:boolean;average?:number|null;averageSamples?:number;averageDays?:number;averageCapturedAt?:string|null;averageSalesDays?:number;averageFloor?:number|null;averageFloorSamples?:number;averageFloorDays?:number;averageFloorCapturedAt?:string|null};
export type OptimizerMarket=Record<string,OptimizerQuote>;
export const OPTIMIZER_RESOURCES=[...new Set([...Object.keys(PET_FETCH_COSTS),...FOOD_PRICE_NAMES,...PRODUCE.map(x=>x.name),...SELLABLE_PRICE_NAMES,...TOOL_PRICE_NAMES,...ANIMAL_PRICE_NAMES,...FERMENTATION_PRICE_NAMES,...COMPOSTER_PRICE_NAMES,...CHUM_PRICE_NAMES,...CAVE_BEETLES,'Obsidian',...LAVA_PIT_RECIPES.flatMap(r=>r.items.map(i=>i.name).filter(n=>n!=='Oil')),...Object.values(CRUSTACEAN_LOOKUP).flatMap(Object.values),...[...FERMENTATION_RECIPES,...SPICE_RACK_RECIPES].flatMap(r=>Object.keys(r.outputs)),...Object.values(COMPOSTERS).flatMap(c=>[c.produce,c.worm]),'Salt','Honey',...SALT_FARM_COSTS.flatMap(x=>Object.keys(x.items)),...SALT_SCULPTURE_COSTS.flatMap(x=>Object.keys(x.items))])];
export const OPTIMIZER_NAMES=[...new Set([...MECHANIC_BOOST_FALLBACK.filter(x=>['collectible','wearable'].includes(x.type)).map(x=>x.name),...OPTIMIZER_RESOURCES])];
export type OptimizerSaleMode='floor'|'sale'|'offer'|'average';

const optimizerResources=new Set(OPTIMIZER_RESOURCES);
/** Resource calculator keys retain inventory identity; wearable boosts still use wardrobe IDs. */
export function optimizerMarketIdentity(name:string,at=Date.now()){
 const wearable=!optimizerResources.has(name)&&Object.hasOwn(FARM_WEARABLE_IDS,name);
 return {key:wearable?'wearables-'+FARM_WEARABLE_IDS[name]:deliveryQuoteKey(name),tradeable:wearable?isWearableTradeable(name,at):inventoryMarketTradeable(name,at),wearable};
}
