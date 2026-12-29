import {SKILL_ICONS} from '../../lib/skills';
import BoostScopePicker from './BoostScopePicker';
import {isInBoostScope,type BoostScope} from '../../lib/mechanic-relevance';
import { FarmCalculatorProvider,FarmSettingsBar,useFarmSetting } from '../FarmCalculatorContext';
import { fishAgingFromFarm } from '../../lib/farm-presets';
import { useMemo, useState } from 'react';
import '../SortableTable.css';
import './FishAgingTable.css';
import BoostPanel, { countSelectedBoosts } from '../BoostPanel';
import { fishIcon } from '../../lib/fishCatalog';

/**
 * Данные и формулы сверены с features/game/types/agingBase.ts (getAgingMaxXP /
 * getAgingSaltCost / getAgingTimeMs) и features/game/types/consumables.ts (FISH)
 * из исходников sunflower-land — см. src/content/mechanics/fish-aging.md.
 */
const FISH_BASE_XP: Record<string, number> = {
  Anchovy: 80, 'Red Snapper': 100, Butterflyfish: 110, 'Sea Bass': 140, Blowfish: 170,
  'Olive Flounder': 180, Napoleanfish: 180, Tilapia: 190, Tuna: 200, 'Mahi Mahi': 200,
  'Blue Marlin': 200, 'Football fish': 200, Sunfish: 200, 'Sea Horse': 240, Halibut: 220,
  'Moray Eel': 220, 'Zebra Turkeyfish': 220, Oarfish: 220, Clownfish: 210, Surgeonfish: 210,
  Walleye: 210, Weakfish: 210, 'Horse Mackerel': 250, Squid: 250, Angelfish: 250, Porgy: 250,
  Muskellunge: 250, Cobia: 310, 'Rock Blackfish': 320, Trout: 330, Coelacanth: 410, Ray: 430,
  Parrotfish: 440, 'Barred Knifejaw': 580, 'Hammerhead shark': 750, 'Whale Shark': 1370,
  'Saw Shark': 1920, 'White Shark': 2000,
};

function getAgingMaxXP(baseXP: number): number {
  if (baseXP <= 200) return baseXP * 3;
  if (baseXP <= 330) return baseXP * 4;
  return baseXP * 5;
}
function getAgingSaltCost(baseXP: number): number {
  return Math.round(getAgingMaxXP(baseXP) / 50);
}
function getAgingTimeHours(baseXP: number): number {
  const maxXP = getAgingMaxXP(baseXP);
  const j = baseXP <= 200 ? 300 : baseXP <= 330 ? 500 : 1000;
  return (maxXP - baseXP) / j;
}
function formatHours(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return [h > 0 ? `${h} ч` : '', m > 0 ? `${m} мин` : ''].filter(Boolean).join(' ') || '0 мин';
}

const MODES = { aged: 'Обычная', prime: 'Prime Aged', expected: 'В среднем' } as const;
type Mode = keyof typeof MODES;
const ORDERS = {
  xpPerHour: 'Больше доп. XP за час',
  xpPerSalt: 'Больше доп. XP за соль',
  xp: 'Больше итогового XP',
  time: 'Быстрее готовится',
  salt: 'Меньше соли',
  name: 'По названию',
} as const;
type Order = keyof typeof ORDERS;
type FishAgingBoosts = { speedy: number; smoking: number; sculpture: number; trap: boolean; vase: boolean };
const NO_BOOSTS: FishAgingBoosts = { speedy: 0, smoking: 0, sculpture: 0, trap: false, vase: false };
const PAGE = 10;
const fmt = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 });

const FISH = Object.entries(FISH_BASE_XP).map(([name, baseXP]) => ({
  name,
  baseXP,
  agedXP: getAgingMaxXP(baseXP),
  primeXP: Math.floor(getAgingMaxXP(baseXP) * 1.3),
  salt: getAgingSaltCost(baseXP),
  baseHours: getAgingTimeHours(baseXP),
}));

export default function FishAgingTable({centralized=false}:{centralized?:boolean}){return <FarmCalculatorProvider><FarmSettingsBar centralized={centralized}/><FishAgingContent/></FarmCalculatorProvider>}
function FishAgingContent() {
  const [scope,setScope]=useState<BoostScope>('relevant');
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<Order>('xpPerHour');
  const [mode, setMode] = useState<Mode>('aged');
  const [limit, setLimit] = useState(PAGE);
  const [boosts, setBoosts] = useFarmSetting<FishAgingBoosts>('fish-aging',NO_BOOSTS,fishAgingFromFarm);
  // Bonuses from the game's agingFormulas.ts; ranks are from bumpkinSkills.ts.
  const chance = 10 * (boosts.smoking ? boosts.smoking + 1 : 1) + (boosts.sculpture >= 2 ? 4 : 0) + (boosts.vase ? 14 : 0);
  const timeFactor = [1, 0.9, 0.85, 0.8][boosts.speedy] * (boosts.sculpture >= 5 ? 0.95 : 1) * (boosts.trap ? 0.8 : 1);
  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return FISH.filter(f => f.name.toLowerCase().includes(term)).map((f) => {
      const xp = mode === 'aged' ? f.agedXP : mode === 'prime' ? f.primeXP
        : f.agedXP + (f.primeXP - f.agedXP) * chance / 100;
      const time = f.baseHours * timeFactor;
      return { ...f, xp, time, xpPerSalt: (xp - f.baseXP) / f.salt, xpPerHour: (xp - f.baseXP) / time };
    }).sort((a, b) => {
      if (order === 'name') return a.name.localeCompare(b.name);
      const descending = order !== 'salt' && order !== 'time';
      const diff = (descending ? b[order] - a[order] : a[order] - b[order]);
      return (Math.abs(diff) < 1e-8 ? 0 : diff) || a.salt - b.salt || a.name.localeCompare(b.name);
    });
  }, [query, order, mode, chance, timeFactor]);
  const set = <K extends keyof FishAgingBoosts>(key: K, value: FishAgingBoosts[K]) =>
    setBoosts(prev => ({ ...prev, [key]: value }));

  return (
    <div className="ref-aging" data-no-lightbox>
      <div className="ref-aging-top">
        <div className="ref-aging-mode" role="group" aria-label="Результат соления">
          {Object.entries(MODES).map(([key, label]) => (
            <button type="button" key={key} aria-pressed={mode === key}
              onClick={() => { setMode(key as Mode); setLimit(PAGE); }}>{label}</button>
          ))}
        </div>
        <span className="ref-aging-prime" aria-live="polite">Шанс Prime Aged <strong>{chance}%</strong></span>
        <BoostPanel title="Бусты соления" count={countSelectedBoosts(boosts)} controls={<BoostScopePicker scope={scope} setScope={setScope} label="Для соления"/>} footer={
          <button type="button" disabled={countSelectedBoosts(boosts) === 0} onClick={() => setBoosts(NO_BOOSTS)}>Сбросить бусты</button>
        }>
          <div className="ref-aging-boosts">
            {isInBoostScope(scope,true,Boolean(boosts.speedy))&&(<label>
              <span><img src={SKILL_ICONS["Speedy Aging"]} alt="" className="ref-marvel-icon ref-food-icon--sm"/> Speedy Aging <small>Время соления</small></span>
              <select aria-label="Speedy Aging" value={boosts.speedy} onChange={e => set('speedy', Number(e.target.value))}>
                <option value={0}>Выкл.</option><option value={1}>Ранг 1 · −10%</option>
                <option value={2}>Ранг 2 · −15%</option><option value={3}>Ранг 3 · −20%</option>
              </select>
            </label>)}
            {isInBoostScope(scope,true,Boolean(boosts.smoking))&&(<label>
              <span><img src={SKILL_ICONS["Fish Smoking"]} alt="" className="ref-marvel-icon ref-food-icon--sm"/> Fish Smoking <small>Базовый шанс Prime Aged</small></span>
              <select aria-label="Fish Smoking" value={boosts.smoking} onChange={e => set('smoking', Number(e.target.value))}>
                <option value={0}>Выкл.</option><option value={1}>Ранг 1 · ×2</option>
                <option value={2}>Ранг 2 · ×3</option><option value={3}>Ранг 3 · ×4</option>
              </select>
            </label>)}
            {isInBoostScope(scope,true,Boolean(boosts.sculpture))&&(<label>
              <span><img src={"/sprites/sculptures/salt_sculpture_01.webp"} alt="" className="ref-marvel-icon ref-food-icon--sm"/> Salt Sculpture <small>Шанс и время</small></span>
              <select aria-label="Salt Sculpture" value={boosts.sculpture} onChange={e => set('sculpture', Number(e.target.value))}>
                <option value={0}>Выкл. / уровень 1</option><option value={2}>Уровни 2–4 · +4 п. п.</option>
                <option value={5}>Уровни 5–6 · +4 п. п., −5% времени</option>
              </select>
            </label>)}
            {isInBoostScope(scope,true,Boolean(boosts.trap))&&(<label className="ref-aging-check">
              <input type="checkbox" checked={boosts.trap} onChange={e => set('trap', e.target.checked)} />
              <span><img src={"/sprites/wearables/232.webp"} alt="" className="ref-marvel-icon ref-food-icon--sm"/> Fish Trap <small>−20% времени</small></span>
            </label>)}
            {isInBoostScope(scope,true,Boolean(boosts.vase))&&(<label className="ref-aging-check">
              <input type="checkbox" checked={boosts.vase} onChange={e => set('vase', e.target.checked)} />
              <span><img src={"/sprites/sfts/winged_vase.webp"} alt="" className="ref-marvel-icon ref-food-icon--sm"/> Winged Vase <small>+14 п. п. к шансу Prime Aged</small></span>
            </label>)}
          </div>
        </BoostPanel>
      </div>
      <p className="ref-aging-help">«Доп. XP» — сколько опыта добавит соление по сравнению с сырой рыбой. «В среднем» учитывает шанс Prime Aged.</p>
      <div className="ref-aging-filters">
        <input type="search" aria-label="Поиск рыбы" placeholder="Найти рыбу" value={query} onChange={e => { setQuery(e.target.value); setLimit(PAGE); }} />
        <select aria-label="Сортировка" value={order} onChange={e => { setOrder(e.target.value as Order); setLimit(PAGE); }}>
          {Object.entries(ORDERS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <span className="ref-aging-count" role="status">Найдено: {rows.length} из {FISH.length}</span>
      </div>
      {rows.length > 0 ? <>
        <div className="gc-sortable-wrap">
          <table className="gc-sortable-table ref-aging-table" aria-label="Рыба для соления">
            <thead><tr>
              <th scope="col">Рыба</th><th scope="col">Сырая, XP</th><th scope="col">После соления, XP</th>
              <th scope="col">Соль</th><th scope="col">Время</th><th scope="col">Доп. XP за соль</th><th scope="col">Доп. XP за час</th>
            </tr></thead>
            <tbody>{rows.slice(0, limit).map((r) => {
              const sprite = fishIcon(r.name);
              return <tr key={r.name}>
                <td className="gc-sortable-name">{sprite && <img className="ref-aging-fish" src={sprite} alt="" />}{r.name}</td>
                <td data-label="Сырая, XP">{fmt(r.baseXP)}</td>
                <td data-label="После соления, XP" className="ref-aging-result"><strong>{fmt(r.xp)}</strong></td>
                <td data-label="Соль"><img className="ref-aging-salt" src="/sprites/resources/salt.webp" alt="" />{fmt(r.salt)}</td>
                <td data-label="Время">{formatHours(r.time)}</td>
                <td data-label="Доп. XP за соль">{fmt(r.xpPerSalt)}</td>
                <td data-label="Доп. XP за час">{fmt(r.xpPerHour)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {rows.length > limit && <button className="ref-aging-more" type="button" onClick={() => setLimit(n => n + PAGE)}>Показать ещё {Math.min(PAGE, rows.length - limit)}</button>}
      </> : <p className="ref-aging-empty">Рыба не найдена. Попробуйте другое название.</p>}
    </div>
  );
}
