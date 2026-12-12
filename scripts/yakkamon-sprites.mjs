#!/usr/bin/env node
/**
 * Downloads Yakkamon sprite art into the site's public folder so the pages do
 * not hotlink the game's CDN.
 *
 * Only the 24 released species have art; the remaining 36 are unreleased slots
 * the game has not drawn yet, so they get no icon and the UI shows a silhouette.
 *
 * Output: public/sprites/yakkamon/species/<id>.webp
 *
 * Usage: node scripts/yakkamon-sprites.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'sprites', 'yakkamon', 'species');
const ORIGIN = 'https://yakkamon.com/images/monsters/static/';
const VARIANT_ORIGIN = 'https://yakkamon.com/images/monsters/variants/static/';
const VARIANTS = [2, 3, 4, 5];
const MANIFEST = join(ROOT, 'data', 'yakkamon', 'world', 'sprites.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

const species = JSON.parse(readFileSync(join(ROOT, 'data', 'yakkamon', 'species.json'), 'utf8'));

mkdirSync(OUT, { recursive: true });

const results = [];
let downloaded = 0, cached = 0, missing = 0;

for (const s of species) {
  const file = `${s.id}.webp`;
  const dest = join(OUT, file);
  // The art is keyed by species id with a `_1` stage suffix.
  const url = `${ORIGIN}${s.id}_1.webp`;

  if (existsSync(dest) && statSync(dest).size > 100) {
    cached++;
    results.push({ id: s.id, file, ok: true, bytes: statSync(dest).size, cached: true });
    continue;
  }

  try {
    const res = await fetch(url, { headers: { 'user-agent': UA } });
    const type = res.headers.get('content-type') ?? '';
    const buf = Buffer.from(await res.arrayBuffer());
    // The SPA fallback answers 200 with HTML, so require a real image.
    if (!res.ok || !type.startsWith('image/') || buf.length < 100) {
      missing++;
      results.push({ id: s.id, ok: false, reason: `no art (${res.status} ${type || 'n/a'})` });
      continue;
    }
    writeFileSync(dest, buf);
    downloaded++;
    results.push({ id: s.id, file, ok: true, bytes: buf.length });
  } catch (e) {
    missing++;
    results.push({ id: s.id, ok: false, reason: String(e.message ?? e) });
  }
}

const variants = {};
for (const { id, ok } of results) {
  if (!ok) continue;
  const available = await Promise.all(VARIANTS.map(async (variant) => {
    const file = `${id}_v${variant}.webp`;
    const dest = join(OUT, file);
    if (existsSync(dest) && statSync(dest).size > 100) return variant;

    try {
      const res = await fetch(`${VARIANT_ORIGIN}${id}_1_v${variant}.webp`, { headers: { 'user-agent': UA } });
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/webp')) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100) return null;
      writeFileSync(dest, buf);
      return variant;
    } catch (error) {
      console.warn(`${file}: ${error.message}`);
      return null;
    }
  }));
  const availableVariants = available.filter((variant) => variant !== null);
  if (availableVariants.length) variants[id] = availableVariants;
}

writeFileSync(MANIFEST, JSON.stringify({
  note: 'Спрайты статичных Яккамонов, скачанные из клиента игры. Есть только у вышедших видов; у неанонсированных слотов арта нет — интерфейс показывает силуэт.',
  source: ORIGIN,
  withArt: results.filter((r) => r.ok).length,
  withoutArt: results.filter((r) => !r.ok).length,
  sprites: results,
  variants,
}, null, 1));

console.log(`downloaded ${downloaded}, cached ${cached}, no art ${missing}`);
console.log(`manifest written: data/yakkamon/world/sprites.json`);
