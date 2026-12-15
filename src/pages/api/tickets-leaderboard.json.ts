import type { APIRoute } from 'astro';
import { loadTicketsLeaderboard } from '../../lib/ticketsLeaderboard';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const rawAt = url.searchParams.get('at');
  const at = rawAt === null ? undefined : new Date(rawAt);
  if (at && (!Number.isFinite(at.getTime()) || at.getTime() > Date.now())) {
    return Response.json({ error: 'Invalid snapshot date' }, { status: 400 });
  }

  try {
    return Response.json(await loadTicketsLeaderboard(at));
  } catch (e) {
    console.error('Tickets leaderboard API error:', e);
    return Response.json({ updated_at: null, leaderboard: [] }, { status: 502 });
  }
};
