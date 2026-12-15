import type { APIRoute } from 'astro';
import { getCurrentChapter } from '../../lib/chapters';
import { SFL_API_BASE, fetchSflJsonCached, fetchWithTimeout } from '../../lib/sflApi';
import { fetchWinsByFarm } from '../../lib/ticketsLeaderboard';
import { cachedJsonResponse, errorJsonResponse } from '../../lib/cache';

export const prerender = false;

// Агрегатор для блока «Лидерборд билетов» на вкладке главы: топ-500 билетов
// + пометки, кто уже выиграл предметы на аукционах текущей главы (и за что —
// Flower или гемы), + кто вылетел/просел в топе за сутки. Три запроса к
// sfl-api уходят параллельно; браузер кэширует ответ на 5 мин.

interface TopEntry {
  rank: number;
  farm_id: number;
  game_username: string | null;
  tickets: number;
}

export const GET: APIRoute = async () => {
  const chapter = getCurrentChapter();
  if (!chapter) {
    return cachedJsonResponse({ updated_at: null, leaderboard: [], dropped: [], fallen: [] }, true);
  }
  const fetchJson = async (url: string, fallback: unknown) => {
    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      console.error('[api/chapter-leaderboard] fetch error:', url, e);
      return fallback;
    }
  };

  try {
    const [top, winsByFarm, changes] = await Promise.all([
      fetchSflJsonCached('/api/tickets/top500'),
      fetchWinsByFarm(chapter).catch((err) => {
        console.error('[api/chapter-leaderboard] winners fetch error:', err);
        return new Map();
      }),
      fetchJson(`${SFL_API_BASE}/api/tickets/top500/changes?hours=24`, { dropped: [], fallen: [] }),
    ]);

    const leaderboard = ((top.leaderboard ?? []) as TopEntry[]).map((e) => ({
      rank: e.rank,
      farm_id: e.farm_id,
      username: e.game_username,
      tickets: e.tickets,
      wins: winsByFarm.get(e.farm_id) ?? [],
    }));

    return cachedJsonResponse({
      chapter_name: chapter.name,
      updated_at: top.updated_at ?? null,
      leaderboard,
      dropped: changes.dropped ?? [],
      fallen: changes.fallen ?? [],
    }, false, 300);
  } catch (err) {
    return errorJsonResponse(err, '[api/chapter-leaderboard]');
  }
};
