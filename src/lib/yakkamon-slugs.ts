// Слаги страниц справочника Yakkamon.
//
// Вынесено из yakkamon-nav.ts отдельным модулем без JSX: список нужен и
// клиентскому SearchWidget, а тянуть туда иконки незачем.
// При добавлении раздела обновить здесь, в yakkamon-nav.ts (иконка/заголовок)
// и в astro.config.mjs (YAKKAMON_REFERENCE, для sitemap).

export const YAKKAMON_SLUGS = [
  'navyki',
  'stikhii',
  'zaly',
  'ideal',
  'komanda',
  'ohota',
  'ferma',
  'proizvodstvo',
  'prokachka',
  'progressiya',
  'kontrakty',
  'rynok',
] as const;

export type YakkamonSlug = (typeof YAKKAMON_SLUGS)[number];

const SLUG_SET = new Set<string>(YAKKAMON_SLUGS);

/** Является ли id записью справочника Yakkamon? */
export function isYakkamonSlug(id: string): boolean {
  return SLUG_SET.has(id);
}

// Embeddings from before the section was removed may still exist in the index.
export function isRemovedYakkamonResult(result: { collection: string; entryId: string }): boolean {
  return result.collection === 'yakkamon' && result.entryId === 'nagrady';
}

/** Public URLs use the creature's display name, not internal placeholder IDs. */
export function monSlug(mon: { id: string; name: string | null }) {
  return (mon.name || mon.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || mon.id;
}
export function monPath(mon: { id: string; name: string | null }) {
  return `/yakkamon/mon/${monSlug(mon)}`;
}
