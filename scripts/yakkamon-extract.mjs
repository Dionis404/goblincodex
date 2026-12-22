#!/usr/bin/env node
/**
 * Yakkamon data extractor.
 *
 * Pulls the game's static catalogs out of the client bundles served at
 * https://yakkamon.com/assets/ and writes them as plain JSON/CSV.
 *
 * Where each piece comes from:
 *   config-CBGBpP5f.js   species stats  -> exported table `S` (built by calls, so read via import)
 *                        learnsets     -> module-local literals `j`, `fr`, `et` (plain data, parsed as text)
 *   catalog-BxLwRDDX.js  every skill   -> exported table `a` (battle + work already merged by the module)
 *   main-CY43W-hD.js     display names, because species keys are internal ids
 *
 * Usage:
 *   node scripts/yakkamon-extract.mjs            # download into _yakkamon_raw/, then extract
 *   node scripts/yakkamon-extract.mjs --offline  # reuse an existing _yakkamon_raw/
 *
 * Output: data/yakkamon/*.json and data/yakkamon/*.csv
 */

import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, '_yakkamon_raw');
const OUT = join(ROOT, 'data', 'yakkamon');
const ORIGIN = 'https://yakkamon.com';
const ASSETS = `${ORIGIN}/assets/`;

// Entry chunk of /play; it carries the Vite dependency map we crawl from.
const ENTRY = 'play-CE0Kl5Ju.js';
const OFFLINE = process.argv.includes('--offline');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

// ---------------------------------------------------------------- fetching

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

/**
 * The entry chunk lists every asset the app may pull in its Vite dep map,
 * so one pass over that file plus a regex sweep of each downloaded chunk
 * collects the whole client.
 */
async function download() {
  mkdirSync(RAW, { recursive: true });
  const queue = [ENTRY];
  const seen = new Set();
  const nameRe = /["'](?:\.\/)?([A-Za-z0-9_\-.]+\.(?:js|css))["']/g;

  while (queue.length) {
    const name = queue.shift();
    if (seen.has(name)) continue;
    seen.add(name);

    const body = await fetchText(ASSETS + name);
    writeFileSync(join(RAW, name), body);
    process.stdout.write(`  ${name} (${body.length} bytes)\n`);

    for (const m of body.matchAll(nameRe)) {
      if (!seen.has(m[1])) queue.push(m[1]);
    }
  }
  console.log(`Downloaded ${seen.size} chunks into _yakkamon_raw/`);
}

const loadRaw = (name) => {
  const p = join(RAW, name);
  if (!existsSync(p)) throw new Error(`missing ${p}; run once without --offline`);
  return readFileSync(p, 'utf8');
};

// ------------------------------------------------------------- text parsing

/** Read a balanced `{...}` / `[...]` literal that starts at `open`. */
function readLiteral(src, open) {
  const closer = src[open] === '{' ? '}' : ']';
  let depth = 0, inStr = null, esc = false;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === src[open]) depth++;
    else if (c === closer && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error(`unterminated literal at ${open}`);
}

/**
 * Bundle literals are plain JSON apart from unquoted keys, so quoting the
 * keys lets JSON.parse handle them. Only used for tables that are not
 * exported (learnsets), never for tables built by function calls.
 */
function parseLiteral(src, marker) {
  const at = src.indexOf(marker);
  if (at < 0) throw new Error(`marker not found: ${marker}`);
  const literal = readLiteral(src, src.indexOf('{', at));
  const quoted = literal.replace(/([{,]\s*)([A-Za-z_$][\w$-]*)(\s*:)/g, '$1"$2"$3');
  return JSON.parse(quoted);
}

function parseSpeciesNames(mainSrc) {
  const at = mainSrc.indexOf('Twe={');
  if (at < 0) throw new Error('species name table not found');
  const literal = readLiteral(mainSrc, mainSrc.indexOf('{', at));
  const names = {};
  for (const m of literal.matchAll(/(?:^|[,{])\s*([A-Za-z0-9_$]+)\s*:\s*A\("([^"]*)"\)/g)) {
    names[m[1]] = m[2];
  }
  return names;
}

/**
 * Type jobs ("specialisations"): every species type unlocks one innate job at a
 * fixed level, separate from the skill catalog. Fire cooks, normal hauls, and
 * so on. Lives in the `nodes` chunk as three tables: the job list, the
 * type -> job/level unlock map, and the level milestones.
 */
function parseJobs(nodesSrc) {
  const decl = nodesSrc.indexOf('const te={regen:');
  if (decl < 0) throw new Error('job table not found');

  // te entries look like `regen:{name:a("Regenerate"),opensBy:"type"}`; the
  // wrapped a() call is why this one is read with a regex instead of JSON.
  const teLit = readLiteral(nodesSrc, nodesSrc.indexOf('{', decl));
  const jobs = {};
  for (const m of teLit.matchAll(/([A-Za-z0-9_$]+):\{name:a\("([^"]+)"\),opensBy:"([^"]+)"\}/g)) {
    jobs[m[1]] = { id: m[1], name: m[2], opensBy: m[3] };
  }

  const unlocks = parseLiteral(nodesSrc, 'g={normal:[{job:"haul"');
  // `S` is an array, but parseLiteral grabs the first `{`; wrap it back.
  const milestonesRaw = nodesSrc.indexOf('S=[{level:5');
  const milestonesLiteral = readLiteral(nodesSrc, nodesSrc.indexOf('[', milestonesRaw));
  const milestones = JSON.parse(
    milestonesLiteral.replace(/([{,]\s*)([A-Za-z_$][\w$-]*)(\s*:)/g, '$1"$2"$3')
  );

  // Flatten type -> job/level into per-job lists for easier reading.
  const byJob = {};
  for (const [type, list] of Object.entries(unlocks)) {
    for (const entry of list) {
      if (!byJob[entry.job]) byJob[entry.job] = [];
      byJob[entry.job].push({ type, level: entry.level });
    }
  }
  return { jobs, unlocks, byJob, milestones };
}

// ------------------------------------------------------------------ output

const JOB_RU = { work: 'любая работа', gather: 'добыча', farm: 'ферма', irrigate: 'полив', rest: 'отдых', idle: 'безделье', social: 'общение' };
const WHO_RU = { all: 'все', others: 'остальные', self: 'сам' };

/** Render one work rule as a short phrase, e.g. "ферма: +25% скорости". */
function renderRule(rule) {
  const e = rule.effect ?? {};
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
  const job = rule.when?.job && rule.when.job !== 'work' ? `${JOB_RU[rule.when.job] ?? rule.when.job}: ` : '';
  const mins = (ms) => (ms >= 60000 ? `${Math.round(ms / 60000)} мин` : `${Math.round(ms / 1000)} с`);

  let text;
  switch (e.kind) {
    case 'speed': text = `${sign(e.percent ?? 0)}% скорости`; break;
    case 'speed_multiplier': text = `скорость ×${e.times ?? '?'}`; break;
    case 'speed_per_hour': text = `${sign(e.percent ?? 0)}% скорости за час (макс. ${e.max ?? '?'}%)`; break;
    case 'stamina_cost': text = `расход выносливости ${sign(e.percent ?? 0)}%`; break;
    case 'stamina_free': text = `${e.percent ?? 100}% шанс не тратить выносливость`; break;
    case 'output_multiplier': text = `выработка ×${e.times ?? '?'}`; break;
    case 'bonus_flat': text = `${sign(e.amount ?? 0)} к выработке`; break;
    case 'bonus_per': text = `бонус за каждые ${e.every ?? '?'} ${e.count ?? ''}`.trim(); break;
    case 'bonus_chance': text = `${e.percent ?? '?'}% шанс получить ${sign(e.amount ?? 1)}`; break;
    case 'regain_chance': text = `${e.percent ?? '?'}% шанс вернуть ${e.gain ?? 1} чанк(а) выносливости`; break;
    case 'regain_every': text = `вернуть ${e.gain ?? 1} чанк(а) выносливости за каждые ${e.actions ?? '?'} действий`; break;
    case 'pulse_regain': text = `восстановление выносливости: ${sign(e.percent ?? 0)}%${e.gain ? `, +${e.gain}` : ''}${e.everyMs ? ` каждые ${mins(e.everyMs)}` : ''}`; break;
    case 'pulse_find': text = `${e.percent ?? '?'}% найти ${(e.finds ?? []).join('/')} каждые ${e.everyMs ? mins(e.everyMs) : '?'}`; break;
    case 'node_recharge': text = `ноды восстанавливаются ×${e.times ?? '?'} быстрее`; break;
    case 'rest_bonus_slots': text = `+${e.slots ?? '?'} чанк(а) выносливости${e.forMs ? ` на ${mins(e.forMs)}` : ''}`; break;
    case 'sleep_anywhere': text = 'может спать где угодно'; break;
    case 'social_job': text = 'может работать в паре (социальная работа)'; break;
    case 'social_gain': text = `общение даёт ${e.gain === 'full' ? 'полный' : e.gain} эффект`; break;
    case 'meal_slots': text = `${e.slots ?? '?'} доп. слота под ${e.feed ?? 'еду'}`; break;
    case 'snack': text = `может перекусывать: ${e.resource ?? '?'}`; break;
    case 'fed_stacks': text = `до ${e.max ?? '?'} стаков сытости`; break;
    case 'second_wind': text = 'второе дыхание'; break;
    default: text = `${e.kind ?? '?'}`;
  }

  // Conditions beyond the job itself.
  const extra = [];
  if (rule.when?.time) extra.push(rule.when.time === 'night' ? 'ночью' : 'днём');
  if (rule.when?.resource) extra.push(`ресурс: ${rule.when.resource}`);
  const WHILE_RU = { site_shared: 'на общей работе', alone_on_job_kind: 'в одиночку', night: 'ночью' };
  if (rule.when?.while?.kind) extra.push(WHILE_RU[rule.when.while.kind] ?? rule.when.while.kind);

  let reach = '';
  if (rule.reach) {
    const who = WHO_RU[rule.reach.who] ?? rule.reach.who;
    const doing = rule.reach.doing ? ` (${JOB_RU[rule.reach.doing] ?? rule.reach.doing})` : '';
    const type = rule.reach.type ? `, тип: ${rule.reach.type}` : '';
    const same = rule.reach.sameJob ? ', на той же работе'
      : rule.reach.sameJobType ? ', на работе того же вида' : '';
    reach = ` — действует на: ${who}${doing}${type}${same}`;
  }
  return `${job}${text}${extra.length ? ` (${extra.join(', ')})` : ''}${reach}`;
}

function summariseWork(s) {
  const rules = s.work?.rules;
  if (!rules?.length) return null;
  return rules.map(renderRule).join('; ');
}

/** Render the battle payload as "25 dmg ×2" style text. */
function summariseBattle(s) {
  const fx = s.duel?.fx;
  if (!fx?.length) return null;
  const WHO_RU = { self: 'сам', target: 'цель', allies: 'союзники', enemies: 'враги', everyone: 'все', all: 'все', attacker: 'атакующий' };
  // Named sources the game refers to instead of a literal number.
  const SOURCE_RU = {
    hp_lost: 'потерянное HP', hp_tenth: '1/10 макс. HP', current_def: 'текущая ЗАЩ',
    current_atk: 'текущая АТК', current_hp: 'текущее HP', max_hp: 'макс. HP',
    missing_hp: 'недостающее HP', def: 'ЗАЩ', atk: 'АТК',
  };
  const src = (v) => SOURCE_RU[v] ?? v;
  return fx.map((f) => {
    // Damage can be a flat power, a share of HP, or a multiple of a stat, so
    // resolve whichever the entry actually carries rather than assuming one.
    const dmg = (extra = '') => {
      const t = f.times ? ` ×${f.times}` : '';
      if (f.power !== undefined) return `${f.power} урона${t}${extra}`;
      if (f.powerFrom !== undefined) return `урон от ${src(f.powerFrom)}${t}${extra}`;
      if (f.pctMax !== undefined) return `${f.pctMax}% от макс. HP${t}${extra}`;
      if (f.pctCurrent !== undefined) return `${f.pctCurrent}% от текущего HP${t}${extra}`;
      if (f.pct !== undefined) return `${f.pct}% урона${t}${extra}`;
      if (f.ofType) return `урон типом ${f.ofType}${t}${extra}`;
      return `урон${t}${extra}`;
    };
    // Percentages come under several names depending on what they scale from.
    // Each returns a full phrase, so callers can concatenate without guessing.
    const amountOf = () => {
      if (f.flat !== undefined) return `${f.flat > 0 ? '+' : ''}${f.flat}`;
      if (f.pct !== undefined) return `${f.pct > 0 ? '+' : ''}${f.pct}%`;
      if (f.pctMax !== undefined) return `${f.pctMax}% от макс. HP`;
      if (f.pctCurrent !== undefined) return `${f.pctCurrent}% от текущего HP`;
      if (f.pctAtk !== undefined) return `${f.pctAtk}% от АТК`;
      if (f.pctDef !== undefined) return `${f.pctDef}% от ЗАЩ`;
      if (f.from !== undefined) return `от ${src(f.from)}`;
      return null;
    };
    switch (f.fx) {
      case 'hit': return dmg();
      // Percent-of-HP phrasings already name HP, so only append it for a flat value.
      case 'lose_hp': {
        if (f.flat !== undefined) return `теряет ${f.flat} HP`;
        return `теряет ${amountOf() ?? '?'}`;
      }
      case 'self_harm_copy': return 'повторяет урон по себе';
      case 'stat': {
        const who = WHO_RU[f.to] ?? f.to ?? 'self';
        // `all: true` means the stat is set to the value rather than added to it.
        if (f.all === true && amountOf() === null) {
          const base = f.from !== undefined ? src(f.from) : f.stat ?? '?';
          return `${f.stat ?? '?'} = ${base} (${who})`;
        }
        return `${f.stat ?? '?'} ${amountOf() ?? '?'} (${who}${f.for ? `, ${f.for}с` : ''})`;
      }
      case 'status': return `${f.status ?? '?'}${f.stacks ? ` ×${f.stacks}` : ''}${f.for ? ` на ${f.for}с` : ''}`;
      case 'heal': {
        const who = f.to && f.to !== 'self' ? ` (${WHO_RU[f.to] ?? f.to})` : '';
        return `лечение ${amountOf() ?? '?'}${f.times ? ` ×${f.times}` : ''}${who}`;
      }
      case 'regen': return `регенерация ${amountOf() ?? ''}${f.everySecs ? ` каждые ${f.everySecs}с` : ''}`.trim();
      case 'shift': return `сдвиг${f.by !== undefined ? ` на ${Math.abs(f.by)}${f.by < 0 ? ' назад' : ' вперёд'}` : ` ${f.slots ?? f.slot ?? WHO_RU[f.to] ?? f.to ?? ''}`}`.trim();
      case 'swap': return 'обмен местами';
      case 'retreat': return 'отступление';
      case 'aura': {
        const a = f.aura ?? {};
        const v = a.flat !== undefined ? ` ${a.flat}` : a.pct !== undefined ? ` ${a.pct}%` : a.times !== undefined ? ` ×${a.times}` : a.percent !== undefined ? ` ${a.percent}%` : '';
        return `аура: ${a.kind ?? '?'}${v}`;
      }
      case 'gauge': return `шкала навыка ${amountOf() ?? '?'}`;
      case 'entry_gauge': return 'шкала при выходе';
      case 'exhaust': {
        const secs = f.secs ?? f.ticks;
        // `for: "battle"` is a duration sentinel, not a number of seconds.
        const dur = f.for === 'battle' ? ' до конца боя' : f.for !== undefined ? ` на ${f.for}с` : secs !== undefined ? ` на ${secs}` : '';
        return `истощение${dur}`;
      }
      case 'stun': {
        const secs = f.secs ?? f.for;
        return `оглушение${secs ? ` на ${secs}${typeof secs === 'number' ? 'с' : ''}` : ''}`;
      }
      case 'taunt': return 'насмешка';
      case 'burn': return `поджог${f.stacks ? ` ×${f.stacks}` : ''}`;
      case 'poison': return `отравление${f.stacks ? ` ×${f.stacks}` : ''}`;
      case 'confuse': return 'замешательство';
      case 'strain': return 'перенапряжение';
      case 'shield': return `щит ${amountOf() ?? '?'}`;
      case 'cleanse': return 'снятие эффектов';
      case 'steal': return `кража ${f.what ?? f.stat ?? f.of ?? 'эффекта'}`;
      case 'type_power': return `сила типа ${f.ofType ?? ''}${f.pct ? ` +${f.pct}%` : ''}`.trim();
      case 'ko': return 'нокаут';
      case 'on_ko': return 'эффект при нокауте';
      case 'when': return 'условный эффект';
      case 'special': return `особое: ${f.id ?? '?'}`;
      default: return `${f.fx}${f.power !== undefined ? ` ${f.power}` : ''}`;
    }
  }).join('; ');
}

const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  const s = Array.isArray(v) ? v.join('|') : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows, cols) =>
  [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n';

const write = (file, text) => {
  writeFileSync(join(OUT, file), text);
  // Label is on-disk size: the string length is characters, and Cyrillic in
  // the summaries takes two bytes each once the file is written as UTF-8.
  console.log(`  ${file} (${Buffer.byteLength(text)} bytes)`);
};

async function main() {
  if (!OFFLINE) await download();

  const configSrc = loadRaw('config-CBGBpP5f.js');
  const mainSrc = loadRaw('main-CY43W-hD.js');
  const nodesSrc = loadRaw('nodes-BEuGPpAb.js');

  // Importing the two data chunks gives us the tables the game itself uses,
  // including everything the minifier folded into helper calls.
  const cfg = await import(pathToFileURL(join(RAW, 'config-CBGBpP5f.js')).href);
  const cat = await import(pathToFileURL(join(RAW, 'catalog-BxLwRDDX.js')).href);

  const speciesRaw = cfg.S;
  const skillsRaw = cat.a;
  const names = parseSpeciesNames(mainSrc);

  // Learnsets are not exported: `j` = starting skills, `fr` = full learnset,
  // `et` = the level each pick is revealed at.
  const starting = parseLiteral(configSrc, 'j={waddla:');
  const learnset = parseLiteral(configSrc, 'fr={waddla:');
  const schedule = parseLiteral(configSrc, 'const et={waddla:');
  const jobData = parseJobs(nodesSrc);
  const jobs = jobData.jobs;

  // Attach each species' innate jobs, derived from its type.
  const jobsForType = (type) => (jobData.unlocks[type] ?? []).map((u) => ({
    id: u.job,
    name: jobs[u.job]?.name ?? u.job,
    opensBy: jobs[u.job]?.opensBy ?? null,
    level: u.level,
  }));

  // Ids shaped `placeholderNN` are internal slots the game has not announced;
  // a few of them already carry a real display name in the bundle (the
  // Genesis set), so the flag marks the id, not the art.
  const species = Object.entries(speciesRaw).map(([id, s]) => ({
    id,
    name: names[id] ?? null,
    placeholder: id.startsWith('placeholder'),
    dexId: s.dexId,
    dex: Number(String(s.dexId).replace(/\D/g, '')),
    type: s.type,
    rarity: s.rarity,
    activityPattern: s.activityPattern,
    baseAtk: s.baseAtk,
    baseDef: s.baseDef,
    baseHp: s.baseHp,
    baseSpd: s.baseSpd,
    archetypes: (s.archetypes ?? []).map((a) => a.id),
    // Minted supply, present only on the Genesis-tier creatures.
    supply: s.supply ?? null,
    startingSkills: starting[id] ?? [],
    learnset: learnset[id] ?? [],
    // Innate type jobs (fire -> Cooking, normal -> Hauling, …). Independent of
    // the learnable-skill pools: these unlock by type and level alone.
    jobs: jobsForType(s.type),
    skillUnlocks: (schedule[id]?.shown ?? []).map((row) => ({
      level: row.level,
      pools: row.pick?.pools ?? null,
      usage: row.pick?.usage ?? 'battle',
    })),
  }));
  species.sort((a, b) => a.dex - b.dex || a.id.localeCompare(b.id));

  const dexNum = (d) => Number(String(d ?? '').replace(/\D/g, '')) || 0;
  const skills = Object.values(skillsRaw).map((s) => ({
    id: s.id,
    dex: s.dexId ?? null,
    name: s.name,
    description: s.description,
    usage: s.usage,
    type: s.type,
    pool: s.pool,
    rarity: s.rarity,
    classes: s.classes ?? [],
    condition: s.condition ?? null,
    power: s.power ?? null,
    levelBand: s.levelBand ?? null,
    // `pending` marks skills whose numbers are not wired up yet.
    pending: s.pending === true,
    // Structured mechanics. `work.rules` is what actually drives a farmer
    // skill (which job, which effect, by how much, and whether it reaches
    // other Yakkamon); `duel.fx` is the battle equivalent. Both are kept raw
    // rather than flattened, because the effect vocabulary is large and
    // differs per kind.
    work: s.work ?? null,
    duel: s.duel ?? null,
  }));
  skills.sort(
    (a, b) =>
      (String(a.dex ?? '').startsWith('#V') ? 1 : 0) - (String(b.dex ?? '').startsWith('#V') ? 1 : 0) ||
      dexNum(a.dex) - dexNum(b.dex) ||
      a.id.localeCompare(b.id)
  );

  // Which species can roll each skill. A species-exclusive skill sits in the
  // learnset; a starting skill may instead be pulled from the shared type pool
  // (those show up under `startingSpecies` but in nobody's learnset).
  const pickers = new Map();
  const starters = new Map();
  const push = (map, sid, id) => {
    if (!map.has(sid)) map.set(sid, []);
    map.get(sid).push(id);
  };
  for (const sp of species) {
    for (const sid of new Set(sp.learnset)) push(pickers, sid, sp.id);
    for (const sid of new Set(sp.startingSkills)) push(starters, sid, sp.id);
  }
  // Species-level abilities are a separate concept from learnable skills. They
  // are declared in two places: inline on the species entry (`ability:"regrowth"`)
  // and in a standalone species -> ability map, exposed as the accessor `s(id)`.
  // Resolved before the skill pass, because the skill pass flags ability ids.
  const abilityOf = new Map();
  for (const [id, sp] of Object.entries(speciesRaw)) {
    if (sp.ability) abilityOf.set(id, sp.ability);
  }
  if (typeof cfg.s === 'function') {
    for (const sp of species) {
      const ability = cfg.s(sp.id);
      if (typeof ability === 'string') abilityOf.set(sp.id, ability);
    }
  }
  for (const sp of species) sp.ability = abilityOf.get(sp.id) ?? null;
  const abilityValues = new Set(abilityOf.values());

  for (const s of skills) {
    s.learnsetSpecies = pickers.get(s.id) ?? [];
    s.startingSpecies = starters.get(s.id) ?? [];
    s.species = [...new Set([...s.learnsetSpecies, ...s.startingSpecies])];
    // The game filters ability skills out of the random pool (`kr` excludes
    // anything `gr` reports as an ability), so a species' ability may sit in its
    // learnset list without ever being offered as a pick.
    s.isAbility = abilityValues.has(s.id);
    // Human-readable one-liners for the CSV and the Markdown lists.
    s.workSummary = summariseWork(s);
    s.battleSummary = summariseBattle(s);
  }

  mkdirSync(OUT, { recursive: true });
  console.log(`\nWriting ${species.length} species and ${skills.length} skills to data/yakkamon/`);

  write('species.json', JSON.stringify(species, null, 1));
  write('skills.json', JSON.stringify(skills, null, 1));
  write('learnsets.json', JSON.stringify({ starting, learnset, schedule }, null, 1));
  write('jobs.json', JSON.stringify(jobData, null, 1));
  write(
    'species.csv',
    toCsv(
      // Flatten the job objects for the CSV; the array of objects would
      // otherwise render as "[object Object]".
      species.map((s) => ({ ...s, jobs: s.jobs.map((j) => `${j.name}@${j.level}`) })),
      ['dex', 'dexId', 'id', 'name', 'type', 'rarity', 'baseHp', 'baseAtk', 'baseDef', 'baseSpd', 'archetypes', 'activityPattern', 'supply', 'ability', 'jobs', 'placeholder']
    )
  );
  write(
    'skills.csv',
    toCsv(skills, ['dex', 'id', 'name', 'usage', 'type', 'pool', 'rarity', 'classes', 'condition', 'power', 'levelBand', 'pending', 'workSummary', 'battleSummary', 'description'])
  );

  const named = species.filter((s) => s.name);
  console.log(`\nSpecies: ${species.length} total, ${named.length} named, ${species.length - named.length} still unnamed slots`);
  console.log(
    `Skills: ${skills.length} (battle ${skills.filter((s) => s.usage === 'battle').length}, work ${skills.filter((s) => s.usage === 'work').length})`
  );
  const noName = species.filter((s) => !s.name).map((s) => s.id);
  if (noName.length) console.log(`Unnamed ids: ${noName.join(', ')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
