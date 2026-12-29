import legacy from '../data/legacy-auctions.json';
import { FARM_COLLECTIBLE_IDS, FARM_WEARABLE_IDS } from './farm-market-ids.generated';
import type { NftAuctionRecord } from './nft-auction-history';

export type NftItemType = 'wearable' | 'collectible';
export interface LegacyAuction {
  chapter: number;
  name: string;
  type: NftItemType;
  tokenId: number;
  startAt: string;
  durationMinutes: number;
  supply: number;
  terms: string;
  currency: string;
  minimum: number | null;
  historicalUsd: number | null;
  fxTimestamp: number | null;
}
export function nftTokenId(type: NftItemType, name: string): number | undefined {
  return (type === 'wearable' ? FARM_WEARABLE_IDS : FARM_COLLECTIBLE_IDS)[name];
}
export function legacyAuctionSource(chapter: number): string {
  return `https://sfl.world/info/auctions/s${String(chapter).padStart(2, '0')}`;
}
export const LEGACY_FX_URL = legacy.fxUrl;
// A separate source, not a reconstruction of the official winners' leaderboard.
// Compare exact start dates/supply against recorded official results to prevent duplicate lots.
export function getLegacyAuctions(type: NftItemType, name: string, official: NftAuctionRecord[] = []): LegacyAuction[] {
  const id = nftTokenId(type, name);
  if (id === undefined) return [];
  const keys = new Set(official.map(a => `${Date.parse(a.startAt)}:${a.supply}`));
  return (legacy.items as LegacyAuction[]).filter(a => a.type === type && a.tokenId === id && a.name === name && !keys.has(`${Date.parse(a.startAt)}:${a.supply}`))
    .sort((a,b) => Date.parse(b.startAt) - Date.parse(a.startAt));
}
