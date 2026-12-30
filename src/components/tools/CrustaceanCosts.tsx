import {optimizerBuyPrice} from '../../lib/farm-optimizer';
import ProductionPeriodSummary from './ProductionPeriodSummary';
import {useResourceEconomics} from './ResourceEconomics';
import BoostScopePicker from './BoostScopePicker';
import {booleanOrRankChanges,isInBoostScope,type BoostScope} from '../../lib/mechanic-relevance';
import { useFarmSetting } from '../FarmCalculatorContext';
import {fishingEconomics} from '../../lib/fishing-economics';
import {NO_COMPOSTER_BOOSTS} from '../../lib/composter';
import {compostFromFarm,fishingFromFarm} from '../../lib/farm-presets';
import { crustaceansFromFarm } from '../../lib/farm-presets';
import { useMemo,useState } from 'react';
import { CoinsIcon, FlowerAmount } from '../ResourceIcon';
import CoinRateNote from '../CoinRateNote';
import { TOOLS } from '../../lib/toolCosts';
import { BAITS, baitCosts, baitUnitPrice, type SeasonName } from '../../lib/baitCosts';
import { SEASON_INFO } from '../../lib/fishCatalog';
import { NO_FISHING_BOOSTS } from '../../lib/fishYield';
import { WATER_TRAPS } from '../../lib/fishData.generated';
import BoostPanel, { countSelectedBoosts } from '../BoostPanel';
import {
  CHUM_ICONS,
  NO_CRUSTACEAN_BOOSTS,
  POTS,
  POT_ICONS,
  TRAP_SPOTS_BY_ISLAND,
  crustaceanIcon,
  crustaceanRows,
  expectedYield,
  potCost,
  readyHours,
  type CrustaceanBoosts,
  type PotName,
} from '../../lib/crustaceans';



const BOOST_OPTIONS: { key: keyof CrustaceanBoosts; label: string; icon: string }[] = [
  { key: 'royalCrabPot', label: 'Royal Crab Pot — ловушка не тратится', icon: '/sprites/sfts/royal_crab_pot.webp' },
  { key: 'artist', label: 'Artist — ловушка −10%', icon: '/sprites/icons/artist.png' },
  { key: 'crabHouse', label: 'Crab House — +2 за сбор', icon: '/sprites/sfts/crab_house.webp' },
  { key: 'pistolShrimp', label: 'Pistol Shrimp — 20% шанс +1', icon: '/sprites/wearables/555.webp' },
  { key: 'speedTrap', label: 'Speed Trap — время ×0.8', icon: '/sprites/sfts/speed_trap.webp' },
  { key: 'crystalAltar', label: 'Crystal Altar (активный монумент) — время ×0.95', icon: '/sprites/monuments/crystal_altar_3.webp' },
];

function formatHours(h: number): string {
  const hours = Math.floor(h);
  const minutes = Math.round((h - hours) * 60);
  return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`;
}

function PotCard({
  pot,
  prices,
  coinRate,
  boosts,
  baitPriced,
}: {
  pot: PotName;
  prices: Record<string, number | null> | null;
  coinRate: number | null | undefined;
  boosts: CrustaceanBoosts;
  /** Приманки, чья цена посчитана по рецепту (а не взята с рынка). */
  baitPriced: Set<string>;
}) {
  const rows = crustaceanRows(pot, prices ?? {}, coinRate, boosts);
  const cost = potCost(pot, prices ?? {}, coinRate, boosts);
  const tool = TOOLS.find((t) => t.name === pot);
  const perCollect = expectedYield(boosts);
  const partialPot = cost.coinsFlower == null || cost.resourcesFlower == null;
  return (
    <div className="ref-crust-card">
      <div className="ref-crust-head">
        <img src={POT_ICONS[pot]} alt="" className="ref-tool-icon" />
        <div>
          <strong>{pot}</strong>
          <span className="ref-tool-sub">{tool?.labelRu} · уровень {WATER_TRAPS[pot].level}</span>
        </div>
      </div>
      <dl className="ref-crust-stats" aria-live="polite">
        <div><dt>До сбора</dt><dd>{formatHours(readyHours(pot, boosts))}</dd></div>
        <div><dt>В среднем за сбор</dt><dd>{perCollect.toLocaleString('ru-RU')}</dd></div>
      </dl>
      <p className="ref-crust-install">
        <strong>На установку:</strong>{' '}
        {boosts.royalCrabPot ? 'ловушка не тратится' : <>
          <CoinsIcon /> {cost.coins.toLocaleString('ru-RU')}
          {Object.entries(tool?.ingredients ?? {}).map(([name, count]) => (
            <span className="ref-crust-material" key={name}>{count}× {name}</span>
          ))}
        </>}
      </p>
      <div className="ref-crust-legend" aria-hidden="true">
        <span>Улов</span><span>Приманка</span><span>За 1 шт.</span>
      </div>
      <ul className="ref-crust-list" aria-label="Улов, приманка и себестоимость за штуку">
        {rows.map((r) => {
          const missingChum = r.chum != null && r.chumFlower == null;
          const partial = partialPot || missingChum;
          const estimated = r.chum != null && baitPriced.has(r.chum.name);
          const missing = [partialPot && 'ловушки', missingChum && 'приманки'].filter(Boolean).join(' и ');
          return (
            <li className="ref-crust-row" key={`${r.crustacean}${r.chum?.name ?? ''}`}>
              <span className="ref-tool-name">
                <img src={crustaceanIcon(r.crustacean)} alt="" className="ref-crust-icon" />
                <span>{r.crustacean}</span>
              </span>
              <span className="ref-crust-chum">
                {r.chum ? <>{r.chum.amount}× <img src={CHUM_ICONS[r.chum.name]} alt="" className="gc-res-icon" /> {r.chum.name}</>
                  : <span className="ref-price-hint">без приманки</span>}
              </span>
              <span className="ref-crust-cost" title={partial ? `Нет полной стоимости ${missing}` : undefined}>
                {!partial || r.perUnit > 0
                  ? <span>{partial ? 'от ' : estimated ? '≈ ' : ''}<FlowerAmount compact value={r.perUnit} /></span>
                  : <span className="ref-price-hint">Нет цены</span>}
                {partial && r.perUnit > 0 && <small className="ref-crust-missing">неполная цена</small>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function CrustaceanCosts() {
  const econ=useResourceEconomics();
  const prices=useMemo(()=>Object.keys(econ.market).length?Object.fromEntries(Object.entries(econ.market).map(([n])=>[n,optimizerBuyPrice(econ.market,n,econ.options.saleMode)])):null,[econ.market,econ.options.saleMode]);
  const coinRate=econ.options.coinRate;
  const [scenarioChum,setScenarioChum]=useFarmSetting<Record<string,string>>('crustacean-chum',{},()=>({}));
  const [scope,setScope]=useState<BoostScope>('relevant');
  const [selectedPot,setSelectedPot]=useState<PotName|'all'>('all');
  const [boosts, setBoosts] = useFarmSetting('crustaceans',NO_CRUSTACEAN_BOOSTS,crustaceansFromFarm);
  const season=econ.options.season as SeasonName;

  // Fish Stick, Fish Oil и Crab Stick на маркетплейсе не торгуются — цена по рецепту (baitCosts).
  const [fishing]=useFarmSetting('fishing',NO_FISHING_BOOSTS,fishingFromFarm),[compost]=useFarmSetting('compost',NO_COMPOSTER_BOOSTS,compostFromFarm);
  const costs=prices?baitCosts(prices,coinRate,fishing,(t,s)=>fishingEconomics(t,s,prices,coinRate,fishing,compost).unit):null;
  const baitPrices: Record<string, number> = {};
  if (costs) {
    for (const b of BAITS) {
      const p = baitUnitPrice(costs, b, season);
      if (p != null) baitPrices[b] = p;
    }
  }
  const chumPrices = prices ? { ...prices, ...Object.fromEntries(BAITS.map((b) => [b, baitPrices[b] ?? null])) } : null;
  const baitPriced = new Set(Object.keys(baitPrices));
  const visiblePots=POTS.filter(p=>selectedPot==='all'||p===selectedPot);
  const measure=(b:CrustaceanBoosts)=>visiblePots.map(p=>[expectedYield(b),readyHours(p,b),potCost(p,prices??{},coinRate,b)]);
  const visible=(key:keyof CrustaceanBoosts)=>isInBoostScope(scope,booleanOrRankChanges(boosts,key,measure),boosts[key]);

  return (
    <div className="ref-crust-calc">
      <div className="ref-crust-toolbar">
        <div className="ref-crust-season"><span>Сезон для цены приманок</span><strong>{SEASON_INFO[season]?.label??season}</strong></div>
        <label className="ref-crust-season"><span>Ловушка</span><select value={selectedPot} onChange={e=>setSelectedPot(e.target.value as PotName|'all')}><option value="all">Все ловушки</option>{POTS.map(p=><option key={p}>{p}</option>)}</select></label><BoostPanel title="Бусты ловушек" count={BOOST_OPTIONS.filter(o=>visible(o.key)&&boosts[o.key]).length} controls={<BoostScopePicker scope={scope} setScope={setScope} label="Для выбранных ловушек"/>}>
          <div className="ref-marvel-boost-widget">
            <div className="ref-food-boost-checks">
              {BOOST_OPTIONS.filter(o=>visible(o.key)).map((o) => (
                <label className="ref-marvel-boost-check" key={o.key}>
                  <input
                    type="checkbox"
                    checked={boosts[o.key]}
                    onChange={(e) => setBoosts((prev) => ({ ...prev, [o.key]: e.target.checked }))}
                  />
                  <img src={o.icon} alt="" className="ref-marvel-icon ref-food-icon--sm" />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </div>
        </BoostPanel>
      </div>

      {econ.snapshot?.mechanics.traps&&<p className="gcm-muted">На ферме {econ.snapshot.mechanics.traps.slots} мест, установлено {econ.snapshot.mechanics.traps.active.reduce((n,r)=>n+r.count,0)} ловушек. {econ.snapshot.mechanics.traps.active.map(r=>r.pot+' ×'+r.count+' · '+(r.chum??'без приманки')).join('; ')}</p>}
      <ProductionPeriodSummary state={econ} runs={visiblePots.flatMap(pot=>{
       const active=econ.snapshot?.mechanics.traps?.active.filter(r=>r.pot===pot),count=active?.reduce((n,r)=>n+r.count,0);
       const scenarios=active&&active.length&&!Object.hasOwn(scenarioChum,pot)?active.map(r=>({chum:r.chum??'none',count:r.count})):[{chum:scenarioChum[pot]??'none',count:count??1}];
       const rows=crustaceanRows(pot,chumPrices??{},coinRate,boosts),pc=potCost(pot,prices??{},coinRate,boosts);
       return scenarios.flatMap(g=>{const r=rows.find(x=>(x.chum?.name??'none')===g.chum);if(!r)return [];const cost=pc.resourcesFlower===null||(pc.coins>0&&pc.coinsFlower===null)||r.chumFlower===null?null:pc.total+r.chumFlower;return [{name:pot+(g.chum==='none'?'':' · '+g.chum),count:g.count,hours:readyHours(pot,boosts),outputs:{[r.crustacean]:expectedYield(boosts)},cost}];});
      })} note="По установленным ловушкам и их приманкам; вручную — по одной ловушке выбранного типа. Изменение приманки проверяет другой сценарий для всех ловушек этого типа. Непродаваемый улов не считается выручкой.">{visiblePots.map(pot=><label key={pot} className="gcm-field"><span>Приманка: {pot}</span><select value={scenarioChum[pot]??(econ.snapshot?.mechanics.traps?'farm':'none')} onChange={e=>{const value=e.target.value;setScenarioChum(v=>{const next={...v};if(value==='farm')delete next[pot];else next[pot]=value;return next;});}}>{econ.snapshot?.mechanics.traps&&<option value="farm">Как на ферме</option>}<option value="none">Без приманки</option>{Object.keys(WATER_TRAPS[pot].chums).map(c=><option key={c}>{c}</option>)}</select></label>)}</ProductionPeriodSummary>
      <div className="ref-crust-grid">
        {visiblePots.map((pot) => (
          <PotCard key={pot} pot={pot} prices={chumPrices} coinRate={coinRate} boosts={boosts} baitPriced={baitPriced} />
        ))}
      </div>

      <p className="ref-section-desc">
        Мест под ловушки:{' '}
        {TRAP_SPOTS_BY_ISLAND.map((s) => `${s.island} — ${s.spots}`).join(', ')}.
      </p>
      <CoinRateNote rate={coinRate} />
    </div>
  );
}
