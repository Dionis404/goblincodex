export interface DuelRules {
  tickMs: number;
  skillPowerPct: number;
  superPct: number;
  resistPct: number;
  autoGapBySpd: [number, number][];
  chargeGains: number[];
  chargeCap: number;
  chargePauseTicks: number;
  speedReference: number;
  statOffset: number;
  chargeSpeedCap: number;
  chargeSpeedSmoothing: number;
}

export const duelAutoattackRange = {
  melee: { ru: 'Ближняя', en: 'Melee' },
  ranged: { ru: 'Дальняя', en: 'Ranged' },
  magic: { ru: 'Магическая', en: 'Magic' },
};

export interface DuelAutoattackData {
  byType: Partial<Record<string, string>>;
  overrides: Partial<Record<string, string>>;
  autoattacks: Record<string, {
    name: string;
    nameRu: string | null;
    type: string;
    power: number;
    range: keyof typeof duelAutoattackRange;
  }>;
}

/** The attack's own type, not necessarily the species' type. */
export function duelAutoattackForSpecies(species: { id: string; type: string }, data: DuelAutoattackData) {
  const id = data.overrides[species.id] ?? data.byType[species.type];
  return id ? data.autoattacks[id] : undefined;
}

export function duelTypeMultiplier(matchup: number, rules: Pick<DuelRules, 'superPct' | 'resistPct'>) {
  return matchup > 1 ? rules.superPct / 100 : matchup < 1 ? rules.resistPct / 100 : 1;
}

export function duelSkillDamage(power: number, attack: number, defence: number, matchup: number, ignoreDefence: boolean, rules: DuelRules) {
  if (power <= 0) return 0;
  const attackWithOffset = Math.max(1, attack) + rules.statOffset;
  const defenceWithOffset = (ignoreDefence ? 0 : Math.max(1, defence)) + rules.statOffset;
  return Math.floor(power * (rules.skillPowerPct / 100) * (attackWithOffset / defenceWithOffset) * matchup) + 1;
}

export function duelAutoGap(speed: number, rules: DuelRules) {
  const steps = rules.autoGapBySpd;
  const spd = Math.max(0, speed);
  const next = steps.findIndex(([threshold]) => threshold > spd);
  if (next === -1) return Math.max(1, steps[steps.length - 1][1]) * rules.tickMs;
  if (next === 0) return Math.max(1, steps[0][1]) * rules.tickMs;
  const [start, startGap] = steps[next - 1];
  const [end, endGap] = steps[next];
  const progress = (Math.log1p(spd) - Math.log1p(start)) / (Math.log1p(end) - Math.log1p(start));
  return Math.max(1, Math.round(startGap + (endGap - startGap) * progress)) * rules.tickMs;
}

export function duelChargeSpeed(speed: number, rules: DuelRules) {
  const curve = (spd: number) => rules.chargeSpeedCap
    - (rules.chargeSpeedCap - 1) * Math.exp(-Math.max(0, spd) / rules.chargeSpeedSmoothing);
  return Math.round(curve(speed) / curve(rules.speedReference) * 100) / 100;
}
