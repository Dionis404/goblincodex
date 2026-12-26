import fallback from './mechanic-boost-catalog.generated.json';

/** Fallback snapshot is from the exact existing NFT catalogue, not custom icons.
 * The API refreshes these entries using the shared database cache. */
export type MechanicBoostEntry={name:string;sprite:string|null;type:string;slot?:string|null;boosts:{ru:string|null;en:string|null;isDebuff:boolean}[]};
export const MECHANIC_BOOST_FALLBACK:MechanicBoostEntry[]=fallback;
export const MECHANIC_BOOST_NAMES=new Set(fallback.map(x=>x.name));
export const LEGACY_BOOST_TEXT:Record<string,string>={
 Artist:'−10% стоимости семян и инструментов (если нет бесплатного предмета)',
 Coder:'×1,2 урожая с грядок до плоских прибавок',
 'Seed Specialist':'×0,9 времени роста урожая',
 'Discord Mod':'×1,35 древесины до плоских прибавок',
 Lumberjack:'×1,1 древесины до плоских прибавок',
 Logger:'×0,5 требуемых топоров при рубке дерева (если Foreman Beaver не даёт бесплатную добычу)',
 Prospector:'+0,2 камня за сбор',
 'Gold Rush':'+0,5 золота за сбор',
 Bale:'+0,1 яйца в области действия',
 'Barn Manager':'+0,1 продукции животных',
 Wrangler:'×0,9 времени сна животных',
};
