import { ykFarmerPaces, type YkVariant } from '../../lib/yakkamon-stats';
import { yk, type YkLang } from './useYkLang';

export interface FarmerGrowth {
  rarity: string;
  tier: string;
  variant?: YkVariant;
}

export const defaultFarmerGrowth: FarmerGrowth = { rarity: 'common', tier: 'C' };

export type FarmerRarityLabels = Record<string, { en: string; ru: string | null }>;

const colourLabels = {
  2: ['Особая', 'Special'],
  3: ['Суперособая', 'Super special'],
  4: ['Теневая', 'Shadow'],
  5: ['Голо', 'Holo'],
} as const;

export function FarmerRankOptions({ lang }: { lang: YkLang }) {
  return ykFarmerPaces.map(({ ru, en, ranks }) => (
    <optgroup key={en} label={yk(lang, ru, en)}>
      {ranks.map((rank) => <option key={rank} value={rank}>{yk(lang, ru, en)} · {rank}</option>)}
    </optgroup>
  ));
}

interface Props {
  growth: FarmerGrowth;
  rarityLabels: FarmerRarityLabels;
  lang: YkLang;
  onChange: (patch: Partial<FarmerGrowth>) => void;
}

export default function FarmerGrowthFields({ growth, rarityLabels, lang, onChange }: Props) {
  return (
    <>
      <label className="yk-field">
        <span>{yk(lang, 'Редкость вида', 'Species rarity')}</span>
        <select className="yk-select" value={growth.rarity} onChange={(event) => onChange({ rarity: event.target.value })}>
          {Object.entries(rarityLabels).map(([id, label]) => (
            <option key={id} value={id}>{yk(lang, label.ru, label.en)}</option>
          ))}
        </select>
      </label>
      <label className="yk-field">
        <span>{yk(lang, 'Темп и ранг', 'Pace and rank')}</span>
        <select className="yk-select" value={growth.tier} onChange={(event) => onChange({ tier: event.target.value })}>
          <FarmerRankOptions lang={lang} />
        </select>
      </label>
      <label className="yk-field">
        <span>{yk(lang, 'Расцветка', 'Colour variant')}</span>
        <select className="yk-select" value={growth.variant ?? ''} onChange={(event) => {
          const value = event.target.value;
          onChange({ variant: value ? Number(value) as YkVariant : undefined });
        }}>
          <option value="">{yk(lang, 'Обычная', 'Usual')}</option>
          {Object.entries(colourLabels).map(([id, [ru, en]]) => (
            <option key={id} value={id}>{yk(lang, ru, en)}</option>
          ))}
        </select>
      </label>
    </>
  );
}
