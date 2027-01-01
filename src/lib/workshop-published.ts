import data from './workshop-grids.generated.json';
/** Factual 3×3 recipe slot data only, no site pricing, text or UI copied.
 * PrimerasCripto: 47 grids; 45 match SFL Farmhand position-for-position.
 * Pig Doll and Pig Plush occur only in the newer published data. Solar Doll
 * remains unknown. Official game v3.2.3-nye confirms names and times, not grids. */
const slots=data.grids as Record<string,(string|null)[]>;
export const PUBLISHED_WORKSHOP_SOURCE=data.source;
export const PUBLISHED_WORKSHOP_CROSSCHECK=data.crossCheck;
export const PUBLISHED_WORKSHOP_CHECKED_AT=Date.parse(data.checkedAt+'T00:00:00Z');
export const PUBLISHED_WORKSHOP_INGREDIENTS=[...new Set(Object.values(slots).flat().filter((x):x is string=>x!==null))];
export function publishedWorkshopSlots(name:string,at:number):(string|null)[]|null{
 if(at<PUBLISHED_WORKSHOP_CHECKED_AT||!Object.hasOwn(slots,name))return null;
 const grid=slots[name];return grid.length===9&&grid.some(Boolean)?grid:null;
}
export function publishedWorkshopBasket(name:string,at:number):Record<string,number>|null{
 const grid=publishedWorkshopSlots(name,at);if(!grid)return null;
 const result:Record<string,number>=Object.create(null);for(const n of grid)if(n)result[n]=(result[n]??0)+1;
 return result;
}
