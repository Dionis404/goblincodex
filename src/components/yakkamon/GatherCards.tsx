import { useState } from 'react';
import { ykFarmerWorkSpeedRange, ykRoleLevelCap } from '../../lib/yakkamon-stats';
import type { ResourceNode } from './FarmTables';
import { canSelectFarmSkill, farmerWorkSkillLevels, formatFarmTime, formatFarmRange, type FarmWorkSkill } from './farm-work';
import ClayExcavation from './ClayExcavation';
import FarmerGrowthFields, { defaultFarmerGrowth, type FarmerGrowth, type FarmerRarityLabels } from './FarmerGrowthFields';
import { TypeChip } from './ui';
import { yk, type YkLang } from './useYkLang';
import './farm-cards.css';

const gatherGroups = [
  { id: 'renewable', ru: 'Дерево и ягоды', en: 'Wood and berries', nodes: ['tree', 'bush'] },
  { id: 'mining', ru: 'Камень и глина', en: 'Stone and clay', nodes: ['stone', 'clay'] },
  { id: 'water', ru: 'Вода', en: 'Water', nodes: ['water'] },
];
const nodeNames: Record<string, string> = {
  tree: 'Дуб', bush: 'Ягодный куст', stone: 'Валун', clay: 'Глиняный карьер', water: 'Источник воды',
};
export const gatherSkillIds = [
  'enthusiast', 'expert-gatherer', 'proficient-gatherer', 'consecutive-gatherer', 'shredder', 'strong-sniffer',
  'wood-chopper', 'bird-berries', 'storage-pouch',
  'rock-dweller', 'geologist', 'clay-collector',
  'sea-swimmer', 'natural-fisherman', 'tidecaller', 'absorbent',
];
export const regenerationSkillIds = ['photosynthesis', 'enthusiast', 'motivational-leader'];

interface Props {
  nodes: Record<string, ResourceNode>;
  skills: FarmWorkSkill[];
  regenerationSkills: FarmWorkSkill[];
  excavationSkills: FarmWorkSkill[];
  rarityLabels: FarmerRarityLabels;
  labels: Record<string, { en: string; ru: string | null }>;
  typeLabels: Props['labels'];
  lang: YkLang;
}

interface RegenerationSettings extends FarmerGrowth {
  active: boolean;
  level: number;
  skillId: string;
  wellFed: boolean;
}

const activeRegenerationMs = 20_000;
const activeRegenerationStamina = 25;
const minimumRegenerationLevel = 3;
const fedSpeedPercent = 5;
const regeneratorLevels = Array.from(
  { length: ykRoleLevelCap.farmer - minimumRegenerationLevel + 1 },
  (_, index) => minimumRegenerationLevel + index,
);
const defaultRegeneration: RegenerationSettings = {
  ...defaultFarmerGrowth, active: false, level: minimumRegenerationLevel, skillId: '', wellFed: false,
};

export default function GatherCards({ nodes, skills, regenerationSkills, excavationSkills, rarityLabels, labels, typeLabels, lang }: Props) {
  const ru = lang === 'ru';
  const [skillIds, setSkillIds] = useState<Record<string, string[]>>({});
  const toggleSkill = (nodeId: string, skillId: string, checked: boolean) => {
    setSkillIds((previous) => {
      const selected = previous[nodeId] ?? [];
      return { ...previous, [nodeId]: checked
        ? [...selected, skillId]
        : selected.filter((id) => id !== skillId) };
    });
  };
  const [regenerationByNode, setRegenerationByNode] = useState<Record<string, RegenerationSettings>>({});
  const setRegeneration = (id: string, patch: Partial<RegenerationSettings>) => {
    setRegenerationByNode((previous) => ({
      ...previous,
      [id]: { ...(previous[id] ?? defaultRegeneration), ...patch },
    }));
  };
  const gatherBonuses = skills.flatMap((item) => {
    const rule = item.work?.rules.find(({ effect, when, reach }) =>
      !reach && (when?.job === 'gather' || (when?.job === 'work' && effect.kind === 'speed')));
    if (!rule) return [];
    const { effect } = rule;
    const effects: Record<string, string> = {
      speed: ru ? `сбор +${effect.percent}%` : `gather speed +${effect.percent}%`,
      node_recharge: ru ? `восстановление ×${effect.times}` : `refill speed ×${effect.times}`,
      bonus_per: ru ? `+1 каждый ${effect.every}-й сбор` : `+1 every ${effect.every} gathers`,
      bonus_chance: ru ? `+${effect.amount} с шансом ${effect.percent}%` : `+${effect.amount} at ${effect.percent}% chance`,
    };
    return [{
      id: item.id,
      label: `${yk(lang, item.nameRu, item.name)} · ${effects[effect.kind]}`,
      type: item.type,
      compatibleSpecies: item.compatibleSpecies,
      generic: item.pool === 'generic',
      resource: rule.when?.resource,
      effect,
    }];
  });
  const resourceName = (id: string) => yk(lang, labels[id]?.ru, labels[id]?.en ?? id);
  const typeName = (id: string) => yk(lang, typeLabels[id]?.ru, typeLabels[id]?.en ?? id);
  const time = (ms: number) => formatFarmTime(ms, lang);
  const regenerationBonuses = regenerationSkills.flatMap((item) => {
    const rule = item.work?.rules.find(({ effect, when, reach }) =>
      effect.kind === 'speed' && effect.percent && when?.job === 'work' && !reach);
    return rule ? [{
      id: item.id,
      name: yk(lang, item.nameRu, item.name),
      percent: rule.effect.percent ?? 0,
      byDay: rule.when?.time === 'day',
    }] : [];
  });

  return (
    <section id="wood-and-berries" className="yk-production-section" aria-labelledby="yk-gather-heading">
      <h2 className="yk-h3" id="yk-gather-heading">{ru ? 'Добыча ресурсов' : 'Gathering resources'}</h2>
      {gatherGroups.map((group) => (
        <div key={group.id} className="yk-resource-group">
          <h3 className="yk-h4">{yk(lang, group.ru, group.en)}</h3>
          <div className="yk-production-grid">
            {group.nodes.map((id) => {
              const node = nodes[id];
              const canRegenerate = Boolean(node.regen);
              const regeneration = regenerationByNode[id] ?? defaultRegeneration;
              const regenerate = canRegenerate && regeneration.active;
              const skillBonus = regenerationBonuses.find((item) => item.id === regeneration.skillId)?.percent ?? 0;
              const [minBonus, maxBonus] = ykFarmerWorkSpeedRange(regeneration.rarity, regeneration.pace, regeneration.level, regeneration.variant);
              const regenerationSpeed = (1 + skillBonus / 100)
                * (regeneration.wellFed ? 1 + fedSpeedPercent / 100 : 1);
              const fastestRegeneration = Math.round(activeRegenerationMs / (regenerationSpeed * (1 + maxBonus / 100)));
              const slowestRegeneration = Math.round(activeRegenerationMs / (regenerationSpeed * (1 + minBonus / 100)));
              const isClayPit = id === 'clay';
              const resource = resourceName(node.resource);
              const eligible = gatherBonuses.filter((bonus) =>
                (!bonus.resource || bonus.resource === node.resource)
                && (!node.requiresType || bonus.generic || bonus.type === node.requiresType));
              const selected = eligible.filter((bonus) => skillIds[id]?.includes(bonus.id));
              const speedPercent = selected.reduce((total, { effect }) =>
                total + (effect.kind === 'speed' ? effect.percent ?? 0 : 0), 0);
              const gatherTime = Math.round(node.tickMs / (1 + speedPercent / 100));
              const baseRefill = node.bottomless ? null : node.regenMs;
              const recharge = selected.reduce((fastest, { effect }) =>
                effect.kind === 'node_recharge' ? Math.max(fastest, effect.times ?? 1) : fastest, 1);
              const refillTime = baseRefill !== null
                ? baseRefill - Math.round(baseRefill * (1 - 1 / recharge)) : null;
              const nextRefill = (regenerationMs: number) => node.bottomless ? 0
                : (regenerate ? Math.min(refillTime ?? Infinity, regenerationMs) : refillTime);
              const fastestRefill = nextRefill(fastestRegeneration);
              const slowestRefill = nextRefill(slowestRegeneration);
              const yieldBonuses = selected.filter(({ effect }) =>
                effect.kind === 'bonus_per' || effect.kind === 'bonus_chance');
              return (
                <article key={id} id={`gather-${id}`} className="yk-production-card">
                  <header>
                    <span className="yk-production-art">
                      <img src={`/sprites/yakkamon/resources/${node.resource}.webp`} alt="" width={40} height={40} decoding="async" />
                    </span>
                    <div>
                      <h4>{ru ? nodeNames[id] : node.name}</h4>
                      <span>{resource} ×{node.yield} · {node.staminaCost === 0
                        ? (ru ? 'без расхода выносливости' : 'no stamina cost')
                        : `${node.staminaCost} ${ru ? 'выносливости' : 'stamina'}`}</span>
                    </div>
                  </header>
                  {eligible.length > 0 && (
                    <details className="yk-work-skills">
                      <summary>
                        {ru ? 'Навыки сборщика' : 'Gatherer skills'}
                        <span className="yk-work-skill-count">{selected.length}/{farmerWorkSkillLevels.length}</span>
                      </summary>
                      <p className="yk-production-effect">{ru ? 'Навыки одного Яккамона. Открываются на 1, 4 и 8 ур.' : 'Skills of one Yakkamon. Unlock at levels 1, 4 and 8.'}</p>
                      <div className="yk-work-skill-options" role="group"
                        aria-label={`${resource} — ${ru ? 'навыки сборщика' : 'gatherer skills'}`}>
                        {eligible.map((bonus) => (
                          <label className="yk-check" key={bonus.id}>
                            <input type="checkbox" checked={skillIds[id]?.includes(bonus.id) ?? false}
                              disabled={!canSelectFarmSkill(bonus, selected, farmerWorkSkillLevels.length)}
                              onChange={(event) => toggleSkill(id, bonus.id, event.target.checked)} />
                            <span>{bonus.label}</span>
                          </label>
                        ))}
                      </div>
                    </details>
                  )}
                  {canRegenerate && <div className="yk-card-regeneration">
                    <label className="yk-check">
                      <input type="checkbox" checked={regeneration.active} onChange={(event) => setRegeneration(id, { active: event.target.checked })} />
                      <span>{ru ? 'Активное восстановление' : 'Active regeneration'}</span>
                    </label>
                  </div>}
                  {regenerate && (
                    <fieldset className="yk-regeneration-settings">
                      <legend>{ru ? 'Бонусы к восстановлению' : 'Regeneration bonuses'}</legend>
                      <div className="yk-production-controls">
                        <label>
                          <span>{ru ? 'Уровень фермера' : 'Farmer level'}</span>
                          <select className="yk-select" value={regeneration.level} onChange={(event) => setRegeneration(id, { level: Number(event.target.value) })}>
                            {regeneratorLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                          </select>
                        </label>
                        <FarmerGrowthFields growth={regeneration} rarityLabels={rarityLabels} lang={lang}
                          onChange={(patch) => setRegeneration(id, patch)} />
                        <label>
                          <span>{ru ? 'Навык травяного Яккамона' : 'Grass Yakkamon skill'}</span>
                          <select className="yk-select" value={regeneration.skillId} onChange={(event) => setRegeneration(id, { skillId: event.target.value })}>
                            <option value="">{ru ? 'Без навыка' : 'No skill'}</option>
                            {regenerationBonuses.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name} · +{item.percent}%{item.byDay ? (ru ? ' днём' : ' by day') : ''}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="yk-check">
                          <input type="checkbox" checked={regeneration.wellFed} onChange={(event) => setRegeneration(id, { wellFed: event.target.checked })} />
                          <span>{ru ? 'Сытость' : 'Well Fed'} · +{fedSpeedPercent}%</span>
                        </label>
                      </div>
                    </fieldset>
                  )}
                  <dl className="yk-production-time">
                    <div>
                      <dt>{ru ? 'Сбор' : 'Gathering'}</dt>
                      <dd>{time(node.tickMs)}{gatherTime !== node.tickMs && ` → ${time(gatherTime)}`}</dd>
                    </div>
                    {baseRefill !== null && refillTime !== null && <div>
                      <dt>{ru ? 'Самовосстановление' : 'Passive refill'}</dt>
                      <dd>{time(baseRefill)}{refillTime !== baseRefill && ` → ${time(refillTime)}`}</dd>
                    </div>}
                    {regenerate && <div>
                      <dt>{ru ? 'С активным восстановлением' : 'With active regeneration'}</dt>
                      <dd>{time(activeRegenerationMs)}{(fastestRegeneration !== activeRegenerationMs || slowestRegeneration !== activeRegenerationMs)
                        && ` → ${formatFarmRange(fastestRegeneration, slowestRegeneration, time)}`}</dd>
                    </div>}
                    {fastestRefill !== null && slowestRefill !== null && <div>
                      <dt>{ru ? 'Сбор + ожидание' : 'Gathering + wait'}</dt>
                      <dd>{formatFarmRange(gatherTime + fastestRefill, gatherTime + slowestRefill, time)}</dd>
                    </div>}
                  </dl>
                  {yieldBonuses.map(({ id, effect }) => (
                    <p className="yk-production-effect" key={id}>
                      {effect.kind === 'bonus_chance'
                        ? (ru ? `+${effect.amount} к добыче с шансом ${effect.percent}%` : `+${effect.amount} to yield with a ${effect.percent}% chance`)
                        : effect.count === 'harvests'
                          ? (ru ? `+1 ресурс за каждые ${effect.every} сбора` : `+1 resource every ${effect.every} harvests`)
                          : (ru ? `+1 ресурс за каждые ${effect.every} единицы обычной добычи` : `+1 resource every ${effect.every} base units gathered`)}
                    </p>
                  ))}
                  {node.bottomless && <p className="yk-production-effect">
                    {ru ? 'Бездонная нода. Новый сбор можно начать сразу.' : 'Bottomless node. Gathering can start again immediately.'}
                  </p>}
                  {node.requiresType && <dl className="yk-crop-workers">
                    <div>
                      <dt>{ru ? 'Стихия сборщика' : 'Gatherer type'}</dt>
                      <dd><TypeChip type={node.requiresType} label={typeName(node.requiresType)} small /></dd>
                    </div>
                  </dl>}
                  {canRegenerate && <dl className="yk-crop-workers">
                    <div>
                      <dt>{ru ? 'Работа «Восстановление»' : 'Regenerate job'}</dt>
                      <dd>
                        <TypeChip type="grass" label={yk(lang, typeLabels.grass?.ru, typeLabels.grass?.en ?? 'Grass')} small />
                        {' '}{ru ? `с ${minimumRegenerationLevel} ур.` : `Lv ${minimumRegenerationLevel}+`} · {activeRegenerationStamina} {ru ? 'выносливости' : 'stamina'}
                      </dd>
                    </div>
                  </dl>}
                  {isClayPit && <ClayExcavation skills={excavationSkills} rarityLabels={rarityLabels} typeLabels={typeLabels} lang={lang} />}
                </article>
              );
            })}
          </div>
        </div>
      ))}
      <p className="yk-production-effect">
        {ru
          ? 'В расчёте Яккамон начинает восстановление сразу после сбора. Время перехода между нодами не учитывается.'
          : 'Regeneration starts immediately after gathering. Travel between nodes is excluded.'}
      </p>
    </section>
  );
}
