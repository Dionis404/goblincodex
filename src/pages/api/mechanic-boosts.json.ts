import type {APIRoute} from 'astro';
import {getCachedCatalogItems} from '../../lib/catalog-cache';
import {cachedJsonResponse,errorJsonResponse} from '../../lib/cache';
import {MECHANIC_BOOST_NAMES} from '../../lib/mechanic-boost-catalog';
export const prerender=false;
export const GET:APIRoute=async()=>{
 try {
  const {data,cached}=await getCachedCatalogItems();
  const items=data.filter(x=>MECHANIC_BOOST_NAMES.has(x.name)).map(x=>({name:x.name,sprite:x.sprite,type:x.type,slot:x.tags.find(t=>t.startsWith('slot:'))?.slice(5)??null,boosts:x.boosts.map(b=>({ru:b.shortDescriptionRu,en:b.shortDescription,isDebuff:b.isDebuff}))}));
  return cachedJsonResponse({items},cached);
 }catch(e){return errorJsonResponse(e);}
};
