import type { YkSpecies } from './yakkamon';
import type { YkRole } from './yakkamon-stats';

export const ykRoleUpgradeCap: Record<YkRole, number> = { fighter: 30, farmer: 10 };
export const charmRarities = ['common', 'uncommon', 'exotic'] as const;
export type CharmRarity = (typeof charmRarities)[number];
export type CharmKey = `${string}.${CharmRarity}`;

// Level costs from Yakkamon's current client (main-DAnIbHRf.js).
const charmOverrides: Record<string, Partial<Record<CharmRarity, CharmKey[]>>> = {
  electric: { uncommon: ['normal.uncommon'] },
  wind: { uncommon: ['bug.uncommon'] },
  ice: { uncommon: ['rock.uncommon'] },
  dark: { common: ['ice.common'], uncommon: ['ice.common', 'electric.common'] },
  psychic: { uncommon: ['fire.uncommon'], exotic: ['water.exotic'] },
  spirit: { common: ['wind.common'], uncommon: ['wind.common', 'water.common'] },
  dragon: {
    common: ['fire.common', 'water.common', 'grass.common'],
    uncommon: ['fire.uncommon', 'grass.uncommon', 'rock.uncommon'],
    exotic: ['electric.exotic', 'ice.exotic', 'wind.exotic'],
  },
};

const charmSubstitutions: Partial<Record<CharmKey, CharmKey>> = {
  'wind.common': 'water.common',
  'electric.common': 'water.common',
  'ice.common': 'water.common',
  'ice.exotic': 'water.exotic',
  'fire.exotic': 'fire.uncommon',
};

const charmRules = {
  fighter: { commonStep: 4, uncommonFrom: 11, exoticFrom: 21 },
  farmer: { commonStep: 3, uncommonFrom: 5, exoticFrom: 8 },
};

export function ykLevelingCost(
  species: Pick<YkSpecies, 'type' | 'rarity'>,
  role: YkRole,
  current: number,
  target: number,
): [CharmKey, number][] {
  const { type, rarity } = species;
  const { commonStep, uncommonFrom, exoticFrom } = charmRules[role];
  const multiplier = rarity === 'rare' || rarity === 'legendary' ? 2 : 1;
  const cost = new Map<CharmKey, number>();

  for (let level = current + 1; level <= target; level++) {
    const amounts = {
      common: Math.ceil(level / commonStep),
      uncommon: Number(level >= uncommonFrom),
      exotic: Number(level >= exoticFrom),
    };
    for (const grade of charmRarities) {
      const amount = amounts[grade] * multiplier;
      if (!amount) continue;

      const options = charmOverrides[type]?.[grade] ?? [`${type}.${grade}` as CharmKey];
      for (let index = 0; index < amount; index++) {
        const key = options[(level + index) % options.length];
        const actual = charmSubstitutions[key] ?? key;
        cost.set(actual, (cost.get(actual) ?? 0) + 1);
      }
    }
  }
  return [...cost.entries()];
}
