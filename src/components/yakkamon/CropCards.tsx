import { useState } from 'react';
import type { Crop } from './FarmTables';
import { TypeChip } from './ui';
import { yk, type YkLang } from './useYkLang';
import { formatFarmTime, type FarmWorkSkill } from './farm-work';
import './farm-cards.css';

type LabelMap = Record<string, { en: string; ru: string | null }>;

export const cropSpeedSkillIds = [
  'green-thumb', 'photosynthesis', 'verdant-touch',
  'rock-fruit-enthusiast', 'fruity-friend', 'enthusiast', 'motivational-leader',
];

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
  const bonuses = skills.flatMap((skill) => {
    const rule = skill.work?.rules.find(({ effect, when, reach }) =>
      effect.kind === 'speed' && (effect.percent ?? 0) > 0
      && (when?.job === 'work' || when?.job === 'farm') && (!reach || reach.who === 'self')
    );
    return rule ? [{
      id: skill.id,
      name: yk(lang, skill.nameRu, skill.name),
      type: skill.type,
      generic: skill.pool === 'generic',
      percent: rule.effect.percent ?? 0,
      resource: rule.when?.resource,
      time: rule.when?.time,
    }] : [];
  });
  const [skillIds, setSkillIds] = useState<Record<string, string>>({});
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
              const eligible = bonuses.filter((bonus) =>
                (bonus.generic || bonus.type === grower || bonus.type === partner)
                && (!bonus.resource || bonus.resource === crop.resource));
              const skill = eligible.find((bonus) => bonus.id === skillIds[id]);
              const speedBonus = skill?.percent ?? 0;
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
                  {eligible.length > 0 && <label className="yk-field yk-resource-skill">
                    <span>{ru ? 'Навык роста' : 'Growth skill'}</span>
                    <select className="yk-select" value={skill?.id ?? ''}
                      aria-label={`${cropName(id)} — ${ru ? 'навык роста' : 'growth skill'}`}
                      onChange={(event) => {
                        const value = event.target.value;
                        setSkillIds((previous) => ({ ...previous, [id]: value }));
                      }}>
                      <option value="">{ru ? 'Без навыка' : 'No skill'}</option>
                      {eligible.map((bonus) => (
                        <option key={bonus.id} value={bonus.id}>
                          {bonus.name} · +{bonus.percent}%{bonus.time === 'day' ? (ru ? ' днём' : ' by day') : ''}
                          {!bonus.generic && bonus.type === partner && (ru ? ' · напарник' : ' · partner')}
                        </option>
                      ))}
                    </select>
                  </label>}
                  <dl className="yk-production-time">
                    <div><dt>{ru ? 'Базовое время' : 'Base time'}</dt><dd>{formatFarmTime(baseMs, lang)}</dd></div>
                    {skill && <div>
                      <dt>{ru ? 'С навыком' : 'With skill'}</dt>
                      <dd>{formatFarmTime(dryMs, lang)}</dd>
                    </div>}
                    {watered && <div>
                      <dt>{skill ? (ru ? 'Навык и полив' : 'Skill and watering') : (ru ? 'С поливом' : 'With watering')}</dt>
                      <dd>{formatFarmTime(adjustedMs, lang)}</dd>
                    </div>}
                  </dl>
                  {skill && <p className="yk-production-effect">
                    {ru ? `Навык ускоряет рост на ${formatFarmTime(baseMs - dryMs, lang)}` : `Skill saves ${formatFarmTime(baseMs - dryMs, lang)}`}
                  </p>}
                  {watered && <p className="yk-production-effect">
                    {adjustedMs < dryMs
                      ? (ru ? `Полив экономит ${formatFarmTime(dryMs - adjustedMs, lang)}` : `Watering saves ${formatFarmTime(dryMs - adjustedMs, lang)}`)
                      : (ru ? 'Полив не сокращает этот цикл' : 'Watering does not shorten this cycle')}
                  </p>}
                  <dl className="yk-crop-workers">
                    {grower && <div>
                      <dt>{ru ? 'Садовод' : 'Grower'}</dt>
                      <dd><TypeChip type={grower} label={typeName(grower)} small /></dd>
                    </div>}
                    {partner && <div>
                      <dt>{ru ? 'Напарник' : 'Partner'}</dt>
                      <dd><TypeChip type={partner} label={typeName(partner)} small /></dd>
                    </div>}
                  </dl>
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
