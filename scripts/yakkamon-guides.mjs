#!/usr/bin/env node
/**
 * Renders the world datasets into publishable Markdown tables and guides.
 *
 *   data/yakkamon/SPRAVOCHNIK-TIPY.md        type chart + autoattacks
 *   data/yakkamon/SPRAVOCHNIK-OHOTA.md       spawns, safari, bait, catch odds
 *   data/yakkamon/SPRAVOCHNIK-FERMA.md       crops, nodes, resources, crafting
 *   data/yakkamon/SPRAVOCHNIK-PROGRESS.md    XP, tiers, archetypes, land, gyms
 *   data/yakkamon/SPRAVOCHNIK-BOY.md         battle engine, items, dojo
 *
 * Run after scripts/yakkamon-world.mjs.
 */

import { readFileSync, writeFileSync } from 'node:fs';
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

const byId = new Map(species.map((s) => [s.id, s]));
const spName = (id) => byId.get(id)?.name ?? id;
const skillName = (id) => skills.find((s) => s.id === id)?.name ?? id;

const TYPE_RU = {
  normal: 'Обычный', grass: 'Трава', water: 'Вода', fire: 'Огонь', rock: 'Камень',
  wind: 'Ветер', electric: 'Электро', bug: 'Жук', ice: 'Лёд', dark: 'Тьма',
  psychic: 'Психика', spirit: 'Дух', dragon: 'Дракон',
};
const T = (t) => TYPE_RU[t] ?? t;
const RARITY_RU = { common: 'обычный', uncommon: 'необычный', exotic: 'экзотический', rare: 'редкий', legendary: 'легендарный' };
const RES_RU = {
  wood: 'Дерево', berry: 'Ягоды', stone: 'Камень', lumber: 'Пиломатериал', ore: 'Руда',
  grass: 'Трава', psycrop: 'Псикультуры', firefruit: 'Огнеплод', water: 'Вода', clay: 'Глина',
  chargrass: 'Заряженная трава', clayBrick: 'Кирпич', rockfruit: 'Каменный плод',
  crystalcrop: 'Кристальные культуры', embercrop: 'Угольные культуры', coin: 'Монеты',
};
const RES = (r) => RES_RU[r] ?? r;
const ARCH_RU = { balanced: 'сбалансированный', swift: 'быстрый', tank: 'танк', support: 'поддержка', bruiser: 'боец', glassCannon: 'стеклянная пушка' };
const minutes = (ms) => (ms >= 60000 ? `${Math.round(ms / 60000)} мин` : `${Math.round(ms / 1000)} с`);

const write = (file, lines) => {
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
  writeFileSync(join(DIR, file), text);
  console.log(`${file} (${Buffer.byteLength(text)} bytes)`);
};

const HEAD = (title, sub) => [`# ${title}`, '', sub, ''];

// ---------------------------------------------------------------- types

{
  const o = HEAD('Типы и эффективность', 'Все 13 типов Yakkamon: кто кого бьёт сильнее, кто что терпит и какая автоатака есть у каждого типа. Данные сняты из клиента игры.');
  o.push('## Как считается урон', '');
  o.push('| Результат | Множитель | Когда |');
  o.push('|---|---|---|');
  o.push(`| Супер-эффективно | **×${types.multipliers.strong}** | атакующий в списке «силён против» защитника |`);
  o.push(`| Слабо | **×${types.multipliers.resist}** | атакующий в списке «сопротивляется» защитника |`);
  o.push('| Обычно | ×1 | иначе |');
  o.push('');
  o.push('×1.25 и ×0.75 — значения, которыми функция клиента обозначает преимущество и сопротивление. В расчёте урона дуэли эти значения преобразуются в отдельные боевые множители.');
  o.push('');

  o.push('## Таблица эффективности', '');
  o.push('Строка — атакующий, столбец — защитник. `++` супер-эффективно, `--` слабо, `·` обычно.');
  o.push('');
  o.push(`| Атакует ↓ / Защита → | ${types.types.map((t) => T(t)).join(' | ')} |`);
  o.push(`|---|${types.types.map(() => '---').join('|')}|`);
  for (const a of types.types) {
    const row = types.types.map((d) => {
      const v = types.matrix[a][d];
      return v === 1.25 ? '++' : v === 0.75 ? '--' : '·';
    });
    o.push(`| **${T(a)}** | ${row.join(' | ')} |`);
  }
  o.push('');

  o.push('## По каждому типу', '');
  o.push('| Тип | Силён против | Сопротивляется | Уязвим к | Автоатака | Сила |');
  o.push('|---|---|---|---|---|---|');
  for (const t of types.types) {
    const s = types.summary[t];
    o.push(`| **${T(t)}** | ${s.strongAgainst.map(T).join(', ') || '—'} | ${s.resists.map(T).join(', ') || '—'} | ${s.weakTo.map(T).join(', ') || '—'} | ${s.autoattack?.name ?? '—'} | ${s.autoattack?.power ?? '—'} |`);
  }
  o.push('');

  o.push('## Автоатаки', '');
  o.push('У каждого типа есть базовая атака, которая срабатывает сама. У семи элементов есть своя, остальные типы берут из общего набора.');
  o.push('');
  o.push('| Элемент | Название | Сила | Форма | Задевает союзников |');
  o.push('|---|---|---|---|---|');
  for (const [el, a] of Object.entries(types.autoattacks)) {
    const shape = a.shape.kind === 'single' ? 'одна цель' : a.shape.kind === 'line' ? `линия ${a.shape.length}×${a.shape.width}` : a.shape.kind === 'circle' ? `круг R${a.shape.radius}` : a.shape.kind;
    o.push(`| ${T(el)} | ${a.name} | ${a.power} | ${shape} | ${a.hitsAllies ? 'да' : 'нет'} |`);
  }
  o.push('');
  o.push('Соответствие типов и элементов автоатаки:');
  o.push('');
  o.push('| Тип | Элемент автоатаки |');
  o.push('|---|---|');
  for (const [t, el] of Object.entries(types.typeToElement)) {
    if (t !== el) o.push(`| ${T(t)} | ${T(el)} |`);
  }
  o.push('');
  write('SPRAVOCHNIK-TIPY.md', o);
}

// ---------------------------------------------------------------- hunting

{
  const o = HEAD('Охота, спавны и приманки', 'Где и когда встречаются Яккамоны, что такое сафари, какие бывают приманки и как считается шанс поимки.');
  o.push('## Дикие зоны у фермы', '');
  o.push('Каждая зона открывается на своём уровне фермы. Вес — относительная частота встречи.');
  o.push('');
  for (const [area, list] of Object.entries(spawns.areas)) {
    const minLv = Math.min(...list.map((e) => e.eligibleFrom));
    o.push(`### ${area} (с ${minLv} уровня фермы)`, '');
    o.push('| Яккамон | Тип | Вес | Редкость | Нрав | Время | С уровня |');
    o.push('|---|---|---|---|---|---|---|');
    for (const e of [...list].sort((a, b) => b.weight - a.weight || a.eligibleFrom - b.eligibleFrom)) {
      const sp = byId.get(e.species);
      o.push(`| ${spName(e.species)} | ${T(sp?.type)} | ${e.weight} | ${RARITY_RU[e.rarity] ?? e.rarity} | ${e.disposition === 'aggressive' ? 'агрессивный' : 'спокойный'} | ${e.time === 'any' ? 'любое' : e.time === 'day' ? 'день' : 'ночь'} | ${e.eligibleFrom} |`);
    }
    o.push('');
  }

  o.push('## Сафари', '');
  o.push('Сафари — отдельные зоны, куда ставишь приманки, чтобы выманить редких Яккамонов.');
  o.push('');
  o.push('| Зона | Название | Уровни диких | Требует входа |');
  o.push('|---|---|---|---|');
  for (const [id, g] of Object.entries(world.grounds)) {
    o.push(`| \`${id}\` | ${g.name} | ${g.baseLevelRange[0]}–${g.baseLevelRange[1]} | ${g.entrance ? `\`${g.entrance}\`` : '—'} |`);
  }
  o.push('');
  o.push('### Пул сафари', '');
  o.push('| Яккамон | Тип | Вес | Редкость | Нрав | Время |');
  o.push('|---|---|---|---|---|---|');
  for (const e of [...spawns.grounds[Object.keys(spawns.grounds)[0]]].sort((a, b) => a.eligibleFrom - b.eligibleFrom || b.weight - a.weight)) {
    const sp = byId.get(e.species);
    o.push(`| ${spName(e.species)} | ${T(sp?.type)} | ${e.weight} | ${RARITY_RU[e.rarity] ?? e.rarity} | ${e.disposition === 'aggressive' ? 'агрессивный' : 'спокойный'} | ${e.time === 'any' ? 'любое' : e.time === 'day' ? 'день' : 'ночь'} |`);
  }
  o.push('');
  const sf = world.safari;
  o.push('### Параметры сафари', '');
  o.push('| Параметр | Значение |');
  o.push('|---|---|');
  o.push(`| Ячеек в зоне | ${sf.patchCells} |`);
  o.push(`| Радиус действия | ${sf.reachCells} |`);
  o.push(`| Проверок на поимку | ${sf.catchChecks} |`);
  o.push(`| Зарядка ловушек | ${minutes(Object.values(sf.stocks.intervalMs)[0])} (обычные) |`);
  o.push(`| Вместимость | ${JSON.stringify(sf.stocks.capacity)} |`);
  o.push(`| Доля редких | ${sf.rareShare} |`);
  o.push('');

  o.push('## Приманки', '');
  o.push('Приманка кладётся в сафари. `types` показывает, на какие типы она работает.');
  o.push('');
  o.push('| Приманка | Звёзд | Типы | Стоимость | Открывается с | Шанс поимки | Особенность |');
  o.push('|---|---|---|---|---|---|---|');
  for (const [id, s] of Object.entries(bait.snacks)) {
    const t = s.types === 'all' ? 'все' : s.types.map(T).join(', ');
    const catchTxt = typeof s.catchChance === 'number' ? `${Math.round(s.catchChance * 100)}%` : 'из стоимости';
    const odds = s.odds ? `поимка ${Math.round(s.odds.catch * 100)}%, побег ${Math.round(s.odds.flee * 100)}%, приручение ${Math.round(s.odds.charm * 100)}%` : '—';
    const quirk = [s.quirk ? `поправка ${s.quirk > 0 ? '+' : ''}${s.quirk}` : null, s.steady ? 'не деградирует' : null].filter(Boolean).join(', ') || '—';
    o.push(`| ${s.name ?? id} | ${'★'.repeat(s.stars)} | ${t} | ${RES(s.cost.resource)} ×${s.cost.amount} | ${s.unlockLevel} ур. | ${catchTxt} | ${quirk} |`);
  }
  o.push('');
  o.push('### Шансы по рангу приманки', '');
  o.push('| Ранг | Побег | Приручение |');
  o.push('|---|---|---|');
  for (const [rung, v] of Object.entries(bait.rungOdds)) {
    o.push(`| ${rung} | ${Math.round(v.flee * 100)}% | ${Math.round(v.charm * 100)}% |`);
  }
  o.push('');
  o.push('### Любимые приманки', '');
  o.push('Некоторым Яккамонам приманка подходит идеально — шанс поимки и приручения выше.');
  o.push('');
  o.push('| Яккамон | Приманка |');
  o.push('|---|---|');
  const snackName = (id) => bait.snacks[id]?.name ?? id;
  for (const [sp, snack] of Object.entries(bait.hardcodedLoves)) o.push(`| ${spName(sp)} | ${snackName(snack)} |`);
  for (const [sp, snack] of Object.entries(bait.alwaysLoved)) o.push(`| ${spName(sp)} | ${snackName(snack)} |`);
  o.push('');
  o.push(`Если вид не указан явно, игра подбирает приманку по типу и звёздам, а по умолчанию берёт **${snackName(bait.fallbackSnack)}**.`);
  o.push('');

  o.push('## Приручение дикого Яккамона', '');
  o.push('Чем больше звёзд у приманки, тем осторожнее зверь: базовый шанс поимки падает.');
  o.push('');
  o.push('| Звёзд | Базовый шанс поимки | Доля на побег | Нравы |');
  o.push('|---|---|---|---|');
  for (const [star, v] of Object.entries(temper.byStar)) {
    const tempers = Object.entries(v.tempers).filter(([, w]) => w > 0).map(([name, w]) => `${name} ${w}%`).join(', ') || '—';
    o.push(`| ${'★'.repeat(Number(star))} | ${Math.round(v.catch * 100)}% | ${v.fleeShare} | ${tempers} |`);
  }
  o.push('');
  o.push('### Что делает нрав', '');
  o.push('| Нрав | Побег | Крит |');
  o.push('|---|---|---|');
  for (const [name, v] of Object.entries(temper.temperEffects)) {
    o.push(`| ${name} | ×${v.flee} | ×${v.crit} |`);
  }
  o.push('');
  if (temper.fleeBudget) {
    o.push(`На побег отводится бюджет **${temper.fleeBudget.budget}** очков, разбитый на **${temper.fleeBudget.steps}** попытки по ${temper.fleeBudget.perStep}.`);
    o.push('');
  }
  o.push('Приручённый Яккамон снижает шанс побега до ×' + temper.charmedMultiplier.charmed + '.');
  o.push('');
  o.push('### Кормление при приручении', '');
  o.push('У вида есть своё лакомство, которое помогает успокоить зверя.');
  o.push('');
  o.push('| Яккамон | Корм | Количество |');
  o.push('|---|---|---|');
  for (const [sp, pref] of Object.entries(temper.feedPreferences)) {
    o.push(`| ${spName(sp)} | ${RES(pref.resource)} | ${pref.amount} |`);
  }
  o.push('');

  if (legendary) {
    o.push('## Легендарная охота', '');
    o.push(`Цель — **${spName(legendary.target.species)}** в зоне \`${legendary.target.zone}/${legendary.target.section}\`.`);
    o.push('');
    o.push('| Параметр | Значение |');
    o.push('|---|---|');
    o.push(`| Кормить | ${RES(legendary.target.feed.resource)} ×${legendary.target.feed.amount} |`);
    o.push(`| Порог | ${legendary.target.target.toLocaleString('ru-RU')} |`);
    o.push(`| Лимит в день | ${legendary.target.dailyCap} |`);
    o.push(`| Множитель за кормление | ×${legendary.feedMultiplier} |`);
    o.push(`| Открывается | ${new Date(legendary.target.opensAt).toLocaleDateString('ru-RU')} |`);
    o.push(`| Требует | ${legendary.prerequisites.join(', ') || '—'} |`);
    o.push('');
    o.push('Полосы прогресса:');
    o.push('');
    for (const b of legendary.bands) o.push(`- **${b.band}** — последние ${b.last}`);
    o.push('');
  }

  write('SPRAVOCHNIK-OHOTA.md', o);
}

// ---------------------------------------------------------------- farm

{
  const o = HEAD('Ферма: ресурсы, культуры и крафт', 'Что растёт, как быстро и что из чего делается.');
  o.push('## Ресурсы', '');
  o.push('| Ресурс | Название |');
  o.push('|---|---|');
  for (const r of resources.resources) o.push(`| \`${r}\` | ${RES(r)} |`);
  o.push('');

  o.push('## Культуры', '');
  o.push('| Культура | Название | Цикл роста | Урожай | Участвуют | База для мутации |');
  o.push('|---|---|---|---|---|---|');
  for (const [id, c] of Object.entries(resources.crops)) {
    const who = Object.keys(c.budget).join(', ');
    o.push(`| ${RES(c.resource)} | ${c.name.replace('|crop', '')} | ${minutes(c.cycleMs)} | ${c.yield} | ${who} | ${c.base ? RES(c.base) : '—'} |`);
  }
  o.push('');
  o.push('### Мутации культур', '');
  o.push('Рядом с культурой определённого типа вырастает улучшенная версия.');
  o.push('');
  o.push('| Культура | Рядом с типом | Даёт |');
  o.push('|---|---|---|');
  for (const [crop, muts] of Object.entries(progression.cropMutations)) {
    for (const [cond, out] of Object.entries(muts)) o.push(`| ${RES(crop)} | ${T(cond)} | ${RES(out)} |`);
  }
  o.push('');

  o.push('## Ресурсные ноды', '');
  o.push('| Нода | Ресурс | Восстановление | Требует тип | Дно бездонное |');
  o.push('|---|---|---|---|---|');
  for (const [id, n] of Object.entries(resources.resourceNodes)) {
    const regen = Number.isFinite(n.regenMs) ? minutes(n.regenMs) : 'не восстанавливается';
    o.push(`| ${n.name} | ${RES(n.resource)} | ${regen} | ${n.requiresType ? T(n.requiresType) : '—'} | ${n.bottomless ? 'да' : 'нет'} |`);
  }
  o.push('');

  o.push('## Крафт', '');
  o.push(`Всего рецептов: **${crafting.count}**.`);
  o.push('');
  const byBuilding = {};
  for (const [id, r] of Object.entries(crafting.recipes)) (byBuilding[r.building] ??= []).push([id, r]);
  const BUILD_RU = { farmhouseWorkshop: 'Мастерская', cookingPot: 'Котёл', potionWorkshop: 'Мастерская зелий', huntersLodge: 'Домик охотника' };
  for (const [b, list] of Object.entries(byBuilding)) {
    o.push(`### ${BUILD_RU[b] ?? b}`, '');
    o.push('| Рецепт | Из чего | Монет | Время | Выносливость | Результат |');
    o.push('|---|---|---|---|---|---|');
    for (const [id, r] of list) {
      const inputs = Object.entries(r.inputs).map(([k, v]) => `${RES(k)} ×${v}`).join(', ');
      const out = r.output?.resource ? RES(r.output.resource) : r.output?.item ? r.output.item : r.output?.food ? (crafting.recipes[r.output.food]?.name ?? r.output.food) : r.output?.kind === 'storageUpgrade' ? `Улучшение склада ${r.output.tier}` : '—';
      o.push(`| ${r.name ?? id} | ${inputs} | ${r.coins || '—'} | ${r.craftMs ? minutes(r.craftMs) : '—'} | ${r.staminaCost ?? '—'} | ${out} |`);
    }
    o.push('');
  }

  o.push('## Корм и кормушки', '');
  o.push('Каждый тип ест свой корм. Один корм восстанавливает **' + feeding.healPerFeed + ' HP**, ягода — ' + feeding.berryHeal + '.');
  o.push('');
  o.push('| Корм | Какие типы едят | Улучшенная версия | Крафт |');
  o.push('|---|---|---|---|');
  for (const [feed, list] of Object.entries(feeding.diet)) {
    const recipe = crafting.recipes[feed];
    const up = feeding.trayUpgrades[feed];
    o.push(`| ${up ? (feeding.foods[up]?.name ?? up) : (feeding.foods[feed]?.name ?? feed)} | ${list.map(T).join(', ')} | ${up ? `базовый: ${feeding.foods[feed]?.name ?? feed}` : '—'} | ${recipe ? Object.entries(recipe.inputs).map(([k, v]) => `${RES(k)} ×${v}`).join(', ') : '—'} |`);
  }
  o.push('');
  o.push('Кормушка (`Feeder`) ставится на землю и позволяет Яккамону поесть самому, когда он устал на работе.');
  o.push('');
  o.push('### Бесплатный корм по уровням', '');
  o.push('| Уровень фермы | Корм | Количество |');
  o.push('|---|---|---|');
  for (const [lvl, g] of Object.entries(feeding.freeGrants)) {
    o.push(`| ${lvl} | ${feeding.foods[g.food]?.name ?? g.food} | ${g.amount} |`);
  }
  o.push('');

  write('SPRAVOCHNIK-FERMA.md', o);
}

// ---------------------------------------------------------------- treasures

{
  const o = HEAD('Амулеты и награды', 'Что такое амулеты, сколько их бывает и какие бывают наградные боксы.');
  o.push('## Амулеты', '');
  o.push(`Амулет в игре — это не предмет с характеристиками, а пара **«тип . редкость»**.`);
  o.push(`Например \`${charms.monsterTypes[0]}.common\` или \`${charms.monsterTypes[3]}.legendary\`.`);
  o.push('Контракты просят амулеты именно так: указывая тип и редкость, а не конкретный предмет.');
  o.push('');
  o.push(`Всего комбинаций: **${charms.monsterTypes.length} типов × ${charms.rarityOrder.length} редкостей = ${charms.monsterTypes.length * charms.rarityOrder.length}**.`);
  o.push('');
  o.push('### Слоты амулетов', '');
  o.push('Количество амулетов, которые можно держать, растёт с уровнем фермы.');
  o.push('');
  o.push('| Уровень фермы | Слотов |');
  o.push('|---|---|');
  for (const [lvl, n] of Object.entries(charms.slotsByLevel)) o.push(`| ${lvl} | ${n} |`);
  o.push('');
  o.push('### Редкости', '');
  o.push('| Редкость | Ранг в ловле |');
  o.push('|---|---|');
  for (const r of charms.rarityOrder) {
    const rank = charms.rarityTiers[r];
    o.push(`| ${RARITY_RU[r] ?? r} | ${rank !== undefined ? rank : '— (в ловле не встречается)'} |`);
  }
  o.push('');
  o.push('Ранг есть только у трёх ловящихся редкостей — `rare` и `legendary` в ловле не попадаются.');
  o.push('');

  o.push('## Наградные боксы', '');
  o.push(`Боксы открываются с **${boxes.unlockLevel} уровня фермы**. Четыре семейства, у каждого свой набор:`);
  o.push('');
  o.push('| Семейство | Уровни |');
  o.push('|---|---|');
  const FAM = { food: 'Еда', standard: 'Обычные', resource: 'Ресурсы', referral: 'За приглашения' };
  for (const [chain, list] of Object.entries(boxes.boxes)) {
    o.push(`| ${FAM[chain] ?? chain} | ${list.length} |`);
  }
  o.push('');
  o.push(`Всего боксов: **${boxes.all.length}**. Уровень определяется префиксом имени (${boxes.tiers.join(' → ')}).`);
  o.push('');
  o.push('| Бокс | Семейство | Уровень |');
  o.push('|---|---|---|');
  for (const [chain, list] of Object.entries(boxes.boxes)) {
    for (const b of list) {
      const tier = boxes.tiers.find((t) => b.startsWith(`${t}-`)) ?? '—';
      o.push(`| \`${b}\` | ${FAM[chain] ?? chain} | ${tier} |`);
    }
  }
  o.push('');
  write('SPRAVOCHNIK-NAGRADY.md', o);
}

// ------------------------------------------------------------------- readme

// Emitted from here rather than kept as a hand-written file, because
// `yk:extract` rebuilds data/yakkamon/ from scratch and would delete it.
{
  const o = [];
  o.push('# Данные Yakkamon', '');
  o.push('Статические каталоги из сохранённой сборки клиента `yakkamon.com/play`.');
  o.push('В выгрузке встречаются заготовки, а значения могут меняться между сборками.');
  o.push('Результаты сверки с текущим клиентом и открытые вопросы — в [журнале проверки](../../docs_research/yakkamon-mechanics.md).');
  o.push('');
  o.push('Файл генерируется `scripts/yakkamon-guides.mjs` — правьте шаблон там, а не здесь.');
  o.push('');

  o.push('## Готовые материалы для сайта', '');
  o.push('| Файл | О чём |');
  o.push('|---|---|');
  const guides = [
    ['SPISOK-YAKKAMONOV.md', '**Список Яккамонов** — сводная таблица, врождённые работы по типам, карточка на каждого'],
    ['SPISOK-NAVYKOV.md', '**Список навыков** — сводная таблица, разбор по типам, механика и шпаргалка по фермерским'],
    ['SPRAVOCHNIK-TIPY.md', `**Типы** — таблица эффективности ${types.types.length}×${types.types.length}, кто кого бьёт, автоатаки`],
    ['SPRAVOCHNIK-OHOTA.md', '**Охота** — спавны по зонам, сафари, приманки, приручение, легендарная охота'],
    ['SPRAVOCHNIK-FERMA.md', '**Ферма** — ресурсы, культуры, мутации, ноды, корм, все рецепты крафта'],
    ['SPRAVOCHNIK-PROGRESS.md', '**Прогрессия** — кривая опыта, тиры, архетипы, земля, залы'],
    ['SPRAVOCHNIK-BOY.md', '**Бой** — параметры движка, эффективность, предметы, додзё'],
    ['SPRAVOCHNIK-KONTRAKTY.md', `**Контракты** — ${contracts.count} заказов: что просят и сколько платят`],
    ['SPRAVOCHNIK-NAGRADY.md', `**Амулеты и награды** — слоты амулетов, редкости, ${boxes.all.length} наградных боксов`],
  ];
  for (const [f, d] of guides) o.push(`| [${f}](${f}) | ${d} |`);
  o.push('');

  o.push('## Машиночитаемые данные', '');
  o.push('| Файл | Что внутри |');
  o.push('|---|---|');
  const json = [
    ['species.json', `Виды: статы, типы, редкость, архетипы, тираж, врождённые работы, пул навыков (${species.length})`],
    ['skills.json', `Навыки с полной механикой \`work.rules\` / \`duel.fx\` (${skills.length})`],
    ['learnsets.json', 'Стартовые навыки, видовые пулы, уровни открытия'],
    ['jobs.json', 'Врождённые работы: кто открывает по типу с какого уровня'],
    ['world/types.json', 'Карта типов, матрица эффективности, автоатаки'],
    ['world/world.json', 'Настройки мира, сафари, зоны'],
    ['world/spawns.json', 'Спавны по зонам фермы и сафари + разворот «вид → где встречается»'],
    ['world/gyms.json', `Залы: составы, награды (${Object.keys(gyms.gyms).length})`],
    ['world/resources.json', 'Ресурсы, культуры, ресурсные ноды'],
    ['world/progression.json', 'XP-кривая, грейды, архетипы, редкости, стартовые сборки'],
    ['world/crafting.json', `Рецепты крафта и корма (${crafting.count})`],
    ['world/feeding.json', 'Корм: какой тип что ест, лечение, улучшения кормушки'],
    ['world/bait.json', `Приманки и шансы (${bait.count})`],
    ['world/temper.json', 'Приручение: шансы по звёздам, нравы, кормление'],
    ['world/legendary.json', 'Легендарная охота: цель, порог, дневной лимит'],
    ['world/contracts.json', `${contracts.count} контрактов и недельная ротация`],
    ['world/charms.json', 'Амулеты: слоты по уровням, редкости'],
    ['world/boxes.json', `Наградные боксы (${boxes.all.length})`],
    ['world/battle.json', 'Константы боевого движка, предметы'],
    ['world/dojo.json', `Испытания додзё (${dojo.count})`],
    ['world/land.json', 'Участки земли, постройки, стоимость улучшений'],
    ['species.csv / skills.csv', 'Те же данные таблицей — для Excel/Sheets'],
  ];
  for (const [f, d] of json) o.push(`| [${f}](${f}) | ${d} |`);
  o.push('');

  o.push('## Как обновить', '');
  o.push('```sh');
  o.push('npm run yk:all       # всё подряд: данные → спрайты → markdown → проверки');
  o.push('```');
  o.push('');
  o.push('Отдельные шаги, если нужно только часть:');
  o.push('');
  o.push('```sh');
  o.push('npm run yk:extract   # скачать чанки в _yakkamon_raw/ и собрать виды/навыки/работы');
  o.push('npm run yk:world     # собрать мир: типы, спавны, крафт, контракты, бой');
  o.push('npm run yk:i18n      # приложить официальный русский перевод игры');
  o.push('npm run yk:sprites   # скачать спрайты видов в public/sprites/yakkamon/');
  o.push('npm run yk:render    # пересобрать Markdown-списки и справочники');
  o.push('npm run yk:verify    # проверить перекрёстные ссылки');
  o.push('```');
  o.push('');
  o.push('Скачанные чанки кэшируются в `_yakkamon_raw/` (в git не попадает). Повторный прогон');
  o.push('без сети: `node scripts/yakkamon-extract.mjs --offline`.');
  o.push('');
  o.push('**Внимание:** имена чанков содержат хеш (`config-CBGBpP5f.js`). После обновления игры');
  o.push('хеши меняются — поправьте константы в начале `yakkamon-extract.mjs`, взяв новые имена');
  o.push('из `<script src>` на странице `/play`, и синхронизируйте их в `yakkamon-world.mjs`.');
  o.push('Файл русского перевода `yakkamon-i18n.mjs` находит сам по имени в бандле.');
  o.push('');
  o.push('Как эти данные показываются на сайте — в [docs_research/yakkamon-section.md](../../docs_research/yakkamon-section.md).');
  o.push('');

  o.push('## Что стоит знать про данные', '');
  o.push('- **Внутренние id ≠ имена.** В коде виды зовутся `waddla`, `spudling`; игроку показываются');
  o.push('  Pudge, Conkar. В JSON есть и то и другое — `id` и `name`.');
  o.push('- **Официальный русский перевод** лежит рядом с данными: поля `nameRu`, `descriptionRu`,');
  o.push('  `typeRu`, а также `i18n/ru.json` (словари) и `i18n/dictionary-ru.json` (сырой каталог');
  o.push('  игры, 3495 строк). Покрытие: 39/39 видов, 375/375 навыков и описаний, 219/219 контрактов.');
  o.push(`- **\`placeholderNN\`** — слоты, которые игра ещё не анонсировала (${species.filter((s) => s.placeholder).length} шт.).`);
  o.push('  У части из них имя в клиенте уже есть (Genesis-набор), у остальных — нет.');
  o.push('- **Тираж (\`supply\`)** заполнен только у Genesis-существ.');
  o.push('- **\`pool\`** у навыка: `generic` — всем, `type` — только своему типу, `species` — конкретным видам.');
  o.push('- **Механика навыка** лежит целиком в `work.rules` / `duel.fx`, рядом — готовая расшифровка');
  o.push('  (`workSummary` / `battleSummary`). У боевых эффектов проценты встречаются под разными');
  o.push('  именами (`pct`, `pctMax`, `pctCurrent`, `pctAtk`, `powerFrom`) — расшифровка учитывает все.');
  o.push('- **Врождённые работы (\`jobs\`)** открываются по типу и уровню, их нельзя выучить.');
  o.push('- **Коэффициенты сопоставления типов** (1.25 / 0.75) воспроизведены в матрице `types.json`. Дуэльная формула преобразует их в свои проценты урона.');
  o.push('- **Контракты** бывают трёх видов требований: ресурс, еда и амулет. Ротация — 5 слотов.');
  o.push('- **Амулет** — это пара «тип.редкость», а не предмет. В ловле встречаются только 3 редкости');
  o.push('  из 5: у `rare` и `legendary` ранга нет.');
  o.push('- **Ассеты и правила расходятся:** спрайты есть у 24 видов, озвучка — у 39.');
  o.push('- **Обманчивые имена файлов:** `textureRecipes-*.js` — сериализатор снимков сцены,');
  o.push('  `selectionRingPlan-*.js` — планы размещения декора и экономика земли.');
  o.push('- **Чего в клиенте нет** (проверено сплошным поиском): амулеты как предметы с');
  o.push('  характеристиками, аукционы, вторжения, таблицы дропа, опыт за убийство монстра,');
  o.push('  определения достижений и квестов.');
  o.push('');
  o.push('Подробный инвентарь чанков — в [docs_research](../../docs_research/).');
  o.push('');

  write('README.md', o);
}

// ---------------------------------------------------------------- progress

{
  const o = HEAD('Прогрессия: уровни, тиры и земля', 'Кривая опыта, редкости, архетипы, участки земли и залы.');
  const { xp } = progression;
  o.push('## Кривая опыта', '');
  o.push(`Опыт для шага на уровень: **${xp.constants.baseXp} × ${xp.constants.multiplier}^(уровень−2)**, округление вверх до ${xp.constants.roundTo}.`);
  o.push(`Максимальный уровень: **${xp.maxLevel}**. Всего опыта до максимума: **${xp.cumulative[xp.maxLevel].toLocaleString('ru-RU')}**.`);
  o.push('');
  o.push('| Уровень | Нужно опыта | Всего накоплено |');
  o.push('|---|---|---|');
  for (let l = 2; l <= xp.maxLevel; l++) o.push(`| ${l} | ${xp.perLevel[l]} | ${xp.cumulative[l].toLocaleString('ru-RU')} |`);
  o.push('');

  o.push('## Тиражи и редкость', '');
  o.push('| Редкость | Ранг |');
  o.push('|---|---|');
  for (const [r, rank] of Object.entries(progression.rarityRanks)) o.push(`| ${RARITY_RU[r] ?? r} | ${rank} |`);
  o.push('');

  o.push('## Грейды роста', '');
  o.push('Грейд задаёт разброс характеристик существа.');
  o.push('');
  o.push('| Грейд | Мин | Макс | Шанс |');
  o.push('|---|---|---|---|');
  for (const [t, v] of Object.entries(progression.growthTiers)) o.push(`| ${t} | ${v.min} | ${v.max} | ${v.chance}% |`);
  o.push('');

  o.push('## Архетипы', '');
  o.push('Архетип — множители к базовым характеристикам.');
  o.push('');
  o.push('| Архетип | HP | ATK | DEF | SPD |');
  o.push('|---|---|---|---|---|');
  for (const [a, w] of Object.entries(progression.archetypes)) {
    o.push(`| ${ARCH_RU[a] ?? a} | ×${w.hp} | ×${w.atk} | ×${w.def} | ×${w.spd} |`);
  }
  o.push('');

  o.push('## Пороги уровней', '');
  o.push('На этих уровнях существо получает бонусы.');
  o.push('');
  o.push('| Уровень | Бонус |');
  o.push('|---|---|');
  for (const m of progression.monsterLevelMilestones) o.push(`| ${m.level} | +${m.statPercent}% к характеристикам |`);
  for (const m of progression.workMilestones) {
    const bits = [m.workSpeedPercent ? `+${m.workSpeedPercent}% скорости работы` : null, m.restBonusSlots ? `+${m.restBonusSlots} чанк выносливости` : null].filter(Boolean).join(', ');
    o.push(`| ${m.level} | ${bits} |`);
  }
  o.push('');

  o.push('## Земля', '');
  o.push('| Зона | Клетки | Уровень фермы | Цена |');
  o.push('|---|---|---|---|');
  for (const u of land.landUnlocks) {
    o.push(`| ${u.area} | ${u.lands.map((l) => `${l.col},${l.row}`).join(' · ')} | ${u.farmLevel} | ${u.cost ? u.cost.toLocaleString('ru-RU') : 'бесплатно'} |`);
  }
  o.push('');
  o.push('### Стоимость улучшений', '');
  o.push('| Уровень | Ресурсы | Время |');
  o.push('|---|---|---|');
  for (const [lvl, cost] of Object.entries(land.upgradeCosts ?? {}).sort((a, b) => a[0] - b[0])) {
    const res = Object.entries(cost).map(([k, v]) => `${k === 'coin' ? 'Монеты' : RES(k)} ×${v}`).join(', ');
    const ms = land.upgradeDurationsMs?.[lvl];
    o.push(`| ${lvl} | ${res} | ${ms ? minutes(ms) : '—'} |`);
  }
  o.push('');

  o.push('## Залы', '');
  o.push(`Всего залов: **${Object.keys(gyms.gyms).length}**. Суммарная награда: **${gyms.totals.coins.toLocaleString('ru-RU')} монет** и **${gyms.totals.trainerXp.toLocaleString('ru-RU')} опыта тренера**.`);
  o.push('');
  o.push('| Зал | Где | Открыт на | Редкий вид | Боёв | Награда (монеты / опыт) |');
  o.push('|---|---|---|---|---|---|');
  for (const [id, g] of Object.entries(gyms.gyms)) {
    const coins = g.battles.reduce((s, b) => s + (b.reward?.coins ?? 0), 0);
    const xpSum = g.battles.reduce((s, b) => s + (b.reward?.trainerXp ?? 0), 0);
    const place = g.place.kind === 'land' ? `земля, ур. ${g.place.level}` : `${g.place.zone} / ${g.place.section}`;
    o.push(`| ${g.name} | ${place} | ${g.place.level ?? '—'} | ${g.rare ? spName(g.rare) : '—'} | ${g.battles.length} | ${coins} / ${xpSum} |`);
  }
  o.push('');
  o.push('### Составы залов', '');
  for (const [id, g] of Object.entries(gyms.gyms)) {
    o.push(`**${g.name}**`, '');
    for (const [i, b] of g.battles.entries()) {
      const team = b.team.map((t) => `${spName(t.species)} (${t.level} ур.${t.build?.skills ? `, ${t.build.skills.map(skillName).join(' + ')}` : ''})`).join(' · ');
      const reward = b.reward ? ` — ${b.reward.coins} монет, ${b.reward.trainerXp} опыта` : '';
      o.push(`- Бой ${i + 1}: ${team}${reward}`);
    }
    o.push('');
  }
  write('SPRAVOCHNIK-PROGRESS.md', o);
}

// ---------------------------------------------------------------- battle

{
  const o = HEAD('Бой: движок, предметы и додзё', 'Технические параметры боя, боевые предметы и испытания додзё.');
  const { engine, duel } = battle;
  o.push('## Параметры движка', '');
  o.push('| Параметр | Значение |');
  o.push('|---|---|');
  o.push(`| Тик | ${engine.tickMs} мс |`);
  o.push(`| Базовых действий в секунду | ${engine.baseActionsPerSec} |`);
  o.push(`| Потолок скорости | ×${engine.speedCap} |`);
  o.push(`| Поле боя | ${engine.field.w} × ${engine.field.h} |`);
  o.push(`| Делитель урона | ${engine.damageDivisor} |`);
  o.push(`| Разброс урона | ${engine.variancePct[0]}–${engine.variancePct[1]}% |`);
  o.push(`| Старт овертайма | ${engine.overtimeStartSec} с |`);
  o.push(`| Предел боя | ${engine.capSec} с |`);
  o.push(`| Передышка после удара | ${engine.strikeLockTicks} тиков |`);
  o.push(`| Откат предмета | ${engine.itemCooldownTicks} тиков |`);
  o.push('');
  o.push('## Множители урона в дуэльной формуле клиента', '');
  o.push('Дуэльная формула переводит преимущество и сопротивление из матрицы типов в проценты урона. При нескольких защитных типах множители применяются последовательно.', '');
  o.push('| Ситуация | Урон |');
  o.push('|---|---|');
  o.push(`| Супер-эффективно | ${duel.superPct}% |`);
  o.push(`| Слабо | ${duel.resistPct}% |`);
  o.push(`| Два сопротивляющихся типа | ${(duel.resistPct ** 2 / 100).toLocaleString('ru-RU')}% |`);
  o.push(`| Совпадение по типу | ${duel.sameTypePct}% |`);
  o.push('');
  o.push('## Состав команды', '');
  o.push('| Параметр | Значение |');
  o.push('|---|---|');
  o.push(`| В бою | ${duel.teamSize} |`);
  o.push(`| В резерве | ${duel.reserveSize} |`);
  o.push(`| Всего в отряде | ${duel.teamSize + duel.reserveSize} |`);
  o.push(`| Тиков на смену | ${duel.switchInTicks} |`);
  o.push(`| Немота | ${duel.silenceTicks} тиков |`);
  o.push('');

  o.push('## Боевые предметы', '');
  o.push('| Предмет | Эффект | Срабатывает |');
  o.push('|---|---|---|');
  for (const id of battle.itemOrder) {
    const it = battle.items[id];
    const trig = it.trigger.kind === 'hpBelow' ? `когда HP ниже ${it.trigger.percent}%` : it.trigger.kind === 'battleStart' ? 'в начале боя' : it.trigger.kind;
    const eff = it.effect.kind === 'heal' ? `лечит ${it.effect.amount}` : it.effect.kind === 'flat' ? `+${it.effect.amount} к ${it.effect.stat.toUpperCase()}` : it.effect.kind;
    o.push(`| ${it.name} | ${eff} | ${trig} |`);
  }
  o.push('');

  o.push('## Додзё', '');
  o.push(`Всего испытаний: **${dojo.count}**.`);
  o.push('');
  o.push('| Испытание | Описание | Противники |');
  o.push('|---|---|---|');
  for (const [id, c] of Object.entries(dojo.challenges)) {
    const enemies = c.enemies.map((e) => `${spName(e.species)} (${e.level})`).join(', ');
    o.push(`| ${c.name} | ${c.blurb} | ${enemies} |`);
  }
  o.push('');
  write('SPRAVOCHNIK-BOY.md', o);
}

// ---------------------------------------------------------------- contracts

{
  const o = HEAD('Контракты', `Заказы жителей: что просят, сколько и сколько платят. Всего **${contracts.count}** контрактов — ${contracts.singleAsk} с одной поставкой и ${contracts.multiAsk} с несколькими.`);
  o.push('Ассортимент обновляется по неделям. В ротации пять слотов: два закреплённых заказа и пул,');
  o.push('из которого добираются остальные. Это подтверждается таблицей ротации в клиенте.');
  o.push('');

  const rows = Object.entries(contracts.contracts).map(([id, c]) => ({
    id,
    ...c,
    value: c.asks.reduce((s, a) => s + (a.amount ?? 0), 0),
  }));
  rows.sort((a, b) => b.rewardCoins - a.rewardCoins);

  o.push('## Самые выгодные', '');
  o.push('| Контракт | Нужно | Награда |');
  o.push('|---|---|---|');
  const askText = (c) => c.asks.map((a) => {
    if (a.resource) return `${RES(a.resource)} ×${a.amount}`;
    if (a.food) return `${crafting.recipes[a.food]?.name ?? a.food} ×${a.amount}`;
    if (a.kind === 'charm') return `амулет: ${a.type ? T(a.type) : 'любой'}${a.rarity ? `, ${RARITY_RU[a.rarity] ?? a.rarity}` : ''} ×${a.amount}`;
    return `? ×${a.amount}`;
  }).join(' + ');
  for (const r of rows.slice(0, 15)) o.push(`| ${r.name} | ${askText(r)} | **${r.rewardCoins}** |`);
  o.push('');

  o.push('## Все контракты', '');
  o.push('| Контракт | Что нужно | Монет | Описание |');
  o.push('|---|---|---|---|');
  for (const r of rows) {
    o.push(`| ${r.name} | ${askText(r)} | ${r.rewardCoins} | ${r.description ?? ''} |`);
  }
  o.push('');
  write('SPRAVOCHNIK-KONTRAKTY.md', o);
}
