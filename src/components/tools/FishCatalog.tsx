import {optimizerBuyPrice} from '../../lib/farm-optimizer';
import ProductionPeriodSummary from './ProductionPeriodSummary';
import FishingBoostsWidget from './FishingBoostsWidget';
import {useResourceEconomics} from './ResourceEconomics';
import {castCost,expectedFishPerCast,type FishTier} from '../../lib/fishYield';
import {COMPOSTER_NAMES,NO_COMPOSTER_BOOSTS,runCost} from '../../lib/composter';
import {compostFromFarm} from '../../lib/farm-presets';
import type {SeasonName} from '../../lib/baitCosts';
import { useFarmSetting } from '../FarmCalculatorContext';
import { fishingFromFarm } from '../../lib/farm-presets';
import { useMemo, useState } from 'react';
import { NO_FISHING_BOOSTS, type FishingBoosts } from '../../lib/fishYield';
import './FishCatalog.css';
import BaitRecipes from './BaitRecipes';
import { BAITS, type BaitName } from '../../lib/baitCosts';
import { CHUM_AMOUNTS } from '../../lib/fishData.generated';
import {
  BAIT_INFO,
  BAIT_ORDER,
  GUARANTEED_CATCH,
  GUARANTEED_INFO,
  SEASONS,
  SEASON_INFO,
  TIER_LABELS,
  TIER_ORDER,
  fishIcon,
  guaranteedBaitsFor,
  regularFish,
  type Tier,
} from '../../lib/fishCatalog';

function FishIcon({ name, size = 28 }: { name: string; size?: number }) {
  const src = fishIcon(name);
  if (!src) {
    return (
      <span className="ref-fish-icon ref-fish-icon--none" style={{ width: size, height: size }} aria-hidden="true">
        🐟
      </span>
    );
  }
  return <img src={src} alt="" className="ref-fish-icon" style={{ width: size, height: size }} />;
}

function BaitChips({ baits }: { baits: string[] }) {
  if (baits.length === 0) return <span className="ref-price-hint">—</span>;
  const sorted = [...baits].sort((a, b) => BAIT_ORDER.indexOf(a) - BAIT_ORDER.indexOf(b));
  return (
    <span className="ref-resource-chips">
      {sorted.map((b) => (
        <span className="ref-resource-chip" key={b} title={BAIT_INFO[b]?.label ?? b}>
          {BAIT_INFO[b] && <img src={BAIT_INFO[b].icon} alt="" className="gc-res-icon" />}
          {b}
        </span>
      ))}
    </span>
  );
}

function GuaranteedCatch({ bait }: { bait: BaitName }) {
  const fish = GUARANTEED_CATCH[bait];
  return (
    <div className="ref-bait-card ref-fish-guaranteed-catch">
      <div className="ref-bait-header">
        <h3 className="ref-bait-name">Что можно поймать</h3>
        <span className="ref-bait-tier">{GUARANTEED_INFO[bait].tier}</span>
      </div>
      <div className="ref-bait-fish">
        {fish.map((name) => (
          <span className="ref-fish-chip ref-fish-chip--icon" key={name}>
            <FishIcon name={name} size={20} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}

const ALL = 'all';

function FishTable() {
  const all = useMemo(() => regularFish(), []);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState<string>(ALL);
  const [season, setSeason] = useState<string>(ALL);
  const [bait, setBait] = useState<string>(ALL);

  const rows = all.filter(
    (f) =>
      (tier === ALL || f.type === tier) &&
      (season === ALL || f.seasons.includes(season)) &&
      (bait === ALL || f.baits.includes(bait)) &&
      (!query.trim() || f.name.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const filtered = tier !== ALL || season !== ALL || bait !== ALL || query.trim() !== '';

  return (
    <div className="ref-fish-wrap">
      <div className="ref-marvel-boost-widget ref-fish-filters">
        <input
          type="search"
          className="ref-fish-search"
          placeholder="Найти рыбу…"
          value={query}
          maxLength={40}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Поиск рыбы"
        />
        <label className="ref-fish-filter">
          <span>Ранг</span>
          <select aria-label="Ранг" value={tier} onChange={(e) => setTier(e.target.value)} className="ref-food-rank-select">
            <option value={ALL}>все</option>
            {TIER_ORDER.map((t) => (
              <option key={t} value={t}>{TIER_LABELS[t]}</option>
            ))}
          </select>
        </label>
        <label className="ref-fish-filter">
          <span>Сезон</span>
          <select aria-label="Сезон" value={season} onChange={(e) => setSeason(e.target.value)} className="ref-food-rank-select">
            <option value={ALL}>все</option>
            {SEASONS.map((s) => (
              <option key={s} value={s}>{SEASON_INFO[s].emoji} {SEASON_INFO[s].label}</option>
            ))}
          </select>
        </label>
        <label className="ref-fish-filter">
          <span>Наживка</span>
          <select aria-label="Наживка" value={bait} onChange={(e) => setBait(e.target.value)} className="ref-food-rank-select">
            <option value={ALL}>любая</option>
            {BAIT_ORDER.map((b) => (
              <option key={b} value={b}>{b} · {BAIT_INFO[b].label}</option>
            ))}
          </select>
        </label>
        {filtered && (
          <button
            type="button"
            className="gc-btn-secondary ref-fish-reset"
            onClick={() => { setQuery(''); setTier(ALL); setSeason(ALL); setBait(ALL); }}
          >
            Сбросить
          </button>
        )}
        <span role="status" className="ref-price-hint ref-fish-count">Найдено: {rows.length} из {all.length}</span>
      </div>

      <div className="ref-table-wrap">
        <table className="ref-table ref-fish-table gc-ref-compact-table">
          <thead>
            <tr>
              <th>Рыба</th>
              <th>Наживка</th>
              <th>Сезоны</th>
              <th>Гарантия</th>
              <th>Приманка (повышает шанс)</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr className="ref-fish-empty">
                <td colSpan={5}>Ничего не найдено — попробуйте сбросить фильтры.</td>
              </tr>
            )}
            {rows.map((f) => {
              const guaranteed = guaranteedBaitsFor(f.name);
              return (
                <tr key={f.name} data-expanded={expanded === f.name}>
                  <td className="ref-table-name ref-fish-cell--name">
                    <span className="ref-tool-name">
                      <FishIcon name={f.name} />
                      <span>
                        {f.name}
                        <span className="ref-tool-sub">{TIER_LABELS[f.type as Tier] ?? f.type}</span>
                      </span>
                    </span>
                    <button type="button" className="gc-ref-row-toggle" aria-label={`Подробности: ${f.name}`} aria-expanded={expanded === f.name}
                      onClick={() => setExpanded(expanded === f.name ? null : f.name)}>{expanded === f.name ? 'Свернуть' : 'Детали'}</button>
                  </td>
                  <td data-label="Наживка" data-mobile-primary="true"><BaitChips baits={f.baits} /></td>
                  <td data-label="Сезоны">
                    {f.seasons.length === SEASONS.length ? (
                      <span className="ref-price-hint">круглый год</span>
                    ) : (
                      <span className="ref-fish-seasons">
                        {f.seasons.map((s) => (
                          <span key={s} title={SEASON_INFO[s]?.label}>{SEASON_INFO[s]?.emoji ?? s}</span>
                        ))}
                      </span>
                    )}
                  </td>
                  <td data-label="Гарантия">
                    {guaranteed.length === 0 ? (
                      <span className="ref-price-hint">—</span>
                    ) : (
                      <span className="ref-resource-chips">
                        {guaranteed.map((g) => (
                          <span className="ref-resource-chip" key={g}>
                            <img src={GUARANTEED_INFO[g].icon} alt="" className="gc-res-icon" />
                            {g}
                          </span>
                        ))}
                      </span>
                    )}
                  </td>
                  <td data-label="Приманка">
                    {f.likes.length === 0 ? (
                      <span className="ref-price-hint">—</span>
                    ) : (
                      <span className="ref-fish-likes">
                        {f.likes.map((l) => (
                          <span className="ref-fish-like" key={l}>
                            {l}{CHUM_AMOUNTS[l] ? <span className="ref-price-hint"> ×{CHUM_AMOUNTS[l]}</span> : null}
                          </span>
                        ))}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function FishCatalog() {
  // Бусты рыбалки: от них зависит цена рыбы, а через неё — наживок.
  const [fishing, setFishing] = useFarmSetting('fishing',NO_FISHING_BOOSTS,fishingFromFarm);
  const econ=useResourceEconomics();
  const [compost]=useFarmSetting('compost',NO_COMPOSTER_BOOSTS,compostFromFarm);
  const [casts,setCasts]=useState(10),[castTier,setCastTier]=useState<FishTier>('basic');
  const prices=useMemo(()=>Object.keys(econ.market).length?Object.fromEntries(Object.entries(econ.market).map(([n])=>[n,optimizerBuyPrice(econ.market,n,econ.options.saleMode)])):null,[econ.market,econ.options.saleMode]);
  const season=econ.options.season as SeasonName,rod=castCost(prices??{},econ.options.coinRate,fishing),worm=runCost(COMPOSTER_NAMES[{basic:0,advanced:1,expert:2}[castTier]],season,prices??{},compost).perWorm;
  const [view, setView] = useState<'catalog' | 'guaranteed'>('catalog');
  const [guaranteedBait, setGuaranteedBait] = useState<BaitName>(BAITS[0]);
  return (
    <div className="ref-fish-catalog">
      <div className="ref-fish-views" role="group" aria-label="Режим справочника">
        <button type="button" aria-pressed={view === 'catalog'} onClick={() => setView('catalog')}>Каталог рыбы</button>
        <button type="button" aria-pressed={view === 'guaranteed'} onClick={() => setView('guaranteed')}>Гарантированный улов</button>
      </div>
      <div hidden={view !== 'catalog'}>{view==='catalog'&&<>
      <ProductionPeriodSummary state={econ} runs={[{name:'Обычные забросы',hours:0,manualCycles:casts,outputs:{['Рыба: '+TIER_LABELS[castTier]]:expectedFishPerCast(castTier,season,fishing)},cost:rod===null||worm===null?null:rod+worm}]} note="Число забросов за сутки задаётся вручную; возможные игровые лимиты проверяй в игре. Наживка — полная себестоимость запуска компостера на среднее число червей (консервативная оценка); дополнительная прикормка не включена. Рыба не торгуется на рынке.">
      <div className="gcm-controls"><label className="gcm-field"><span>Забросов за сутки</span><input type="number" min={0} max={1000} value={casts} onChange={e=>setCasts(Math.max(0,Math.min(1000,Math.floor(Number(e.target.value)))))}/></label><label className="gcm-field"><span>Ранг рыбы</span><select value={castTier} onChange={e=>setCastTier(e.target.value as FishTier)}>{(['basic','advanced','expert'] as const).map(t=><option key={t} value={t}>{TIER_LABELS[t]}</option>)}</select></label></div></ProductionPeriodSummary>
      <FishingBoostsWidget boosts={fishing} onChange={setFishing} prices={prices} coinRate={econ.options.coinRate}/><FishTable/></>}</div>
      <div hidden={view !== 'guaranteed'}>
        {view === 'guaranteed' && <>
          <p className="ref-section-desc ref-fish-guaranteed-intro">
            Выберите наживку, чтобы увидеть улов и рецепт. Рыба из списка клюнет наверняка; дополнительную приманку (chum) использовать нельзя.
          </p>
          <div className="ref-fish-bait-picks" role="group" aria-label="Гарантирующие наживки">
            {BAITS.map((bait) => (
              <button key={bait} type="button" aria-pressed={guaranteedBait === bait} onClick={() => setGuaranteedBait(bait)}>
                <img src={GUARANTEED_INFO[bait].icon} alt="" />
                <span>{bait}</span>
              </button>
            ))}
          </div>
          <div className="ref-fish-guaranteed-layout">
            <GuaranteedCatch bait={guaranteedBait} />
            <BaitRecipes bait={guaranteedBait} fishing={fishing} onFishingChange={setFishing} />
          </div>
        </>}
      </div>
      <details className="gc-ref-explainer"><summary>Как читать таблицу улова</summary>
      <h3 className="ref-fish-h">Что и на что ловить</h3>
      <p className="ref-section-desc">
        Улов можно подстроить двумя способами. <strong>Гарантия</strong> — особая наживка (Fish Flake,
        Fish Stick, Fish Oil, Crab Stick): с ней выбранная рыба клюёт наверняка. <strong>Приманка
        (chum)</strong> — предмет, который лишь повышает шанс поймать именно эту рыбу, гарантии не
        даёт; в таблице — сколько его уходит за один заброс. «Наживка» — какой червь (или блесна)
        подходит рыбе, «Сезоны» — когда она может клюнуть. Точные шансы улова знает только сервер
        игры, поэтому в таблице их нет.
      </p>
      <p className="ref-section-desc">
        Данные об улове взяты из исходников игры. Как получить марвелов через куски карты — в разделе{' '}
        <a href="/codex?tab=mechanics&amp;ref=marvels">Морские марвелы</a>.
      </p>
      </details>
    </div>
  );
}
