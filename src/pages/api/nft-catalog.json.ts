import type { APIRoute } from 'astro';
import { getCachedCatalogItems } from '../../lib/catalog-cache';
import { getOrigins } from '../../lib/item-origins';
import { cachedJsonResponse, errorJsonResponse } from '../../lib/cache';

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const { data, cached } = await getCachedCatalogItems();
    const items = data.map(item => {
      const origins = getOrigins(item.type, item.name);
      return origins.length ? { ...item, origins } : item;
    });
    return cachedJsonResponse({ items }, cached);
  } catch (err) {
    return errorJsonResponse(err);
  }
};
