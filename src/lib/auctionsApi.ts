/**
 * SSR-клиент к sfl-api для расписания аукционов главы.
 * Эндпоинты разрабатываются параллельно в goblin-bot — формат ответа может
 * ещё измениться, тогда донастроим mapAuction ниже.
 */
import { SFL_API_BASE, fetchWithTimeout } from './sflApi';
import { withTtlCache } from './cache';

/** Форма, которую ожидает компонент ChapterAuctions (см. src/components/ChapterAuctions.tsx). */
export interface UiAuction {
  auctionId: string;
  sfl: number;
  supply: number;
  ingredients: Record<string, number>;
  startAt: number;
  endAt: number;
  type: 'collectible' | 'wearable' | 'nft';
  collectible?: string;
  wearable?: string;
  nft?: string;
}

interface ApiAuction {
  auction_id: string;
  item_name: string;
  item_type: string;
  supply: number;
  sfl_price: number;
  ingredients: Record<string, number>;
  start_at: number | string;
  end_at: number | string;
}

export interface AuctionResults {
  my_status: string;
  participant_count: number;
  supply: number;
  leaderboard: unknown[];
}

function toMs(value: number | string): number {
  return typeof value === 'number' ? value : new Date(value).getTime();
}

function mapAuction(a: ApiAuction): UiAuction {
  const type: UiAuction['type'] =
    a.item_type === 'wearable' || a.item_type === 'nft' ? a.item_type : 'collectible';

  const base: UiAuction = {
    auctionId: a.auction_id,
    sfl: a.sfl_price ?? 0,
    supply: a.supply,
    ingredients: a.ingredients ?? {},
    startAt: toMs(a.start_at),
    endAt: toMs(a.end_at),
    type,
  };

  if (type === 'wearable') base.wearable = a.item_name;
  else if (type === 'nft') base.nft = a.item_name;
  else base.collectible = a.item_name;

  return base;
}

/** Пустой массив при ошибке сети/API — страница просто покажет пустое расписание. */
export async function fetchUpcomingAuctions(): Promise<UiAuction[]> {
  try {
    // Короткий TTL: расписание меняется редко, а без кэша этот запрос шёл на
    // каждый рендер вкладки главы.
    const { data } = await withTtlCache('upcoming-auctions', 60 * 1000, async () => {
      const res = await fetchWithTimeout(`${SFL_API_BASE}/api/auctions?upcoming=true`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: ApiAuction[] = await res.json();
      return json.map(mapAuction);
    }, { swr: true });
    return data;
  } catch (e) {
    console.error('[auctionsApi] fetchUpcomingAuctions error:', e);
    return [];
  }
}

const AUCTIONS_TTL_MS = 10 * 60 * 1000; // 10 мин — та же политика, что у catalog-cache.ts

const HISTORY_PAGE_SIZE = 20;

export async function fetchPastAuctions(limit = 100): Promise<UiAuction[]> {
  const load = async () => {
    const auctions = new Map<string, UiAuction>();
    const timeoutMs = limit > 100 ? 15000 : 5000;
    let offset = 0;
    while (offset < limit) {
      const pageSize = Math.min(HISTORY_PAGE_SIZE, limit - offset);
      const res = await fetchWithTimeout(
        `${SFL_API_BASE}/api/auctions?history=true&limit=${pageSize}&offset=${offset}`,
        timeoutMs,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const page: ApiAuction[] = await res.json();
      if (!Array.isArray(page)) throw new Error('unexpected response shape');

      const previousSize = auctions.size;
      for (const auction of page) {
        auctions.set(auction.auction_id, mapAuction(auction));
      }
      if (page.length < pageSize || auctions.size === previousSize) break;
      offset += page.length;
    }
    return [...auctions.values()];
  };

  try {
    const { data } = await withTtlCache(`past-auctions-${limit}`, AUCTIONS_TTL_MS, load, { swr: true });
    return data;
  } catch (e) {
    console.error('[auctionsApi] fetchPastAuctions error:', e);
    return [];
  }
}

/**
 * Аукционы, чей startAt попадает в [startMs, endMs) — для страницы конкретной
 * главы (src/lib/chapters.ts). API не фильтрует по датам, поэтому загружаем
 * историю постранично и фильтруем её по дате начала.
 *
 * Включает и завершённые (fetchPastAuctions), и предстоящие/активные
 * (fetchUpcomingAuctions) — нужно для текущей главы, где часть аукционов уже
 * прошла, а часть ещё впереди; для прошлых глав fetchUpcomingAuctions просто
 * вернёт пустой список (там всё уже в истории).
 */
export async function fetchAuctionsInRange(startMs: number, endMs: number, limit = 5000): Promise<UiAuction[]> {
  const [past, upcoming] = await Promise.all([fetchPastAuctions(limit), fetchUpcomingAuctions()]);
  const byId = new Map<string, UiAuction>();
  [...past, ...upcoming].forEach(a => byId.set(a.auctionId, a));
  return [...byId.values()].filter(a => a.startAt >= startMs && a.startAt < endMs);
}

/** Предстоящие и завершённые аукционы главы одним списком — для единого расписания. */
export async function fetchAllAuctions(): Promise<UiAuction[]> {
  const [upcoming, past] = await Promise.all([fetchUpcomingAuctions(), fetchPastAuctions()]);
  const byId = new Map<string, UiAuction>();
  [...upcoming, ...past].forEach(a => byId.set(a.auctionId, a));
  return [...byId.values()];
}

/** null означает "результатов пока нет" (404) — это не ошибка. */
export async function fetchAuctionResults(auctionId: string): Promise<AuctionResults | null> {
  try {
    const res = await fetchWithTimeout(`${SFL_API_BASE}/api/auctions/${encodeURIComponent(auctionId)}/results`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as AuctionResults;
  } catch (e) {
    console.error('[auctionsApi] fetchAuctionResults error:', e);
    return null;
  }
}
