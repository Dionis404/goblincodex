import { useState } from 'react';
import type { YkSpecies } from '../../lib/yakkamon';
import {
  projectYkStats, ykFarmerPaces, ykFarmerStaminaPerSlot, ykFarmerStaminaSlots, ykFarmerWorkSpeedBonus,
  ykTierMidpoint, type YkRole, type YkStatProgression, type YkVariant,
} from '../../lib/yakkamon-stats';
import { ykRoleUpgradeCap } from '../../lib/yakkamon-leveling';
import { yk, type YkLang } from './useYkLang';
import { FarmerRankOptions } from './FarmerGrowthFields';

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
  const isFarmer = role === 'farmer';
  const archetypeLabel = (id: string) => yk(lang, archetypeLabels[id]?.ru, archetypeLabels[id]?.en ?? id);

  return (
    <section className="yk-stat-preview" aria-labelledby="yk-preview-heading">
      <h4 id="yk-preview-heading" className="yk-dex-stats-title">
        {ru ? 'Расчёт характеристик' : 'Stat preview'}
      </h4>
      <div className={isFarmer ? 'yk-stat-controls yk-stat-controls--farmer' : 'yk-stat-controls'}>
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
        {!isFarmer && <label>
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
        </label>}
        <label>
          {isFarmer ? yk(lang, 'Темп и ранг', 'Pace and rank') : yk(lang, 'Тир роста', 'Growth tier')}
          <select className="yk-select" value={tier} onChange={(event) => {
            const nextTier = event.target.value;
            setTier(nextTier);
            setGrowth(ykTierMidpoint(progression.growthTiers[nextTier]));
          }}>
            {isFarmer ? <FarmerRankOptions lang={lang} />
              : Object.keys(progression.growthTiers).map((grade) => <option key={grade}>{grade}</option>)}
          </select>
        </label>
      </div>
      {isFarmer ? (
        <FarmerStats species={species} tier={tier} level={level} variant={variant} ru={ru} />
      ) : (
        <FighterStats
          species={species} progression={progression} archetype={archetype} archetypeLabel={archetypeLabel}
          level={level} tier={tier} variant={variant} growth={growth} onGrowthChange={setGrowth} ru={ru}
        />
      )}
    </section>
  );
}

interface FarmerStatsProps {
  species: YkSpecies;
  tier: string;
  level: number;
  variant?: YkVariant;
  ru: boolean;
}

function FarmerStats({ species, tier, level, variant, ru }: FarmerStatsProps) {
  const bonusFor = (rank: string) => ykFarmerWorkSpeedBonus(species.rarity, rank, level, variant);
  const pace = ykFarmerPaces.find(({ ranks }) => ranks.includes(tier));
  const formatBonus = (value: number) => `+${value.toLocaleString(ru ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 })}%`;
  const paceBonus = (ranks: string[]) => {
    const min = bonusFor(ranks[0]);
    const max = bonusFor(ranks[ranks.length - 1]);
    return min === max ? formatBonus(min) : `${formatBonus(min)} – ${formatBonus(max)}`;
  };
  return (
    <>
      <dl className="yk-stats yk-stats--farmer" aria-live="polite">
        <div>
          <dt>{ru ? 'Базовая выносливость' : 'Base stamina'}</dt>
          <dd>{ykFarmerStaminaSlots} {ru ? 'делений' : 'slots'}</dd>
          <span className="yk-stat-total">
            {ykFarmerStaminaSlots * ykFarmerStaminaPerSlot} {ru ? 'ед.' : 'points'}
          </span>
        </div>
        <div>
          <dt>{ru ? 'Бонус к скорости работы' : 'Work speed bonus'}</dt>
          <dd>{formatBonus(bonusFor(tier))}</dd>
          <span className="yk-stat-total">
            {formatBonus(ykFarmerWorkSpeedBonus(species.rarity, tier, 2, variant))} {ru ? 'за уровень после первого' : 'per level after the first'}
          </span>
          {pace && <span className="yk-stat-total">{ru ? pace.ru : pace.en} · {paceBonus(pace.ranks)}</span>}
        </div>
      </dl>
      <p className="yk-dex-note">
        {ru ? 'Игра показывает темп работы. У каждого темпа несколько рангов, поэтому точная прибавка может различаться даже при одинаковом темпе.'
          : 'The game shows work pace. Each pace groups several ranks, so the exact bonus can differ between farmers with the same pace.'}
      </p>
      <details className="yk-stat-compare">
        <summary>{ru ? 'Сравнить темпы работы' : 'Compare work paces'}</summary>
        <div className="yk-tablewrap">
          <table className="yk-table">
            <thead>
              <tr>
                <th scope="col">{ru ? 'Темп' : 'Pace'}</th>
                <th scope="col">{ru ? 'Ранги' : 'Ranks'}</th>
                <th scope="col">{ru ? 'Бонус на уровне' : 'Bonus at level'} {level}</th>
              </tr>
            </thead>
            <tbody>
              {ykFarmerPaces.map(({ ru: russian, en, ranks }) => (
                <tr key={en} className={ranks.includes(tier) ? 'yk-stat-selected' : undefined}>
                  <th scope="row">{ru ? russian : en}</th>
                  <td>{ranks.join(', ')}</td>
                  <td>{paceBonus(ranks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

interface FighterStatsProps extends FarmerStatsProps {
  progression: YkStatProgression;
  archetype: string;
  archetypeLabel: (id: string) => string;
  growth: number;
  onGrowthChange: (growth: number) => void;
}

function FighterStats({
  species, progression, archetype, archetypeLabel, level, tier, variant, growth, onGrowthChange, ru,
}: FighterStatsProps) {
  const range = progression.growthTiers[tier];
  const multipliers = progression.archetypes[archetype];
  if (!multipliers) return null;

  const calculate = (grade: string, percent: number) =>
    projectYkStats(species, progression, multipliers, level, grade, percent, variant);
  const stats = calculate(tier, growth);
  const startingStats = projectYkStats(species, progression, multipliers, 1, tier, growth, variant);
  const minStats = projectYkStats(species, progression, multipliers, level, tier, growth, variant, 'min');
  const maxStats = projectYkStats(species, progression, multipliers, level, tier, growth, variant, 'max');
  const usualStats = variant
    ? projectYkStats(species, progression, multipliers, level, tier, growth)
    : stats;
  const compareTier = 'F';
  const compareGrowth = ykTierMidpoint(progression.growthTiers[compareTier]);
  const compareStats = calculate(compareTier, compareGrowth);

  return (
    <>
      <p className="yk-dex-note yk-dex-note--after" id="yk-archetype-hint">
        {ru ? 'Архетип распределяет характеристики между здоровьем, атакой, защитой и скоростью.'
          : 'Archetype distributes stats across health, attack, defence and speed.'}
      </p>
      <label className="yk-stat-growth">
        <span>{ru ? 'Процент тира' : 'Tier roll'} <b>{growth}%</b></span>
        <input
          type="range"
          min={Math.round(range.min * 100)}
          max={Math.round(range.max * 100)}
          step="1"
          value={growth}
          onChange={(event) => onGrowthChange(event.target.valueAsNumber)}
        />
      </label>
      <p className="yk-dex-note" id="yk-fighter-genes-hint">
        <strong>{ru ? 'Гены индивидуальны.' : 'Genes vary by individual.'}</strong>{' '}
        {ru
          ? 'Они определяются при получении Яккамона. Даже при одинаковых уровне, архетипе, ранге роста и расцветке статы могут различаться. Диапазон показывает возможные значения без экипировки.'
          : 'Genes are set when you obtain a Yakkamon. Two with the same level, archetype, growth rank and colour variant can have different stats. The range shows possible values without equipment.'}
      </p>
      <p className="yk-stat-growth-caption">
        {ru ? `Прирост с 1-го до ${level}-го уровня при нейтральных генах`
          : `Gain from level 1 to level ${level} with neutral genes`}
      </p>
      <dl className="yk-stats" aria-describedby="yk-fighter-genes-hint" aria-live="polite">
        {STAT_LABELS.map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{formatGain(stats[key] - startingStats[key])}</dd>
            <span className="yk-stat-total">
              {ru ? 'Старт' : 'Start'} {startingStats[key]} · {ru ? 'Ориентир' : 'Estimate'} {stats[key]}
            </span>
            <span className="yk-stat-total">
              {ru ? 'Диапазон с генами' : 'Range with genes'} {minStats[key]}–{maxStats[key]}
            </span>
            {stats[key] > usualStats[key] && (
              <span className="yk-stat-total">
                {formatGain(stats[key] - usualStats[key])} {ru ? 'за расцветку' : 'from colour variant'}
              </span>
            )}
          </div>
        ))}
      </dl>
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
                  {STAT_LABELS.map(([key, label]) => <th key={key} scope="col">{label}</th>)}
                </tr>
              </thead>
              <tbody>
                {species.archetypes.map((id) => {
                  const selected = id === archetype;
                  const values = selected
                    ? stats
                    : projectYkStats(species, progression, progression.archetypes[id], level, tier, growth, variant);
                  return (
                    <tr key={id} className={selected ? 'yk-stat-selected' : undefined}>
                      <th scope="row">{archetypeLabel(id)}</th>
                      {STAT_LABELS.map(([key]) => <td key={key}>{values[key]}</td>)}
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
                {STAT_LABELS.map(([key, label]) => <th key={key} scope="col">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {Object.entries(progression.growthTiers).map(([grade, bounds]) => {
                const percent = grade === tier ? growth : ykTierMidpoint(bounds);
                const values = grade === tier ? stats : calculate(grade, percent);
                return (
                  <tr key={grade} className={grade === tier ? 'yk-stat-selected' : undefined}>
                    <th scope="row">{grade} · {percent}%</th>
                    {STAT_LABELS.map(([key]) => <td key={key}>{formatGain(values[key] - compareStats[key])}</td>)}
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
    </>
  );
}
