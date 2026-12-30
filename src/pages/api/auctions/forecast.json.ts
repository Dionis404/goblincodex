import type { APIRoute } from 'astro';
import { getAuctionForecastInputs } from '../../../lib/db';
import { analyzeAuctionForecast, legacyForecastLots, auctionBonusIndex } from '../../../lib/auction-forecast';
import { getTreasurySnapshot, summarizeTreasury, treasuryBalance, polygonSupply, polygonMintHeadroom } from '../../../lib/auction-treasury';
import { getCachedCatalogItems } from '../../../lib/catalog-cache';
import { cachedJsonResponse, errorJsonResponse, withTtlCache } from '../../../lib/cache';

export const prerender = false;
export const GET: APIRoute = async () => {
  try {
    const { data, cached } = await withTtlCache('auction-forecast:v4', 10 * 60_000, async () => {
      const [input, catalog] = await Promise.all([getAuctionForecastInputs(), getCachedCatalogItems()]);
      const index = auctionBonusIndex(catalog.data);
      const result = analyzeAuctionForecast(input.caps,input.lots,legacyForecastLots(),Date.now(),new Set(index.keys()));
      const treasury=await getTreasurySnapshot(result.rows);
      return { ...result, treasury:summarizeTreasury(result.rows,treasury), rows:result.rows.map(row => {
        const item = index.get(row.type + ':' + row.name);
        return {...row,sprite:item?.sprite ?? null, boosts:item?.boosts ?? [], treasuryBalance:treasuryBalance(row,treasury), polygonSupply:polygonSupply(row,treasury), mintHeadroom:polygonMintHeadroom(row,treasury)};
      }) };
    }, {swr:true});
    return cachedJsonResponse(data,cached,600);
  } catch (error) { return errorJsonResponse(error,'[auction-forecast]'); }
};
