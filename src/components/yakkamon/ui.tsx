// Small shared presentational pieces for the Yakkamon справочник.
//
// Icons are the game's own pixel art, downscaled with `image-rendering: pixelated`
// so the 44x30 sprites stay crisp. Species the game has not drawn yet fall back
// to a neutral silhouette rather than a fabricated icon — that distinction is
// meaningful to players, so it is visible rather than hidden.

import { type YkLang, yk } from './useYkLang';
import type { YkVariant } from '../../lib/yakkamon-stats';
import { YkIcon } from './icons';
import './checkbox.css';

/** Type id -> accent colour, so a chip reads at a glance. */
export const TYPE_COLOR: Record<string, string> = {
  normal: '#9aa5a8',
  grass: '#5aa84f',
  water: '#4a90c4',
  fire: '#d4682f',
  rock: '#a08a5e',
  wind: '#6fbfa8',
  electric: '#d8a92c',
  dark: '#5b5068',
  psychic: '#b969a8',
  spirit: '#8f86c9',
  ice: '#67bcd0',
  bug: '#8fa93c',
  dragon: '#7a5cc4',
};

export function TypeIcon({ type, size = 16 }: { type: string; size?: number }) {
  return Object.hasOwn(TYPE_COLOR, type)
    ? <img className="yk-type-icon" src={`/sprites/yakkamon/types/${type}.svg`} alt="" width={size} height={size} />
    : <span className="yk-type-icon"><YkIcon name="types" size={size} /></span>;
}

export function TypeChip({ type, label, small }: { type: string; label: string; small?: boolean }) {
  const color = TYPE_COLOR[type] ?? '#8a949a';
  return (
    <span
      className={`yk-type-chip${small ? ' yk-type-chip--sm' : ''}`}
      style={{ '--chip': color } as React.CSSProperties}
    >
      <TypeIcon type={type} size={small ? 13 : 15} />
      {label}
    </span>
  );
}

/**
 * Species portrait. `has` tells us whether the game shipped art; without it we
 * render a silhouette so players can tell "not revealed yet" from "we forgot it".
 */
export function Sprite({
  id, has, name, size = 44, variant,
}: { id: string; has: boolean; name: string; size?: number; variant?: YkVariant }) {
  if (!has) {
    return (
      <span className="yk-sprite yk-sprite--none" style={{ width: size, height: size }} title={`${name} — арт ещё не вышел`}>
        <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5} aria-hidden="true">
          <path d="M12 3c3.3 0 6 2.7 6 6v5c0 3-2.4 5-6 7-3.6-2-6-4-6-7V9c0-3.3 2.7-6 6-6z"
            fill="currentColor" opacity="0.25" />
          <circle cx="9.6" cy="10.4" r="1.1" fill="currentColor" opacity="0.5" />
          <circle cx="14.4" cy="10.4" r="1.1" fill="currentColor" opacity="0.5" />
        </svg>
      </span>
    );
  }
  return (
    <span className="yk-sprite" style={{ width: size, height: size }}>
      <img
        src={`/sprites/yakkamon/species/${id}${variant ? `_v${variant}` : ''}.webp`}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}

export function RarityChip({ rarity, label }: { rarity: string; label: string }) {
  return <span className={`yk-rarity yk-rarity--${rarity}`}>{label}</span>;
}

/** RU/EN switch. Rendered once per island; state is shared via useYkLang. */
export function LangToggle({ lang, onPick }: { lang: YkLang; onPick: (l: YkLang) => void }) {
  return (
    <div className="yk-lang" role="group" aria-label="Язык названий">
      {(['ru', 'en'] as const).map((l) => (
        <button
          key={l}
          type="button"
          className={`yk-lang-btn${lang === l ? ' is-on' : ''}`}
          aria-pressed={lang === l}
          onClick={() => onPick(l)}
        >
          {l === 'ru' ? 'RU' : 'EN'}
        </button>
      ))}
    </div>
  );
}

/** Pick a species display name (game names are identical in both locales). */
export const spName = (lang: YkLang, s: { name: string | null; nameRu?: string | null; id: string }) =>
  yk(lang, s.nameRu, s.name) || s.id;
