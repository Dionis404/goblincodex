import { yk, type YkLang } from './useYkLang';

export type HuntGroundLabels = Record<string, { name: string; nameRu?: string | null }>;
export interface LiveEncounters {
  zones: HuntGroundLabels;
  bySpecies: Record<string, { zone: string; time: string; firstEncounterTime?: string }>;
  farmArrivals: Record<string, { farmLevel: number } | { nightWork: true }>;
}

const TIME: Record<string, { ru: string; en: string }> = {
  day: { ru: 'день', en: 'day' },
  night: { ru: 'ночь', en: 'night' },
  any: { ru: 'любое время', en: 'any time' },
};

export function huntZoneLabel(lang: YkLang, id: string, grounds: HuntGroundLabels) {
  const ground = grounds[id];
  return yk(lang, ground?.nameRu, ground?.name) || id;
}

export function huntTimeLabel(lang: YkLang, time: string) {
  return yk(lang, TIME[time]?.ru, TIME[time]?.en ?? time);
}
