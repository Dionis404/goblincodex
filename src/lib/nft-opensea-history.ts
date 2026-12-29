import archive from '../data/opensea-legacy-sales.json';
import fx from '../data/opensea-legacy-fx.json';
import { nftTokenId, type NftItemType } from './nft-legacy-history';

export const OPENSEA_CUTOFF = 1734307200; // 2024-12-16 00:00 UTC, marketplace launch day
const CONTRACT = {
  wearable: '0x4bb5b2461e9ef782152c3a96698b2a4cf55b6162',
  collectible: '0x22d5f9b75c524fec1d6619787e582644cd4d7422',
};
interface RawSale { t: number; tx: string; q: number; p: string; d: number; s: string; a?: string | null }
interface RawItem { name: string; complete: boolean; sales: RawSale[] }
export interface OpenSeaSale {
  t: number; tx: string; quantity: number; perItem: number; currency: string;
  historicalUsd: number | null; fxTimestamp: number | null;
}
export interface OpenSeaArchive { url: string; complete: boolean; count: number; truncated: boolean; sales: OpenSeaSale[] }
export const OPENSEA_FX_URL = fx.sourceUrl;
// Only known Polygon payment assets are mapped; never infer USD from an arbitrary ticker.
export function saleFxKey(s: RawSale): string | null {
  const a = (s.a ?? '').toLowerCase();
  if (a === '0x2791bca1f2de4661ed88a30c99a7a9449aa84174' || a === '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359') return s.d === 6 ? 'coingecko:usd-coin' : null;
  if (a === '0x7ceb23fd6bc0add59e62ac25578270cff1b9f619') return s.d === 18 ? 'coingecko:ethereum' : null;
  if (a === '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270' || (!a || a==='0x0000000000000000000000000000000000000000') && /^(POL|MATIC)$/i.test(s.s)) {
    if (s.d !== 18) return null;
    return s.t >= 1725494400 && (fx.rates as Record<string,number[][]>)['coingecko:polygon-ecosystem-token'] ? 'coingecko:polygon-ecosystem-token' : 'coingecko:matic-network';
  }
  return null;
}
export function normalizeOpenSeaSale(s: RawSale): OpenSeaSale | null {
  if (!Number.isSafeInteger(s.t) || s.t <= 0 || s.t >= OPENSEA_CUTOFF || !/^0x[\da-f]{64}$/i.test(s.tx) || !Number.isSafeInteger(s.q) || s.q <= 0 || !/^\d+$/.test(s.p) || !Number.isInteger(s.d) || s.d<0 || s.d>36) return null;
  const perItem = Number(s.p) / 10 ** s.d / s.q;
  if (!Number.isFinite(perItem) || perItem <= 0 || typeof s.s !== 'string' || s.s.length>24) return null;
  const key = saleFxKey(s);
  const rates = key ? (fx.rates as Record<string,number[][]>)[key] ?? [] : [];
  // Daily USD reference, nearest actual observation within 24 hours; no current rates.
  const rate = rates.reduce<number[] | null>((best, point) => !best || Math.abs(point[0]-s.t)<Math.abs(best[0]-s.t) ? point : best, null);
  const valid = rate && rate[1]>0 && Math.abs(rate[0]-s.t)<=86400;
  return { t:s.t, tx:s.tx, quantity:s.q, perItem, currency:/^(POL|MATIC)$/i.test(s.s) && s.t<1725494400 ? 'MATIC' : s.s, historicalUsd:valid && rate ? perItem*rate[1] : null, fxTimestamp:valid && rate ? rate[0] : null };
}
export function getOpenSeaArchive(type: NftItemType, name: string): OpenSeaArchive | null {
  const id = nftTokenId(type,name);
  if (id === undefined) return null;
  const item = (archive.items as Record<string, RawItem>)[`${type}:${id}`];
  if (!item || item.name !== name || !Array.isArray(item.sales)) return null;
  const all = item.sales.map(normalizeOpenSeaSale).filter((s):s is OpenSeaSale=>s!==null).sort((a,b)=>a.t-b.t || a.tx.localeCompare(b.tx));
  if (!all.length) return null;
  const sales = all.length>200 ? [...all.slice(0,100),...all.slice(-100)] : all;
  return {url:`https://opensea.io/item/polygon/${CONTRACT[type]}/${id}`,complete:item.complete && all.length===item.sales.length,count:all.length,truncated:all.length>200,sales};
}
