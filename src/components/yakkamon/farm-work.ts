import type { YkLang } from './useYkLang';

export interface WorkMilestone {
  level: number;
  workSpeedPercent?: number;
}

export interface FarmWorkSkill {
  id: string;
  name: string;
  nameRu: string | null;
  type: string;
  pool: string;
  work?: {
    rules: {
      effect: { kind: string; percent?: number; times?: number; every?: number; count?: string; amount?: number };
      when?: { job?: string; resource?: string; time?: string; while?: { kind: string } };
      reach?: { who: string; doing?: string };
    }[];
  } | null;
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
