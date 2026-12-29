import { ykFarmerPaces, ykFarmerWorkSpeedBonus, ykFarmerWorkSpeedRange, type YkFarmerPace, type YkVariant } from '../../lib/yakkamon-stats';
import { yk, type YkLang } from './useYkLang';

export interface FarmerGrowth {
  rarity: string;
  pace: YkFarmerPace;
  variant?: YkVariant;
  tier?:string;
}

export function farmerGrowthRange(growth:FarmerGrowth,level:number):[number,number]{
 if(growth.tier){const exact=ykFarmerWorkSpeedBonus(growth.rarity,growth.tier,level,growth.variant);return [exact,exact];}
 return ykFarmerWorkSpeedRange(growth.rarity,growth.pace,level,growth.variant);
}

export const defaultFarmerGrowth: FarmerGrowth = { rarity: 'common', pace: 'steady' };

export type FarmerRarityLabels = Record<string, { en: string; ru: string | null }>;

const colourLabels = {
  2: ['Особая', 'Special'],
  3: ['Суперособая', 'Super special'],
  4: ['Теневая', 'Shadow'],
  5: ['Голо', 'Holo'],
} as const;

export function FarmerVariantOptions({ lang }: { lang: YkLang }) {
  return <>
    <option value="">{yk(lang, 'Обычная', 'Usual')}</option>
    {Object.entries(colourLabels).map(([id, [ru, en]]) => (
      <option key={id} value={id}>{yk(lang, ru, en)}</option>
    ))}
  </>;
}

export function FarmerPaceOptions({ lang }: { lang: YkLang }) {
  return ykFarmerPaces.map(({ id, ru, en }) => (
    <option key={id} value={id}>{yk(lang, ru, en)}</option>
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
        <span>{yk(lang, 'Темп работы', 'Work pace')}</span>
        <select className="yk-select" value={growth.pace} disabled={!!growth.tier} onChange={(event) => onChange({ pace: event.target.value as YkFarmerPace,tier:'' })}>
          <FarmerPaceOptions lang={lang} />
        </select>
      </label>
      <label className="yk-field"><span>{yk(lang,'Точный тир (если известен)','Exact tier (if known)')}</span>
        <select className="yk-select" value={growth.tier??''} onChange={event=>onChange({tier:event.target.value})}><option value="">{yk(lang,'Диапазон по темпу','Pace range')}</option>{['S','A','B','C','D','E','F'].map(t=><option key={t}>{t}</option>)}</select>
      </label>
      <label className="yk-field">
        <span>{yk(lang, 'Расцветка', 'Colour variant')}</span>
        <select className="yk-select" value={growth.variant ?? ''} onChange={(event) => {
          const value = event.target.value;
          onChange({ variant: value ? Number(value) as YkVariant : undefined });
        }}>
          <FarmerVariantOptions lang={lang}/>
        </select>
      </label>
    </>
  );
}
