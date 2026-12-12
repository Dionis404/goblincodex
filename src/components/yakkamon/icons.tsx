// Section icons for the Yakkamon справочник.
//
// Drawn as inline SVG rather than emoji or bitmap art: the navigation needs to
// read at 20-24px, stay crisp on any DPI, and inherit the current text colour so
// it works in both themes. Species portraits use the game's own pixel sprites
// instead (see ui.tsx) — these are only for section chrome.

export type YkIconName =
  | 'dex' | 'skills' | 'types' | 'hunting' | 'farm' | 'progress'
  | 'contracts' | 'battle' | 'search'
  | 'coin' | 'clock' | 'star' | 'shield' | 'speed'
  | 'charm' | 'pin' | 'arrow-right';

const PATHS: Record<YkIconName, string> = {
  // A creature silhouette with a scan line — "bestiary".
  dex: 'M4 5h16v14H4z M8 9h2m4 0h2 M8 13h8 M9 17h6',
  // A spark/burst — "abilities".
  skills: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M6.3 6.3l2.8 2.8 M14.9 14.9l2.8 2.8 M17.7 6.3l-2.8 2.8 M9.1 14.9l-2.8 2.8',
  // A roundel split in four — "type chart".
  types: 'M12 3a9 9 0 100 18 9 9 0 000-18z M12 3v18 M3 12h18',
  // A trail through grass — "hunting".
  hunting: 'M4 20c2-6 5-9 8-9s6 3 8 9 M12 4v3 M9 6l3-2 3 2',
  // A sprout in soil — "farm".
  farm: 'M12 20v-7 M12 13c0-3-2-5-5-5 0 3 2 5 5 5z M12 13c0-3 2-5 5-5 0 3-2 5-5 5z M4 20h16',
  // Ascending bars — "progression".
  progress: 'M5 19V11 M10 19V7 M15 19v-5 M20 19V4',
  // A scroll — "contracts".
  contracts: 'M6 4h9l4 4v12H6z M15 4v4h4 M9 12h7 M9 16h5',
  // Crossed blades — "battle".
  battle: 'M5 5l9 9 M14 14l5 5 M19 5l-4 4 M14 9l-4-4 M9 15l-4 4',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14z M20 20l-3.6-3.6',
  // A coin with a "C" — crafting cost in coins.
  coin: 'M12 4a8 8 0 100 16 8 8 0 000-16z M14.6 9.7a3.2 3.2 0 100 4.6',
  // A clock face — growth cycles and regeneration timers.
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18z M12 7.5V12l3.2 2',
  // A five-pointed star — bait quality rungs.
  star: 'M12 3.8l2.5 5.1 5.6.8-4 4 1 5.6-5.1-2.8-5.1 2.8 1-5.6-4-4 5.6-.8z',
  shield: 'M12 3l7 3v5c0 4-2.8 7.5-7 10-4.2-2.5-7-6-7-10V6z M9 12l2 2 4-4',
  speed: 'M4 17a8 8 0 1116 0H4z M12 14l4-4 M7 12l1 1 M12 8v1',
  charm: 'M9 7l1-4h4l1 4 M7 7h10l4 5-9 9-9-9z M3 12h18 M9 12l3 9 3-9',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1114 0z M12 7.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  'arrow-right': 'M5 12h14 M14 7l5 5-5 5',
};

export function YkIcon({ name, size = 22 }: { name: YkIconName; size?: number }) {
  return (
    <svg
      className="yk-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export const SECTION_ICONS: Record<string, YkIconName> = {
  dex: 'dex',
  skills: 'skills',
  types: 'types',
  hunting: 'hunting',
  farm: 'farm',
  progress: 'progress',
  contracts: 'contracts',
  battle: 'battle',
};
