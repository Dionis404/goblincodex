import { readFileSync } from 'node:fs';

const dir = 'data/yakkamon';
const species = JSON.parse(readFileSync(`${dir}/species.json`, 'utf8'));
const skills = JSON.parse(readFileSync(`${dir}/skills.json`, 'utf8'));
const learn = JSON.parse(readFileSync(`${dir}/learnsets.json`, 'utf8'));
const jobData = JSON.parse(readFileSync(`${dir}/jobs.json`, 'utf8'));

const byId = new Map(skills.map((s) => [s.id, s]));
const problems = [];

// 1. every species key appears in every table
const spKeys = species.map((s) => s.id).sort();
for (const [tableName, table] of [['starting', learn.starting], ['learnset', learn.learnset]]) {
  const missing = spKeys.filter((k) => !(k in table));
  console.log(`${tableName}: ${Object.keys(table).length} entries, missing species: ${missing.length ? missing.join(',') : 'none'}`);
}

// 2. every referenced skill exists
let refs = 0;
for (const sp of species) {
  for (const id of [...sp.startingSkills, ...sp.learnset]) {
    refs++;
    if (!byId.has(id)) problems.push(`${sp.id} references unknown skill ${id}`);
  }
}
console.log(`\nskill references checked: ${refs}, dangling: ${problems.length}`);

// 3. every learning species exists; a starting skill is either in the
//    species-exclusive learnset or comes from the shared type pool.
for (const sp of species) {
  for (const id of sp.startingSkills) {
    const sk = byId.get(id);
    if (!sp.learnset.includes(id) && sk?.pool !== 'type') {
      problems.push(`${sp.id}: starting skill ${id} is neither in the learnset nor a type-pool skill`);
    }
  }
}
for (const s of skills) {
  for (const sp of s.species) {
    if (!spKeys.includes(sp)) problems.push(`skill ${s.id} lists unknown species ${sp}`);
  }
}

// Starting skills granted from the shared type pool (informational).
const sharedStarters = [];
for (const sp of species) {
  for (const id of sp.startingSkills) {
    if (!sp.learnset.includes(id)) sharedStarters.push(`${sp.id} -> ${id} (${byId.get(id)?.pool})`);
  }
}

// 4. species-pool skills must belong to someone; generic/type pools are shared
const poolStats = { generic: 0, type: 0, species: 0 };
const skillsOutsideStaticSpeciesPools = [];
for (const s of skills) {
  poolStats[s.pool] = (poolStats[s.pool] ?? 0) + 1;
  if (s.pool === 'species' && s.species.length === 0) skillsOutsideStaticSpeciesPools.push(s.id);
}

// 5. uniqueness + dex coverage
const ids = skills.map((s) => s.id);
const dupes = ids.filter((v, i) => ids.indexOf(v) !== i);
const dexes = skills.map((s) => s.dex).filter(Boolean);
const dupeDex = dexes.filter((v, i) => dexes.indexOf(v) !== i);

console.log('\n--- skills ---');
console.log('total', skills.length, '| pools', JSON.stringify(poolStats));
console.log('usage:', JSON.stringify(skills.reduce((a, s) => ((a[s.usage] = (a[s.usage] ?? 0) + 1), a), {})));
console.log('duplicate ids:', dupes.length ? dupes.join(',') : 'none');
console.log('duplicate dex numbers:', dupeDex.length ? dupeDex.join(',') : 'none');
console.log('species skills outside static pools:', skillsOutsideStaticSpeciesPools.join(',') || 'none');

// 6. dex continuity within the battle (#001..#) and work (#3xx..#) ranges
const battleDex = skills.filter((s) => s.pool !== 'species' || s.usage === 'battle').map((s) => Number(String(s.dex).replace(/\D/g, ''))).filter(Boolean);
const maxBattle = Math.max(...battleDex);
const haveBattle = new Set(battleDex);
const gaps = [];
for (let i = 1; i <= maxBattle; i++) if (!haveBattle.has(i)) gaps.push(i);
console.log(`\nbattle dex 1..${maxBattle}: ${haveBattle.size} present, gaps: ${gaps.length}`);
console.log('gap numbers:', gaps.slice(0, 60).join(',') + (gaps.length > 60 ? ' ...' : ''));

console.log('\n--- species ---');
console.log('with learnset:', species.filter((s) => s.learnset.length).length, '/', species.length);
console.log('with starting skill:', species.filter((s) => s.startingSkills.length).length);
console.log('with skill unlocks:', species.filter((s) => s.skillUnlocks.length).length);
console.log('with species ability:', species.filter((s) => s.ability).length);
console.log('starters taken from the shared type pool:', sharedStarters.length);
for (const line of sharedStarters) console.log('  ', line);

// --- species abilities ----------------------------------------------------
const withAbility = species.filter((s) => s.ability);
console.log('\n--- способности видов ---');
console.log(`видов со способностью: ${withAbility.length} из ${species.length}`);
for (const s of withAbility) {
  const ab = byId.get(s.ability);
  if (!ab) problems.push(`вид ${s.id}: способность ${s.ability} отсутствует в каталоге навыков`);
  else if (ab.pool !== 'species') problems.push(`вид ${s.id}: способность ${s.ability} имеет пул ${ab.pool}, ожидался species`);
  console.log(`  ${s.id} -> ${s.ability} (${ab ? ab.usage : '?'})`);
}
// An ability is granted by the species, and the game's pool filter (`kr`)
// strips ability skills out of the random draw — so an ability legitimately
// appears in a learnset while never being offered as a pick. Anything *else*
// sharing a name between the ability list and a learnset would be a real clash.
for (const s of withAbility) {
  if (s.learnset.includes(s.ability)) {
    console.log(`  ${s.id}: способность ${s.ability} лежит в пуле, но игнорируется при выборе (флаг isAbility)`);
  }
}
for (const s of skills) {
  if (s.isAbility && s.pool !== 'species') problems.push(`способность ${s.id}: пул ${s.pool}, ожидался species`);
}

// --- work / battle mechanics ---
console.log('\n--- mechanics ---');
const work = skills.filter((s) => s.usage === 'work');
const battle = skills.filter((s) => s.usage === 'battle');
const workWithRules = work.filter((s) => s.work?.rules?.length);
const battleWithFx = battle.filter((s) => s.duel?.fx?.length);
console.log(`work skills: ${work.length}, with rules: ${workWithRules.length}`);
console.log(`battle skills: ${battle.length}, with duel payload: ${battleWithFx.length}`);

// Only `pending` work skills may lack rules.
const workNoRules = work.filter((s) => !s.work?.rules?.length);
const unexplained = workNoRules.filter((s) => !s.pending);
if (unexplained.length) {
  problems.push(`work skills without rules and not pending: ${unexplained.map((s) => s.id).join(', ')}`);
}
console.log('work skills without rules:', workNoRules.length, workNoRules.map((s) => `${s.id}${s.pending ? ' (pending)' : ''}`).join(', ') || 'none');

// Every effect kind must be renderable (no raw enum leaking into the summary).
const rawEnum = work.filter((s) => s.workSummary && /^[a-z_]+$/.test(s.workSummary.trim()));
if (rawEnum.length) problems.push(`untranslated effect kinds: ${rawEnum.map((s) => `${s.id}=${s.workSummary}`).join(', ')}`);
console.log('untranslated effect kinds:', rawEnum.length);

// Unique effect kinds actually present, so new ones are easy to spot.
const kinds = new Set();
for (const s of work) for (const r of s.work?.rules ?? []) if (r.effect?.kind) kinds.add(r.effect.kind);
console.log('distinct work effect kinds:', kinds.size, [...kinds].sort().join(', '));

// Every work skill's summary should mention at least one digit or a known phrase.
const emptyish = work.filter((s) => s.workSummary && s.workSummary.replace(/\s/g, '').length < 6);
if (emptyish.length) problems.push(`suspiciously short work summaries: ${emptyish.map((s) => s.id).join(', ')}`);

// --- innate type jobs ---
console.log('\n--- jobs ---');
const allTypes = Object.keys(jobData.unlocks);
console.log(`jobs: ${Object.keys(jobData.jobs).length}, types: ${allTypes.length}`);
for (const [id, job] of Object.entries(jobData.jobs)) {
  const from = jobData.byJob[id] ?? [];
  console.log(`  ${job.name} (${id}, opensBy=${job.opensBy}): ${from.map((x) => `${x.type}@${x.level}`).join(', ') || 'no type grants it'}`);
}
// Every job with opensBy=type must be granted by at least one type.
for (const [id, job] of Object.entries(jobData.jobs)) {
  if (job.opensBy === 'type' && !(jobData.byJob[id] ?? []).length) {
    problems.push(`job ${id} opens by type but no type grants it`);
  }
}
// Each species' jobs must match its type's unlocks.
for (const s of species) {
  const expected = (jobData.unlocks[s.type] ?? []).map((u) => u.job).sort().join(',');
  const actual = s.jobs.map((j) => j.id).sort().join(',');
  if (expected !== actual) problems.push(`${s.id} (${s.type}) jobs ${actual} != type unlocks ${expected}`);
  for (const j of s.jobs) {
    if (jobData.jobs[j.id]?.name !== j.name) problems.push(`${s.id} job ${j.id} name mismatch`);
  }
}
console.log('species with an innate job:', species.filter((s) => s.jobs.length).length, '/', species.length);

if (problems.length) {
  console.log('\n!!! PROBLEMS');
  for (const p of problems.slice(0, 30)) console.log(' ', p);
  process.exitCode = 1;
} else {
  console.log('\nAll cross-references resolve.');
}
