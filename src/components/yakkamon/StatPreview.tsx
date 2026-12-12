import { useState } from 'react';
import type { YkSpecies } from '../../lib/yakkamon';
import { projectYkStats, ykTierMidpoint, type YkRole, type YkStatProgression, type YkStats, type YkVariant } from '../../lib/yakkamon-stats';
import { ykRoleUpgradeCap } from '../../lib/yakkamon-leveling';
import { yk, type YkLang } from './useYkLang';

interface Props {
  species: YkSpecies;
  variant?: YkVariant;
  lang: YkLang;
  role: YkRole;
  onRoleChange: (role: YkRole) => void;
  progression: YkStatProgression;
  archetypeLabels: Record<string, { en: string; ru: string | null }>;
}

const STAT_LABELS = [
  ['hp', 'HP'],
  ['atk', 'ATK'],
  ['def', 'DEF'],
  ['spd', 'SPD'],
] as const;

function formatGain(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

export default function StatPreview({ species, variant, lang, role, onRoleChange, progression, archetypeLabels }: Props) {
  const [levelInput, setLevelInput] = useState('20');
  const [archetype, setArchetype] = useState(species.archetypes[0]);
  const [tier, setTier] = useState('C');
  const [growth, setGrowth] = useState(() => ykTierMidpoint(progression.growthTiers.C));
  const ru = lang === 'ru';

  const maxLevel = ykRoleUpgradeCap[role];
  const level = Math.max(1, Math.min(maxLevel, Math.round(Number(levelInput))));
  const range = progression.growthTiers[tier];
  const multipliers = progression.archetypes[archetype];
  if (!multipliers) return null;

  const calculate = (grade: string, percent: number) =>
    projectYkStats(species, progression, multipliers, role, level, grade, percent, variant);
  const stats = calculate(tier, growth);
  const startingStats = projectYkStats(species, progression, multipliers, role, 1, tier, growth, variant);
  const usualStats = variant
    ? projectYkStats(species, progression, multipliers, role, level, tier, growth)
    : stats;
  const compareTier = 'F';
  const compareGrowth = ykTierMidpoint(progression.growthTiers[compareTier]);
  const compareStats = calculate(compareTier, compareGrowth);
  const statRows = role === 'farmer' ? STAT_LABELS.slice(0, 1) : STAT_LABELS;
  const statLabel = (key: keyof YkStats, label: string) =>
    key === 'hp' && role === 'farmer' ? (ru ? 'Выносливость' : 'Stamina') : label;
  const archetypeLabel = (id: string) => yk(lang, archetypeLabels[id]?.ru, archetypeLabels[id]?.en ?? id);
  const archetypeHint = role === 'farmer'
    ? (ru ? 'Архетип влияет на запас выносливости. Скорость работы зависит от навыков и бонусов.'
      : 'Archetype affects stamina capacity. Work speed depends on skills and bonuses.')
    : (ru ? 'Архетип распределяет характеристики между здоровьем, атакой, защитой и скоростью.'
      : 'Archetype distributes stats across health, attack, defence and speed.');

  return (
    <section className="yk-stat-preview" aria-labelledby="yk-preview-heading">
      <h4 id="yk-preview-heading" className="yk-dex-stats-title">
        {ru ? 'Расчёт характеристик' : 'Stat preview'}
      </h4>
      <div className="yk-stat-controls">
        <label>
          {ru ? 'Роль' : 'Role'}
          <select className="yk-select" value={role} onChange={(event) => {
            const nextRole = event.target.value as YkRole;
            onRoleChange(nextRole);
            setLevelInput(String(Math.min(level, ykRoleUpgradeCap[nextRole])));
          }}>
            <option value="fighter">{ru ? 'Боец' : 'Fighter'}</option>
            <option value="farmer">{ru ? 'Фермер' : 'Farmer'}</option>
          </select>
        </label>
        <label>
          {ru ? 'Уровень' : 'Level'}
          <input
            className="yk-select"
            type="number"
            min="1"
            max={maxLevel}
            step="1"
            value={levelInput}
            onChange={(event) => setLevelInput(event.target.value)}
            onBlur={() => setLevelInput(String(level))}
          />
        </label>
        <label>
          {ru ? 'Архетип' : 'Archetype'}
          <select
            className="yk-select"
            value={archetype}
            aria-describedby="yk-archetype-hint"
            onChange={(event) => setArchetype(event.target.value)}
          >
            {species.archetypes.map((id) => (
              <option key={id} value={id}>{archetypeLabel(id)}</option>
            ))}
          </select>
        </label>
        <label>
          {ru ? 'Тир роста' : 'Growth tier'}
          <select className="yk-select" value={tier} onChange={(event) => {
            const nextTier = event.target.value;
            setTier(nextTier);
            setGrowth(ykTierMidpoint(progression.growthTiers[nextTier]));
          }}>
            {Object.keys(progression.growthTiers).map((grade) => <option key={grade}>{grade}</option>)}
          </select>
        </label>
      </div>
      <p className="yk-dex-note yk-dex-note--after" id="yk-archetype-hint">{archetypeHint}</p>
      <label className="yk-stat-growth">
        <span>{ru ? 'Процент тира' : 'Tier roll'} <b>{growth}%</b></span>
        <input
          type="range"
          min={Math.round(range.min * 100)}
          max={Math.round(range.max * 100)}
          step="1"
          value={growth}
          onChange={(event) => setGrowth(event.target.valueAsNumber)}
        />
      </label>
      <p className="yk-stat-growth-caption">
        {ru ? `Прирост с 1-го до ${level}-го уровня` : `Gain from level 1 to level ${level}`}
      </p>
      <dl className={role === 'farmer' ? 'yk-stats yk-stats--farmer' : 'yk-stats'} aria-live="polite">
        {statRows.map(([key, label]) => (
          <div key={key}>
            <dt>{statLabel(key, label)}</dt>
            <dd>{formatGain(stats[key] - startingStats[key])}</dd>
            <span className="yk-stat-total">
              {ru ? 'Старт' : 'Start'} {startingStats[key]} · {ru ? 'Итог' : 'Total'} {stats[key]}
            </span>
            {stats[key] > usualStats[key] && (
              <span className="yk-stat-total">
                {formatGain(stats[key] - usualStats[key])} {ru ? 'за расцветку' : 'from colour variant'}
              </span>
            )}
          </div>
        ))}
      </dl>
      <p className="yk-dex-note">
        {ru ? 'Расчёт для нейтральных генов и без экипировки.'
          : 'Calculated with neutral genes and no equipment.'}
      </p>
      {species.archetypes.length > 1 && (
        <details className="yk-stat-compare yk-archetype-compare">
          <summary>{ru ? 'Сравнить архетипы' : 'Compare archetypes'}</summary>
          <p className="yk-dex-note yk-dex-note--after">
            {ru ? `Итоговые значения на уровне ${level}, тир ${tier} · ${growth}%.`
              : `Final stats at level ${level}, tier ${tier} · ${growth}%.`}
          </p>
          <div className="yk-tablewrap">
            <table className="yk-table">
              <thead>
                <tr>
                  <th scope="col">{ru ? 'Архетип' : 'Archetype'}</th>
                  {statRows.map(([key, label]) => <th key={key} scope="col">{statLabel(key, label)}</th>)}
                </tr>
              </thead>
              <tbody>
                {species.archetypes.map((id) => {
                  const selected = id === archetype;
                  const values = selected
                    ? stats
                    : projectYkStats(species, progression, progression.archetypes[id], role, level, tier, growth, variant);
                  return (
                    <tr key={id} className={selected ? 'yk-stat-selected' : undefined}>
                      <th scope="row">{archetypeLabel(id)}</th>
                      {statRows.map(([key]) => <td key={key}>{values[key]}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <details className="yk-stat-compare">
        <summary>{ru ? 'Сравнить все тиры' : 'Compare all tiers'}</summary>
        <p className="yk-dex-note yk-dex-note--after">
          {ru
            ? `Разница с ${compareTier} · ${compareGrowth}% на том же уровне, с теми же ролью и архетипом.`
            : `Difference from ${compareTier} · ${compareGrowth}% at the same level, role and archetype.`}
        </p>
        <div className="yk-tablewrap">
          <table className="yk-table">
            <thead>
              <tr>
                <th scope="col">{ru ? 'Тир' : 'Tier'}</th>
                {statRows.map(([key, label]) => <th key={key} scope="col">{statLabel(key, label)}</th>)}
              </tr>
            </thead>
            <tbody>
              {Object.entries(progression.growthTiers).map(([grade, bounds]) => {
                const percent = grade === tier ? growth : ykTierMidpoint(bounds);
                const values = grade === tier ? stats : calculate(grade, percent);
                return (
                  <tr key={grade} className={grade === tier ? 'yk-stat-selected' : undefined}>
                    <th scope="row">{grade} · {percent}%</th>
                    {statRows.map(([key]) => <td key={key}>{formatGain(values[key] - compareStats[key])}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="yk-dex-note">
          {ru ? 'Для остальных тиров показана середина диапазона роста.' : 'Other tiers use the midpoint of their growth range.'}
        </p>
      </details>
    </section>
  );
}
