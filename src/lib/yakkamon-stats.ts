import type { YkSpecies } from './yakkamon';

export type YkRole = 'fighter' | 'farmer';
export type YkStats = Record<'hp' | 'atk' | 'def' | 'spd', number>;
export type YkVariant = 2 | 3 | 4 | 5;

export interface YkStatProgression {
  growthTiers: Record<string, { min: number; max: number }>;
  archetypes: Record<string, YkStats>;
  monsterLevelMilestones: { level: number; statPercent: number }[];
}

export const ykRoleLevelCap: Record<YkRole, number> = { fighter: 60, farmer: 10 };

const rarityIndex: Record<string, number> = { common: 0, uncommon: 1, exotic: 2, rare: 3, legendary: 4 };
const variantGrowthSteps: Record<YkVariant, number> = { 2: 2, 3: 4, 4: 4, 5: 4 };

export const ykTierMidpoint = (tier: { min: number; max: number }) => Math.round((tier.min + tier.max) * 50);

function scaledHp(rawHp: number, level: number) {
  const share = 0.5 + 0.35 * (level - 1) / 98;
  return Math.max(1, Math.round(rawHp * (4 / 7) * (share / (1 - share))));
}

function scaledStat(raw: number, level: number, offset: number) {
  const progress = Math.log((level + offset) / (1 + offset)) / Math.log((99 + offset) / (1 + offset));
  return Math.floor(raw * (0.05 + 0.95 * progress));
}

/** Neutral genes. Based on the growth and variant formulas in config-Cxqk1eCF.js. */
export function projectYkStats(
  species: YkSpecies,
  progression: YkStatProgression,
  archetype: YkStats,
  role: YkRole,
  level: number,
  tier: string,
  growthPercent: number,
  variant?: YkVariant,
): YkStats {
  const tiers = Object.keys(progression.growthTiers)
    .sort((a, b) => progression.growthTiers[a].min - progression.growthTiers[b].min);
  const { min, max } = progression.growthTiers[tier];
  const tierPosition = tiers.indexOf(tier) + (growthPercent / 100 - min) / (max - min + 0.01);
  const budgetPosition = 2 * rarityIndex[species.rarity] + tierPosition;
  const base = { hp: species.baseHp, atk: species.baseAtk, def: species.baseDef, spd: species.baseSpd };
  const statKeys = ['hp', 'atk', 'def', 'spd'] as const;
  const rawHp = base.hp * archetype.hp;
  const rawAtk = base.atk * archetype.atk;
  const rawDef = base.def * archetype.def;
  const rawSpd = base.spd * archetype.spd;
  // The client rounds the species and archetype adjustment before scaling stats.
  const growthAt = (position: number) =>
    Math.round(278.7 * 1.1 ** position / (rawHp + rawAtk + rawDef + rawSpd) * 1000) / 1000;
  const growth = growthAt(budgetPosition);
  const primary = variant && statKeys.reduce((best, stat) => {
    if (archetype[stat] === archetype[best]) return base[stat] > base[best] ? stat : best;
    return archetype[stat] > archetype[best] ? stat : best;
  });
  const variantGrowth = variant ? growthAt(budgetPosition + variantGrowthSteps[variant]) : growth;
  const growthFor = (stat: keyof YkStats) => primary === stat ? variantGrowth : growth;
  const growthLevel = 1 + 98 * (level - 1) / (ykRoleLevelCap[role] - 1);
  const atk = scaledStat(rawAtk * growthFor('atk'), growthLevel, 8);
  const def = scaledStat(rawDef * growthFor('def'), growthLevel, 6);
  const spd = scaledStat(rawSpd * growthFor('spd'), growthLevel, 7);

  if (role === 'farmer') {
    const hpAdjustment = species.rarity === 'rare' || species.rarity === 'legendary'
      ? Math.max(1, progression.archetypes.balanced.hp / archetype.hp)
      : 1;
    const startingHp = scaledHp(rawHp * 0.7 * hpAdjustment, 1);
    if (level === 1) return { hp: startingHp, atk, def, spd };
    const grownHp = rawHp * growthFor('hp') * hpAdjustment;
    const gainedHp = scaledHp(grownHp, growthLevel) - scaledHp(grownHp, 1);
    const minimumHp = (Math.floor(startingHp / 25) + level - 1) * 25;
    return { hp: Math.max(startingHp + gainedHp, minimumHp), atk, def, spd };
  }

  const bonusPercent = progression.monsterLevelMilestones.reduce(
    (total, milestone) => level >= milestone.level ? total + milestone.statPercent : total,
    0,
  );
  const applyBonus = (value: number) => Math.round(value * (1 + bonusPercent / 100));
  return { hp: applyBonus(scaledHp(rawHp * growthFor('hp'), growthLevel)), atk: applyBonus(atk), def: applyBonus(def), spd: applyBonus(spd) };
}
