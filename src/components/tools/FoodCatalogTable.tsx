import {sflItemIcon} from '../../lib/item-icons';
import BoostScopePicker from './BoostScopePicker';
import {booleanOrRankChanges,isInBoostScope,type BoostScope} from '../../lib/mechanic-relevance';
import { useFarmSetting } from '../FarmCalculatorContext';
import { cookingFromFarm,xpBoostsFromFarm,primeChanceFromFarm } from '../../lib/farm-presets';
import { useMemo, useState } from 'react';
import '../SortableTable.css';
import FOOD_ICONS from '../../lib/foodIcons.json';
import { FlowerAmount } from '../ResourceIcon';
import {useResourceEconomics} from './ResourceEconomics';
import {optimizerBuyPrice,optimizerOilCost} from '../../lib/farm-optimizer';
import {EMPTY_SETUP,setupFromFarm} from '../../lib/sfl-growing';
import {NO_FISHING_BOOSTS,type FishTier} from '../../lib/fishYield';
import {NO_COMPOSTER_BOOSTS} from '../../lib/composter';
import {fishingFromFarm,compostFromFarm} from '../../lib/farm-presets';
import {fishingEconomics,FISH_TIERS} from '../../lib/fishing-economics';
import {baitCosts,BAITS,type SeasonName} from '../../lib/baitCosts';
import {
  BUILDINGS,
  FISH_BASE_XP,
  NO_TIME_BOOSTS,
  NO_XP_BOOSTS,
  fishXpMultiplier,
  foodXp,
  recipeCost,
  timeMultiplier,
  cookingCostWithOil,
  xpMultiplier,
  type Building,
  type Recipe,
  type TimeBoosts,
  type XpBoosts,
} from '../../lib/food';
import { FISH_RECORDS } from '../../lib/fishData.generated';
import BoostPanel, { countSelectedBoosts } from '../BoostPanel';
import { Check, RankSelect, TimeBoostsPanel, XpBoostsPanel } from './FoodBoostPanels';

/**
 * Рецепты и формулы сверены с исходниками sunflower-land (см. scripts/README.md):
 * - features/game/types/consumables.ts — FIRE_PIT_COOKABLES / KITCHEN_COOKABLES /
 *   BAKERY_COOKABLES / DELI_COOKABLES / JUICE_COOKABLES (name/experience/
 *   cookingSeconds/ingredients/building).
 * - features/game/expansion/lib/boosts.ts — getCookingTime (бусты времени) и
 *   getFoodExpBoost (бусты опыта).
 * - features/game/events/landExpansion/cook.ts — BUILDING_OIL_BOOSTS (буст от
 *   масла, зависит от здания и от ранга Swift Sizzle/Turbo Fry/Fry Frenzy).
 * - src/lib/skills.ts — ранги скиллов дерева Cooking (уже нормализованы в проекте).
 *
 * Иконки — src/lib/foodIcons.json (имя блюда/рыбы/ингредиента -> путь спрайта),
 * сгенерирован из ITEM_DETAILS / CROP_LIFECYCLE исходников игры (см. историю
 * коммита: scripts/lib/sprite-map.ts parseSpriteMap/parseCropCdnMap).
 */

function FoodIcon({ name, small }: { name: string; small?: boolean }) {
  const src = sflItemIcon(name,'inventory') ?? (FOOD_ICONS as Record<string, string>)[name];
  if (!src) return null;
  return <img src={src} alt="" className={small ? 'ref-marvel-icon ref-food-icon--sm' : 'ref-marvel-icon'} />;
}

/** Значок молнии — ставится рядом со значением, изменённым активными бустами. */
function BoostBadge() {
  return (
    <span className="ref-food-boost-badge" title="Значение с учётом бустов">
      ⚡
    </span>
  );
}

/**
 * На мобильном таблица превращается в карточки (см. SortableTable.css) и
 * заголовки с кнопками сортировки скрываются — этот select дублирует ту же
 * сортировку в виде "Колонка ↑/↓", виден только на мобильном (CSS).
 */
function MobileSortSelect<K extends string>({
  columns,
  sortKey,
  sortDir,
  onChange,
}: {
  columns: { key: K; label: string }[];
  sortKey: K;
  sortDir: 'asc' | 'desc';
  onChange: (key: K, dir: 'asc' | 'desc') => void;
}) {
  const value = `${sortKey}:${sortDir}`;
  return (
    <label className="ref-food-mobile-sort">
      <span>Сортировать по</span>
      <select
        value={value}
        onChange={(e) => {
          const [key, dir] = e.target.value.split(':') as [K, 'asc' | 'desc'];
          onChange(key, dir);
        }}
        className="ref-food-rank-select"
      >
        {columns.map((col) => (
          <optgroup key={col.key} label={col.label}>
            <option value={`${col.key}:asc`}>{col.label} ↑</option>
            <option value={`${col.key}:desc`}>{col.label} ↓</option>
          </optgroup>
        ))}
      </select>
    </label>
  );
}


/** Значок «i» с пояснением, что цена указана не за все ингредиенты (тултип по hover/фокусу/тапу). */
function PartialPriceInfo({ missing }: { missing: string[] }) {
  if (missing.length === 0) return null;
  const text = `Цена указана только за те ингредиенты, у которых она есть. Нет цены: ${missing.join(', ')}.`;
  return (
    <span className="ref-info-badge" tabIndex={0} role="img" aria-label={text} data-tip={text}>
      i
    </span>
  );
}

/**
 * Рыба — не рецепт готовки: её можно съесть сырой сразу (без здания/ингредиентов)
 * или заложить в Aging Shed за соль, чтобы получить Aged Fish (и с шансом 10% —
 * Prime Aged Fish, ×1.3 XP). Формулы сверены с features/game/types/agingBase.ts
 * (getAgingMaxXP / getAgingSaltCost / getAgingTimeMs) — см. также FishAgingTable.tsx
 * и src/content/mechanics/fish-aging.md.
 */

const PRIME_AGED_XP_MULTIPLIER = 1.3;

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

interface FishRow {
  name: string;
  rawXp: number;
  agedXp: number;
  primeAgedXp: number;
  saltCost: number;
  agingHours: number;
}

const FISH_ROWS: FishRow[] = Object.entries(FISH_BASE_XP).map(([name, baseXP]) => {
  const agedXp = getAgingMaxXP(baseXP);
  return {
    name,
    rawXp: baseXP,
    agedXp,
    primeAgedXp: Math.floor(agedXp * PRIME_AGED_XP_MULTIPLIER),
    saltCost: getAgingSaltCost(baseXP),
    agingHours: getAgingTimeHours(baseXP),
  };
});

function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return 'мгновенно';
  const s = Math.round(totalSeconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d} д`);
  if (h > 0) parts.push(`${h} ч`);
  if (d === 0 && m > 0) parts.push(`${m} мин`);
  if (d === 0 && h === 0 && m === 0) parts.push(`${sec} сек`);
  return parts.join(' ') || '0 сек';
}

type SortKey = 'name' | 'experience' | 'cookingSeconds' | 'xpPerHour' | 'cost' | 'xpPerFlower';

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Блюдо' },
  { key: 'experience', label: 'Опыт' },
  { key: 'cookingSeconds', label: 'Время' },
  { key: 'xpPerHour', label: 'XP/час' },
  { key: 'cost', label: 'Себестоимость' },
  { key: 'xpPerFlower', label: 'XP/Flower' },
];

function BuildingTable({
  recipes,
  timeBoosts,
  xpBoosts,
  prices, oilPrice,
}: {
  recipes: Recipe[];
  timeBoosts: TimeBoosts;
  xpBoosts: XpBoosts;
  /** null — цены ещё грузятся. */
  prices: Record<string, number | null> | null;
  oilPrice:number|null;
}) {
  const [sortKey, setSortKey] = useState<SortKey>('experience');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const mobilePrimary = sortKey === 'name' ? 'experience' : sortKey;

  function toggleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  const rows = useMemo(() => {
    return recipes.map((r) => {
      const tMult = timeMultiplier(r, timeBoosts);
      const xMult = xpMultiplier(r, xpBoosts);
      const boostedSeconds = r.cookingSeconds * tMult;
      const boostedXp = foodXp(r, xpBoosts);
      const xpPerHour = boostedSeconds > 0 ? (boostedXp / boostedSeconds) * 3600 : Infinity;
      const { cost, missing } = prices ? cookingCostWithOil(recipeCost(r.name,prices),r,timeBoosts.oilFilled,oilPrice) : { cost: null, missing: [] as string[] };
      const xpPerFlower = cost != null && cost > 0 && !missing.length ? boostedXp / cost : null;
      return { ...r, boostedSeconds, boostedXp, xpPerHour, cost, missing, xpPerFlower, boosted: tMult < 1 || xMult > 1 };
    });
  }, [recipes, timeBoosts, xpBoosts, prices,oilPrice]);

  const sortedRows = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const copy = rows.filter(r => r.name.toLocaleLowerCase().includes(term));
    copy.sort((a, b) => {
      // Блюда без цены всегда внизу, в любом направлении сортировки.
      if (sortKey === 'cost' || sortKey === 'xpPerFlower') {
        const an = sortKey==='cost'&&a.missing.length?null:a[sortKey];
        const bn = sortKey==='cost'&&b.missing.length?null:b[sortKey];
        if (an == null || bn == null) return an == null ? (bn == null ? 0 : 1) : -1;
        return sortDir === 'asc' ? an - bn : bn - an;
      }
      let av: number | string;
      let bv: number | string;
      if (sortKey === 'name') {
        av = a.name;
        bv = b.name;
      } else if (sortKey === 'experience') {
        av = a.boostedXp;
        bv = b.boostedXp;
      } else if (sortKey === 'cookingSeconds') {
        av = a.boostedSeconds;
        bv = b.boostedSeconds;
      } else {
        av = a.xpPerHour === Infinity ? Number.MAX_SAFE_INTEGER : a.xpPerHour;
        bv = b.xpPerHour === Infinity ? Number.MAX_SAFE_INTEGER : b.xpPerHour;
      }
      const cmp = typeof av === 'string' ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [rows, sortKey, sortDir, query]);

  return (
    <div>
      <div className="gc-ref-fields">
        <label>Поиск в этой кухне<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Название блюда" /></label>
        <label>Сравнить по
          <select aria-label="Сравнить по" value={sortKey} onChange={e => { setSortKey(e.target.value as SortKey); setSortDir(e.target.value === 'name' || e.target.value === 'cost' || e.target.value === 'cookingSeconds' ? 'asc' : 'desc'); }}>
            {COLUMNS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </label>
      </div>
      {sortedRows.length === 0 && <p role="status">Блюда не найдены.</p>}
      <div className="gc-sortable-wrap">
        <table className="gc-sortable-table gc-ref-compact-table">
        <thead>
          <tr>
            {COLUMNS.map((col) => (
              <th key={col.key}>
                <button type="button" className="gc-sortable-th-btn" onClick={() => toggleSort(col.key)}>
                  {col.label}
                  <span className={`gc-sortable-arrow${sortKey === col.key ? ' gc-sortable-arrow--active' : ''}`}>
                    {sortKey === col.key ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
                  </span>
                </button>
              </th>
            ))}
            <th>Ингредиенты</th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((r) => (
            <tr key={r.name} data-expanded={expanded === r.name}>
              <td className="gc-sortable-name" data-label="Блюдо">
                <FoodIcon name={r.name} />
                {r.name}
                <button type="button" className="gc-ref-row-toggle" aria-label={`Подробности: ${r.name}`} aria-expanded={expanded === r.name}
                  onClick={() => setExpanded(expanded === r.name ? null : r.name)}>{expanded === r.name ? 'Свернуть' : 'Детали'}</button>
              </td>
              <td
                data-label="Опыт" data-mobile-primary={mobilePrimary === 'experience'}
                className={r.boostedXp !== r.experience ? 'ref-marvel-odds ref-marvel-odds--boosted' : undefined}
              >
                {Math.round(r.boostedXp)}
                {r.boostedXp !== r.experience && <BoostBadge />}
              </td>
              <td
                data-label="Время" data-mobile-primary={mobilePrimary === 'cookingSeconds'}
                className={r.boostedSeconds !== r.cookingSeconds ? 'ref-marvel-odds ref-marvel-odds--boosted' : undefined}
              >
                {formatDuration(r.boostedSeconds)}
                {r.boostedSeconds !== r.cookingSeconds && <BoostBadge />}
              </td>
              <td data-label="XP/час" data-mobile-primary={mobilePrimary === 'xpPerHour'}>{r.xpPerHour === Infinity ? '—' : Math.round(r.xpPerHour).toLocaleString('ru-RU')}</td>
              <td data-label="Себестоимость" data-mobile-primary={mobilePrimary === 'cost'}>
                {prices == null ? '…' : r.cost != null ? <>{r.missing.length>0&&'≥ '}<FlowerAmount compact value={r.cost} /></> : '—'}
                {r.cost != null && <PartialPriceInfo missing={r.missing} />}
              </td>
              <td data-label="XP/Flower" data-mobile-primary={mobilePrimary === 'xpPerFlower'}>
                {prices == null ? '…' : r.xpPerFlower != null
                  ? Math.round(r.xpPerFlower).toLocaleString('ru-RU')
                  : '—'}
                {r.missing.length>0&&<PartialPriceInfo missing={r.missing} />}
              </td>
              <td className="ref-table-resources" data-label="Ингредиенты">
                <span className="ref-resource-chips">
                  {r.ingredients.map(([name, amount]) => (
                    <span className="ref-resource-chip" key={name}>
                      <FoodIcon name={name} small />
                      {amount}× {name}
                    </span>
                  ))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </div>
  );
}

type FishSortKey =
  | 'name' | 'rawXp' | 'agedXp' | 'primeAgedXp' | 'saltCost' | 'agingHours' | 'agingXpPerHour'
  | 'fishCost' | 'saltPrice' | 'agedXpPerFlower';

const FISH_COLUMNS: { key: FishSortKey; label: string }[] = [
  { key: 'name', label: 'Рыба' },
  { key: 'rawXp', label: 'Сырая (XP)' },
  { key: 'saltCost', label: 'Соль' },
  { key: 'agingHours', label: 'Время соления' },
  { key: 'agedXp', label: 'Aged (XP)' },
  { key: 'primeAgedXp', label: 'Prime Aged (XP)' },
  { key: 'agingXpPerHour', label: 'XP/час (соление)' },
  { key: 'fishCost', label: 'Себест. рыбы' },
  { key: 'saltPrice', label: 'Цена соли' },
  { key: 'agedXpPerFlower', label: 'Доп. XP/Flower' },
];

// Соль — предмет маркета (ищется
// в collectibles по имени).
const PRICE_SORT_KEYS: FishSortKey[] = ['fishCost', 'saltPrice', 'agedXpPerFlower'];
const FISH_TIER = new Map(FISH_RECORDS.map((f) => [f.name, f.type as FishTier]));

// ── Шанс на Prime Aged Fish (features/game/types/agingFormulas.ts getPrimeAgedChance) ──
const PRIME_AGED_BASE_CHANCE = 10; // %
const FISH_SMOKING_RANKS = [2, 3, 4]; // множитель на базовый шанс

interface PrimeChanceBoosts {
  fishSmokingRank: 0 | 1 | 2 | 3;
  saltSculpture: boolean; // Salt Sculpture ур. ≥2: +4%
  wingedVase: boolean; // +14%
}

function primeAgedChance(b: PrimeChanceBoosts): number {
  let chance = PRIME_AGED_BASE_CHANCE;
  if (b.fishSmokingRank > 0) chance *= FISH_SMOKING_RANKS[b.fishSmokingRank - 1];
  if (b.saltSculpture) chance += 4;
  if (b.wingedVase) chance += 14;
  return Math.min(chance, 100);
}

function FishTable({xpBoosts,prices,fishPrices}:{xpBoosts:XpBoosts;prices:Record<string,number|null>|null;fishPrices:Record<FishTier,number|null>}) {
  const [sortKey, setSortKey] = useState<FishSortKey>('rawXp');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [primeBoosts, setPrimeBoosts] = useFarmSetting<PrimeChanceBoosts>('prime-chance',{fishSmokingRank:0,saltSculpture:false,wingedVase:false},primeChanceFromFarm);

  function toggleSort(key: FishSortKey) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  const chance = primeAgedChance(primeBoosts);

  const rows = useMemo(() => {
    const mult = fishXpMultiplier(xpBoosts);
    const chanceRatio = chance / 100;
    return FISH_ROWS.map((f) => {
      const boostedRawXp = Math.round(f.rawXp * mult);
      const boostedAgedXp = Math.round(f.agedXp * mult);
      const boostedPrimeAgedXp = Math.round(f.primeAgedXp * mult);
      // Средневзвешенный XP выдержанной рыбы с учётом шанса на Prime Aged.
      const avgAgedXp = boostedAgedXp * (1 - chanceRatio) + boostedPrimeAgedXp * chanceRatio;
      const agingXpPerHour = f.agingHours > 0 ? (avgAgedXp - boostedRawXp) / f.agingHours : Infinity;
      // Рыба не продаётся (её ловят), поэтому стоит только соль. Засолка даёт
      // прибавку к XP сырой рыбы — считаем её на 1 Flower потраченной соли.
      // Сама рыба — по себестоимости заброса удочки (без бустов, fishYield.ts).
      const tier = FISH_TIER.get(f.name);
      const fishCost=tier?fishPrices[tier]:null;
      const saltUnit = prices?.Salt ?? null;
      const saltPrice = saltUnit != null ? saltUnit * f.saltCost : null;
      const agedXpPerFlower = saltPrice != null && saltPrice > 0 ? (avgAgedXp - boostedRawXp) / saltPrice : null;
      return {
        ...f,
        boostedRawXp,
        boostedAgedXp,
        boostedPrimeAgedXp,
        agingXpPerHour,
        fishCost,
        saltPrice,
        agedXpPerFlower,
      };
    });
  }, [xpBoosts, chance, prices,fishPrices]);

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      // Строки без цены всегда внизу, в любом направлении сортировки.
      if (PRICE_SORT_KEYS.includes(sortKey)) {
        const an = a[sortKey as 'saltPrice'];
        const bn = b[sortKey as 'saltPrice'];
        if (an == null || bn == null) return an == null ? (bn == null ? 0 : 1) : -1;
        return sortDir === 'asc' ? an - bn : bn - an;
      }
      let av: number | string = sortKey === 'name' ? a.name : (a[sortKey as 'rawXp'] as number);
      let bv: number | string = sortKey === 'name' ? b.name : (b[sortKey as 'rawXp'] as number);
      if (typeof av === 'number' && av === Infinity) av = Number.MAX_SAFE_INTEGER;
      if (typeof bv === 'number' && bv === Infinity) bv = Number.MAX_SAFE_INTEGER;
      const cmp = typeof av === 'string' ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  return (
    <div>
      <BoostPanel title="Бусты шанса Prime Aged" count={countSelectedBoosts(primeBoosts)}>
        <div className="ref-marvel-boost-widget">
          <div className="ref-food-boost-checks">
            <Check
              label="Salt Sculpture ур. 2+ (+4%)"
              icon="Salt Sculpture"
              checked={primeBoosts.saltSculpture}
              onChange={(v) => setPrimeBoosts((p) => ({ ...p, saltSculpture: v }))}
            />
            <Check
              label="Winged Vase (+14%)"
              icon="Winged Vase"
              checked={primeBoosts.wingedVase}
              onChange={(v) => setPrimeBoosts((p) => ({ ...p, wingedVase: v }))}
            />
          </div>
          <div className="ref-food-boost-selects">
            <RankSelect
              label="Fish Smoking (шанс Prime Aged)"
              icon="Fish Smoking"
              value={primeBoosts.fishSmokingRank}
              onChange={(v) => setPrimeBoosts((p) => ({ ...p, fishSmokingRank: v as 0 | 1 | 2 | 3 }))}
            />
          </div>
          <p className="ref-marvel-boost-total">
            <strong>Шанс Prime Aged: {chance}%</strong>
          </p>
        </div>
      </BoostPanel>
      <p className="ref-section-desc">
        Колонка «XP/час (соление)» считается по среднему XP выдержанной рыбы с учётом шанса
        Prime Aged выше — а не по гарантированной обычной Aged Fish.
      </p>
      <MobileSortSelect
        columns={FISH_COLUMNS}
        sortKey={sortKey}
        sortDir={sortDir}
        onChange={(key, dir) => {
          setSortKey(key);
          setSortDir(dir);
        }}
      />
      {prices && (
        <p className="ref-section-desc">
          Рыба на маркете не продаётся: «Себест. рыбы» — себестоимость удочки и червя с учётом текущих бонусов, сезона и среднего улова. «Цена соли» — стоимость всей
          соли на засолку по выбранному режиму рыночных цен. «Доп. XP/Flower» (опыт за 1 Flower) — на сколько XP
          засолка (средний XP выдержанной рыбы с шансом Prime Aged минус XP сырой) увеличивает
          опыт на каждый потраченный на соль Flower. Нет цены соли — «—».
        </p>
      )}
      <div className="gc-sortable-wrap">
        <table className="gc-sortable-table">
          <thead>
            <tr>
              {FISH_COLUMNS.map((col) => (
                <th key={col.key}>
                  <button type="button" className="gc-sortable-th-btn" onClick={() => toggleSort(col.key)}>
                    {col.label}
                    <span className={`gc-sortable-arrow${sortKey === col.key ? ' gc-sortable-arrow--active' : ''}`}>
                      {sortKey === col.key ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((r) => (
              <tr key={r.name}>
                <td className="gc-sortable-name" data-label="Рыба">
                  <FoodIcon name={r.name} />
                  {r.name}
                </td>
                <td
                  data-label="Сырая (XP)"
                  className={r.boostedRawXp !== r.rawXp ? 'ref-marvel-odds ref-marvel-odds--boosted' : undefined}
                >
                  {r.boostedRawXp}
                  {r.boostedRawXp !== r.rawXp && <BoostBadge />}
                </td>
                <td data-label="Соль">{r.saltCost}</td>
                <td data-label="Время соления">{formatDuration(r.agingHours * 3600)}</td>
                <td
                  data-label="Aged (XP)"
                  className={r.boostedAgedXp !== r.agedXp ? 'ref-marvel-odds ref-marvel-odds--boosted' : undefined}
                >
                  {r.boostedAgedXp}
                  {r.boostedAgedXp !== r.agedXp && <BoostBadge />}
                </td>
                <td
                  data-label="Prime Aged (XP)"
                  className={r.boostedPrimeAgedXp !== r.primeAgedXp ? 'ref-marvel-odds ref-marvel-odds--boosted' : undefined}
                >
                  {r.boostedPrimeAgedXp}
                  {r.boostedPrimeAgedXp !== r.primeAgedXp && <BoostBadge />}
                </td>
                <td data-label="XP/час (соление)">
                  {r.agingXpPerHour === Infinity ? '—' : Math.round(r.agingXpPerHour).toLocaleString('ru-RU')}
                </td>
                <td data-label="Себест. рыбы">
                  {prices == null ? '…' : r.fishCost != null ? <>≈ <FlowerAmount compact value={r.fishCost} /></> : '—'}
                </td>
                <td data-label="Цена соли">
                  {prices == null ? '…' : r.saltPrice != null ? <FlowerAmount compact value={r.saltPrice} /> : '—'}
                </td>
                <td data-label="Доп. XP/Flower">
                  {prices == null ? '…' : r.agedXpPerFlower != null ? Math.round(r.agedXpPerFlower).toLocaleString('ru-RU') : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const CUISINE_ICONS: Record<Building, string> = {
  'Fire Pit': '/sprites/buildings/fire_pit.png',
  Kitchen: '/sprites/buildings/kitchen.png',
  Bakery: '/sprites/buildings/bakery.png',
  Deli: '/sprites/buildings/icons/deli_icon.png',
  'Smoothie Shack': '/sprites/buildings/icons/smoothie_shack_icon.png',
};

const FISH_XP_KEYS: (keyof XpBoosts)[] = [
  'munchingMasteryRank', 'goldenSpatula', 'pan', 'vip', 'observatory', 'blossombeard',
  'factionPetRank', 'fishyFeastRank', 'luminousAnglerfishTopper', 'skillShrimpy',
];
const FISH_ONLY_XP_KEYS: (keyof XpBoosts)[] = ['fishyFeastRank', 'luminousAnglerfishTopper', 'skillShrimpy'];

function FoodSettings({ mode, time, xp, onTimeChange, onXpChange }: {
  mode: Building | 'Fish';
  time: TimeBoosts;
  xp: XpBoosts;
  onTimeChange: (value: TimeBoosts) => void;
  onXpChange: (value: XpBoosts) => void;
}) {
  const [tab, setTab] = useState<'time' | 'xp'>('time');
  const [scope,setScope]=useState<BoostScope>('relevant');
  const fish = mode === 'Fish';
  const recipes=fish?[]:BUILDINGS.find(b=>b.key===mode)?.recipes??[];
  const visibleTab = fish ? 'xp' : tab;
  const timeKeys=(Object.keys(time) as (keyof TimeBoosts)[]).filter(key=>isInBoostScope(scope,!fish&&booleanOrRankChanges(time,key,b=>recipes.map(r=>timeMultiplier(r,b))),Boolean(time[key])));
  const visibleXpKeys=(Object.keys(xp) as (keyof XpBoosts)[]).filter(key=>isInBoostScope(scope,booleanOrRankChanges(xp,key,b=>fish?fishXpMultiplier(b):recipes.map(r=>foodXp(r,b))),Boolean(xp[key])));
  const timeCount = fish ? 0 : timeKeys.filter(key=>Boolean(time[key])).length;
  const xpCount = visibleXpKeys.filter((key) => Boolean(xp[key])).length;
  function reset() {
    if (!fish) onTimeChange({...time,...Object.fromEntries(timeKeys.map(k=>[k,NO_TIME_BOOSTS[k]]))});
    onXpChange({...xp,...Object.fromEntries(visibleXpKeys.map(k=>[k,NO_XP_BOOSTS[k]]))});
  }

  return (
    <BoostPanel
      title="Настройки бустов"
      triggerLabel="Настроить бусты"
      subtitle={fish ? 'Рыба' : mode}
      count={timeCount + xpCount}
      footer={<button type="button" disabled={timeCount + xpCount === 0} onClick={reset}>Сбросить видимые</button>}
      controls={<>
        {!fish && <div className="gc-boost-tabs" role="group" aria-label="Тип бустов">
          <button type="button" aria-pressed={visibleTab === 'time'} onClick={() => setTab('time')}>Скорость <span>{timeCount}</span></button>
          <button type="button" aria-pressed={visibleTab === 'xp'} onClick={() => setTab('xp')}>Опыт <span>{xpCount}</span></button>
        </div>}
        <BoostScopePicker scope={scope} setScope={setScope} label={fish?'Для рыбы':'Для этой кухни'}/><p className="gc-boost-hint">{fish ? 'Только бусты, которые работают на рыбу.' : 'Таблица пересчитывается сразу. К каждому блюду применяются только подходящие бусты.'}</p>
      </>}
    >
      {visibleTab === 'time'
        ? <TimeBoostsPanel boosts={time} onChange={onTimeChange} inline visibleKeys={new Set(timeKeys)}/>
        : <XpBoostsPanel boosts={xp} onChange={onXpChange} inline mode="all" visibleKeys={new Set(visibleXpKeys)}/>}
    </BoostPanel>
  );
}

export default function FoodCatalogTable() {
  const econ=useResourceEconomics(),coinRate=econ.options.coinRate,season=econ.options.season as SeasonName;
  const [fishing]=useFarmSetting('fishing',NO_FISHING_BOOSTS,fishingFromFarm);
  const [compost]=useFarmSetting('compost',NO_COMPOSTER_BOOSTS,compostFromFarm);
  const marketPrices=useMemo(()=>econ.loading?null:Object.fromEntries(Object.keys(econ.market).map(n=>[n,optimizerBuyPrice(econ.market,n,econ.options.saleMode)])),[econ.market,econ.options.saleMode,econ.loading]);
  const fishPrices=useMemo(()=>Object.fromEntries(FISH_TIERS.map(t=>[t,fishingEconomics(t,season,marketPrices??{},coinRate,fishing,compost).unit])) as Record<FishTier,number|null>,[marketPrices,coinRate,fishing,compost,season]);
  const prices=useMemo(()=>{
    if(!marketPrices)return null;
    const full=baitCosts(marketPrices,coinRate,fishing,(t,s)=>fishingEconomics(t,s,marketPrices,coinRate,fishing,compost).unit);
    return {...marketPrices,...Object.fromEntries(BAITS.map(b=>[b,full[b][season].total]))};
  },[marketPrices,coinRate,fishing,compost,season]);
  const oilPrice=optimizerOilCost(econ.snapshot?setupFromFarm(econ.snapshot):EMPTY_SETUP,econ.market,econ.options);
  const [activeTab, setActiveTab] = useState<Building | 'Fish'>('Fire Pit');

  const [timeBoosts, setTimeBoosts] = useFarmSetting('cooking',NO_TIME_BOOSTS,cookingFromFarm);

  const [xpBoosts, setXpBoosts] = useFarmSetting('food-xp',NO_XP_BOOSTS,xpBoostsFromFarm);

  const activeGroup = activeTab === 'Fish' ? null : BUILDINGS.find((b) => b.key === activeTab)!;

  return (
    <div>
      <div className="ref-food-tabs gc-cuisine-switch" data-sfl-glide="" role="group" aria-label="Кухня">
        {BUILDINGS.map((b) => (
          <button
            key={b.key}
            type="button"
            className={`ref-food-tab${b.key === activeTab ? ' ref-food-tab--active' : ''}`}
            aria-pressed={b.key === activeTab}
            onClick={() => setActiveTab(b.key)}
          >
            <img src={CUISINE_ICONS[b.key]} alt="" className="gc-cuisine-icon" /> <span className="gc-cuisine-name">{b.label}</span>
            <span className="ref-accordion-count">{b.recipes.length}</span>
          </button>
        ))}
        <button
          type="button"
          className={`ref-food-tab${activeTab === 'Fish' ? ' ref-food-tab--active' : ''}`}
          aria-pressed={activeTab === 'Fish'}
          onClick={() => setActiveTab('Fish')}
        >
          <img src="/sprites/fish/anchovy.png" alt="" className="gc-cuisine-icon" /> <span className="gc-cuisine-name">Рыба</span>
          <span className="ref-accordion-count">{FISH_ROWS.length}</span>
        </button>
      </div>

      <FoodSettings mode={activeTab} time={timeBoosts} xp={xpBoosts} onTimeChange={setTimeBoosts} onXpChange={setXpBoosts} />

      {activeGroup ? (
        <>
          <BuildingTable key={activeGroup.key} recipes={activeGroup.recipes} timeBoosts={timeBoosts} xpBoosts={xpBoosts} prices={prices} oilPrice={oilPrice} />
          <p className="ref-section-desc ref-section-desc--spaced">
            Цена — себестоимость ингредиентов по {econ.options.saleMode==='average'?'7-дневной медиане минимальной цены предложения':'текущему минимальному предложению'}. Промежуточные блюда раскрыты до сырья.
            Наживки считаются по рецептам текущего сезона с учётом удочки и червей; стоимость червей консервативна, компост дополнительно не вычитается.
            При включённом масле учитывается его расход на выбранное блюдо по базовому времени готовки, при полном обеспечении маслом; масло промежуточных блюд отдельно не рассчитано.
            «≥» — только известная часть расходов. XP/Flower показывается только при полной оценке, чтобы неизвестные ингредиенты не завышали выгодность.
          </p>
        </>
      ) : (
        <FishTable xpBoosts={xpBoosts} prices={prices} fishPrices={fishPrices} />
      )}
    </div>
  );
}
