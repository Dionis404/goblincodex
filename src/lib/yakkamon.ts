// Loading helpers for the Yakkamon справочник.
//
// The pages are server-rendered by Astro, which reads the JSON straight off
// disk from data/yakkamon/ and passes it into the React islands as props — the
// same pattern the codex catalogs use (BudsCatalog, PetsCatalog). Nothing is
// fetched at runtime, so the pages work without JS for their content and the
// islands only add filtering.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'data/yakkamon';

/** Read one dataset, resolved from the project root. */
export function ykData<T>(relPath: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), DIR, relPath), 'utf8')) as T;
}

export interface YkSpecies {
  id: string; name: string | null; nameRu: string | null;
  placeholder: boolean; dexId: string; dex: number;
  type: string; typeRu: string | null;
  rarity: string; rarityRu: string | null;
  activityPattern: string; activityRu: string | null;
  baseAtk: number; baseDef: number; baseHp: number; baseSpd: number;
  archetypes: string[]; supply: number | null; ability: string | null;
  startingSkills: string[]; learnset: string[]; jobs: YkJob[];
  skillUnlocks: { level: number; pools: Record<string, number> | null; usage: string }[];
}

export interface YkJob { id: string; name: string; nameRu?: string | null; opensBy: string; level: number }

export interface YkSkill {
  id: string; dex: string | null; name: string; nameRu: string | null;
  description: string; descriptionRu: string | null;
  usage: 'battle' | 'work'; type: string; typeRu: string | null;
  pool: string; rarity: string; rarityRu: string | null;
  classes: string[]; condition: string | null; power: string | null;
  levelBand: [number, number] | null; pending: boolean; isAbility: boolean;
  species: string[]; learnsetSpecies: string[]; startingSpecies: string[];
  workSummary: string | null; battleSummary: string | null;
}

/** Sprite path for a species, or null when the game has not drawn it yet. */
export function ykSprite(speciesId: string): string | null {
  return `/sprites/yakkamon/species/${speciesId}.webp`;
}

/** Has the game shipped art for this species? */
export function ykHasSprite(map: Record<string, boolean>, speciesId: string): boolean {
  return map[speciesId] === true;
}
