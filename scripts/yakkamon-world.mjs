#!/usr/bin/env node
/**
 * Yakkamon world/rules extractor.
 *
 * Companion to scripts/yakkamon-extract.mjs (species, skills, learnsets, jobs).
 * This one pulls the rest of the static game data: type chart, autoattacks,
 * spawn tables, grounds and gyms, bait/snacks, crafting and feeds, resource
 * nodes, XP and progression curves, battle constants, battle items, the dojo
 * ladder, and land/building unlocks.
 *
 * Strategy: prefer the module's own exported tables via dynamic import, since
 * many are built by helper calls and cannot be read as plain literals. Only the
 * tables the bundles keep module-local (crafting, bait, battle tuning, dojo,
 * land unlocks) are read out of the source text.
 *
 * Usage: node scripts/yakkamon-world.mjs   (requires _yakkamon_raw/ populated)
 * Output: data/yakkamon/world/*.json
 */

import { pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, '_yakkamon_raw');
const OUT = join(ROOT, 'data', 'yakkamon', 'world');

const rawPath = (name) => join(RAW, name);
const loadText = (name) => {
  const p = rawPath(name);
  if (!existsSync(p)) throw new Error(`missing ${p}; run scripts/yakkamon-extract.mjs first`);
  return readFileSync(p, 'utf8');
};
const loadModule = (name) => import(pathToFileURL(rawPath(name)).href);

// ------------------------------------------------------------ text parsing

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
 * Quote unquoted keys so the literal becomes valid JSON, then parse.
 * Minified literals also use shorthands JSON rejects: a leading-dot number
 * (`.12`), `!0`/`!1` for booleans, and `1/0` for Infinity.
 */
const toJson = (literal) =>
  JSON.parse(
    literal
      // Unwrap i18n helper calls: A("Healing Pot") -> "Healing Pot".
      .replace(/\b[A-Za-z_$][\w$]*\("((?:[^"\\]|\\.)*)"\)/g, (_m, s) => JSON.stringify(s))
      // Quote bare keys, including purely numeric ones (`2:` -> `"2":`).
      .replace(/([{,]\s*)([A-Za-z_$][\w$-]*|\d+)(\s*:)/g, '$1"$2"$3')
      // `.12` and `-.04` need a leading zero; keep any minus sign.
      .replace(/([:,[\s])(-?)\.(\d)/g, (_m, pre, sign, d) => `${pre}${sign}0.${d}`)
      // Minified values may be arithmetic (`60*6e4`); evaluate the product.
      .replace(/(\d[\d.]*(?:e\d+)?(?:\s*\*\s*\d[\d.]*(?:e\d+)?)+)/gi, (expr) => {
        const v = expr.split('*').reduce((a, b) => a * Number(b), 1);
        return Number.isFinite(v) ? String(v) : expr;
      })
      // Dates appear as `Date.UTC(y,m,d)`; turn them into ISO strings.
      .replace(/Date\.UTC\((\d+),(\d+),(\d+)\)/g, (_m, y, mo, d) =>
        JSON.stringify(new Date(Date.UTC(Number(y), Number(mo), Number(d))).toISOString()))
      .replace(/!0\b/g, 'true')
      .replace(/!1\b/g, 'false')
      .replace(/1\/0\b/g, 'null')
  );

/** Parse an object literal located after `marker`. */
function objAfter(src, marker) {
  const at = src.indexOf(marker);
  if (at < 0) throw new Error(`marker not found: ${marker}`);
  return toJson(readLiteral(src, src.indexOf('{', at)));
}

/** Parse an array literal located after `marker`. */
function arrAfter(src, marker) {
  const at = src.indexOf(marker);
  if (at < 0) throw new Error(`marker not found: ${marker}`);
  return toJson(readLiteral(src, src.indexOf('[', at)));
}

/** Evaluate a minified numeric expression like `3e4`, `60*6e4`, `2.5*60*6e4`. */
const num = (raw) => {
  if (raw === undefined) return null;
  const v = Number(raw);
  if (Number.isFinite(v)) return v;
  try { return Function(`return ${raw}`)(); } catch { return raw; }
};

// ---------------------------------------------------------------- sections

/** Type chart plus the per-type default autoattack. */
function typesSection(spec) {
  const chart = spec.T;
  const auto = spec.E;
  const elemMap = spec.C;
  const types = Object.keys(chart);

  // The 0.75 / 1.25 multiplier is hard-coded in the game's match function
  // (`r`), not stored as a table. Reproduced here exactly as written there:
  // defender resists attacker -> 0.75, else attacker is strong -> 1.25, else 1.
  const mult = (atk, def) =>
    chart[def]?.resists?.includes(atk) ? 0.75 : chart[atk]?.strongAgainst?.includes(def) ? 1.25 : 1;

  const matrix = Object.fromEntries(
    types.map((a) => [a, Object.fromEntries(types.map((d) => [d, mult(a, d)]))])
  );
  const summary = Object.fromEntries(
    types.map((t) => [t, {
      strongAgainst: chart[t].strongAgainst,
      resists: chart[t].resists,
      weakTo: types.filter((x) => mult(x, t) > 1),
      resistedBy: types.filter((x) => mult(x, t) < 1),
      autoattack: auto[elemMap[t]] ?? null,
    }])
  );
  const pairs = [];
  for (const a of types) for (const d of types) {
    const v = mult(a, d);
    if (v !== 1) pairs.push({ attacker: a, defender: d, multiplier: v });
  }

  return {
    note: 'Множитель эффективности: 0.75 если защитник резистит атакующего, иначе 1.25 если атакующий силён против защитника, иначе 1. Числа зашиты в функцию игры, а не лежат таблицей.',
    types,
    multipliers: { strong: 1.25, resist: 0.75, neutral: 1 },
    chart,
    matrix,
    summary,
    autoattacks: auto,
    typeToElement: elemMap,
    nonNeutralPairs: pairs,
    counts: {
      types: types.length,
      autoattacks: Object.keys(auto).length,
      superEffective: pairs.filter((p) => p.multiplier === 1.25).length,
      resisted: pairs.filter((p) => p.multiplier === 0.75).length,
    },
  };
}

/** Grounds, safari tuning and world-level constants. */
function worldSection(cfg) {
  const H = cfg.H;
  return {
    version: H.version,
    wildBerths: H.wildBerths,
    harassStaminaHit: H.harassStaminaHit,
    rareShare: H.rareShare,
    devTimeScales: H.devTimeScales,
    safari: H.safari,
    grounds: Object.fromEntries(
      Object.entries(H.grounds).map(([id, g]) => [id, { ...g, wildPoolSize: g.wildPool.length }])
    ),
  };
}

/** Spawn pools: per home area, plus per safari ground. */
function spawnsSection(cfg) {
  const shape = (e) => ({
    species: e.species,
    weight: e.weight,
    rarity: e.rarity,
    disposition: e.disposition,
    time: e.time,
    eligibleFrom: e.eligibleFrom,
  });
  const areas = Object.fromEntries(Object.entries(cfg.ai).map(([k, l]) => [k, l.map(shape)]));
  const grounds = Object.fromEntries(Object.entries(cfg.H.grounds).map(([k, g]) => [k, g.wildPool.map(shape)]));

  const bySpecies = {};
  for (const [where, list] of Object.entries({ ...areas, ...grounds })) {
    for (const e of list) (bySpecies[e.species] ??= []).push({ where, ...shape(e) });
  }
  return { areas, grounds, bySpecies };
}

/** Gyms, arena ladder and zone order. */
function gymsSection(cfg) {
  const gyms = {};
  for (const [id, g] of Object.entries(cfg.a)) {
    gyms[id] = {
      id: g.id,
      name: g.name,
      place: g.place,
      rare: g.rare ?? null,
      battles: g.battles.map((b) => ({ team: b.team, reward: b.reward ?? null })),
    };
  }
  const totalCoins = Object.values(gyms).reduce(
    (sum, g) => sum + g.battles.reduce((s, b) => s + (b.reward?.coins ?? 0), 0), 0);
  const totalXp = Object.values(gyms).reduce(
    (sum, g) => sum + g.battles.reduce((s, b) => s + (b.reward?.trainerXp ?? 0), 0), 0);
  return { zoneOrder: cfg.ac, safariZones: cfg.ah, arena: cfg.D, gyms, totals: { coins: totalCoins, trainerXp: totalXp } };
}

/** Resources, crops and the farmable resource nodes. */
function resourcesSection(cfg, nodes) {
  return {
    resources: Object.keys(cfg.I),
    crops: cfg.R,
    cropResources: cfg.aB,
    // The farm engine waives stamina for gathering from bushes.
    resourceNodes: { ...nodes.N, bush: { ...nodes.N.bush, staminaCost: 0 } },
    nodeConstants: { staminaCost: nodes.S, fullAmount: nodes.A, tickMs: nodes.J, workChunk: nodes.p },
  };
}

/**
 * Progression: XP curve, tiers, archetypes, milestones and starter builds.
 * The XP formula is `baseXp * multiplier^(level-2)` rounded to `roundTo`,
 * read from the config source; the game's own cumulative helper agrees.
 */
function progressionSection(cfg, nodes, cfgSrc) {
  const at = cfgSrc.indexOf('const ut={baseXp:');
  const constants = toJson(readLiteral(cfgSrc, cfgSrc.indexOf('{', at)));
  const { baseXp, multiplier, roundTo } = constants;
  const maxLevel = 20;

  const perLevel = {};
  const cumulative = {};
  for (let lv = 1; lv <= maxLevel; lv++) {
    perLevel[lv] = lv <= 1 ? 0 : Math.round((baseXp * multiplier ** (lv - 2)) / roundTo) * roundTo;
    cumulative[lv] = lv <= 1 ? 0 : cumulative[lv - 1] + perLevel[lv];
  }

  return {
    xp: {
      note: 'XP для шага с уровня (lv-1) на lv: baseXp * multiplier^(lv-2), округление вверх до roundTo.',
      constants, maxLevel, perLevel, cumulative,
    },
    growthTiers: cfg.a6,
    archetypes: cfg.aI,
    rarityRanks: cfg.T,
    rarityOrder: cfg.a5,
    monsterLevelMilestones: cfg.aV,
    workMilestones: nodes.$,
    jobStaminaLimits: { fighter: 60, farmer: 10 },
    // Active battle slots and farmer work-skill unlocks are separate tables.
    skillSlots: { fighter: [1, 10, 20], farmer: [1, 4, 8] },
    poolSizes: cfg.U,
    timeConfig: cfg.r,
    cropMutations: cfg.aL,
    starterBuilds: cfg.af,
    starterFarmerBuild: cfg.ak,
    starterFighterBuild: cfg.al,
  };
}

/**
 * Crafting recipes. These are module-local; some entries are plain literals
 * (`lumber:{id:"lumber",...}`) and some are built by a helper (`C1(...)` for
 * feeds), so both shapes are collected. Numbers may reference module constants
 * (`water:f8`), which are resolved from the small `const` scalars nearby.
 */
function craftingSection(main) {
  const marker = 'St={lumber:{id:"lumber"';
  const at = main.indexOf(marker);
  if (at < 0) throw new Error('crafting table not found');
  // The marker itself contains `{`, so search from its start, not its end.
  const literal = readLiteral(main, main.indexOf('{', at));

  // Resolve the handful of scalar constants referenced inside the table.
  const consts = {};
  for (const m of main.matchAll(/const ([A-Za-z_$][\w$]*)=(\d+(?:\.\d+)?(?:e\d+)?)/g)) {
    consts[m[1]] = Number(m[2]);
  }
  const resolve = (raw) => {
    const t = String(raw).trim();
    if (t in consts) return consts[t];
    return num(t);
  };

  const readInputs = (body) => {
    const inputsAt = body.indexOf('inputs:');
    if (inputsAt < 0) return {};
    const lit = readLiteral(body, body.indexOf('{', inputsAt));
    const obj = {};
    for (const mm of lit.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*([^,}]+)/g)) {
      obj[mm[1]] = resolve(mm[2]);
    }
    return obj;
  };
  const readOutput = (body) => {
    const outAt = body.indexOf('output:');
    if (outAt < 0) return null;
    const lit = readLiteral(body, body.indexOf('{', outAt));
    return {
      kind: /kind:"([^"]+)"/.exec(lit)?.[1] ?? null,
      resource: /resource:"([^"]+)"/.exec(lit)?.[1] ?? null,
      item: /item:"([^"]+)"/.exec(lit)?.[1] ?? null,
      food: /food:"([^"]+)"/.exec(lit)?.[1] ?? null,
      tier: num(/tier:(\d+)/.exec(lit)?.[1]),
      amount: num(/amount:(\d+)/.exec(lit)?.[1]) ?? 1,
    };
  };

  const recipes = {};
  // 1. Plain entries: `key:{id:"key",...}` (the key may be quoted).
  for (const m of literal.matchAll(/(?:^|[{,])(?:"([^"]+)"|([A-Za-z_$][\w$-]*)):\{id:"([^"]+)"/g)) {
    const key = m[1] ?? m[2];
    if (recipes[key]) continue;
    const body = readLiteral(literal, literal.indexOf('{', m.index + key.length));
    recipes[key] = {
      id: m[3],
      building: /building:"([^"]+)"/.exec(body)?.[1] ?? null,
      inputs: readInputs(body),
      coins: resolve(/(?:^|[{,])coins:([\d.e+*]+)/.exec(body)?.[1] ?? 0),
      craftMs: resolve(/craftMs:([\d.e+*]+)/.exec(body)?.[1]),
      staminaCost: num(/staminaCost:(\d+)/.exec(body)?.[1]),
      output: readOutput(body),
      name: /name:[A-Za-z_$][\w$]*\("([^"]*)"\)/.exec(body)?.[1] ?? null,
      description: /description:[A-Za-z_$][\w$]*\("([^"]*)"\)/.exec(body)?.[1] ?? null,
    };
  }

  // 2. Helper-built entries: `"plant-feed":C1("plant-feed",{grass:2},A("Plant Feed"))`.
  //    C1(id, inputs, name, amount?) always produces a cooking-pot food.
  const c1 = /(?:^|[{,])(?:"([^"]+)"|([A-Za-z_$][\w$-]*)):C1\("([^"]+)",\{([^}]*)\},[^,)]*\((?:"([^"]*)")?\)?(?:,(\d+))?\)/g;
  for (const m of literal.matchAll(c1)) {
    const key = m[1] ?? m[2];
    if (recipes[key]) continue;
    const inputs = {};
    for (const mm of m[4].matchAll(/([A-Za-z_$][\w$]*)\s*:\s*([^,}]+)/g)) inputs[mm[1]] = resolve(mm[2]);
    recipes[key] = {
      id: m[3],
      building: 'cookingPot',
      inputs,
      coins: 0,
      craftMs: 10000,
      staminaCost: 2,
      output: { kind: 'food', resource: null, item: null, food: m[3], tier: null, amount: m[6] ? Number(m[6]) : 1 },
      name: m[5] ?? null,
      description: null,
    };
  }

  return { note: 'Рецепты крафта: что, в какой постройке, из чего и сколько делается.', count: Object.keys(recipes).length, recipes };
}

/** Bait / snacks used to hunt in the safari. */
function baitSection(main) {
  const snacks = objAfter(main, 'const $u={berry:');
  const rungOdds = objAfter(main, 'x4e={gathered:');
  const tuning = objAfter(main, 'jf={floorValue:');
  const hardcodedLoves = objAfter(main, 'const QZ={blazhos:');
  const alwaysLoved = objAfter(main, 'j4e={spudling:');
  const fallbackSnack = /T4e="([^"]+)"/.exec(main)?.[1] ?? null;

  const names = {};
  const nameAt = main.indexOf('const jj={berry:{name:');
  if (nameAt >= 0) {
    const lit = readLiteral(main, main.indexOf('{', nameAt));
    for (const mm of lit.matchAll(/(?:^|[,{])\s*"?([A-Za-z0-9_$]+)"?:\{name:[A-Za-z_$][\w$]*\("([^"]*)"\)\}/g)) {
      names[mm[1]] = mm[2];
    }
  }

  const out = {};
  for (const [id, s] of Object.entries(snacks)) {
    out[id] = {
      ...s,
      name: names[id] ?? null,
      // Effective catch chance: explicit odds, otherwise derived from cost.
      catchChance: s.odds?.catch ?? `вычисляется из стоимости (${s.cost.resource} ×${s.cost.amount})`,
    };
  }
  return {
    note: 'Снеки для охоты в сафари. types="all" — подходит всем; иначе только перечисленным типам. quirk — поправка к шансу поимки, steady — шанс не деградирует.',
    count: Object.keys(out).length,
    snacks: out,
    rungOdds,
    tuning,
    hardcodedLoves,
    alwaysLoved,
    fallbackSnack,
  };
}

/** Battle engine + duel tuning, and the three battle items. */
function battleSection(main) {
  const engine = objAfter(main, 'const v6={tickMs:50');
  const duel = objAfter(main, 'const gn={tickMs:50');
  const items = objAfter(main, 'Nc={"health-potion"');
  const itemOrder = arrAfter(main, 'Vj=["health-potion"');
  return {
    note: 'Числа боевого движка. superPct/resistPct/doubleResistPct — проценты урона при эффективности; variancePct и damageDivisor — разброс и делитель урона.',
    engine,
    duel,
    effectiveness: {
      super: duel.superPct,
      resist: duel.resistPct,
      doubleResist: duel.doubleResistPct,
      sameType: duel.sameTypePct,
    },
    items,
    itemOrder,
  };
}

/** The dojo sparring ladder. */
function dojoSection(main) {
  const dojo = objAfter(main, 'const xk={"sparring-1v1"');
  const out = {};
  for (const [id, d] of Object.entries(dojo)) {
    out[id] = { id: d.id, name: d.name, blurb: d.blurb, enemies: d.enemies };
  }
  return { count: Object.keys(out).length, challenges: out };
}

/** Land unlocks, buildable structures and upgrade costs. */
/**
 * Contracts. Two shapes are used by two constructors:
 *   Ve(name, desc, resource, amount, rewardCoins)  -> single-ask
 *   _t(name, desc, asks[], rewardCoins)            -> multi-ask
 * Both are module-local, so entries are read straight out of the source.
 */
function contractsSection(main) {
  const at = main.indexOf('Da={"timber-order"');
  if (at < 0) throw new Error('contract table not found');
  const literal = readLiteral(main, main.indexOf('{', at));

  const contracts = {};
  // Walk each top-level `"key":Ve(...)` / `"key":_t(...)` entry.
  const re = /(?:^|[,{])(?:"([^"]+)"|([A-Za-z_$][\w$-]*)):(Ve|_t)\(/g;
  for (const m of main.matchAll(re)) {
    if (m.index < at) continue; // only entries inside the contract table
    const key = m[1] ?? m[2];
    const scope = literal.indexOf(`"${key}":`) >= 0 || literal.indexOf(`${key}:`) >= 0;
    if (!scope) continue;
    // Read the full call arguments by balancing parentheses from the `(`.
    const callOpen = main.indexOf('(', m.index + m[0].length - 1);
    let d = 0, inStr = null, esc = false, callEnd = -1;
    for (let i = callOpen; i < main.length; i++) {
      const c = main[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === inStr) inStr = null; continue; }
      if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
      if (c === '(') d++;
      else if (c === ')' && --d === 0) { callEnd = i; break; }
    }
    const args = main.slice(callOpen + 1, callEnd);
    const str = (re2) => re2.exec(args)?.[1] ?? null;
    // The reward is the last bare number before the closing paren; nested
    // calls (A("..."), arrays) mean we cannot anchor on `)$` directly.
    const lastNumber = (src) => {
      const nums = [...src.matchAll(/(?:^|[,{[\s])(\d+)(?=\s*[,\]}]?\s*$)/g)];
      return nums.length ? Number(nums[nums.length - 1][1]) : null;
    };

    if (m[3] === 'Ve') {
      contracts[key] = {
        id: key,
        name: str(/^[A-Za-z_$][\w$]*\("([^"]*)"\)/),
        description: str(/^[A-Za-z_$][\w$]*\("[^"]*"\),[A-Za-z_$][\w$]*\("([^"]*)"\)/),
        asks: [{
          kind: 'resource',
          resource: /\),"([a-zA-Z]+)",/.exec(args)?.[1] ?? null,
          amount: Number(/,"[a-zA-Z]+",(\d+),/.exec(args)?.[1]) || null,
        }],
        rewardCoins: lastNumber(args),
      };
    } else {
      const asksAt = args.indexOf('[');
      const asksLit = asksAt >= 0 ? readLiteral(args, asksAt) : '[]';
      const asks = [];
      for (const a of asksLit.matchAll(/\{([^}]*)\}/g)) {
        const body = a[1];
        asks.push({
          kind: /kind:"([^"]+)"/.exec(body)?.[1] ?? null,
          resource: /resource:"([^"]+)"/.exec(body)?.[1] ?? null,
          food: /food:"([^"]+)"/.exec(body)?.[1] ?? null,
          // Charms are asked for by monster type and rarity, not by item id.
          type: /type:"([^"]+)"/.exec(body)?.[1] ?? null,
          rarity: /rarity:"([^"]+)"/.exec(body)?.[1] ?? null,
          amount: Number(/amount:(\d+)/.exec(body)?.[1]) || null,
        });
      }
      contracts[key] = {
        id: key,
        name: str(/^[A-Za-z_$][\w$]*\("([^"]*)"\)/),
        description: str(/^[A-Za-z_$][\w$]*\("[^"]*"\),[A-Za-z_$][\w$]*\("([^"]*)"\)/),
        asks,
        rewardCoins: lastNumber(args),
      };
    }
  }

  // Legacy authored pool structure, not the current daily refresh schedule.
  // Its `pool` fields reference module arrays, so it cannot be read as a plain
  // literal; entries are scanned individually and pool references kept as names.
  const rotAt = main.indexOf('gu=[{authored:');
  const rotation = [];
  if (rotAt >= 0) {
    for (const m of main.slice(rotAt, rotAt + 4000).matchAll(/\{authored:\[([^\]]*)\],pool:([^,}]+)/g)) {
      const ids = (s) => [...s.matchAll(/"([^"]+)"/g)].map((x) => x[1]);
      rotation.push({
        authored: ids(m[1]),
        poolRef: m[2].trim(), // a module-local array name; ids resolved by the game at runtime
      });
    }
  }

  const single = Object.values(contracts).filter((c) => c.asks.length === 1).length;
  return {
    note: 'Каталог запросов и наград. В актуальном клиенте выполненные слоты обновляются ежедневно в 00:00 UTC; rotation — архив структуры пулов.',
    count: Object.keys(contracts).length,
    singleAsk: single,
    multiAsk: Object.keys(contracts).length - single,
    rotation,
    contracts,
  };
}

/**
 * How a wild Yakkamon can be approached: temper roll per star rating, what
 * each temper does, and how feeding shifts the odds.
 */
function temperSection(main) {
  const byStar = objAfter(main, 'YAe={1:{catch:');
  const temperEffects = objAfter(main, 'sre={calm:{flee:');
  const charmedMult = objAfter(main, 'qAe={none:1');
  const fleeShare = /fleeShare/.test(main) ? undefined : undefined;

  // `Sp` is the flee budget and `i4` the number of attempts it is split over.
  const spAt = main.indexOf('Sp=90,i4=3');
  let flee = null;
  if (spAt >= 0) {
    const seg = main.slice(spAt, spAt + 60);
    const budget = Number(/Sp=(\d+)/.exec(seg)?.[1]);
    const steps = Number(/i4=(\d+)/.exec(seg)?.[1]);
    if (budget && steps) flee = { budget, steps, perStep: budget / steps };
  }

  // Per-species feed preferences used when calming a wild encounter.
  const feeds = {};
  const feedAt = main.indexOf('QAe={woolix:{resource:');
  if (feedAt >= 0) {
    const lit = readLiteral(main, main.indexOf('{', feedAt));
    for (const m of lit.matchAll(/(?:^|[,{])\s*"?([A-Za-z0-9_$]+)"?:\{resource:"([^"]+)",amount:(\d+)\}/g)) {
      feeds[m[1]] = { resource: m[2], amount: Number(m[3]) };
    }
  }

  return {
    note: 'Приручение дикого Яккамона: чем больше звёзд, тем ниже базовый шанс поимки. Нрав (temper) влияет на побег и крит; кормление сдвигает шансы.',
    byStar,
    temperEffects,
    charmedMultiplier: charmedMult,
    fleeBudget: flee,
    feedPreferences: feeds,
  };
}

/** The legendary hunt: a daily-capped feeding target in a safari zone. */
function legendarySection(main) {
  const at = main.indexOf('const $t={id:"malandrix-2"');
  if (at < 0) return null;
  const target = objAfter(main, 'const $t={id:"malandrix-2"');
  const bandAt = main.indexOf('_Re=[{band:"caught"');
  const bands = bandAt >= 0 ? toJson(readLiteral(main, main.indexOf('[', bandAt))) : [];
  const prereqAt = main.indexOf('bRe=["malandrix-1"]');
  const prerequisites = prereqAt >= 0 ? toJson(readLiteral(main, main.indexOf('[', prereqAt))) : [];
  const mult = Number(/ooe=(\d+(?:\.\d+)?)/.exec(main)?.[1]) ?? null;
  return {
    note: 'Легендарная охота: кормите цель каждый день до порога, но не больше дневного лимита. Открывается в указанную дату.',
    target,
    prerequisites,
    feedMultiplier: mult,
    bands,
  };
}

/**
 * Feeding: which feed suits which monster type, how much HP each food restores,
 * and the tray upgrade chain. `Sc` maps a base feed to the types that accept it;
 * `xee` chains a base feed to its upgraded (tray) version.
 */
function feedingSection(main) {
  const diet = objAfter(main, 'Sc={"plant-feed"');
  const trayUpgrades = objAfter(main, 'xee={"plant-feed"');
  // `Vi` mixes plain literals with helper-built entries, so it is scanned.
  const foods = {};
  const viAt = main.indexOf('const Vi={"plant-feed"');
  if (viAt >= 0) {
    const lit = readLiteral(main, main.indexOf('{', viAt));
    for (const m of lit.matchAll(/(?:^|[{,])"?([A-Za-z0-9_$-]+)"?:\{name:[A-Za-z_$][\w$]*\("([^"]*)"\)/g)) {
      foods[m[1]] = { id: m[1], name: m[2] };
    }
    // Entries built by p8(baseFeed, name) also heal.
    for (const m of lit.matchAll(/(?:^|[{,])"?([A-Za-z0-9_$-]+)"?:p8\("([^"]+)",[A-Za-z_$][\w$]*\("([^"]*)"\)\)/g)) {
      foods[m[1]] = { id: m[1], name: m[3], base: m[2] };
    }
  }
  // Feed HP and the plain berry value.
  const feedHp = Number(/Iw=(\d+)/.exec(main)?.[1]) || null;
  const berryHp = Number(/,Mw=(\d+)/.exec(main)?.[1]) || null;
  // Level-gated free feed grants.
  const grants = {};
  const grantAt = main.indexOf('mve={2:{food:"plant-feed"');
  if (grantAt >= 0) {
    const lit = readLiteral(main, main.indexOf('{', grantAt));
    for (const m of lit.matchAll(/(\d+):\{food:"([^"]+)",amount:(\d+)\}/g)) {
      grants[m[1]] = { food: m[2], amount: Number(m[3]) };
    }
  }

  const byType = {};
  for (const [feed, list] of Object.entries(diet)) {
    for (const t of list) (byType[t] ??= []).push(feed);
  }

  return {
    note: 'Корм: какой корм ест какой тип, сколько HP он восстанавливает и во что улучшается на кормушке.',
    healPerFeed: feedHp,
    berryHeal: berryHp,
    diet,
    byType,
    trayUpgrades,
    freeGrants: grants,
    foods,
  };
}

/**
 * Charms ("амулеты"): the game keys them as `type.rarity` pairs and hands out
 * a limited number of slots as the farm levels up.
 */
function charmsSection(cfg, spec) {
  // Charm quantity comes from the level-keyed slot table; the monster types
  // come from the type chart (config's own `C` is an unrelated 3-item array).
  return {
    note: 'Амулеты нумеруются парой «тип.редкость». Количество доступных слотов растёт с уровнем. Отдельных предметов-амулетов с характеристиками в клиенте нет — амулет это ключ вида «тип.редкость», а просят их контракты по типу и редкости.',
    slotsByLevel: cfg.L ?? null,
    rarityTiers: cfg.T ?? null,
    rarityOrder: cfg.a5 ?? null,
    monsterTypes: spec?.T ? Object.keys(spec.T) : null,
    keyFormat: '<type>.<rarity>',
  };
}

/** Reward boxes: four chains, resolved by tier prefix. */
function boxesSection(nodes) {
  const at = nodes.indexOf('const y=["bronze-food-box"');
  let boxes = { food: [], standard: [], resource: [], referral: [] };
  if (at >= 0) {
    const seg = nodes.slice(at, at + 700);
    const grab = (name) => {
      // The chains share one `const` statement, so later ones read `,k=[...]`.
      const m = new RegExp(`(?:const |,)${name}=\\[([^\\]]*)\\]`).exec(seg);
      return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
    };
    boxes = { food: grab('y'), standard: grab('T'), resource: grab('v'), referral: grab('k') };
  }
  const tierAt = nodes.indexOf('M=["platinum"');
  const tiers = tierAt >= 0
    ? toJson(readLiteral(nodes, nodes.indexOf('[', tierAt)))
    : [];
  const unlockLevel = Number(/A=(\d+);function H\(/.exec(nodes)?.[1]) || null;
  return {
    note: 'Наградные боксы четырёх семейств. Уровень в префиксе задаёт редкость; награды выдаются по старшему доступному боксу.',
    unlockLevel,
    tiers,
    boxes,
    all: [...boxes.food, ...boxes.standard, ...boxes.resource, ...boxes.referral],
  };
}

function landSection(sel) {
  // The land table is declared as `...,v=[{area:"meadow"...` so it cannot be
  // found via a `const v=` anchor; locate it by its first entry instead.
  const landUnlocks = arrAfter(sel, 'v=[{area:"meadow"');
  const placeableBuildings = arrAfter(sel, 'W2=[');
  const landCategories = arrAfter(sel, 'G2=["trees"');
  const world = objAfter(sel, 'T2={cols:128');
  const startCell = objAfter(sel, 'c1={x:5');
  const buildingIds = arrAfter(sel, 'X2=["farmhouseWorkshop"');

  // Upgrade cost / duration tables: `={5:{wood:3,...}}` style, keyed by level.
  // The needle includes the leading `=`, so the literal opens right after it.
  const findTable = (needle) => {
    const i = sel.indexOf(needle);
    if (i < 0) return null;
    return toJson(readLiteral(sel, sel.indexOf('{', i)));
  };
  return {
    landUnlocks,
    placeableBuildings,
    landCategories,
    buildingsWithCell: buildingIds,
    world,
    startCell,
    upgradeCosts: findTable('={2:{wood:1}'),
    upgradeDurationsMs: findTable('={2:4e3'),
  };
}

// ------------------------------------------------------------------ output

function main() {
  mkdirSync(OUT, { recursive: true });

  const cfgSrc = loadText('config-CBGBpP5f.js');
  const nodesSrc = loadText('nodes-BEuGPpAb.js');
  const mainSrc = loadText('main-CY43W-hD.js');
  const selSrc = loadText('selectionRingPlan-Db4JMsYz.js');

  return Promise.all([
    loadModule('config-CBGBpP5f.js'),
    loadModule('nodes-BEuGPpAb.js'),
    loadModule('specials-CSrqhOME.js'),
  ]).then(([cfg, nodes, spec]) => {
    const sections = {
      'types.json': typesSection(spec),
      'world.json': worldSection(cfg),
      'spawns.json': spawnsSection(cfg),
      'gyms.json': gymsSection(cfg),
      'resources.json': resourcesSection(cfg, nodes),
      'progression.json': progressionSection(cfg, nodes, cfgSrc),
      'crafting.json': craftingSection(mainSrc),
      'bait.json': baitSection(mainSrc),
      'battle.json': battleSection(mainSrc),
      'dojo.json': dojoSection(mainSrc),
      'contracts.json': contractsSection(mainSrc),
      'temper.json': temperSection(mainSrc),
      'legendary.json': legendarySection(mainSrc),
      'feeding.json': feedingSection(mainSrc),
      'charms.json': charmsSection(cfg, spec),
      'boxes.json': boxesSection(nodesSrc),
      'land.json': landSection(selSrc),
    };

    console.log('Writing world data to data/yakkamon/world/');
    for (const [file, data] of Object.entries(sections)) {
      const text = JSON.stringify(data, null, 1);
      writeFileSync(join(OUT, file), text);
      console.log(`  ${file} (${Buffer.byteLength(text)} bytes)`);
    }
    return sections;
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
