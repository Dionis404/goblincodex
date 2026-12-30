import type { APIRoute } from 'astro';
import { getAuctionForecastInputs } from '../../../lib/db';
import { analyzeAuctionForecast, legacyForecastLots } from '../../../lib/auction-forecast';
import { getCachedCatalogItems } from '../../../lib/catalog-cache';
import { cachedJsonResponse, errorJsonResponse, withTtlCache } from '../../../lib/cache';

export const prerender = false;
export const GET: APIRoute = async () => {
  try {
    const { data, cached } = await withTtlCache('auction-forecast:v1', 10 * 60_000, async () => {
      const [input, catalog] = await Promise.all([getAuctionForecastInputs(), getCachedCatalogItems()]);
      const index = new Map(catalog.data.map(item => [item.type + ':' + item.name,item]));
      const result = analyzeAuctionForecast(input.caps,input.lots,legacyForecastLots(),Date.now());
      return { ...result, rows:result.rows.map(row => {
        const item = index.get(row.type + ':' + row.name);
        return {...row,sprite:item?.sprite ?? (row.name==='Pet'?'icons/pet_nft_egg.png':null),
          boosts:(item?.boosts ?? []).map(b=>b.shortDescriptionRu || b.shortDescription).filter(Boolean)};
      }) };
    }, {swr:true});
    return cachedJsonResponse(data,cached,600);
  } catch (error) { return errorJsonResponse(error,'[auction-forecast]'); }
};
