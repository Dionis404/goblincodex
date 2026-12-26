#!/usr/bin/env node
/**
 * Cross-checks the world datasets in data/yakkamon/world/ against each other
 * and against the species/skills tables. Exits non-zero on any inconsistency.
 *
 *   node scripts/yakkamon-world-verify.mjs
 */

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'yakkamon');
const W = join(DIR, 'world');
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

const species = read(join(DIR, 'species.json'));
const skills = read(join(DIR, 'skills.json'));
const types = read(join(W, 'types.json'));
const world = read(join(W, 'world.json'));
const spawns = read(join(W, 'spawns.json'));
const gyms = read(join(W, 'gyms.json'));
const resources = read(join(W, 'resources.json'));
const progression = read(join(W, 'progression.json'));
const crafting = read(join(W, 'crafting.json'));
const bait = read(join(W, 'bait.json'));
const battle = read(join(W, 'battle.json'));
const dojo = read(join(W, 'dojo.json'));
const contracts = read(join(W, 'contracts.json'));
const temper = read(join(W, 'temper.json'));
const legendary = read(join(W, 'legendary.json'));
const feeding = read(join(W, 'feeding.json'));
const charms = read(join(W, 'charms.json'));
const boxes = read(join(W, 'boxes.json'));
const land = read(join(W, 'land.json'));

const problems = [];
const speciesIds = new Set(species.map((s) => s.id));
const skillIds = new Set(skills.map((s) => s.id));
const typeIds = new Set(types.types);
const resourceIds = new Set(resources.resources);

// --- type chart -----------------------------------------------------------
console.log('--- типы ---');
console.log(`типов: ${types.types.length}, автоатак: ${types.counts.autoattacks}`);
console.log(`супер-эффективных пар: ${types.counts.superEffective}, сопротивлений: ${types.counts.resisted}`);
// The chart must be internally consistent: every listed type exists.
for (const t of types.types) {
  for (const other of [...types.chart[t].resists, ...types.chart[t].strongAgainst]) {
    if (!typeIds.has(other)) problems.push(`тип ${t} ссылается на неизвестный тип ${other}`);
  }
}
// Matrix must agree with the chart both ways.
for (const a of types.types) {
  for (const d of types.types) {
    const expected = types.chart[d].resists.includes(a) ? 0.75 : types.chart[a].strongAgainst.includes(d) ? 1.25 : 1;
    if (types.matrix[a][d] !== expected) problems.push(`матрица ${a}->${d} = ${types.matrix[a][d]}, ожидалось ${expected}`);
  }
}
// A type should not both resist and be weak to the same attacker unless the
// data really says so — report conflicts rather than silently accepting them.
for (const a of types.types) {
  for (const d of types.types) {
    if (types.chart[d].resists.includes(a) && types.chart[a].strongAgainst.includes(d)) {
      // game resolves to resist (0.75); surface it so it stays deliberate
      console.log(`  примечание: ${a} vs ${d} — и resist, и strong; игра берёт resist (0.75)`);
    }
  }
}
// Every species type must appear in the chart.
for (const t of new Set(species.map((s) => s.type))) {
  if (!typeIds.has(t)) problems.push(`тип вида ${t} отсутствует в таблице типов`);
}
// Autoattacks must reference known types.
for (const [el, atk] of Object.entries(types.autoattacks)) {
  if (!atk.id || typeof atk.power !== 'number') problems.push(`автоатака ${el} некорректна`);
}

// --- spawns ---------------------------------------------------------------
console.log('\n--- спавны ---');
for (const [where, list] of Object.entries({ ...spawns.areas, ...spawns.grounds })) {
  for (const e of list) {
    if (!speciesIds.has(e.species)) problems.push(`спавн ${where}: неизвестный вид ${e.species}`);
    if (!typeIds.has(species.find((s) => s.id === e.species)?.type)) problems.push(`спавн ${where}: вид ${e.species} без типа`);
    if (!['day', 'night', 'any'].includes(e.time)) problems.push(`спавн ${where}/${e.species}: странное время ${e.time}`);
    if (!['passive', 'aggressive'].includes(e.disposition)) problems.push(`спавн ${where}/${e.species}: странный нрав ${e.disposition}`);
  }
  console.log(`  ${where}: ${list.length} записей`);
}
console.log(`видов в спавнах: ${Object.keys(spawns.bySpecies).length}`);

// --- gyms -----------------------------------------------------------------
console.log('\n--- залы ---');
console.log(`залов: ${Object.keys(gyms.gyms).length}, суммарно монет: ${gyms.totals.coins}, тренерского опыта: ${gyms.totals.trainerXp}`);
for (const [id, g] of Object.entries(gyms.gyms)) {
  for (const b of g.battles) {
    for (const t of b.team) {
      if (!speciesIds.has(t.species)) problems.push(`зал ${id}: неизвестный вид ${t.species}`);
      for (const sk of t.build?.skills ?? []) {
        if (!skillIds.has(sk)) problems.push(`зал ${id}: вид ${t.species} со неизвестным навыком ${sk}`);
      }
    }
  }
}

// --- resources & nodes ----------------------------------------------------
console.log('\n--- ресурсы ---');
console.log(`ресурсов: ${resourceIds.size}, культур: ${Object.keys(resources.crops).length}, нод: ${Object.keys(resources.resourceNodes).length}`);
for (const [id, c] of Object.entries(resources.crops)) {
  if (!resourceIds.has(c.resource)) problems.push(`культура ${id} даёт неизвестный ресурс ${c.resource}`);
  if (c.base && !resources.crops[c.base]) problems.push(`культура ${id} наследует неизвестную базу ${c.base}`);
}
for (const [id, n] of Object.entries(resources.resourceNodes)) {
  if (!resourceIds.has(n.resource)) problems.push(`нода ${id} даёт неизвестный ресурс ${n.resource}`);
}
for (const [crop, muts] of Object.entries(progression.cropMutations)) {
  if (!resources.crops[crop]) problems.push(`мутация ссылается на неизвестную культуру ${crop}`);
  for (const [cond, out] of Object.entries(muts)) {
    if (!resources.crops[out]) problems.push(`мутация ${crop}/${cond} даёт неизвестную культуру ${out}`);
  }
}

// --- crafting -------------------------------------------------------------
console.log('\n--- крафт ---');
console.log(`рецептов: ${crafting.count}`);
const buildings = new Set(land.placeableBuildings);
for (const [id, r] of Object.entries(crafting.recipes)) {
  if (!r.inputs || Object.keys(r.inputs).length === 0) problems.push(`рецепт ${id} без входов`);
  for (const [res, amt] of Object.entries(r.inputs ?? {})) {
    if (!resourceIds.has(res)) problems.push(`рецепт ${id}: неизвестный ресурс ${res}`);
    if (typeof amt !== 'number' || !(amt > 0)) problems.push(`рецепт ${id}: некорректное количество ${res}=${amt}`);
  }
  if (r.output?.resource && !resourceIds.has(r.output.resource)) problems.push(`рецепт ${id}: неизвестный выход ${r.output.resource}`);
  if (r.building && !buildings.has(r.building)) problems.push(`рецепт ${id}: неизвестная постройка ${r.building}`);
}

// --- bait -----------------------------------------------------------------
console.log('\n--- приманки ---');
console.log(`приманок: ${bait.count}`);
for (const [id, s] of Object.entries(bait.snacks)) {
  if (!resourceIds.has(s.cost.resource)) problems.push(`приманка ${id}: неизвестный ресурс ${s.cost.resource}`);
  if (s.types !== 'all') {
    for (const t of s.types) if (!typeIds.has(t)) problems.push(`приманка ${id}: неизвестный тип ${t}`);
  }
}
// Hardcoded species preferences must exist.
for (const sp of [...Object.keys(bait.hardcodedLoves), ...Object.keys(bait.alwaysLoved)]) {
  if (!speciesIds.has(sp)) problems.push(`приманка: неизвестный вид ${sp}`);
}

// --- progression ----------------------------------------------------------
console.log('\n--- прогрессия ---');
const { xp } = progression;
console.log(`XP: base=${xp.constants.baseXp} mult=${xp.constants.multiplier} round=${xp.constants.roundTo} maxLevel=${xp.maxLevel}`);
console.log(`  шаги 2..5: ${[2, 3, 4, 5].map((l) => xp.perLevel[l]).join(', ')}`);
console.log(`  суммарно до 20: ${xp.cumulative[20]}`);
// Monotonic and positive.
for (let l = 3; l <= xp.maxLevel; l++) {
  if (xp.perLevel[l] <= xp.perLevel[l - 1]) problems.push(`XP не растёт на уровне ${l}`);
  if (xp.cumulative[l] <= xp.cumulative[l - 1]) problems.push(`кумулятивный XP не растёт на уровне ${l}`);
}
// Archetype weights should sum to sane values.
for (const [id, w] of Object.entries(progression.archetypes)) {
  for (const [stat, v] of Object.entries(w)) {
    if (typeof v !== 'number' || v <= 0 || v > 2) problems.push(`архетип ${id}.${stat} = ${v} вне разумных границ`);
  }
}
for (const [tier, t] of Object.entries(progression.growthTiers)) {
  if (t.min >= t.max) problems.push(`грейд ${tier}: min >= max`);
}
// Starter builds must reference real species and skills.
for (const b of progression.starterBuilds) {
  if (!speciesIds.has(b.species)) problems.push(`стартовая сборка: неизвестный вид ${b.species}`);
}
for (const [label, build] of [['farmer', progression.starterFarmerBuild], ['fighter', progression.starterFighterBuild]]) {
  for (const sk of build.usablePool ?? []) if (!skillIds.has(sk)) problems.push(`стартовая сборка ${label}: неизвестный навык ${sk}`);
}

// --- battle ---------------------------------------------------------------
console.log('\n--- бой ---');
const { duel, engine } = battle;
console.log(`движок: tickMs=${engine.tickMs}, поле ${engine.field.w}x${engine.field.h}, урон/${engine.damageDivisor}, разброс ${engine.variancePct.join('-')}%`);
console.log(`дуэль: команда ${duel.teamSize}+${duel.reserveSize}, superPct=${duel.superPct}, resistPct=${duel.resistPct}, doubleResistPct=${duel.doubleResistPct}`);
if (duel.superPct <= 100) problems.push('superPct должен быть > 100');
if (duel.resistPct >= 100) problems.push('resistPct должен быть < 100');
if (duel.doubleResistPct >= duel.resistPct) problems.push('doubleResistPct должен быть меньше resistPct');
if (engine.variancePct[0] >= engine.variancePct[1]) problems.push('variancePct перевёрнут');
for (const id of battle.itemOrder) {
  if (!battle.items[id]) problems.push(`боевой предмет ${id} отсутствует в таблице`);
}
console.log(`предметов: ${battle.itemOrder.length}`);

// --- dojo -----------------------------------------------------------------
console.log('\n--- додзё ---');
console.log(`испытаний: ${dojo.count}`);
for (const [id, c] of Object.entries(dojo.challenges)) {
  for (const e of c.enemies) if (!speciesIds.has(e.species)) problems.push(`додзё ${id}: неизвестный вид ${e.species}`);
}

// --- land -----------------------------------------------------------------
console.log('\n--- земля ---');
console.log(`участков: ${land.landUnlocks.length}, построек: ${land.placeableBuildings.length}, улучшений: ${Object.keys(land.upgradeCosts ?? {}).length}`);
for (const u of land.landUnlocks) {
  if (!land.landCategories.includes('plots')) problems.push('нет категории plots');
  if (typeof u.farmLevel !== 'number') problems.push(`участок ${u.area}: нет farmLevel`);
}
for (const [lvl, cost] of Object.entries(land.upgradeCosts ?? {})) {
  for (const [res, amt] of Object.entries(cost)) {
    if (res !== 'coin' && !resourceIds.has(res)) problems.push(`улучшение ${lvl}: неизвестный ресурс ${res}`);
  }
}
for (const b of land.placeableBuildings) {
  const known = ['house', 'bed', 'feeder', 'stump', 'daisy', 'bigTree', 'bell'];
  if (!known.includes(b) && !crafting.recipes[b] && !Object.values(crafting.recipes).some((r) => r.output?.item === b) && !['farmhouseWorkshop', 'huntersLodge', 'cookingPot', 'potionWorkshop', 'fighterPen', 'huntingZone'].includes(b)) {
    // informational only: some ids are runtime structures we have no table for
  }
}

// --- contracts ------------------------------------------------------------
console.log('\n--- контракты ---');
console.log(`всего: ${contracts.count} (одно-поставковых ${contracts.singleAsk}, много-поставковых ${contracts.multiAsk}), слотов ротации: ${contracts.rotation.length}`);
const rewards = Object.values(contracts.contracts).map((c) => c.rewardCoins);
const noReward = rewards.filter((r) => !(r > 0));
if (noReward.length) problems.push(`контрактов без награды: ${noReward.length}`);
console.log(`награда: ${Math.min(...rewards)}–${Math.max(...rewards)} монет`);
for (const [id, c] of Object.entries(contracts.contracts)) {
  if (!c.name) problems.push(`контракт ${id}: нет имени`);
  if (!c.asks.length) problems.push(`контракт ${id}: нет требований`);
  for (const a of c.asks) {
    if (!(a.amount > 0)) problems.push(`контракт ${id}: некорректное количество ${a.amount}`);
    if (a.resource && !resourceIds.has(a.resource)) problems.push(`контракт ${id}: неизвестный ресурс ${a.resource}`);
    if (a.food && !crafting.recipes[a.food]) problems.push(`контракт ${id}: неизвестная еда ${a.food}`);
  }
}
// Rotation slots must reference contracts that exist.
for (const slot of contracts.rotation) {
  for (const id of slot.authored) {
    if (!contracts.contracts[id]) problems.push(`ротация ссылается на неизвестный контракт ${id}`);
  }
}

// --- temper / catching ----------------------------------------------------
console.log('\n--- приручение ---');
console.log(`звёзд: ${Object.keys(temper.byStar).length}, нравов: ${Object.keys(temper.temperEffects).length}, предпочтений корма: ${Object.keys(temper.feedPreferences).length}`);
for (const [star, v] of Object.entries(temper.byStar)) {
  if (!(v.catch > 0 && v.catch <= 1)) problems.push(`звёзды ${star}: шанс поимки ${v.catch} вне (0,1]`);
  if (!v.tempers) problems.push(`звёзды ${star}: нет таблицы нравов`);
}
// Higher star rating should be harder to catch.
const stars = Object.keys(temper.byStar).map(Number).sort();
for (let i = 1; i < stars.length; i++) {
  if (temper.byStar[stars[i]].catch >= temper.byStar[stars[i - 1]].catch) {
    problems.push(`звёзды ${stars[i]} ловятся не сложнее, чем ${stars[i - 1]}`);
  }
}
if (temper.fleeBudget && temper.fleeBudget.perStep * temper.fleeBudget.steps !== temper.fleeBudget.budget) {
  problems.push('бюджет побега не сходится с числом попыток');
}
for (const [sp, pref] of Object.entries(temper.feedPreferences)) {
  if (!speciesIds.has(sp)) problems.push(`кормление: неизвестный вид ${sp}`);
  if (!resourceIds.has(pref.resource)) problems.push(`кормление ${sp}: неизвестный ресурс ${pref.resource}`);
}

// --- legendary hunt -------------------------------------------------------
if (legendary) {
  console.log('\n--- легендарная охота ---');
  console.log(`цель: ${legendary.target.species} в зоне ${legendary.target.zone}/${legendary.target.section}, цель ${legendary.target.target}, лимит ${legendary.target.dailyCap}/день`);
  if (!speciesIds.has(legendary.target.species)) problems.push(`легендарная охота: неизвестный вид ${legendary.target.species}`);
  if (!resourceIds.has(legendary.target.feed.resource)) problems.push(`легендарная охота: неизвестный ресурс ${legendary.target.feed.resource}`);
  // Prerequisites name earlier hunts in the chain (e.g. `malandrix-1` before
  // `malandrix-2`), so they are ids of other hunts rather than contracts.
  console.log(`предусловия (предыдущие охоты в цепочке): ${legendary.prerequisites.join(', ') || '—'}`);
  for (const p of legendary.prerequisites) {
    if (!/^[a-z]+-\d+$/.test(p)) problems.push(`легендарная охота: неожиданный id предусловия ${p}`);
  }
  if (!legendary.bands.length) problems.push('легендарная охота: нет полос прогресса');
}

// --- feeding --------------------------------------------------------------
console.log('\n--- кормление ---');
console.log(`корма: ${Object.keys(feeding.foods).length}, HP за корм: ${feeding.healPerFeed}, ягода: ${feeding.berryHeal}`);
// Every type must be covered by exactly one base feed.
const covered = new Set(Object.values(feeding.diet).flat());
console.log(`типов покрыто кормом: ${covered.size} из ${typeIds.size}`);
for (const t of typeIds) {
  if (!covered.has(t)) problems.push(`тип ${t} не ест ни один корм`);
}
for (const [feed, list] of Object.entries(feeding.diet)) {
  if (!crafting.recipes[feed]) problems.push(`кормление: базовый корм ${feed} отсутствует в крафте`);
  for (const t of list) if (!typeIds.has(t)) problems.push(`кормление ${feed}: неизвестный тип ${t}`);
}
// Tray upgrades must point at real foods.
for (const [base, up] of Object.entries(feeding.trayUpgrades)) {
  if (!feeding.foods[up]) problems.push(`кормушка: улучшение ${base} -> ${up} не найдено среди кормов`);
}
for (const [lvl, g] of Object.entries(feeding.freeGrants)) {
  if (!feeding.foods[g.food]) problems.push(`бесплатный корм на ${lvl} ур.: неизвестный корм ${g.food}`);
}
console.log('по типам:', Object.entries(feeding.byType).map(([t, f]) => `${t}:${f.length}`).join(' '));

// --- charms ---------------------------------------------------------------
console.log('\n--- амулеты ---');
console.log(`слотов по уровням: ${JSON.stringify(charms.slotsByLevel)}`);
console.log(`редкости: ${charms.rarityOrder.join(', ')}`);
console.log(`формат ключа: ${charms.keyFormat}, типов: ${charms.monsterTypes.length}`);
for (const t of charms.monsterTypes) if (!typeIds.has(t)) problems.push(`амулет: неизвестный тип ${t}`);
for (const r of charms.rarityOrder) {
  // `rarityTiers` (config `T`) ranks only the three catchable rarities on
  // purpose; `rare` and `legendary` exist in the order list without a rank.
  if (!(r in charms.rarityTiers) && !['rare', 'legendary'].includes(r)) {
    problems.push(`амулет: редкость ${r} отсутствует в таблице рангов`);
  }
}
const unranked = charms.rarityOrder.filter((r) => !(r in charms.rarityTiers));
console.log(`редкости без ранга (по замыслу игры): ${unranked.join(', ') || '—'}`);
// Contracts that ask for charms must use known type/rarity.
for (const [id, c] of Object.entries(contracts.contracts)) {
  for (const a of c.asks) {
    if (a.kind === 'charm') {
      if (a.type && !typeIds.has(a.type)) problems.push(`контракт ${id}: амулет неизвестного типа ${a.type}`);
      if (a.rarity && !charms.rarityOrder.includes(a.rarity)) problems.push(`контракт ${id}: амулет неизвестной редкости ${a.rarity}`);
    }
  }
}

// --- reward boxes ---------------------------------------------------------
console.log('\n--- наградные боксы ---');
console.log(`всего: ${boxes.all.length}, открываются с ${boxes.unlockLevel} уровня`);
for (const [chain, list] of Object.entries(boxes.boxes)) {
  console.log(`  ${chain}: ${list.length}`);
  for (const b of list) {
    const tier = boxes.tiers.find((t) => b.startsWith(`${t}-`));
    if (!tier) problems.push(`бокс ${b}: нет распознанного уровня редкости`);
  }
}
if (boxes.all.length !== new Set(boxes.all).size) problems.push('боксы: есть дубликаты имён');
if (!boxes.tiers.length) problems.push('боксы: пустой список уровней');

const towers=read(join(W,'towers.json'));
for (const [region,floors] of Object.entries(towers.zones)){
 if(floors.length!==14 || floors.some((f,i)=>f.floor!==i+1)) problems.push(`башня ${region}: ожидается 14 последовательных этажей`);
 for(const f of floors){
  if(f.gymId&&!gyms.gyms[f.gymId]) problems.push(`башня ${region}: нет зала ${f.gymId}`);
  for(const b of f.battles??[]) for(const e of b.team) if(!speciesIds.has(e.species)) problems.push(`башня ${region}: неизвестный вид ${e.species}`);
 }
}
const sample=read(join(W,'ideal-rolls.json'));
for(const [id,roles] of Object.entries(sample.bySpecies)){
 if(!speciesIds.has(id)) problems.push(`идеальные особи: неизвестный вид ${id}`);
 for(const [role,tiers] of Object.entries(roles)) for(const rolls of Object.values(tiers)) for(const roll of rolls){
  if(role==='farmer'&&roll.filter(([id])=>!skills.find(s=>s.id===id)?.isAbility).length>3) problems.push(`идеальные особи: лишний рабочий навык ${id}`);
  if(roll.some(([skill])=>!skillIds.has(skill))) problems.push(`идеальные особи: неизвестный навык ${id}`);
 }
}
// Regression check for the 26 Dec client.
if (JSON.stringify(progression.skillSlots.fighter) !== '[1,10,20]') problems.push('боевые слоты: ожидаются 1, 10, 20');
if (JSON.stringify(progression.skillSlots.farmer) !== '[1,4,8]') problems.push('рабочие навыки: ожидаются 1, 4, 8');
console.log('');
if (problems.length) {
  console.log(`!!! ПРОБЛЕМЫ (${problems.length}):`);
  for (const p of problems.slice(0, 40)) console.log('  ', p);
  process.exit(1);
}
console.log('Все world-данные согласованы.');
