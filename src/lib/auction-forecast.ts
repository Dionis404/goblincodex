import { CHAPTERS } from './chapters';
import legacy from '../data/legacy-auctions.json';

export type ForecastItemType = 'collectible' | 'wearable' | 'nft';
export interface SupplyCap { name: string; total: number; updatedAt: string }
export interface ForecastLot {
  id: string; name: string; type: string; supply: number; startAt: number; endAt: number;
}
export interface ChapterDrop { order: number; name: string; lots: number; supply: number; upcoming: number }
export interface ForecastRow {
  name: string; type: ForecastItemType; total: number; ended: number; upcoming: number;
  remaining: number; likelyAvailable: { min: number; max: number }; possibleTeamReserve: boolean; lowReturnLikelihood: boolean; chapters: ChapterDrop[]; pastChapters: number[]; lastChapter: number | null;
  gaps: number[]; window: { from: number; to: number } | null;
  legacyOnly: boolean; knownLots: number;
}
const isType = (type: string): type is ForecastItemType => ['collectible','wearable','nft'].includes(type);
export const TEAM_RESERVE_RANGE = { min:5, max:10 } as const;
// A small residual is not necessarily a team reserve. In practice even
// an estimated 11–20 copies after reserve may never be offered again.
export const LOW_RETURN_REMAINDER = 20;
export function lowReturnLikelihood(remaining:number,type:ForecastItemType) {
  return type!=='nft' && availabilityAfterReserve(remaining,type).max<=LOW_RETURN_REMAINDER;
}
type BonusCatalogEntry = { name:string; type:string; sprite:string|null; boosts: { shortDescriptionRu?:string|null; shortDescription?:string|null; isDebuff:boolean }[] };
/** Only active, described gameplay bonuses from the catalog qualify. Keep
 * any associated drawbacks visible, but do not promote debuff-only items. */
export function auctionBonusIndex(catalog:BonusCatalogEntry[]) {
  const index = new Map<string,{sprite:string|null; boosts:string[]}>();
  for (const item of catalog) {
    const effects = item.boosts.map(b=>({text:b.shortDescriptionRu?.trim()||b.shortDescription?.trim()||'',negative:b.isDebuff})).filter(b=>b.text);
    if (effects.some(b=>!b.negative)) index.set(item.type+':'+item.name,{sprite:item.sprite,boosts:effects.map(b=>b.text)});
  }
  return index;
}
export function availabilityAfterReserve(remaining:number,type:ForecastItemType) {
  // The customary reserve is a player-observed heuristic, not official data.
  // NFT eggs have a separate issuance schedule; do not assume the same reserve.
  return type==='nft' ? {min:remaining,max:remaining} : {min:Math.max(0,remaining-TEAM_RESERVE_RANGE.max),max:Math.max(0,remaining-TEAM_RESERVE_RANGE.min)};
}
const int = (v: number) => Number.isSafeInteger(v) && v > 0;
const chapterAt = (time: number) => CHAPTERS.find(c => time >= Date.parse(c.startDate) && time < Date.parse(c.endDate));
const lotValid = (a: ForecastLot) => !!a.id && !!a.name && isType(a.type) && int(a.supply) &&
  Number.isFinite(a.startAt) && Number.isFinite(a.endAt) && a.endAt > a.startAt;
const identity = (a: ForecastLot) => JSON.stringify([a.type, a.name, a.startAt]);

export function legacyForecastLots(): ForecastLot[] {
  return legacy.items.map(a => ({
    id: 'legacy:' + [a.type, a.tokenId, a.startAt].join(':'),
    name: a.name, type: a.type, supply: a.supply, startAt: Date.parse(a.startAt),
    endAt: Date.parse(a.startAt) + a.durationMinutes * 60_000,
  }));
}

/** Cap minus all known lots (not actual ownership or a promise to release).
 * Prefer the current game record if the same historical lot appears twice.
 * Historical gaps are between DIFFERENT chapters, not individual drops.
 */
export function analyzeAuctionForecast(caps: SupplyCap[], live: ForecastLot[], archive: ForecastLot[], now: number, eligibleItems?: ReadonlySet<string>) {
  const capByName = new Map(caps.filter(a => a.name && int(a.total) && Number.isFinite(Date.parse(a.updatedAt)))
    .map(a => [a.name, a]));
  const liveById = new Map(live.filter(lotValid).map(a => [a.id, a]));
  const liveKeys = new Set([...liveById.values()].map(identity));
  const historical = new Map<string, ForecastLot>();
  for (const a of archive.filter(lotValid)) if (!liveKeys.has(identity(a))) historical.set(identity(a), a);
  const known = [...historical.values(), ...liveById.values()];
  const items = new Map<string, ForecastLot[]>();
  for (const lot of known) {
    if (!capByName.has(lot.name)) continue;
    const list = items.get(lot.name) ?? [];
    list.push(lot); items.set(lot.name, list);
  }
  const current = chapterAt(now)?.order ?? null;
  const rows: ForecastRow[] = [];
  let exhausted = 0, inconsistent = 0, unmatched = 0, nonLimited = 0, noConfirmedBonus = 0;
  const allGaps: number[] = [];
  let recurring = 0;
  for (const [name, cap] of capByName) {
    // Giant placeholder caps are not a meaningful limited-edition forecast
    // (e.g. Gem/Beta Bear/Trial Tee in the game's public totalSupply).
    if (cap.total >= 1_000_000) { nonLimited++; continue; }
    const lots = items.get(name);
    if (!lots?.length) { unmatched++; continue; }
    const types = new Set(lots.map(a => a.type));
    if (types.size !== 1) { inconsistent++; continue; }
    const type = lots[0].type as ForecastItemType;
    if (eligibleItems && !eligibleItems.has(type+':'+name)) { noConfirmedBonus++; continue; }
    const ended = lots.filter(a => a.endAt <= now).reduce((s,a) => s+a.supply,0);
    const upcoming = lots.filter(a => a.endAt > now).reduce((s,a) => s+a.supply,0);
    const remaining = cap.total - ended - upcoming;
    if (remaining < 0) { inconsistent++; continue; }
    const drops = new Map<number, ChapterDrop>();
    const past = new Set<number>();
    for (const a of lots) {
      const c = chapterAt(a.startAt);
      if (!c) continue;
      const d = drops.get(c.order) ?? { order: c.order, name: c.name, lots: 0, supply: 0, upcoming: 0 };
      d.lots++; d.supply += a.supply;
      if (a.endAt > now) d.upcoming += a.supply;
      if (a.startAt <= now) past.add(c.order);
      drops.set(c.order,d);
    }
    const pastChapters = [...past].sort((a,b)=>a-b);
    const gaps = pastChapters.slice(1).map((a,i)=>a-pastChapters[i]);
    if (gaps.length) { recurring++; allGaps.push(...gaps); }
    if (!remaining) { exhausted++; continue; }
    const chapters = [...drops.values()].sort((a,b)=>a.order-b.order);
    const lastChapter = pastChapters.at(-1) ?? null;
    // Announced later drops already reduce the residual; anchor the forecast
    // after their chapter, not before them. Future drops never train the cadence.
    // With just one gap the window is explicitly a low-evidence scenario.
    const latestAnnounced = chapters.at(-1)?.order ?? lastChapter;
    const lowReturn = lowReturnLikelihood(remaining,type);
    const window = !lowReturn && gaps.length && latestAnnounced !== null
      ? { from: latestAnnounced + Math.min(...gaps), to: latestAnnounced + Math.max(...gaps) } : null;
    rows.push({ name, type, total:cap.total, ended, upcoming, remaining,
      likelyAvailable:availabilityAfterReserve(remaining,type), possibleTeamReserve:type!=='nft'&&remaining<=TEAM_RESERVE_RANGE.max, lowReturnLikelihood:lowReturn,
      chapters, pastChapters, lastChapter,
      gaps, window, legacyOnly: !lots.some(a=>liveById.has(a.id)), knownLots: lots.length });
  }
  const frequency = Object.entries(allGaps.reduce<Record<number,number>>((acc,gap)=>{
    acc[gap]=(acc[gap]??0)+1; return acc;
  },{})).map(([gap,count])=>({gap:Number(gap),count})).sort((a,b)=>a.gap-b.gap);
  const sorted = [...allGaps].sort((a,b)=>a-b);
  const mid = Math.floor(sorted.length/2);
  const medianGap = sorted.length ? (sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2) : null;
  rows.sort((a,b)=>Number(a.lowReturnLikelihood)-Number(b.lowReturnLikelihood) || Number(b.gaps.length>0)-Number(a.gaps.length>0) ||
    b.gaps.length-a.gaps.length || b.remaining-a.remaining || a.name.localeCompare(b.name));
  return { rows, current, caps:capByName.size, exhausted, inconsistent, unmatched, nonLimited, noConfirmedBonus,
    stats:{ recurring, repeats:allGaps.length, medianGap, frequency },
    liveLots:liveById.size, archiveLots:archive.filter(lotValid).length,
    updatedAt:[...capByName.values()].map(x=>x.updatedAt).sort().at(0)??null };
}
