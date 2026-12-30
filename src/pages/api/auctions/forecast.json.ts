import type { APIRoute } from 'astro';
import { getAuctionForecastInputs } from '../../../lib/db';
import { analyzeAuctionForecast, legacyForecastLots, auctionBonusIndex } from '../../../lib/auction-forecast';
import { getTreasurySnapshot, summarizeTreasury, treasuryBalance, polygonSupply, polygonMintHeadroom } from '../../../lib/auction-treasury';
import { officialRaffleSnapshot, raffleArchiveMeta, raffleHistoryIndex, supplyOutsideTreasury } from '../../../lib/auction-raffles';
import { getCachedCatalogItems } from '../../../lib/catalog-cache';
import { cachedJsonResponse, errorJsonResponse, withTtlCache } from '../../../lib/cache';

export const prerender = false;
export const GET: APIRoute = async () => {
  try {
    const { data, cached } = await withTtlCache('auction-forecast:v5', 10 * 60_000, async () => {
      const [input, catalog] = await Promise.all([getAuctionForecastInputs(), getCachedCatalogItems()]);
      const index = auctionBonusIndex(catalog.data);
      const result = analyzeAuctionForecast(input.caps,input.lots,legacyForecastLots(),Date.now(),new Set(index.keys()));
      const treasury=await getTreasurySnapshot(result.rows);
      const raffles=raffleHistoryIndex(officialRaffleSnapshot);
      return { ...result, raffleArchive:raffleArchiveMeta(officialRaffleSnapshot,raffles,result.rows), treasury:summarizeTreasury(result.rows,treasury), rows:result.rows.map(row => {
        const item = index.get(row.type + ':' + row.name);
        const balance=treasuryBalance(row,treasury),supply=polygonSupply(row,treasury);
        return {...row,sprite:item?.sprite ?? null, boosts:item?.boosts ?? [], treasuryBalance:balance, polygonSupply:supply, outsideTreasury:supplyOutsideTreasury(supply,balance), mintHeadroom:polygonMintHeadroom(row,treasury), raffleHistory:raffles.get(row.type+':'+row.name)??null};
      }) };
    }, {swr:true});
    return cachedJsonResponse(data,cached,600);
  } catch (error) { return errorJsonResponse(error,'[auction-forecast]'); }
};
