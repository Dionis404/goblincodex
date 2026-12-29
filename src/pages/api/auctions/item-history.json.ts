import type { APIRoute } from 'astro';
import { getCachedCatalogItems } from '../../../lib/catalog-cache';
import { getNftAuctionArchive } from '../../../lib/db';
import { summarizeNftAuction } from '../../../lib/nft-auction-history';
import { cachedJsonResponse, errorJsonResponse, withTtlCache } from '../../../lib/cache';

export const prerender = false;
export const GET: APIRoute = async ({ url }) => {
  const type = url.searchParams.get('type');
  const name = url.searchParams.get('name');
  if ((type !== 'collectible' && type !== 'wearable') || !name || name.length > 100) return new Response(null, { status: 400 });
  try {
    // Restrict cache keys to canonical known item names, not arbitrary inputs.
    const { data: catalog } = await getCachedCatalogItems();
    if (!catalog.some(item => item.type === type && item.name === name)) return new Response(null, { status: 404 });
    const { data, cached } = await withTtlCache(`nft-auction:${type}:${name}`, 30 * 60_000, async () => {
      const rows = await getNftAuctionArchive(type, name);
      return { auctions: rows.slice(0, 200).map(summarizeNftAuction), truncated: rows.length > 200 };
    }, { swr: true });
    return cachedJsonResponse(data, cached, 600);
  } catch (error) { return errorJsonResponse(error, '[nft-auction-history]'); }
};
