import type { YkLang } from './useYkLang';

export function formatFarmRange(min: number, max: number, format: (value: number) => string) {
  const first = format(min);
  const last = format(max);
  return first === last ? first : `${first} – ${last}`;
}

export interface FarmWorkSkill {
  id: string;
  name: string;
  nameRu: string | null;
  type: string;
  pool: string;
  compatibleSpecies?: string[];
  work?: {
    rules: {
      effect: { kind: string; percent?: number; times?: number; every?: number; count?: string; amount?: number };
      when?: { job?: string; resource?: string; time?: string; while?: { kind: string } };
      reach?: { who: string; doing?: string };
    }[];
  } | null;
}

// Standard farmer plan in the client. Variant and innate abilities are separate.
export const farmerWorkSkillLevels = [1, 4, 8] as const;

export function canSelectFarmSkill(
  candidate: { id: string; compatibleSpecies?: string[] },
  selected: { id: string; compatibleSpecies?: string[] }[],
  limit: number,
) {
  if (selected.some(({ id }) => id === candidate.id)) return true;
  if (selected.length >= limit) return false;
  return !candidate.compatibleSpecies || candidate.compatibleSpecies.some((species) =>
    selected.every((skill) => !skill.compatibleSpecies || skill.compatibleSpecies.includes(species)));
}

export function formatFarmTime(ms: number, lang: YkLang) {
  const tenths = Math.round(ms / 100);
  const hours = Math.floor(tenths / 36_000);
  const minutes = Math.floor(tenths / 600) % 60;
  const remainder = (tenths % 600) / 10;
  const time = `${remainder.toLocaleString(lang, { maximumFractionDigits: 1 })} ${lang === 'ru' ? 'с' : 's'}`;
  const parts: string[] = [];
  if (hours) parts.push(`${hours} ${lang === 'ru' ? 'ч' : 'h'}`);
  if (minutes) parts.push(`${minutes} ${lang === 'ru' ? 'мин' : 'min'}`);
  if (remainder || !parts.length) parts.push(time);
  return parts.join(' ');
}
