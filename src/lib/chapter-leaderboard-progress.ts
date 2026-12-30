/** Collector's latest public ticket-leaderboard progression snapshot. */
export interface TopPlayerProgress {
  farm_id: string | number;
  ascension: number | null;
  experience_known: boolean;
  updated_at: string | Date;
}
export interface ChapterAscension {
  ascension: number | null;
  ascension_updated_at: string | null;
}
export function chapterAscensions(rows: readonly TopPlayerProgress[]): Map<number, ChapterAscension> {
  const result = new Map<number, ChapterAscension>();
  for (const row of rows) {
    const id = Number(row.farm_id);
    if (!Number.isSafeInteger(id) || id < 1) continue;
    const a = row.ascension;
    const at = new Date(row.updated_at).getTime();
    // Older/missing leaderboard progression can default to zero in the collector.
    // An observed positive ascension is valid even if XP is absent; zero requires XP.
    if (typeof a !== 'number' || !Number.isSafeInteger(a) || a < 0 || (a === 0 && !row.experience_known) || !Number.isFinite(at)) continue;
    result.set(id, { ascension: a, ascension_updated_at: new Date(at).toISOString() });
  }
  return result;
}
