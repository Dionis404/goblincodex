// Shared RU/EN toggle for the Yakkamon справочник islands.
//
// Mirrors src/lib/useBoostLang.ts on purpose: the section is built from several
// independently-hydrated React islands, so there is no shared React tree to hold
// the state. The toggle itself is plain JS in the section shell and broadcasts
// via a window CustomEvent, persisting to localStorage.

import { useEffect, useState } from 'react';

export const YK_LANG_STORAGE_KEY = 'gc-yk-lang';
export const YK_LANG_EVENT = 'gc:yk-lang-change';
export type YkLang = 'ru' | 'en';

function readStored(): YkLang {
  if (typeof window === 'undefined') return 'ru';
  return window.localStorage.getItem(YK_LANG_STORAGE_KEY) === 'en' ? 'en' : 'ru';
}

export function useYkLang(): YkLang {
  const [lang, setLang] = useState<YkLang>(readStored);

  useEffect(() => {
    setLang(readStored());
    function handler(e: Event) {
      const detail = (e as CustomEvent<YkLang>).detail;
      if (detail === 'ru' || detail === 'en') setLang(detail);
    }
    window.addEventListener(YK_LANG_EVENT, handler);
    return () => window.removeEventListener(YK_LANG_EVENT, handler);
  }, []);

  return lang;
}

/**
 * Pick a label in the active language, falling back to the other one.
 * Entity names follow the game: species keep their Latin name in both
 * languages (the official RU catalogue transliterates them unchanged), while
 * skills, resources, types and descriptions get real Russian text.
 */
export function yk(lang: YkLang, ru: string | null | undefined, en: string | null | undefined): string {
  if (lang === 'en') return en || ru || '';
  return ru || en || '';
}
