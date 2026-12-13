import { useState } from 'react';
import type { Crop } from './FarmTables';
import { TypeChip } from './ui';
import { yk, type YkLang } from './useYkLang';
import { canSelectFarmSkill, farmerWorkSkillLevels, formatFarmTime, type FarmWorkSkill } from './farm-work';
import './farm-cards.css';

type LabelMap = Record<string, { en: string; ru: string | null }>;

export const cropSpeedSkillIds = [
  'green-thumb', 'photosynthesis', 'verdant-touch',
  'rock-fruit-enthusiast', 'fruity-friend', 'enthusiast', 'motivational-leader',
  'friendly', 'helpful-farmer',
];

type CropRole = 'grower' | 'partner';

interface Props {
  crops: Record<string, Crop>;
  mutations: Record<string, Record<string, string>>;
  typeLabels: LabelMap;
  skills: FarmWorkSkill[];
  lang: YkLang;
}

const growerTypes: Record<string, string> = { rockfruit: 'rock', grass: 'grass', psycrop: 'psychic' };
// The client rounds the configured cycle to a whole number of steps before applying speed.
const growthStepMs = 4400;
const growthStepProgress = 8;
const wateringIntervalMs = 20_000;
const wateringProgress = 36;

function growthTime(cycleMs: number, bonus: number, watered = false) {
  const steps = Math.max(1, Math.round(cycleMs / growthStepMs));
  const stepMs = Math.round(growthStepMs / (1 + bonus / 100));
  const target = steps * growthStepProgress;
  for (let step = 1; step <= steps; step++) {
    const elapsed = step * stepMs;
    const wateredProgress = watered ? Math.floor(elapsed / wateringIntervalMs) * wateringProgress : 0;
    if (step * growthStepProgress + wateredProgress >= target) return elapsed;
  }
  return steps * stepMs;
}

export default function CropCards({ crops, mutations, typeLabels, skills, lang }: Props) {
  const ru = lang === 'ru';
  const bonuses = skills.map((skill) => ({
    id: skill.id,
    name: yk(lang, skill.nameRu, skill.name),
    type: skill.type,
    generic: skill.pool === 'generic',
    compatibleSpecies: skill.compatibleSpecies,
    rules: skill.work?.rules
      .map((rule, index) => ({
        ...rule,
        auraKey: rule.reach?.who === 'others' ? `${skill.id}:${index}` : undefined,
      }))
      .filter(({ effect, when, reach }) =>
        effect.kind === 'speed' && (effect.percent ?? 0) > 0
        && (when?.job === 'work' || when?.job === 'farm')
        && (!reach || reach.who === 'self' || reach.who === 'others')) ?? [],
  }));
  const [skillIds, setSkillIds] = useState<Record<string, Partial<Record<CropRole, string[]>>>>({});
  const toggleSkill = (cropId: string, role: CropRole, skillId: string, checked: boolean) => {
    setSkillIds((previous) => {
      const byRole = previous[cropId] ?? {};
      const selected = byRole[role] ?? [];
      return { ...previous, [cropId]: { ...byRole, [role]: checked
        ? [...selected, skillId] : selected.filter((id) => id !== skillId) } };
    });
  };
  const [watered, setWatered] = useState(false);
  const cropName = (id: string) => yk(lang, crops[id]?.nameRu, crops[id]?.name?.split('|')[0] ?? id);
  const typeName = (id: string) => yk(lang, typeLabels[id]?.ru, typeLabels[id]?.en ?? id);

  return (
    <section id="crops" className="yk-crops" aria-labelledby="yk-crops-heading">
      <h2 className="yk-h3" id="yk-crops-heading">{ru ? 'Культуры' : 'Crops'}</h2>
      <div className="yk-production-controls">
        <label className="yk-check">
          <input type="checkbox" checked={watered} onChange={(event) => setWatered(event.target.checked)} />
          <span>{ru ? 'С поливом' : 'With watering'}</span>
        </label>
        <p className="yk-muted-p">
          {ru
            ? 'Например, +30% к скорости делит время шага роста на 1,3. В расчёте работники начинают одновременно и до урожая работают без перерыва.'
            : 'For example, +30% speed divides the growth step time by 1.3. Workers start together and work continuously until harvest.'}
        </p>
      </div>
      <p className="yk-crop-water-note">
        <TypeChip type="water" label={typeName('water')} small />
        {ru
          ? 'Полив тратит 1 воду каждые 20 с и продвигает растущие культуры в зоне действия на 4,5 обычного шага роста. Урожай собирает садовод на своём следующем шаге.'
          : 'Watering uses 1 water every 20 s and advances growing crops within range by 4.5 growth steps. The grower harvests on their next step.'}
      </p>
      {[
        { id: 'base', label: ru ? 'Базовые культуры' : 'Base crops', crops: Object.entries(crops).filter(([, crop]) => !crop.base) },
        { id: 'mutations', label: ru ? 'Мутации' : 'Mutations', crops: Object.entries(crops).filter(([, crop]) => crop.base) },
      ].map((group) => (
        <div key={group.id} className="yk-resource-group">
          <h3 className="yk-h4">{group.label}</h3>
          <div className="yk-production-grid">
            {group.crops.map(([id, crop]) => {
              const base = crop.base ?? id;
              const grower = growerTypes[base];
              const partner = Object.entries(mutations[base] ?? {}).find(([, result]) => result === id)?.[0];
              const baseMs = growthTime(crop.cycleMs, 0);
              const workers = ([
                { role: 'grower', type: grower, label: ru ? 'Садовод' : 'Grower' },
                ...(partner ? [{ role: 'partner' as const, type: partner, label: ru ? 'Напарник' : 'Partner' }] : []),
              ] satisfies { role: CropRole; type: string; label: string }[]).map((worker) => {
                const eligible = bonuses
                  .filter((bonus) => bonus.generic || bonus.type === worker.type)
                  .flatMap((bonus) => {
                    const rules = bonus.rules.filter(({ when, reach }) =>
                      (!when?.resource || when.resource === crop.resource)
                      && (partner || (when?.while?.kind !== 'site_shared' && reach?.who !== 'others')));
                    return rules.length ? [{ ...bonus, rules }] : [];
                  });
                const selected = eligible.filter((bonus) => skillIds[id]?.[worker.role]?.includes(bonus.id));
                return { ...worker, eligible, selected };
              });
              const appliedAuras = new Set<string>();
              let hasDuplicateAura = false;
              let speedBonus = 0;
              const selectedRules = workers.flatMap(({ selected }) => selected.flatMap(({ rules }) => rules));
              for (const { effect, auraKey } of selectedRules) {
                if (auraKey && appliedAuras.has(auraKey)) {
                  hasDuplicateAura = true;
                  continue;
                }
                if (auraKey) appliedAuras.add(auraKey);
                speedBonus += effect.percent ?? 0;
              }
              const dryMs = growthTime(crop.cycleMs, speedBonus);
              const adjustedMs = growthTime(crop.cycleMs, speedBonus, watered);
              return (
                <article key={id} id={`crop-${id}`} className="yk-production-card">
                  <header>
                    <span className="yk-production-art">
                      <img src={`/sprites/yakkamon/resources/${crop.resource}.webp`} alt="" width={40} height={40} decoding="async" />
                    </span>
                    <div>
                      <h4>{cropName(id)}</h4>
                      <span>{ru ? 'Урожай' : 'Yield'} ×{crop.yield}</span>
                    </div>
                  </header>
                  {workers.map(({ role, type, label, eligible, selected }) => eligible.length > 0 && (
                    <details className="yk-work-skills" key={role} data-crop-role={role}>
                      <summary>
                        {label}{' '}{type && <TypeChip type={type} label={typeName(type)} small />}
                        <span className="yk-work-skill-count">{selected.length}/{farmerWorkSkillLevels.length}</span>
                      </summary>
                      <p className="yk-production-effect">{ru ? 'Навыки открываются на 1, 4 и 8 ур.' : 'Skills unlock at levels 1, 4 and 8.'}</p>
                      <div className="yk-work-skill-options" role="group" aria-label={`${cropName(id)} — ${label}`}>
                        {eligible.map((bonus) => (
                          <label className="yk-check" key={bonus.id}>
                            <input type="checkbox" checked={selected.includes(bonus)}
                              disabled={!canSelectFarmSkill(bonus, selected, farmerWorkSkillLevels.length)}
                              onChange={(event) => toggleSkill(id, role, bonus.id, event.target.checked)} />
                            <span>{bonus.name}{bonus.rules.map(({ effect, when, reach }) =>
                              ` · +${effect.percent}%`
                              + (reach?.who === 'others' ? (ru ? ' другому работнику' : ' to the other worker') : '')
                              + (when?.time === 'day' ? (ru ? ' днём' : ' by day') : '')
                              + (when?.while?.kind === 'site_shared' ? (ru ? ' вдвоём' : ' on a shared site') : '')).join('')}</span>
                          </label>
                        ))}
                      </div>
                    </details>
                  ))}
                  <dl className="yk-production-time">
                    <div><dt>{ru ? 'Базовое время' : 'Base time'}</dt><dd>{formatFarmTime(baseMs, lang)}</dd></div>
                    {speedBonus > 0 && <div>
                      <dt>{ru ? 'С навыками' : 'With skills'}</dt>
                      <dd>{formatFarmTime(dryMs, lang)}</dd>
                    </div>}
                    {watered && <div>
                      <dt>{speedBonus > 0 ? (ru ? 'Навыки и полив' : 'Skills and watering') : (ru ? 'С поливом' : 'With watering')}</dt>
                      <dd>{formatFarmTime(adjustedMs, lang)}</dd>
                    </div>}
                  </dl>
                  {speedBonus > 0 && <p className="yk-production-effect">
                    {ru ? `Навыки экономят ${formatFarmTime(baseMs - dryMs, lang)}` : `Skills save ${formatFarmTime(baseMs - dryMs, lang)}`}
                  </p>}
                  {hasDuplicateAura && <p className="yk-production-effect">
                    {ru ? 'Повторяющаяся аура учтена один раз.' : 'Each repeated aura is counted once.'}
                  </p>}
                  {watered && <p className="yk-production-effect">
                    {adjustedMs < dryMs
                      ? (ru ? `Полив экономит ${formatFarmTime(dryMs - adjustedMs, lang)}` : `Watering saves ${formatFarmTime(dryMs - adjustedMs, lang)}`)
                      : (ru ? 'Полив не сокращает этот цикл' : 'Watering does not shorten this cycle')}
                  </p>}
                  {crop.base ? (
                    <p className="yk-crop-mutations">{ru ? 'Мутация культуры' : 'Mutation of'} <a href={`#crop-${crop.base}`}>{cropName(crop.base)}</a></p>
                  ) : (
                    <ul className="yk-crop-mutations">
                      {Object.entries(mutations[id] ?? {}).map(([type, result]) => (
                        <li key={type}>
                          <TypeChip type={type} label={typeName(type)} small />
                          <span aria-hidden="true">→</span>
                          <a href={`#crop-${result}`}>{cropName(result)}</a>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
