import type { APIRoute } from 'astro';
import { getCachedCatalogItems } from '../../lib/catalog-cache';
import { getOrigins } from '../../lib/item-origins';
import { isCollectibleTradeable, isWearableTradeable } from '../../lib/tradeable';
import { cachedJsonResponse, errorJsonResponse } from '../../lib/cache';

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const { data, cached } = await getCachedCatalogItems();
    const now = Date.now();
    const items = data.map(item => {
      const origins = getOrigins(item.type, item.name);
      const canTrade = item.type === 'wearable'
        ? isWearableTradeable(item.name, now)
        : isCollectibleTradeable(item.name, now);
      // Trading dates can change independently of the last database sync.
      const tags = canTrade ? [...item.tags, 'marketplace'] : item.tags;
      return { ...item, tags, origins };
    });
    return cachedJsonResponse({ items }, cached);
  } catch (err) {
    return errorJsonResponse(err);
  }
};
