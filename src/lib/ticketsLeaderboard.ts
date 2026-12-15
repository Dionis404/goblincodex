import { getCurrentChapter, type ChapterInfo } from './chapters';
import { withTtlCache } from './cache';
import { SFL_API_BASE, fetchSflJsonCached, fetchWithTimeout } from './sflApi';

export interface AuctionWin {
  item_name: string;
  currency: string;
  amount: number;
}

interface Winner extends AuctionWin {
  farm_id: number | null;
}

interface TicketEntry {
  rank: number;
  farm_id: number;
  game_username: string | null;
  tickets: number;
}

interface TicketSnapshot {
  updated_at: string | null;
  leaderboard: TicketEntry[];
}

export async function fetchWinsByFarm(chapter: ChapterInfo, through?: Date) {
  const params = new URLSearchParams({
    start: new Date(chapter.startDate).toISOString(),
    end: through?.toISOString() ?? new Date(chapter.endDate).toISOString(),
  });
  const path = `/api/auctions/winners?${params}`;
  const fetchWinners = async (): Promise<Winner[]> => {
    const res = await fetchWithTimeout(`${SFL_API_BASE}${path}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  };
  const winners = through
    ? await fetchWinners()
    : (await withTtlCache(`sfl-api:${path}`, 5 * 60_000, fetchWinners)).data;

  const winsByFarm = new Map<number, AuctionWin[]>();
  for (const { farm_id, item_name, currency, amount } of winners) {
    if (farm_id == null) continue;
    const wins = winsByFarm.get(farm_id) ?? [];
    wins.push({ item_name, currency, amount });
    winsByFarm.set(farm_id, wins);
  }
  return winsByFarm;
}

export async function loadTicketsLeaderboard(at?: Date) {
  let snapshot: TicketSnapshot;
  if (at) {
    const params = new URLSearchParams({ at: at.toISOString() });
    const res = await fetchWithTimeout(`${SFL_API_BASE}/api/tickets/top500?${params}`, 45_000);
    if (res.status === 404) return { updated_at: null, leaderboard: [], winsUnavailable: false };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    snapshot = await res.json();
  } else {
    snapshot = await fetchSflJsonCached<TicketSnapshot>('/api/tickets/top500');
  }

  const snapshotAt = snapshot.updated_at ? new Date(snapshot.updated_at) : undefined;
  const chapter = at ? (snapshotAt && getCurrentChapter(snapshotAt)) : getCurrentChapter();
  let winsUnavailable = false;
  const winsByFarm = chapter && snapshot.leaderboard?.length
    ? await fetchWinsByFarm(chapter, at ? snapshotAt : undefined).catch((err) => {
        console.error('[tickets-leaderboard] winners fetch error:', err);
        winsUnavailable = true;
        return new Map<number, AuctionWin[]>();
      })
    : new Map<number, AuctionWin[]>();

  return {
    ...snapshot,
    leaderboard: (snapshot.leaderboard ?? []).map((entry) => ({
      ...entry,
      wins: winsByFarm.get(entry.farm_id) ?? [],
    })),
    winsUnavailable,
  };
}
