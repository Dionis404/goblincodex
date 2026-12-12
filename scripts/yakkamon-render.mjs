#!/usr/bin/env node
/**
 * Renders data/yakkamon/*.json into two read-and-grep Markdown lists.
 *
 *   data/yakkamon/SPISOK-YAKKAMONOV.md   every species, one block per Dex number
 *   data/yakkamon/SPISOK-NAVYKOV.md      every skill, grouped by battle / work
 *
 * Run scripts/yakkamon-extract.mjs first, then this.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'yakkamon');
const read = (f) => JSON.parse(readFileSync(join(DIR, f), 'utf8'));

const species = read('species.json');
const skills = read('skills.json');
const jobData = read('jobs.json');
const byId = new Map(skills.map((s) => [s.id, s]));

// Species ids are internal keys; prefer the display name, and keep the id in
// parentheses when the display name came from a `placeholderNN` slot.
const speciesName = new Map(species.map((s) => [s.id, s.name]));
const sp = (id) => {
  const n = speciesName.get(id);
  return n ? `${n}` : id;
};

const TYPE_RU = {
  normal: 'Обычный', grass: 'Трава', water: 'Вода', fire: 'Огонь', rock: 'Камень',
  wind: 'Ветер', electric: 'Электро', bug: 'Жук', ice: 'Лёд', dark: 'Тьма',
  psychic: 'Психика', spirit: 'Дух', dragon: 'Дракон',
};
const RARITY_RU = {
  common: 'обычный', uncommon: 'необычный', exotic: 'экзотический',
  rare: 'редкий', legendary: 'легендарный',
};
const USAGE_RU = { battle: 'бой', work: 'работа' };
const POOL_RU = { generic: 'общий', type: 'по типу', species: 'видовой' };
const ARCH_RU = {
  balanced: 'сбалансированный', swift: 'быстрый', tank: 'танк',
  support: 'поддержка', bruiser: 'боец', glassCannon: 'стеклянная пушка',
};
const TYPE_ORDER = Object.keys(TYPE_RU);

const name = (id) => byId.get(id)?.name ?? id;

const ROLE_RU = { farmer: 'фермер', fighter: 'боец' };

// ------------------------------------------------------------- species list

const speciesOut = [];
speciesOut.push('# Список Яккамонов', '');
speciesOut.push(`Всего записей: **${species.length}**. Из них с настоящим именем — **${species.filter((s) => s.name).length}**, безымянных внутренних слотов — **${species.filter((s) => !s.name).length}**.`);
speciesOut.push('');
speciesOut.push('Данные сняты из клиента игры (`yakkamon.com/assets/`, чанки `config-*.js`, `catalog-*.js`, `main-*.js`) скриптом `scripts/yakkamon-extract.mjs`.');
speciesOut.push('');
speciesOut.push('| Поле | Значение |');
speciesOut.push('|---|---|');
speciesOut.push('| `dexId` | номер в дексе вида `#001` |');
speciesOut.push('| `id` | внутренний ключ (`placeholderNN` — ещё не анонсированный слот) |');
speciesOut.push('| База | ATK / DEF / HP / SPD на 1-м уровне |');
speciesOut.push('| Архетипы | роли с весами при генерации |');
speciesOut.push('| Тираж | только у Genesis-существ (`supply`) |');
speciesOut.push('| Врождённые работы | особая работа по типу (`jobs`), открывается с уровня |');
speciesOut.push('');
speciesOut.push('## Сводная таблица', '');
speciesOut.push('| Dex | Имя | id | Тип | Редкость | HP | ATK | DEF | SPD | Активность | Тираж |');
speciesOut.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const s of species) {
  speciesOut.push(
    `| ${s.dexId} | ${s.name ?? '—'} | \`${s.id}\` | ${TYPE_RU[s.type] ?? s.type} | ${RARITY_RU[s.rarity] ?? s.rarity} | ${s.baseHp} | ${s.baseAtk} | ${s.baseDef} | ${s.baseSpd} | ${s.activityPattern === 'nocturnal' ? 'ночь' : 'день'} | ${s.supply ?? '—'} |`
  );
}
speciesOut.push('');

// --------------------------------------------------------- innate type jobs

speciesOut.push('## Врождённые работы по типам', '');
speciesOut.push('Отдельная от навыков система: работа открывается **по типу** существа и уровню,');
speciesOut.push('её нельзя выучить или выбить в пуле. Поле `opensBy` показывает, чем она открывается.');
speciesOut.push('');
speciesOut.push('| Работа | id | Открывается | Типы | Уровень |');
speciesOut.push('|---|---|---|---|---|');
for (const [id, job] of Object.entries(jobData.jobs)) {
  const from = jobData.byJob[id];
  const types = from?.length ? from.map((x) => TYPE_RU[x.type] ?? x.type).join(', ') : '—';
  const levels = from?.length ? [...new Set(from.map((x) => x.level))].join(', ') : '—';
  speciesOut.push(`| ${job.name} | \`${id}\` | ${job.opensBy} | ${types} | ${levels} |`);
}
speciesOut.push('');
const noJob = Object.entries(jobData.unlocks).filter(([, l]) => !l.length).map(([t]) => TYPE_RU[t] ?? t);
speciesOut.push(`Типы без врождённой работы: **${noJob.join(', ')}**.`);
speciesOut.push('');
if (jobData.milestones?.length) {
  speciesOut.push('Пороги уровня (работают у фермеров):', '');
  for (const m of jobData.milestones) {
    const bits = [
      m.workSpeedPercent ? `+${m.workSpeedPercent}% скорости работы` : null,
      m.restBonusSlots ? `+${m.restBonusSlots} чанк выносливости` : null,
    ].filter(Boolean).join(', ');
    speciesOut.push(`- **${m.level} ур.** — ${bits}`);
  }
  speciesOut.push('');
}

// ------------------------------------------------------- species abilities

const withAbility = species.filter((s) => s.ability);
if (withAbility.length) {
  speciesOut.push('## Способности видов', '');
  speciesOut.push('Отдельная от навыков система: способность закреплена за видом, её нельзя выучить,');
  speciesOut.push('выбить или передать. У большинства видов способности нет — она есть только у');
  speciesOut.push('ограниченного набора существ.');
  speciesOut.push('');
  speciesOut.push('| Яккамон | Способность | Тип | Эффект |');
  speciesOut.push('|---|---|---|---|');
  for (const s of withAbility) {
    const ab = byId.get(s.ability);
    speciesOut.push(`| ${s.name ?? s.id} (${s.dexId}) | ${ab ? ab.name : s.ability} | ${ab?.usage === 'work' ? 'работа' : 'бой'} | ${ab ? ab.description : '—'} |`);
  }
  speciesOut.push('');
}

for (const s of species) {
  const title = s.name ? `${s.dexId} ${s.name}` : `${s.dexId} (${s.id})`;
  speciesOut.push(`## ${title}`, '');
  speciesOut.push(`- **Тип:** ${TYPE_RU[s.type] ?? s.type} (\`${s.type}\`)`);
  speciesOut.push(`- **Редкость:** ${RARITY_RU[s.rarity] ?? s.rarity} (\`${s.rarity}\`)`);
  speciesOut.push(`- **База:** ATK ${s.baseAtk} · DEF ${s.baseDef} · HP ${s.baseHp} · SPD ${s.baseSpd}`);
  speciesOut.push(`- **Активность:** ${s.activityPattern === 'nocturnal' ? 'ночной' : 'дневной'}`);
  speciesOut.push(`- **Архетипы:** ${s.archetypes.map((a) => ARCH_RU[a] ?? a).join(', ')}`);
  if (s.supply) speciesOut.push(`- **Тираж:** ${s.supply}`);
  if (s.ability) {
    const ab = byId.get(s.ability);
    speciesOut.push(`- **Способность:** ${ab ? ab.name : s.ability}${ab ? ` — ${ab.description}` : ''}`);
  }
  if (s.jobs.length) {
    speciesOut.push(`- **Врождённая работа:** ${s.jobs.map((j) => `${j.name} (с ${j.level} ур.)`).join(', ')}`);
  }
  if (s.placeholder) speciesOut.push(`- **Внутренний id:** \`${s.id}\`${s.name ? ' (имя уже задано)' : ' (имя ещё не задано)'}`);

  if (s.startingSkills.length) {
    speciesOut.push(`- **Стартовые навыки:** ${s.startingSkills.map((id) => name(id)).join(', ')}`);
  }
  if (s.learnset.length) {
    speciesOut.push(`- **Видовой пул:** ${s.learnset.map((id) => name(id)).join(', ')}`);
  }
  if (s.skillUnlocks.length) {
    const unlocks = s.skillUnlocks
      .map((u) => `${u.level} ур. — ${Object.entries(u.pools).map(([p, w]) => `${POOL_RU[p] ?? p} ${w}%`).join(' + ')} (${USAGE_RU[u.usage] ?? u.usage})`)
      .join('; ');
    speciesOut.push(`- **Открытие навыков:** ${unlocks}`);
  }
  speciesOut.push('');
}

// -------------------------------------------------------------- skill list

const totalBy = (k) => skills.reduce((a, s) => ((a[s[k]] = (a[s[k]] ?? 0) + 1), a), {});

const skillsOut = [];
skillsOut.push('# Список навыков Yakkamon', '');
skillsOut.push(`Всего навыков: **${skills.length}**. Боевых — **${totalBy('usage').battle}**, рабочих — **${totalBy('usage').work}**.`);
skillsOut.push('');
skillsOut.push('Источник — каталог навыков из клиента игры (`catalog-*.js`), скрипт `scripts/yakkamon-extract.mjs`.');
skillsOut.push('');
skillsOut.push('| Поле | Значение |');
skillsOut.push('|---|---|');
skillsOut.push('| `dexId` | номер в каталоге; `#V01`/`#V02` — особые вариантные навыки |');
skillsOut.push('| Пул | `общий` — доступен всем, `по типу` — только своему типу, `видовой` — только конкретным видам |');
skillsOut.push('| Класс | `attack`, `buff`, `debuff`, `aoe`, `reposition`, `other` |');
skillsOut.push('| Полоса уровней | диапазон уровней, на которых навык появляется в пуле |');
skillsOut.push('');
skillsOut.push('## Сводная таблица', '');
skillsOut.push('| Dex | Навык | id | Использование | Тип | Пул | Редкость | Классы | Сила | Уровни |');
skillsOut.push('|---|---|---|---|---|---|---|---|---|---|');
for (const s of skills) {
  skillsOut.push(
    `| ${s.dex} | ${s.name} | \`${s.id}\` | ${USAGE_RU[s.usage] ?? s.usage} | ${TYPE_RU[s.type] ?? s.type} | ${POOL_RU[s.pool] ?? s.pool} | ${RARITY_RU[s.rarity] ?? s.rarity} | ${s.classes.join(', ') || '—'} | ${s.power ?? '—'} | ${s.levelBand ? `${s.levelBand[0]}–${s.levelBand[1]}` : '—'} |`
  );
}
skillsOut.push('');

for (const usage of ['battle', 'work']) {
  const group = skills.filter((s) => s.usage === usage);
  skillsOut.push(`## ${usage === 'battle' ? 'Боевые навыки' : 'Рабочие навыки'} (${group.length})`, '');

  // battle first by pool then type; work by type
  const byType = new Map();
  for (const s of group) {
    if (!byType.has(s.type)) byType.set(s.type, []);
    byType.get(s.type).push(s);
  }
  const types = [...byType.keys()].sort(
    (a, b) => (TYPE_ORDER.indexOf(a) + 1 || 99) - (TYPE_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b)
  );

  for (const t of types) {
    const list = byType.get(t).sort((a, b) => String(a.dex).localeCompare(String(b.dex)));
    skillsOut.push(`### ${TYPE_RU[t] ?? t} (${list.length})`, '');
    for (const s of list) {
      const meta = [
        POOL_RU[s.pool] ?? s.pool,
        RARITY_RU[s.rarity] ?? s.rarity,
        s.power ? `сила ${s.power}` : null,
        s.levelBand ? `ур. ${s.levelBand[0]}–${s.levelBand[1]}` : null,
        s.pending ? 'числа ещё не заданы' : null,
      ].filter(Boolean).join(' · ');
      const who = s.learnsetSpecies.length
        ? ` — учат: ${s.learnsetSpecies.map(sp).join(', ')}`
        : '';
      // For work skills the effect line is the whole point; for battle skills
      // the description already states it, so the parsed payload is a bonus.
      const effect = s.usage === 'work'
        ? (s.workSummary ? `\n  - **Эффект:** ${s.workSummary}` : '\n  - **Эффект:** ещё не задан')
        : (s.battleSummary ? `\n  - **Разбор:** ${s.battleSummary}` : '');
      skillsOut.push(`- **${s.name}** \`${s.id}\` — ${s.description} _(${meta})_${who}${effect}`);
    }
    skillsOut.push('');
  }
}

// ------------------------------------------------------- farmer cheat sheet

const work = skills.filter((s) => s.usage === 'work');
const byJob = new Map();
for (const s of work) {
  const jobs = new Set((s.work?.rules ?? []).map((r) => r.when?.job ?? 'work'));
  for (const j of jobs) {
    if (!byJob.has(j)) byJob.set(j, []);
    byJob.get(j).push(s);
  }
}
const JOB_ORDER = ['work', 'gather', 'farm', 'irrigate', 'rest', 'idle'];

skillsOut.push('## Шпаргалка по фермерским навыкам', '');
skillsOut.push('Сгруппировано по работе, на которую действует навык (поле `when.job` в правилах).');
skillsOut.push('Навык с несколькими правилами попадает в несколько групп — это нормально.');
skillsOut.push('');
skillsOut.push(`Всего рабочих навыков: **${work.length}**. Из них **${work.filter((s) => s.workSummary).length}** с заданной механикой, **${work.filter((s) => s.pending).length}** помечены как «числа ещё не заданы» (\`pending\`).`);
skillsOut.push('');
for (const job of [...byJob.keys()].sort((a, b) => (JOB_ORDER.indexOf(a) + 1 || 99) - (JOB_ORDER.indexOf(b) + 1 || 99))) {
  const list = byJob.get(job).sort((a, b) => String(a.dex).localeCompare(String(b.dex)));
  const title = { work: 'Любая работа', gather: 'Добыча', farm: 'Ферма', irrigate: 'Полив', rest: 'Отдых', idle: 'Безделье' }[job] ?? job;
  skillsOut.push(`### ${title} (${list.length})`, '');
  for (const s of list) {
    const rules = (s.work?.rules ?? []).filter((r) => (r.when?.job ?? 'work') === job);
    const text = rules.map((r) => s.workSummary).filter(Boolean);
    const own = rules.length && s.work.rules.length > rules.length
      ? s.work.rules.filter((r) => (r.when?.job ?? 'work') !== job).length
      : 0;
    const note = own ? ` _(+${own} правило(а) на другой работе)_` : '';
    skillsOut.push(`- **${s.name}** — ${s.description}${note}${s.pending ? ' _(pending)_' : ''}`);
  }
  skillsOut.push('');
}

// --------------------------------------------------------------- write out

const write = (file, lines) => {
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
  writeFileSync(join(DIR, file), text);
  // Byte length, not character count: the Russian text is multi-byte in UTF-8.
  console.log(`${file} (${Buffer.byteLength(text)} bytes)`);
};

write('SPISOK-YAKKAMONOV.md', speciesOut);
write('SPISOK-NAVYKOV.md', skillsOut);
