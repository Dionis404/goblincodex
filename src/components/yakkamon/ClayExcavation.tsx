import { useState } from 'react';
import { ykFarmerWorkSpeedRange, ykRoleLevelCap } from '../../lib/yakkamon-stats';
import FarmerGrowthFields, { defaultFarmerGrowth, type FarmerGrowth, type FarmerRarityLabels } from './FarmerGrowthFields';
import { canSelectFarmSkill, farmerWorkSkillLevels, formatFarmTime, formatFarmRange, type FarmWorkSkill } from './farm-work';
import { TypeChip } from './ui';
import { yk, type YkLang } from './useYkLang';

export const excavationSkillIds = [
  'enthusiast', 'motivational-leader', 'friendly', 'naturally-handy', 'night-crawler', 'mine-master',
];

interface Props {
  skills: FarmWorkSkill[];
  rarityLabels: FarmerRarityLabels;
  typeLabels: Record<string, { en: string; ru: string | null }>;
  lang: YkLang;
}

interface Digger extends FarmerGrowth {
  level: number;
  skillIds: string[];
  wellFed: boolean;
}

const minimumLevel = 3;
const stepMs = 20_000;
const requiredSteps = 720;
const wellFedBonus = 5;
const workerCounts = [1, 2, 3, 4];
const levels = Array.from({ length: ykRoleLevelCap.farmer - minimumLevel + 1 }, (_, index) => index + minimumLevel);
const defaultDigger: Digger = { ...defaultFarmerGrowth, level: minimumLevel, skillIds: [], wellFed: false };

function excavationTime(intervals: number[]) {
  // A step contributes the same amount of progress whoever completes it.
  const next = [...intervals];
  let time = 0;
  for (let step = 0; step < requiredSteps; step++) {
    time = Math.min(...next);
    const worker = next.indexOf(time);
    next[worker] += intervals[worker];
  }
  return Math.round(time / 1000) * 1000;
}

export default function ClayExcavation({ skills, rarityLabels, typeLabels, lang }: Props) {
  const ru = lang === 'ru';
  const [workerCount, setWorkerCount] = useState(1);
  const [diggers, setDiggers] = useState<Digger[]>(() => workerCounts.map(() => defaultDigger));
  const [miningAura, setMiningAura] = useState(false);
  const typeName = (id: string) => yk(lang, typeLabels[id]?.ru, typeLabels[id]?.en ?? id);
  const activeDiggers = diggers.slice(0, workerCount);
  const mineMaster = skills.find((skill) => skill.id === 'mine-master');
  const auraPercent = mineMaster?.work?.rules.find(({ effect, reach }) =>
    effect.kind === 'speed' && reach?.doing === 'mine')?.effect.percent ?? 0;
  const options = skills.flatMap((skill) => {
    const rule = skill.work?.rules.find(({ effect, when, reach }) =>
      effect.kind === 'speed' && when?.job === 'work' && !reach);
    if (!rule?.effect.percent || (rule.when?.while?.kind === 'site_shared' && workerCount < 2)) return [];
    return [{
      id: skill.id,
      name: yk(lang, skill.nameRu, skill.name),
      compatibleSpecies: skill.compatibleSpecies,
      percent: rule.effect.percent,
      condition: rule.when?.time === 'night' ? (ru ? 'ночью' : 'by night')
        : rule.when?.while?.kind === 'site_shared' ? (ru ? 'в команде' : 'on a shared site') : '',
    }];
  });
  const leaderAura = skills.find((skill) => skill.id === 'motivational-leader')?.work?.rules.find(({ effect, reach }) =>
    effect.kind === 'speed' && reach?.who === 'others' && reach.doing === 'work')?.effect.percent ?? 0;
  const speeds = activeDiggers.map((digger, index) => {
    const skillBonus = options.reduce((total, option) =>
      total + (digger.skillIds.includes(option.id) ? option.percent : 0), 0);
    const nearbyLeader = activeDiggers.some((other, otherIndex) =>
      otherIndex !== index && other.skillIds.includes('motivational-leader'));
    const teamBonus = (miningAura ? auraPercent : 0) + (nearbyLeader ? leaderAura : 0);
    const multiplier = (1 + (skillBonus + teamBonus) / 100)
      * (digger.wellFed ? 1 + wellFedBonus / 100 : 1);
    const [min, max] = ykFarmerWorkSpeedRange(digger.rarity, digger.pace, digger.level, digger.variant);
    return { min: multiplier * (1 + min / 100), max: multiplier * (1 + max / 100) };
  });
  const baseTime = excavationTime(activeDiggers.map(() => stepMs));
  const fastest = excavationTime(speeds.map(({ max }) => Math.round(stepMs / max)));
  const slowest = excavationTime(speeds.map(({ min }) => Math.round(stepMs / min)));
  const updateDigger = (index: number, update: (digger: Digger) => Partial<Digger>) => setDiggers((previous) =>
    previous.map((digger, diggerIndex) => diggerIndex === index ? { ...digger, ...update(digger) } : digger));
  const skillLimit = (level: number) => farmerWorkSkillLevels.filter((unlock) => unlock <= level).length;

  return (
    <div className="yk-clay-dig">
      <h5>{ru ? 'Повторное открытие карьера' : 'Reopen the clay pit'}</h5>
      <dl className="yk-production-time">
        <div><dt>{ru ? 'Время раскопки' : 'Excavation time'}</dt>
          <dd>{formatFarmTime(baseTime, lang)}{(fastest !== baseTime || slowest !== baseTime) &&
            ` → ${formatFarmRange(fastest, slowest, (ms) => formatFarmTime(ms, lang))}`}</dd></div>
      </dl>
      <p className="yk-production-effect">
        <TypeChip type="rock" label={typeName('rock')} small />{' '}
        <TypeChip type="bug" label={typeName('bug')} small />{' '}
        {ru ? `с ${minimumLevel} ур.` : `Lv ${minimumLevel}+`}
      </p>
      <label className="yk-field yk-dig-count">
        <span>{ru ? 'Яккамонов на раскопке' : 'Yakkamon excavating'}</span>
        <select className="yk-select" value={workerCount} onChange={(event) => setWorkerCount(Number(event.target.value))}>
          {workerCounts.map((count) => <option key={count} value={count}>{count}</option>)}
        </select>
      </label>
      {activeDiggers.map((digger, index) => {
        const selected = options.filter(({ id }) => digger.skillIds.includes(id));
        const limit = skillLimit(digger.level);
        return (
          <details key={index} className="yk-dig-worker" open={workerCount === 1}>
            <summary>
              {ru ? 'Яккамон' : 'Yakkamon'} {index + 1} · {digger.level} {ru ? 'ур.' : 'Lv'}{' '}
              <span>· {formatFarmRange(speeds[index].min, speeds[index].max,
                (speed) => `${(speed * 100).toLocaleString(lang, { maximumFractionDigits: 1 })}%`)}</span>
            </summary>
            <div className="yk-dig-controls">
              <label className="yk-field">
                <span>{ru ? 'Уровень фермера' : 'Farmer level'}</span>
                <select className="yk-select" value={digger.level} onChange={(event) => {
                  const level = Number(event.target.value);
                  updateDigger(index, ({ skillIds }) => ({ level, skillIds: skillIds.slice(0, skillLimit(level)) }));
                }}>
                  {levels.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <FarmerGrowthFields growth={digger} rarityLabels={rarityLabels} lang={lang}
                onChange={(patch) => updateDigger(index, () => patch)} />
              <label className="yk-check">
                <input type="checkbox" checked={digger.wellFed} onChange={(event) => {
                  const wellFed = event.target.checked;
                  updateDigger(index, () => ({ wellFed }));
                }} />
                <span>{ru ? 'Сытость' : 'Well Fed'} · +{wellFedBonus}%</span>
              </label>
              <fieldset className="yk-dig-skills">
                <legend>{ru ? 'Навыки на раскопке' : 'Excavation skills'}{' '}
                  <span className="yk-work-skill-count">{digger.skillIds.length}/{limit}</span>
                </legend>
                <div className="yk-work-skill-options">
                  {options.map((option) => (
                    <label className="yk-check" key={option.id}>
                      <input type="checkbox" checked={digger.skillIds.includes(option.id)}
                        disabled={!digger.skillIds.includes(option.id)
                          && (digger.skillIds.length >= limit || !canSelectFarmSkill(option, selected, limit))}
                        onChange={(event) => {
                        const checked = event.target.checked;
                        updateDigger(index, ({ skillIds }) => ({ skillIds: checked
                          ? [...skillIds, option.id] : skillIds.filter((id) => id !== option.id) }));
                      }} />
                      <span>{option.name} · +{option.percent}%{option.condition && ` ${option.condition}`}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </details>
        );
      })}
      {mineMaster && auraPercent > 0 && <label className="yk-check yk-dig-aura">
        <input type="checkbox" checked={miningAura} onChange={(event) => setMiningAura(event.target.checked)} />
        <span>{yk(lang, mineMaster.nameRu, mineMaster.name)} · +{auraPercent}% {ru ? 'команде' : 'to team'}</span>
      </label>}
      <p className="yk-production-effect">
        {ru
          ? 'Укажи уровень и навыки каждого Яккамона. Ночные навыки учитываются, если их отметить. Время рассчитано для непрерывной работы с активными бонусами.'
          : 'Set each Yakkamon’s level and skills. Select night skills when their bonuses apply. The estimate assumes uninterrupted work with the selected bonuses active.'}
      </p>
    </div>
  );
}
