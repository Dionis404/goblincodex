#!/usr/bin/env node
/**
 * Official Russian localisation for the Yakkamon datasets.
 *
 * The game ships six locale catalogues (`locales/<tag>-<hash>.js`), loaded
 * lazily via a dynamic import that the asset crawler never follows. This script
 * fetches the Russian one and attaches official translations to every entity we
 * publish, so the site can show RU/EN without us inventing names.
 *
 * Keys in the catalogue are the English source strings exactly as they appear in
 * code; some are disambiguated with a `|context` suffix (e.g. `Common|Yakkamon
 * rarity`), so lookups fall back from the contextual key to the bare one.
 *
 * Output: data/yakkamon/i18n/ru.json  (entity id -> { ru })
 *         plus `nameRu` / `descriptionRu` fields merged into the source JSON.
 *
 * Usage: node scripts/yakkamon-i18n.mjs
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, '_yakkamon_raw');
const OUT = join(ROOT, 'data', 'yakkamon');
const ORIGIN = 'https://yakkamon.com/assets/';

// Hash changes when the game rebuilds; resolved dynamically when missing.
const LOCALE_HINT = 'locales/ru-xGPHxe8F.js';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

/** Locate the current Russian catalogue filename in the main bundle. */
function findLocaleFile() {
  const main = readFileSync(join(RAW, 'main-CY43W-hD.js'), 'utf8');
  const m = /"(\.\/locales\/ru-[A-Za-z0-9_-]+\.js)":\(\)=>/.exec(main);
  return m ? m[1].replace('./', '') : LOCALE_HINT;
}

async function ensureLocale() {
  const file = findLocaleFile();
  const local = join(RAW, file.split('/').pop());
  if (existsSync(local)) return { file, local };
  const res = await fetch(ORIGIN + file, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`${res.status} fetching ${file}`);
  const text = await res.text();
  writeFileSync(local, text);
  console.log(`downloaded ${file} (${text.length} bytes)`);
  return { file, local };
}

/**
 * Look a key up in the catalogue. Contextual keys (`Word|context`) are
 * preferred so the right sense wins, then the bare key.
 */
function makeLookup(dict) {
  const norm = (s) => String(s ?? '').trim();
  return (text, ...contexts) => {
    const t = norm(text);
    if (!t) return null;
    for (const ctx of contexts) {
      const v = dict[`${t}|${ctx}`];
      if (typeof v === 'string') return v;
    }
    const v = dict[t];
    return typeof v === 'string' ? v : null;
  };
}

async function main() {
  const { local } = await ensureLocale();
  const dict = (await import(pathToFileURL(local).href)).default;
  const t = makeLookup(dict);
  console.log(`dictionary entries: ${Object.keys(dict).length}`);

  mkdirSync(join(OUT, 'i18n'), { recursive: true });

  // ---- species -----------------------------------------------------------
  const speciesPath = join(OUT, 'species.json');
  const species = JSON.parse(readFileSync(speciesPath, 'utf8'));
  let sName = 0;
  for (const s of species) {
    s.nameRu = s.name ? t(s.name) : null;
    if (s.nameRu) sName++;
    // Type label and the descriptive fields the game also translates.
    s.typeRu = t(s.type, 'type') ?? t(cap(s.type));
    s.rarityRu = t(cap(s.rarity), 'Yakkamon rarity') ?? t(cap(s.rarity));
    s.activityRu = s.activityPattern === 'nocturnal' ? (t('Nocturnal') ?? 'Ночной') : (t('Diurnal') ?? 'Дневной');
  }
  writeFileSync(speciesPath, JSON.stringify(species, null, 1));
  console.log(`species: ${sName}/${species.filter((s) => s.name).length} names translated`);

  // ---- skills ------------------------------------------------------------
  const skillsPath = join(OUT, 'skills.json');
  const skills = JSON.parse(readFileSync(skillsPath, 'utf8'));
  let kName = 0, kDesc = 0;
  for (const s of skills) {
    s.nameRu = t(s.name);
    s.descriptionRu = t(s.description);
    s.typeRu = t(s.type, 'type') ?? t(cap(s.type));
    s.rarityRu = t(cap(s.rarity), 'Yakkamon rarity') ?? t(cap(s.rarity));
    if (s.nameRu) kName++;
    if (s.descriptionRu) kDesc++;
  }
  writeFileSync(skillsPath, JSON.stringify(skills, null, 1));
  console.log(`skills: ${kName}/${skills.length} names, ${kDesc}/${skills.length} descriptions`);

  // ---- world datasets ----------------------------------------------------
  const worldDir = join(OUT, 'world');
  const world = (f) => JSON.parse(readFileSync(join(worldDir, f), 'utf8'));
  const saveWorld = (f, data) => writeFileSync(join(worldDir, f), JSON.stringify(data, null, 1));

  // Types: the chart keys are lowercase ids, labels live under capitalised keys.
  const types = world('types.json');
  types.labels = {};
  for (const ty of types.types) {
    types.labels[ty] = { en: cap(ty), ru: t(cap(ty), 'type') ?? t(ty) };
  }
  if (types.autoattacks) {
    for (const [el, atk] of Object.entries(types.autoattacks)) {
      atk.nameRu = t(atk.name);
      if (atk.element) atk.elementRu = t(cap(atk.element));
    }
  }
  saveWorld('types.json', types);

  // Resources, crops, feed. The raw ids are camelCase (`clayBrick`, `psycrop`)
  // while the catalogue keys are display names, so map id -> display name first.
  const RESOURCE_LABEL = {
    wood: 'Wood', berry: 'Berry', stone: 'Stone', lumber: 'Lumber', ore: 'Ore',
    grass: 'Grass', psycrop: 'Psycrops', firefruit: 'Firefruit', water: 'Water',
    clay: 'Clay', chargrass: 'Chargrass', clayBrick: 'Clay Brick',
    rockfruit: 'Rockfruit', crystalcrop: 'Crystal Crops', embercrop: 'Embercrop',
    coin: 'Coins',
  };
  const resources = world('resources.json');
  resources.labels = {};
  for (const r of resources.resources) {
    const en = RESOURCE_LABEL[r] ?? cap(r);
    resources.labels[r] = { en, ru: t(en) ?? t(cap(r)) };
  }
  for (const [id, c] of Object.entries(resources.crops)) {
    const en = String(c.name).replace('|crop', '');
    c.nameRu = t(en, 'crop') ?? RESOURCE_LABEL[c.resource] ? (t(RESOURCE_LABEL[c.resource]) ?? t(en)) : t(en);
  }
  saveWorld('resources.json', resources);

  // Crafting recipes and their outputs.
  const crafting = world('crafting.json');
  for (const r of Object.values(crafting.recipes)) {
    r.nameRu = t(r.name);
    r.descriptionRu = t(r.description);
  }
  saveWorld('crafting.json', crafting);

  // Feeding.
  const feeding = world('feeding.json');
  for (const f of Object.values(feeding.foods)) f.nameRu = t(f.name);
  saveWorld('feeding.json', feeding);

  // Bait / snacks.
  const bait = world('bait.json');
  for (const s of Object.values(bait.snacks)) s.nameRu = t(s.name);
  saveWorld('bait.json', bait);

  // Battle items.
  const battle = world('battle.json');
  for (const it of Object.values(battle.items)) {
    it.nameRu = t(it.name);
    it.blurbRu = t(it.blurb);
  }
  saveWorld('battle.json', battle);

  // Dojo challenges.
  const dojo = world('dojo.json');
  for (const c of Object.values(dojo.challenges)) {
    c.nameRu = t(c.name);
    c.blurbRu = t(c.blurb);
  }
  saveWorld('dojo.json', dojo);

  // Contracts — the biggest translation win: 219 names + descriptions + asks.
  const contracts = world('contracts.json');
  let cName = 0, cDesc = 0;
  for (const c of Object.values(contracts.contracts)) {
    c.nameRu = t(c.name);
    c.descriptionRu = t(c.description);
    if (c.nameRu) cName++;
    if (c.descriptionRu) cDesc++;
  }
  saveWorld('contracts.json', contracts);
  console.log(`contracts: ${cName} names, ${cDesc} descriptions`);

  // Gyms and zones.
  const gyms = world('gyms.json');
  for (const g of Object.values(gyms.gyms)) {
    g.nameRu = t(g.name);
    for (const b of g.battles) for (const m of b.team ?? []) {
      if (m.species) m.speciesRu = t(cap(m.species));
    }
  }
  saveWorld('gyms.json', gyms);

  // World: ground names and descriptions.
  const w = world('world.json');
  for (const g of Object.values(w.grounds)) {
    g.nameRu = t(g.name);
    g.descriptionRu = t(g.description);
  }
  for (const id of Object.keys(w.grounds)) {
    // Zone display names come from the type-free "Safari Zone" style keys.
  }
  saveWorld('world.json', w);

  // Progression: rarity and archetype labels.
  const progression = world('progression.json');
  progression.labels = {
    rarity: {}, archetype: {}, time: {},
  };
  for (const r of progression.rarityOrder) {
    progression.labels.rarity[r] = { en: cap(r), ru: t(cap(r), 'Yakkamon rarity') ?? t(cap(r)) };
  }
  for (const a of Object.keys(progression.archetypes)) {
    const en = a === 'glassCannon' ? 'Glass Cannon' : cap(a);
    progression.labels.archetype[a] = { en, ru: t(en) };
  }
  saveWorld('progression.json', progression);

  // Jobs.
  const jobsPath = join(OUT, 'jobs.json');
  const jobs = JSON.parse(readFileSync(jobsPath, 'utf8'));
  for (const j of Object.values(jobs.jobs)) j.nameRu = t(j.name);
  writeFileSync(jobsPath, JSON.stringify(jobs, null, 1));

  // ---- a compact standalone RU catalogue for the site --------------------
  // The pages need one file to look up any label without loading every dataset.
  const catalogue = {
    note: 'Официальный русский перевод из клиента игры. Источник — locales/ru-*.js, загружается лениво и не попадал в общий обход ассетов.',
    source: 'locales/ru-*.js',
    dictEntries: Object.keys(dict).length,
    types: types.labels,
    rarities: progression.labels.rarity,
    archetypes: progression.labels.archetype,
    resources: resources.labels,
    jobs: Object.fromEntries(Object.entries(jobs.jobs).map(([id, j]) => [id, { en: j.name, ru: j.nameRu }])),
  };
  writeFileSync(join(OUT, 'i18n', 'ru.json'), JSON.stringify(catalogue, null, 1));

  // Raw dictionary too, so pages can translate anything we did not enumerate.
  writeFileSync(join(OUT, 'i18n', 'dictionary-ru.json'), JSON.stringify(dict, null, 0));
  console.log(`wrote i18n/ru.json and i18n/dictionary-ru.json (${Object.keys(dict).length} keys)`);
}

const cap = (s) => (s ? String(s)[0].toUpperCase() + String(s).slice(1) : s);

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
