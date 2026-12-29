/** Historical auction prices: a recorded winning bid is not the opening bid,
 * and an exchange rate taken today is never a historical USD price. */
export interface AuctionArchiveRow {
  auction_id: string;
  start_at: Date | string;
  end_at: Date | string;
  supply: number;
  sfl_price: number | string | null;
  ingredients: unknown;
  my_status: string | null;
  result_supply: number | null;
  participant_count: number | null;
  leaderboard: unknown;
  historical_usd: number | string | null;
}
export interface AuctionAmount { currency: string; amount: number }
export interface NftAuctionRecord {
  id: string;
  startAt: string;
  endAt: string;
  supply: number;
  opening: AuctionAmount[];
  winning: AuctionAmount[] | null;
  winningRank: number | null;
  historicalUsd: number | null;
  result: 'recorded' | 'missing' | 'incomplete' | 'no-bids';
}
const positive = (n: unknown): number | null => {
  if ((typeof n !== 'number' && typeof n !== 'string') || n === '') return null;
  const value = Number(n);
  return Number.isFinite(value) && value > 0 ? value : null;
};
function amounts(sfl: unknown, items: unknown, tickets?: unknown): AuctionAmount[] {
  const result: AuctionAmount[] = [];
  const flower = positive(sfl);
  if (flower !== null) result.push({ currency: 'SFL / FLOWER', amount: flower });
  if (items && typeof items === 'object' && !Array.isArray(items)) {
    for (const [currency, value] of Object.entries(items)) {
      const amount = positive(value);
      if (amount !== null) result.push({ currency, amount });
    }
  }
  const count = positive(tickets);
  // Old leaderboards used a standalone tickets field; never count it twice.
  if (!result.length && count !== null) result.push({ currency: 'тикетов', amount: count });
  return result;
}
export function summarizeNftAuction(row: AuctionArchiveRow): NftAuctionRecord {
  const id = row.auction_id;
  const opening = amounts(row.sfl_price, row.ingredients);
  const base = { id, startAt: new Date(row.start_at).toISOString(), endAt: new Date(row.end_at).toISOString(), supply: row.supply, opening,
    winning: null, winningRank: null, historicalUsd: null };
  if (row.my_status !== 'complete') return { ...base, result: 'missing' };
  if (row.participant_count === 0) return { ...base, result: 'no-bids' };
  const supply = positive(row.result_supply) ?? positive(row.supply);
  const count = positive(row.participant_count);
  if (supply === null || count === null || !Array.isArray(row.leaderboard)) return { ...base, result: 'incomplete' };
  const rank = Math.min(supply, count);
  if (!Number.isSafeInteger(rank)) return { ...base, result: 'incomplete' };
  const winners = row.leaderboard.filter(entry => entry && typeof entry === 'object' && entry.rank === rank);
  if (winners.length !== 1) return { ...base, result: 'incomplete' };
  const winner = winners[0];
  const winning = amounts(winner.sfl, winner.items, winner.tickets);
  if (!winning.length) return { ...base, result: 'incomplete' };
  const rate = positive(row.historical_usd);
  const historicalUsd = winning.length === 1 && winning[0].currency === 'SFL / FLOWER' && rate !== null
    ? winning[0].amount * rate : null;
  return { ...base, winning, winningRank: rank, historicalUsd, result: 'recorded' };
}
// A Gem estimate uses the reference large pack, not a purported 2023 dollar price.
export const REFERENCE_GEM_USD = 129.99 / 15500;
export function estimateNftAuctionToday(bid: AuctionAmount[], usdPerFlower?: number): number | null {
  if (!bid.length) return null;
  let usd = 0;
  for (const item of bid) {
    const rate = item.currency === 'Gem' ? REFERENCE_GEM_USD : item.currency === 'SFL / FLOWER' ? positive(usdPerFlower) : null;
    if (rate === null || !positive(item.amount)) return null;
    usd += item.amount * rate;
  }
  return Number.isFinite(usd) ? usd : null;
}
