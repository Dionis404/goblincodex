import { useState } from 'react';
import type { YkSpecies } from '../../lib/yakkamon';
import {
  projectYkStats, ykFarmerPaces, ykFarmerStaminaPerSlot, ykFarmerStaminaSlots, ykFarmerWorkSpeedRange,
  ykTierMidpoint, type YkFarmerPace, type YkRole, type YkStatProgression, type YkVariant,
} from '../../lib/yakkamon-stats';
import { ykRoleUpgradeCap } from '../../lib/yakkamon-leveling';
import { yk, type YkLang } from './useYkLang';
import { FarmerPaceOptions } from './FarmerGrowthFields';

interface Props {
  species: YkSpecies;
  variant?: YkVariant;
  lang: YkLang;
  role: YkRole;
  onRoleChange: (role: YkRole) => void;
  progression: YkStatProgression;
  archetypeLabels: Record<string, { en: string; ru: string | null }>;
  rarityLabels: Record<string, { en: string; ru: string | null }>;
  availableVariants: YkVariant[];
  variantLabel: (variant?: YkVariant) => string;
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

export default function StatPreview({
  species, variant, lang, role, onRoleChange, progression, archetypeLabels, rarityLabels, availableVariants, variantLabel,
}: Props) {
  const [levelInput, setLevelInput] = useState('20');
  const [archetype, setArchetype] = useState(species.archetypes[0]);
  const [tier, setTier] = useState('C');
  const [pace, setPace] = useState<YkFarmerPace>('steady');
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
        {isFarmer ? <label>
          {yk(lang, 'Темп работы', 'Work pace')}
          <select className="yk-select" value={pace} onChange={(event) => setPace(event.target.value as YkFarmerPace)}>
            <FarmerPaceOptions lang={lang} />
          </select>
        </label> : <label>
          {yk(lang, 'Тир роста', 'Growth tier')}
          <select className="yk-select" value={tier} onChange={(event) => {
            const nextTier = event.target.value;
            setTier(nextTier);
            setGrowth(ykTierMidpoint(progression.growthTiers[nextTier]));
          }}>
            {Object.keys(progression.growthTiers).map((grade) => <option key={grade}>{grade}</option>)}
          </select>
        </label>}
      </div>
      {isFarmer ? (
        <FarmerStats species={species} pace={pace} level={level} variant={variant} lang={lang}
          rarityLabels={rarityLabels} availableVariants={availableVariants} variantLabel={variantLabel} />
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
  level: number;
  variant?: YkVariant;
}

interface FarmerComparisonRow {
  label: string;
  rarity: string;
  pace: YkFarmerPace;
  variant?: YkVariant;
  selected: boolean;
}

interface FarmerComparisonProps {
  title: string;
  rows: FarmerComparisonRow[];
  level: number;
  lang: YkLang;
}

function FarmerComparison({ title, rows, level, lang }: FarmerComparisonProps) {
  return (
    <div className="yk-tablewrap">
      <table className="yk-table">
        <thead>
          <tr>
            <th scope="col">{title}</th>
            <th scope="col">{yk(lang, 'За уровень', 'Per level')}</th>
            <th scope="col">{yk(lang, 'На уровне', 'At level')} {level}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, rarity, pace, variant, selected }) => (
            <tr key={label} className={selected ? 'yk-stat-selected' : undefined}>
              <th scope="row">{label}</th>
              <td>{formatFarmerBonus(rarity, pace, 2, variant, lang)}</td>
              <td>{formatFarmerBonus(rarity, pace, level, variant, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatFarmerBonus(rarity: string, pace: YkFarmerPace, level: number, variant: YkVariant | undefined, lang: YkLang) {
  const formatBonus = (value: number) => `+${value.toLocaleString(lang, { maximumFractionDigits: 1 })}%`;
  const [min, max] = ykFarmerWorkSpeedRange(rarity, pace, level, variant);
  return min === max ? formatBonus(min) : `${formatBonus(min)} – ${formatBonus(max)}`;
}

interface FarmerCardProps extends FarmerStatsProps, Pick<Props, 'rarityLabels' | 'availableVariants' | 'variantLabel' | 'lang'> {
  pace: YkFarmerPace;
}

function FarmerStats({ species, pace, level, variant, lang, rarityLabels, availableVariants, variantLabel }: FarmerCardProps) {
  const ru = lang === 'ru';
  const rarity = species.rarity;
  const paceLabel = ykFarmerPaces.find(({ id }) => id === pace);
  const selection = { rarity, pace, variant };
  const paceRows = ykFarmerPaces.map(({ id, ru: russian, en }) => ({
    ...selection, label: yk(lang, russian, en), pace: id, selected: id === pace,
  }));
  const variantRows = [undefined, ...availableVariants].map((id) => ({
    ...selection, label: variantLabel(id), variant: id, selected: id === variant,
  }));
  const rarityRows = Object.entries(rarityLabels).map(([id, label]) => ({
    ...selection, label: yk(lang, label.ru, label.en), rarity: id, selected: id === rarity,
  }));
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
          <dd>{formatFarmerBonus(rarity, pace, level, variant, lang)}</dd>
          <span className="yk-stat-total">
            {formatFarmerBonus(rarity, pace, 2, variant, lang)} {ru ? 'за уровень после первого' : 'per level after the first'}
          </span>
        </div>
      </dl>
      <p className="yk-dex-note">
        {ru ? 'В диапазоне учтены скрытые ранги выбранного темпа. Бонусы навыков, аур и сытости считаются отдельно.'
          : 'The range covers the hidden ranks within the selected pace. Skills, auras and Well Fed are calculated separately.'}
      </p>
      <details className="yk-stat-compare">
        <summary>{yk(lang, 'Сравнить бонусы к скорости', 'Compare work speed bonuses')}</summary>
        <FarmerComparison title={yk(lang, 'Темп работы', 'Work pace')} rows={paceRows} level={level} lang={lang} />
        {availableVariants.length > 0 && (
          <FarmerComparison title={yk(lang, 'Расцветка', 'Colour variant')} rows={variantRows} level={level} lang={lang} />
        )}
        <p className="yk-dex-note yk-dex-note--after">
          {yk(lang, 'Сравнение редкостей видов', 'Species rarity comparison')} · {paceLabel && yk(lang, paceLabel.ru, paceLabel.en)} · {variantLabel(variant)}
        </p>
        <FarmerComparison title={yk(lang, 'Редкость вида', 'Species rarity')} rows={rarityRows} level={level} lang={lang} />
      </details>
    </>
  );
}

interface FighterStatsProps extends FarmerStatsProps {
  ru: boolean;
  tier: string;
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
