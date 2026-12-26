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
export const ykFarmerStaminaSlots = 5;
export const ykFarmerStaminaPerSlot = 25;

const rarityIndex: Record<string, number> = { common: 0, uncommon: 1, exotic: 2, rare: 3, legendary: 4 };
const variantGrowthSteps: Record<YkVariant, number> = { 2: 2, 3: 4, 4: 4, 5: 4 };
export const ykFarmerPaces = [
  { id: 'lazy', ru: 'Ленивый', en: 'Lazy', ranks: ['F', 'E'] },
  { id: 'steady', ru: 'Ровный', en: 'Steady', ranks: ['D', 'C', 'B'] },
  { id: 'speedy', ru: 'Шустрый', en: 'Speedy', ranks: ['A', 'S'] },
] as const;
export type YkFarmerPace = (typeof ykFarmerPaces)[number]['id'];
export const ykFarmerGrowthTiers = ykFarmerPaces.flatMap(({ ranks }) => ranks);

export function ykFarmerWorkSpeedBonus(rarity: YkSpecies['rarity'], tier: string, level: number, variant?: YkVariant) {
  const raritySteps = 2 * rarityIndex[rarity];
  const tierSteps = ykFarmerGrowthTiers.findIndex((rank) => rank === tier);
  const variantSteps = variant ? variantGrowthSteps[variant] : 0;
  const growthStep = Math.min(14, raritySteps + Math.max(0, tierSteps) + variantSteps);
  const percentPerLevel = Math.round(2 * 3.25 ** ((growthStep - 6) / 8) * 10) / 10;
  return Math.round(percentPerLevel * Math.max(0, level - 1) * 10) / 10;
}

export function ykFarmerWorkSpeedRange(rarity: YkSpecies['rarity'], pace: YkFarmerPace, level: number, variant?: YkVariant): [number, number] {
  const ranks = (ykFarmerPaces.find(({ id }) => id === pace) ?? ykFarmerPaces[1]).ranks;
  return [
    ykFarmerWorkSpeedBonus(rarity, ranks[0], level, variant),
    ykFarmerWorkSpeedBonus(rarity, ranks[ranks.length - 1], level, variant),
  ];
}

export const ykTierMidpoint = (tier: { min: number; max: number }) => Math.round((tier.min + tier.max) * 50);

function scaledHp(rawHp: number, level: number) {
  const share = 0.5 + 0.35 * (level - 1) / 98;
  return Math.max(1, Math.round(rawHp * (4 / 7) * (share / (1 - share))));
}

function scaledStat(raw: number, level: number, offset: number) {
  const progress = Math.log((level + offset) / (1 + offset)) / Math.log((99 + offset) / (1 + offset));
  return Math.floor(raw * (0.05 + 0.95 * progress));
}

/** Fighter stats with neutral genes, or the independent genetic bounds for each stat. */
export function projectYkStats(
  species: YkSpecies,
  progression: YkStatProgression,
  archetype: YkStats,
  level: number,
  tier: string,
  growthPercent: number,
  variant?: YkVariant,
  geneBound?: 'min' | 'max',
  geneFocus?: keyof YkStats,
): YkStats {
  const tiers = Object.keys(progression.growthTiers)
    .sort((a, b) => progression.growthTiers[a].min - progression.growthTiers[b].min);
  const { min, max } = progression.growthTiers[tier];
  const tierPosition = tiers.indexOf(tier) + (growthPercent / 100 - min) / (max - min + 0.01);
  const budgetPosition = 2 * rarityIndex[species.rarity] + tierPosition;
  const base = { hp: species.baseHp, atk: species.baseAtk, def: species.baseDef, spd: species.baseSpd };
  const statKeys = ['hp', 'atk', 'def', 'spd'] as const;
  const raw = {
    hp: base.hp * archetype.hp,
    atk: base.atk * archetype.atk,
    def: base.def * archetype.def,
    spd: base.spd * archetype.spd,
  };
  const totalRaw = raw.hp + raw.atk + raw.def + raw.spd;
  // The client rounds the species and archetype adjustment before scaling stats.
  const growthAt = (position: number) =>
    Math.round(278.7 * 1.1 ** position / totalRaw * 1000) / 1000;
  const growth = growthAt(budgetPosition);
  const primary = variant && statKeys.reduce((best, stat) => {
    if (archetype[stat] === archetype[best]) return base[stat] > base[best] ? stat : best;
    return archetype[stat] > archetype[best] ? stat : best;
  });
  const variantGrowth = variant ? growthAt(budgetPosition + variantGrowthSteps[variant]) : growth;
  const grownStat = (stat: keyof YkStats) => {
    const adjusted = raw[stat] * (primary === stat ? variantGrowth : growth);
    if (geneFocus) {
      // A feasible profile from one raw gene at 1 and the other three at 0.
      // Unlike independent bounds this preserves the weighted normalization.
      const center = raw[geneFocus] / totalRaw;
      const gene = Math.round((0.5 + ((stat === geneFocus ? 1 : 0) - center) * 0.166) * 1000) / 1000;
      return adjusted * 1.1 ** (3 * (2 * gene - 1));
    }
    if (!geneBound) return adjusted;

    // At either extreme, this stat rolls against the opposite rolls of all other stats.
    const otherWeight = 1 - raw[stat] / totalRaw;
    const difference = geneBound === 'max' ? otherWeight : -otherWeight;
    const gene = Math.round((0.5 + difference * 0.166) * 1000) / 1000;
    return adjusted * 1.1 ** (3 * (2 * gene - 1));
  };
  const growthLevel = 1 + 98 * (level - 1) / (ykRoleLevelCap.fighter - 1);
  const atk = scaledStat(grownStat('atk'), growthLevel, 8);
  const def = scaledStat(grownStat('def'), growthLevel, 6);
  const spd = scaledStat(grownStat('spd'), growthLevel, 7);

  const bonusPercent = progression.monsterLevelMilestones.reduce(
    (total, milestone) => level >= milestone.level ? total + milestone.statPercent : total,
    0,
  );
  const applyBonus = (value: number) => Math.round(value * (1 + bonusPercent / 100));
  return { hp: applyBonus(scaledHp(grownStat('hp'), growthLevel)), atk: applyBonus(atk), def: applyBonus(def), spd: applyBonus(spd) };
}
