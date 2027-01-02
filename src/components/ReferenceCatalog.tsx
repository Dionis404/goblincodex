import DeliveryAnalytics from './DeliveryAnalytics';
import FarmLayoutPlanner from './tools/FarmLayoutPlanner';
import PetCalculator from './tools/PetCalculator';
import ChapterRacePlanner from './ChapterRacePlanner';
import CalculationConditions from './tools/CalculationConditions';
import {DailyEconomics,ResourceMoney,useResourceEconomics} from './tools/ResourceEconomics';
import {LAVA_PIT_RECIPES,LAVA_PIT_BOOSTS,obsidianOwnUse,type LavaPitRecipe} from '../lib/sfl-lava-pit';
import {evaluatePortfolio,optimizerBuyPrice,optimizerOilCost} from '../lib/farm-optimizer';
import {EMPTY_SETUP,setupFromFarm} from '../lib/sfl-growing';
import FarmOptimizer from './tools/FarmOptimizer';
import { expansionFromFarm,skillsFromFarm,marvelsFromFarm } from '../lib/farm-presets';
import { Fragment, useState, useEffect, useRef, useId, type JSX } from 'react';
import {FarmCalculatorProvider,FarmSettingsBar,useFarmSetting,useFarmCalculator} from './FarmCalculatorContext';
import { CropsReference,FruitsReference,GreenhouseReference,MiningReference,SaltReference,HoneyReference,MachineReference,OperationsReference } from './tools/FarmMechanicSections';
import './ReferenceCatalog.css';
import ChestRewards from './tools/ChestRewards';
import { CompactReference } from '../lib/sfl-reference-context';
import FoodCatalogTable from './tools/FoodCatalogTable';
import ExpansionCalculator from './tools/ExpansionCalculator';
import ToolCostCalculator from './tools/ToolCostCalculator';
import CaveReference from './tools/CaveReference';
import DiggingReference from './tools/DiggingReference';
import FishCatalog from './tools/FishCatalog';
import ComposterCosts from './tools/ComposterCosts';
import FermentationRecipes from './tools/FermentationRecipes';
import WorkshopReference from './tools/WorkshopReference';
import PotionReference from './tools/PotionReference';
import AnimalsCalculator from './tools/AnimalsCalculator';
import FlowerRecipes from './tools/FlowerRecipes';
import NpcGifts from './tools/NpcGifts';
import CrustaceanCosts from './tools/CrustaceanCosts';
import CoinRateTable from './tools/CoinRateTable';
import RefPriceHistory from './RefPriceHistory';
import CoinRateNote from './CoinRateNote';
import { useCoinRate } from '../lib/useCoinRate';
import { GUARANTEED_INFO, guaranteedBaitsFor } from '../lib/fishCatalog';
import { useOilPrice } from '../lib/useOilPrice';
import { coinsToFlower } from '../lib/coinRate';
import NumberStepper from './NumberStepper';
import ResourceIcon, { CoinsIcon, NodeIcon, FlowerAmount } from './ResourceIcon';
import { useItemPrices } from '../lib/useItemPrices';
import BoostPanel from './BoostPanel';
import {
  stagesForIsland,
  stagesForAscensionLevel,
  sumStages,
  formatDuration,
  ISLAND_GROUP_LABELS,
  RESOURCE_ORDER,
  EXPANSION_PRICE_NAMES,
  resourcesPrice,
  applyExpansionBoosts,
  NO_EXPANSION_BOOSTS,
  type ExpansionBoosts,
  nodeGainsForStage,
  landImageCountForStage,
  landLevelImageIslandName,
  landLevelImageUrl,
  ascensionIslandName,
  NODE_ORDER,
  NODE_LABELS,
  NODE_ICONS,
  type NodeGain,
  type IslandGroup,
  type Stage,
} from '../lib/expansions';
import {
  LEVEL_XP_ROWS,
  PRE_ASCENSION_MAX_LEVEL,
  LEVELS_PER_ASCENSION,
  ASCENSION_LEVEL_UPS,
  ascensionBandXp,
  ascensionLevelXp,
  ascensionBaseline,
} from '../lib/bumpkinXp';
import {
  SKILLS,
  SKILL_TREE_ORDER,
  SKILL_TREE_LABELS,
  skillsForTree,
  totalPointsForTree,
  pointsSpentByTree,
  totalPointsSpent,
  totalShardsSpent,
  pointsLabel,
  shardsLabel,
  getSkillRankTierRequirement,
  getUnlockedTierForTree,
  maxAchievableRank,
  normalizeRanks,
  costForSkillRank,
  describeSkillRank,
  liveSkillDescription,
  SKILL_TREE_EMOJI,
  type SkillTree,
  type Skill,
} from '../lib/skills';

/**
 * Static game-constant reference tables (bait guarantees, resource upgrade
 * costs, etc.) — unlike the NFT/Bud/Pet catalogs these never change at
 * runtime, so they're hardcoded here rather than synced from the DB.
 * Source: sunflower-land repo (see scripts/README.md for the clone step),
 * src/features/game/types/fishing.ts (GUARANTEED_CATCH_BY_BAIT) and
 * src/features/game/types/resources.ts (ADVANCED_RESOURCES).
 *
 * Sections live in a sidebar + content layout (same pattern as the Механики
 * tab). To add a new reference table: add a data array + a small render
 * section below, then register it in REF_SECTIONS at the bottom.
 */

interface ResourceUpgradeRow {
  resource: string;
  node: NodeKeyForIcon;
  tier: 2 | 3;
  requiresName: string;
  requiresAmount: number;
  obsidian: number;
  price: number;
}

// Только 4 из 12 NodeKey участвуют в апгрейде через Forge — сузили тип
// локально, чтобы не путать с полным списком нод в expansions.ts.
type NodeKeyForIcon = 'Tree' | 'Stone' | 'Iron' | 'Gold';

const RESOURCE_UPGRADES: ResourceUpgradeRow[] = [
  { resource: 'Ancient Tree',        node: 'Tree',  tier: 2, requiresName: 'Tree',                requiresAmount: 4, obsidian: 3,  price: 25_000 },
  { resource: 'Sacred Tree',         node: 'Tree',  tier: 3, requiresName: 'Ancient Tree',        requiresAmount: 4, obsidian: 5,  price: 50_000 },
  { resource: 'Fused Stone Rock',    node: 'Stone', tier: 2, requiresName: 'Stone Rock',          requiresAmount: 4, obsidian: 5,  price: 50_000 },
  { resource: 'Reinforced Stone Rock', node: 'Stone', tier: 3, requiresName: 'Fused Stone Rock',  requiresAmount: 4, obsidian: 10, price: 100_000 },
  { resource: 'Refined Iron Rock',   node: 'Iron',  tier: 2, requiresName: 'Iron Rock',           requiresAmount: 4, obsidian: 10, price: 100_000 },
  { resource: 'Tempered Iron Rock',  node: 'Iron',  tier: 3, requiresName: 'Refined Iron Rock',   requiresAmount: 4, obsidian: 15, price: 200_000 },
  { resource: 'Pure Gold Rock',      node: 'Gold',  tier: 2, requiresName: 'Gold Rock',           requiresAmount: 4, obsidian: 15, price: 200_000 },
  { resource: 'Prime Gold Rock',     node: 'Gold',  tier: 3, requiresName: 'Pure Gold Rock',      requiresAmount: 4, obsidian: 20, price: 350_000 },
];

interface UpgradeExample {
  label: string;
  formula: string;
  total: string;
}

const TREE_TIER2_EXAMPLES: UpgradeExample[] = [
  { label: 'Базовая добыча',                   formula: '1 × 4 + 0.5',         total: '4.5' },
  { label: '+ Woody Beaver (×1.2)',            formula: '1.2 × 4 + 0.5',       total: '5.3' },
  { label: '+ Native (+1, 20% шанс)',          formula: '(1 + 1) × 4 + 0.5',   total: '8.5' },
  { label: '+ Tough Tree (×3, 10% шанс)',      formula: '3 × 4 + 0.5',         total: '12.5' },
];

const TREE_TIER3_EXAMPLES: UpgradeExample[] = [
  { label: 'Базовая добыча',                   formula: '1 × 16 + 2.5',        total: '18.5' },
  { label: '+ Woody Beaver (×1.2)',            formula: '1.2 × 16 + 2.5',      total: '21.7' },
  { label: '+ Native (+1, 20% шанс)',          formula: '(1 + 1) × 16 + 2.5',  total: '34.5' },
  { label: '+ Tough Tree (×3, 10% шанс)',      formula: '3 × 16 + 2.5',        total: '50.5' },
  { label: '+ Tough Tree + Native',            formula: '(3 + 1) × 16 + 2.5',  total: '66.5' },
];

const XP_LEVELS_PER_PAGE = 10;
const XP_LEVEL_PAGES = Math.ceil(LEVEL_XP_ROWS.length / XP_LEVELS_PER_PAGE);

function LevelXpTable() {
  const ctx=useFarmCalculator(),farm=ctx?.selection.mode==='farm'?ctx.snapshot:null;
  const [page, setPage] = useFarmSetting('xp-guide-page',0,s=>Math.floor((Math.min(PRE_ASCENSION_MAX_LEVEL,Math.max(1,s.level??1))-1)/XP_LEVELS_PER_PAGE));
  const [query, setQuery] = useFarmSetting('xp-guide-query','',s=>s.level!=null?String(Math.min(PRE_ASCENSION_MAX_LEVEL,s.level)):'');
  const [selected, setSelected] = useFarmSetting<number | null>('xp-guide-selected',null,s=>s.level==null?null:Math.min(PRE_ASCENSION_MAX_LEVEL,Math.max(1,s.level)));
  const first = page * XP_LEVELS_PER_PAGE;
  const rows = LEVEL_XP_ROWS.slice(first, first + XP_LEVELS_PER_PAGE);
  const active = selected == null ? null : LEVEL_XP_ROWS[selected - 1];

  function jumpTo(level: number) {
    if (!Number.isInteger(level) || level < 1 || level > PRE_ASCENSION_MAX_LEVEL) return;
    setSelected(level);
    setPage(Math.floor((level - 1) / XP_LEVELS_PER_PAGE));
  }

  return (
    <section className="ref-level-guide" aria-label="Опыт по обычным уровням">
      <div className="ref-level-guide-head">
        <h3>Опыт по уровням</h3>
        <span>1–{PRE_ASCENSION_MAX_LEVEL}</span>
      </div>
      <div className="ref-level-toolbar">
        <form className="ref-level-search" onSubmit={(event) => {
          event.preventDefault();
          jumpTo(Number(query));
        }}>
          <label>
            <span>Найти уровень</span>
            <input type="number" inputMode="numeric" min={1} max={PRE_ASCENSION_MAX_LEVEL} step={1}
              required placeholder="Например, 108" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <button type="submit">Найти</button>
        </form>
        <label className="ref-level-range">
          <span>Диапазон уровней</span>
          <select value={page} onChange={(event) => setPage(Number(event.target.value))}>
            {Array.from({ length: XP_LEVEL_PAGES }, (_, index) => {
              const start = index * XP_LEVELS_PER_PAGE;
              return <option key={index} value={index}>{start + 1}–{Math.min(start + XP_LEVELS_PER_PAGE, PRE_ASCENSION_MAX_LEVEL)}</option>;
            })}
          </select>
        </label>
      </div>
      <div className="ref-level-selection" aria-live="polite">
        {active && <><strong>Уровень {active.level}</strong><span>Всего <b>{active.total.toLocaleString('ru-RU')} XP</b></span></>}
      </div>
      <div className="ref-table-wrap ref-level-ledger">
        <table className="ref-table ref-xp-table ref-level-table" aria-label="Таблица опыта по обычным уровням">
          <thead>
            <tr>
              <th scope="col">Уровень</th>
              <th scope="col">За уровень</th>
              <th scope="col">Всего XP</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.level} data-highlight={row.level === selected}>
                <th scope="row">
                  <span className="ref-level-badge">{row.level}</span>
                  {row.level === selected && <span className="ref-level-found">{farm?.level===row.level?'Текущий':'Найден'}</span>}
                </th>
                <td>{row.level === 1 ? '—' : row.delta.toLocaleString('ru-RU')}</td>
                <td>{row.total.toLocaleString('ru-RU')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav className="ref-level-pager" aria-label="Страницы таблицы опыта">
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Назад</button>
        <span aria-live="polite">Уровни {rows[0].level}–{rows[rows.length - 1].level}</span>
        <button type="button" disabled={page === XP_LEVEL_PAGES - 1} onClick={() => setPage(page + 1)}>Дальше</button>
      </nav>
    </section>
  );
}

function AscensionXpAccordion() {
  const [ascension, setAscension] = useFarmSetting('xp-guide-ascension',1,s=>Math.max(1,s.ascension));
  const a = Math.max(1, ascension || 1);
  const bandTotal = ascensionBandXp(a);
  const baseline = ascensionBaseline(a);

  const rows: { level: number; delta: number; total: number; overall: number }[] = [
    { level: 1, delta: 0, total: 0, overall: baseline },
  ];
  let cumulative = 0;
  for (let n = 1; n <= ASCENSION_LEVEL_UPS; n++) {
    const delta = ascensionLevelXp(a, n);
    cumulative += delta;
    rows.push({ level: n + 1, delta, total: cumulative, overall: baseline + cumulative });
  }

  return (
    <details className="ref-accordion ref-xp-accordion" open>
      <summary className="ref-accordion-summary">
        <span className="ref-accordion-title--center">Возвышение</span>
        <span className="ref-accordion-count">{LEVELS_PER_ASCENSION} уровней на Возвышение</span>
      </summary>
      <div className="ref-accordion-body">
        <p className="ref-section-desc">
          После {PRE_ASCENSION_MAX_LEVEL}-го уровня каждое Возвышение открывает свою полосу из{' '}
          {LEVELS_PER_ASCENSION} уровней (1–50) с собственной шкалой опыта — она растёт ×1,45 c
          каждым следующим Возвышением.
        </p>
        <label className="ref-level-picker">
          <span>Уровень Возвышения</span>
          <NumberStepper value={ascension} onChange={setAscension} min={1} max={50} />
        </label>
        <div className="gc-ref-stat-grid ref-xp-summary" aria-live="polite">
          <div className="gc-ref-stat gc-ref-stat--primary">
            <strong>{bandTotal.toLocaleString('ru-RU')}</strong><span>XP за всё Возвышение</span>
          </div>
          <div className="gc-ref-stat">
            <strong>{baseline.toLocaleString('ru-RU')}</strong><span>Общий XP на старте</span>
          </div>
        </div>
        <div className="ref-table-wrap ref-table-wrap--scroll">
          <table className="ref-table ref-xp-table">
            <thead>
              <tr>
                <th>Уровень</th>
                <th>За уровень</th>
                <th>В Возвышении</th>
                <th>За всё время</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.level}>
                  <td className="ref-table-name">{row.level}</td>
                  <td>{row.level === 1 ? '—' : Math.round(row.delta).toLocaleString('ru-RU')}</td>
                  <td>{Math.round(row.total).toLocaleString('ru-RU')}</td>
                  <td>{Math.round(row.overall).toLocaleString('ru-RU')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

function LevelsAndAscensionSection() {
  const ctx=useFarmCalculator(),farm=ctx?.selection.mode==='farm'?ctx.snapshot:null;
  const [mode, setMode] = useFarmSetting<'levels' | 'ascension'>('xp-guide-mode','levels',s=>s.ascension>0?'ascension':'levels');
  return (
    <section className="ref-section">
      <div className="gc-ref-switch-row" data-sfl-glide="" role="group" aria-label="Таблица опыта">
        <button type="button" aria-pressed={mode === 'levels'} onClick={() => setMode('levels')}>Уровни</button>
        <button type="button" aria-pressed={mode === 'ascension'} onClick={() => setMode('ascension')}>Возвышение</button>
      </div>
      {farm&&<p className="ref-section-desc">Ферма #{farm.id}: ур. {farm.level??'—'} · возвышение {farm.ascension} · {farm.xp?.toLocaleString('ru-RU')??'—'} XP</p>}
      <a href={"/tools/xp-calculator"+(farm?"?farm="+encodeURIComponent(farm.id):"")} className="gc-btn-secondary ref-calc-link">Калькулятор опыта</a>
      <div className="ref-accordion-list">
        {mode === 'levels' ? <LevelXpTable /> : <AscensionXpAccordion />}
      </div>
    </section>
  );
}

function BaitFishSection() {
  return (
    <section className="ref-section">
      <FishCatalog />
    </section>
  );
}

function NpcGiftSection() {
  return (
    <section className="ref-section">
      <NpcGifts />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Цветы можно дарить NPC: каждый цветок прибавляет очки дружбы, а за набранные очки NPC дарит награды.
        Очки за цветок = базовые очки цветка + бонус, если цветок этот NPC любит особо, + бонус навыка
        Blossom Bonding. Редкие цветы (Prism Petal, Celestial Frostbloom, Primula Enigma) дают больше
        всего очков. Цветы на маркете не продаются, поэтому цена цветка — себестоимость его выращивания
        (см. раздел <a href="/codex?tab=mechanics&amp;ref=flowers">«Цветы»</a>, с бонусами выбранной фермы). «Выгоднее
        всего» — больше очков на 1 Flower себестоимости, «Быстрее всего» — цветок, который быстрее
        вырастить. Нажмите на NPC в таблице, чтобы увидеть все цветы и посчитать, сколько цветов нужно
        до награды.
      </p>
      </details>
    </section>
  );
}

function CrustaceanSection() {
  return (
    <section className="ref-section">
      <CrustaceanCosts />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Раков (ракообразных) ловят ловушками Crab Pot и Mariner Pot. В ловушку кладут приманку и ждут:
        что попадётся, зависит только от ловушки и приманки, случая здесь нет. Себестоимость за штуку — это стоимость установки, делённая на средний улов. Установка включает
        ловушку (монеты и ресурсы) и приманку. Ловушка
        тратится при каждой установке. Fish Stick, Fish Oil и Crab Stick не торгуются — их цена
        посчитана по рецепту (см. раздел <a href="/codex?tab=mechanics&amp;ref=bait">«Рыбалка»</a>)
        без бустов рыбалки и помечена «≈». «От» означает, что часть затрат не удалось посчитать.
      </p>
      </details>
    </section>
  );
}

const UPGRADED_NODE_ART: Record<NodeKeyForIcon, Record<2 | 3, string>> = {
  Tree: { 2: '/sprites/resources/tree/Basic/summer_basic_ancient_tree.png', 3: '/sprites/resources/tree/Basic/summer_basic_sacred_tree.png' },
  Stone: { 2: '/sprites/resources/stone/l2_stone_rock.webp', 3: '/sprites/resources/stone/l3_stone_rock.webp' },
  Iron: { 2: '/sprites/resources/iron/l2_iron_rock.webp', 3: '/sprites/resources/iron/l3_iron_rock.webp' },
  Gold: { 2: '/sprites/resources/gold/l2_gold_rock.webp', 3: '/sprites/resources/gold/l3_gold_rock.webp' },
};
const RESOURCE_UPGRADE_YIELDS = [
  { tier: 1, factor: 1, bonus: 0 },
  { tier: 2, factor: 4, bonus: 0.5 },
  { tier: 3, factor: 16, bonus: 2.5 },
] as const;

function ResourceUpgradeSection() {
  const [resource, setResource] = useState<NodeKeyForIcon>('Tree');
  const ctx=useFarmCalculator(),farm=ctx?.selection.mode==='farm'?ctx.snapshot:null;
  const production=farm?.economy?.production.find(r=>r.name===(resource==='Tree'?'Wood':resource));
  const tiers=production?.boosts.tiers;
  const rows = RESOURCE_UPGRADES.filter((row) => row.node === resource);

  return (
    <section className="ref-section ref-upgrade-guide">
      <div className="gc-ref-switch-row ref-upgrade-tabs" data-sfl-glide="" role="group" aria-label="Ресурсная нода">
        {([['Tree', 'Дерево'], ['Stone', 'Камень'], ['Iron', 'Железо'], ['Gold', 'Золото']] as const).map(([id, name]) =>
          <button type="button" key={id} aria-pressed={resource === id} onClick={() => setResource(id)}>
            <NodeIcon node={id} /> {name}
          </button>
        )}
      </div>
      <p className="ref-section-desc">В Forge в Infernos четыре ноды одного тира объединяются в одну ноду следующего.</p>
      {farm&&<div className="gc-ref-stat-grid"><div className="gc-ref-stat"><span>Ноды на ферме #{farm.id}</span><strong>{production?.nodes??'—'}</strong><small>{tiers?.map(t=>'Тир '+t.tier+': '+t.count).join(' · ')||'Нет разбивки по тирам'}</small></div><div className="gc-ref-stat"><span>Обсидиан в запасе</span><strong>{farm.stocks.Obsidian??'—'}</strong><small>Монеты: {farm.coins?.toLocaleString('ru-RU')??'—'}</small></div></div>}
      <div className="ref-upgrade-cards">
        {rows.map((row) => (
          <article key={row.resource} className="ref-upgrade-card" data-tier={row.tier}>
            <div className="ref-upgrade-card-head">
              <img src={UPGRADED_NODE_ART[row.node][row.tier]} alt="" className="ref-upgrade-art" />
              <div><small>Тир {row.tier}</small><h3>{row.resource}</h3></div>
            </div>
            <dl className="ref-upgrade-price">
              <div><dt>Ноды</dt><dd><NodeIcon node={row.node} /> {row.requiresAmount} × {row.requiresName}{tiers&&<small> · есть {tiers.filter(t=>t.tier===row.tier-1).reduce((n,t)=>n+t.count,0)}</small>}</dd></div>
              <div><dt>Обсидиан</dt><dd><ResourceIcon resource="Obsidian" /> {row.obsidian}</dd></div>
              <div><dt>Монеты</dt><dd><CoinsIcon /> {row.price.toLocaleString('ru-RU')}</dd></div>
            </dl>
          </article>
        ))}
      </div>

      <h4 className="ref-subsection-title">Добыча без личных бустов</h4>
      <div className="ref-upgrade-yields">
        {RESOURCE_UPGRADE_YIELDS.map(({ tier, factor, bonus }) => (
          <div className="ref-upgrade-yield" key={tier}>
            <span>Тир {tier}</span>
            <strong>{(factor + bonus).toLocaleString('ru-RU')}</strong>
            <small>×{factor}{bonus ? ` + ${bonus.toLocaleString('ru-RU')}` : ''}</small>
          </div>
        ))}
      </div>

      <h4 className="ref-subsection-title">Формула расчёта</h4>
      <p className="ref-section-desc">
        <code className="ref-formula">итог = (база + все_бонусы) × multiplier + tier_flat_bonus</code>
      </p>
      <p className="ref-section-desc">
        Сначала к базовому значению 1 прибавляются все бонусы (навыки, коллекции, предметы), затем
        результат умножается на множитель тира, и только потом прибавляется плоский тир-бонус. Все
        процентные бонусы усиливаются тиром — например, Woody the Beaver (×1.2) на Sacred Tree:{' '}
        <code className="ref-formula">1 × 1.2 × 16 + 2.5 = 21.7</code> древесины за рубку.
      </p>

      <details className="ref-accordion">
        <summary className="ref-accordion-summary">
          <span className="ref-accordion-title--center">Примеры расчётов — Дерево</span>
        </summary>
        <div className="ref-accordion-body">
          <h5 className="ref-subsection-title--sm">Ancient Tree (тир 2, ×4 + 0.5)</h5>
          <div className="ref-table-wrap">
            <table className="ref-table">
              <thead><tr><th>Условие</th><th>Расчёт</th><th>Итог</th></tr></thead>
              <tbody>
                {TREE_TIER2_EXAMPLES.map(ex => (
                  <tr key={ex.label}>
                    <td className="ref-table-name">{ex.label}</td>
                    <td><code className="ref-formula">{ex.formula}</code></td>
                    <td><strong>{ex.total}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h5 className="ref-subsection-title--sm">Sacred Tree (тир 3, ×16 + 2.5)</h5>
          <div className="ref-table-wrap">
            <table className="ref-table">
              <thead><tr><th>Условие</th><th>Расчёт</th><th>Итог</th></tr></thead>
              <tbody>
                {TREE_TIER3_EXAMPLES.map(ex => (
                  <tr key={ex.label}>
                    <td className="ref-table-name">{ex.label}</td>
                    <td><code className="ref-formula">{ex.formula}</code></td>
                    <td><strong>{ex.total}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ref-section-desc">
            Навык Tough Tree работает на весь «пакет» — Sacred Tree содержит 4 дерева внутри, и
            множитель применяется ко всем сразу.
          </p>
        </div>
      </details>

      <div className="ref-note">
        <strong>Ключевые наблюдения:</strong> Emerald Turtle работает через AOE — нода должна
        физически стоять в радиусе черепахи. Money Tree (скилл, 1% шанс) даёт 200 монет ×
        multiplier тира — на Sacred Tree это 3 200 монет при срабатывании.
      </div>
      <details className="gc-ref-explainer"><summary>Где взять Sunstone</summary>
      <div className="ref-note">
        <strong>Sunstone — конечный ресурс.</strong> Не восстанавливается: нода выдерживает 10
        добыч, после чего исчезает с острова навсегда. Добывать можно только Золотой киркой (Gold
        Pickaxe). Если майнить не хочется — Sunstone можно выменять у другого инфернального
        гоблина, Горги (Gorga), по курсу <strong>3 Обсидиана → 1 Sunstone</strong>. Обсидиан для
        обмена добывается в Лавовых карьерах (Lava Pits, см. вкладку «Обсидиан»), которые
        открываются после апгрейда до Volcano Island. Infernos открывается на уровне 30.
      </div>

      </details>
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Прежде чем апгрейдить ноду через <strong>Forge</strong>, её нужно где-то взять — новые
        ресурсные ноды (дерево, камень, железо, золото) покупаются в <strong>Infernos</strong> у
        гоблина <strong>Гантера (Gunter)</strong> за особый ресурс — <NodeIcon node="Sunstone" /> <strong>Sunstone</strong>.
        Цена растёт с каждой следующей купленной нодой того же типа.
      </p>
      </details>
    </section>
  );
}

function ObsidianSection() {
  const econ=useResourceEconomics();
  const [farmSetup]=useFarmSetting('lava-setup',EMPTY_SETUP,setupFromFarm);
  const oilPrice=optimizerOilCost(farmSetup,econ.market,econ.options);
  const prices:Record<string,number|null>|null=Object.keys(econ.market).length?{...Object.fromEntries(Object.entries(econ.market).map(([n])=>[n,optimizerBuyPrice(econ.market,n,econ.options.saleMode)])),Oil:oilPrice}:null;
  const [boostsOn,setBoostsOn]=useFarmSetting<Record<string,boolean>>('lava-boosts',{},s=>Object.fromEntries(LAVA_PIT_BOOSTS.map(b=>[b.id,[...s.placed,...s.equipped].includes(b.label)])));

  const active = LAVA_PIT_BOOSTS.filter((b) => boostsOn[b.id]);
  const costMult = active.reduce((m, b) => m * b.cost, 1);
  const timeMult = active.reduce((m, b) => m * b.time, 1);
  const obsidianPerCycle = 1 + active.reduce((s, b) => s + b.yield, 0);
  const cycleHours = 72 * timeMult;
  const [season, setSeason] = useFarmSetting<LavaPitRecipe['id']|'all'>('lava-season','all',s=>(LAVA_PIT_RECIPES.find(r=>r.id===s.season.toLowerCase())?.id??'all'));
  const [pitCount,setPitCount]=useFarmSetting<number>('lava-count',1,s=>s.mechanics.lavaPitCount??0);
  const count=Math.max(0,Math.floor(pitCount||0));
  const setup={...farmSetup,items:[...farmSetup.items.filter(n=>!LAVA_PIT_BOOSTS.some(b=>b.label===n)),...active.map(b=>b.label)]};
  const row=evaluatePortfolio([{id:'obsidian',group:'lava',name:'Obsidian',count}],setup,econ.market,econ.options).rows[0];
  const factor=econ.period/24,output=(row?.output.Obsidian??0)*factor,totalCost=count===0?0:row?.cost==null?null:row.cost*factor;
  const buyPrice=optimizerBuyPrice(econ.market,'Obsidian',econ.options.saleMode);
  const ownUse=obsidianOwnUse(output,totalCost,buyPrice);
  return (
    <section className="ref-section ref-obsidian">
      <div className="gc-ref-stat-grid" aria-live="polite">
        <div className="gc-ref-stat gc-ref-stat--primary"><span>Выход за цикл</span><strong>{obsidianPerCycle.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}</strong><small>Obsidian за {cycleHours.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ч · Volcano</small></div>
        <div className="gc-ref-stat"><span>Obsidian</span><strong>1 шт. в неделю</strong><small>Продажа на всю ферму · комиссия 10%</small></div>
      </div>
      <section className="gcm-panel gcm-production-period">
        <div className="gcm-head"><h3>Добыча для себя за {econ.period} ч</h3><label>Лавовые ямы <input type="number" min={0} step={1} value={count} onChange={e=>setPitCount(Math.max(0,Math.floor(Number(e.target.value)||0)))}/></label></div>
        <div className="gcm-profit-layout">
          <div className={'gcm-profit-main '+(ownUse.savings!==null&&ownUse.savings<0?'gcm-profit-negative':'')}><small>{ownUse.savings!==null&&ownUse.savings<0?'Дороже покупки':'Экономия на покупке'}</small><strong><ResourceMoney value={ownUse.savings===null?null:Math.abs(ownUse.savings)}/></strong>{econ.fx&&ownUse.savings!==null&&<span>≈ ${(Math.abs(ownUse.savings)*econ.fx.usdPerFlower).toLocaleString('ru-RU',{maximumFractionDigits:2})}</span>}<span>{ownUse.savings===null?'Нужны полные цены рынка и сырья':ownUse.savings>0?'Выгоднее добывать для себя':ownUse.savings<0?'Выгоднее купить на рынке':'Одинаковая стоимость'}</span></div>
          <div className="gcm-profit-lines">
            <div><span>Вся добыча</span><b><ResourceIcon resource="Obsidian"/> {output.toLocaleString('ru-RU',{maximumFractionDigits:3})} шт.</b></div>
            <div><span>Себестоимость всей добычи</span><b><ResourceMoney value={totalCost}/></b></div>
            <div><span>Себестоимость 1 Obsidian</span><b><ResourceMoney value={ownUse.unitCost}/></b></div>
            <div><span>Цена покупки 1 Obsidian</span><b><ResourceMoney value={ownUse.buyPrice}/></b></div>
            <div><span>Цена покупки такого же объёма</span><b><ResourceMoney value={buyPrice===null?null:output*buyPrice}/></b></div>
          </div>
        </div>
        <p className="gcm-muted">Если оставить весь обсидиан для развития фермы, недельный лимит продажи не ограничивает экономию. Это альтернативная оценка, её нельзя складывать с денежным результатом продажи ниже.</p>
      </section>
      <DailyEconomics state={econ} row={row} resource="Obsidian" label="Денежный результат продажи" extra={<div><span>Можно продать за период (среднее)</span><b>{((row?.sellablePerDay??0)*factor).toLocaleString('ru-RU',{maximumFractionDigits:4})} шт.</b></div>} note="Продажа ограничена 1 Obsidian в неделю на всю ферму, комиссия 10%. Расходы включают всю добычу, в том числе не проданную. Нефть, магазин и график учтены как в калькуляторе; в отдельном расчёте используются только потребности Lava Pit, без других механик."/>
      <p className="ref-section-desc ref-section-desc--spaced">
        Рецепт зависит от игрового сезона на момент запуска плавки.
      </p>
      <BoostPanel title="Бусты Lava Pit" count={active.length}>
        <div className="ref-boost-toggles">
          {LAVA_PIT_BOOSTS.map((b) => (
            <label className="ref-boost-toggle" key={b.id}>
              <input
                type="checkbox"
                checked={!!boostsOn[b.id]}
                onChange={(e) => setBoostsOn((prev) => ({ ...prev, [b.id]: e.target.checked }))}
              />
              <img className="ref-boost-icon" src={b.icon} alt="" />
              <strong>{b.label}</strong> <span>{b.hint}</span>
            </label>
          ))}
        </div>
      </BoostPanel>
      <div className="ref-lava-season-picker" role="group" aria-label="Рецепт на сезон">
        <div className="ref-lava-season-head">
          <span>Рецепт на сезон</span>
          <button type="button" className="ref-lava-all-seasons" aria-pressed={season === 'all'}
            onClick={() => setSeason('all')}>Все сезоны</button>
        </div>
        <div className="ref-lava-season-grid">
          {LAVA_PIT_RECIPES.map((r) => (
            <button type="button" key={r.id} className="ref-lava-season" aria-pressed={season === r.id}
              onClick={() => setSeason(r.id)}>
              <img src={`/sprites/sfts/${r.id}_duckling.webp`} alt="" />
              <span>{r.season}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={`ref-recipe-grid${season !== 'all' ? ' ref-recipe-grid--single' : ''}`}>
        {LAVA_PIT_RECIPES.filter(r => season === 'all' || season === r.id).map((r) => {
          const missing = r.items.filter((item) => prices?.[item.name] == null);
          const total = r.items.reduce((sum, item) => sum + (prices?.[item.name] ?? 0) * item.amount * costMult, 0);
          const hasEstimate = prices != null && missing.length < r.items.length;
          const hasOil = r.items.some((i) => i.name === 'Oil');
          const fmtAmount = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
          return (
            <div className="ref-bait-card" key={r.id}>
              <div className="ref-bait-header">
                <img className="ref-recipe-icon" src={`/sprites/sfts/${r.id}_duckling.webp`} alt="" />
                <span className="ref-bait-name">{r.season}</span>
              </div>
              <ul className="ref-recipe-list">
                {r.items.map((item) => {
                  const price = prices?.[item.name];
                  const amount = item.amount * costMult;
                  return (
                    <li className="ref-recipe-row" key={item.name}>
                      <img className="ref-recipe-icon" src={item.icon} alt="" />
                      <span className="ref-recipe-name">{item.name}</span>
                      <span className="ref-recipe-amount">{fmtAmount(amount)}×</span>
                      {prices && (
                        <span className="ref-recipe-price">
                          {price != null ? <FlowerAmount compact value={price * amount} /> : '—'}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="ref-lava-total">
                <div><small>{hasEstimate && missing.length ? 'Часть стоимости за цикл' : 'За цикл'}</small>
                  <strong>{hasEstimate ? <FlowerAmount value={total} /> : '—'}</strong></div>
                <div><small>{hasEstimate && missing.length ? 'Часть стоимости за 1 Obsidian' : 'За 1 Obsidian'}</small>
                  <strong>{hasEstimate ? <FlowerAmount value={total / obsidianPerCycle} /> : '—'}</strong></div>
              </div>
              {prices && (missing.length > 0 || hasOil) && (
                <p className="ref-lava-cost-note">
                  {missing.length > 0 && <>Нет цены: {missing.map((i) => i.name).join(', ')}.</>}
                  {hasOil && oilPrice != null && <>{missing.length > 0 && ' '}Oil рассчитана по себестоимости добычи с активными бонусами фермы.</>}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <p className="ref-section-desc ref-section-desc--spaced">
        <strong>Бусты:</strong> <strong>Lava Swimwear</strong> — вдвое снижает стоимость
        запуска цикла (×0.5 к ресурсам). <strong>Obsidian Necklace</strong> — ускоряет цикл вдвое
        (×0.5 к времени). <strong>Magma Stone</strong>  — одновременно ускоряет цикл на
        15% (×0.85 к времени) и увеличивает выход на 15% (+0.15 обсидиана за цикл).{' '}
        <strong>Obsidian Turtle</strong>  — увеличивает выход на + 0.5 обсидиана за цикл. Firefly Aura уменьшает время на 20% и даёт 5% шанс мгновенной готовности; Macropinna добавляет 0.1 обсидиана.
      </p>
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Обсидиан производится в <strong>Lava Pit</strong> на острове Volcano: каждый цикл
        забирает набор ресурсов и через 72 часа выдаёт Obsidian.
      </p>
      </details>
    </section>
  );
}

function ResourceChips({ resources }: { resources: Partial<Record<(typeof RESOURCE_ORDER)[number], number>> }) {
  const entries = RESOURCE_ORDER.filter((r) => resources[r]);
  if (entries.length === 0) return <>—</>;
  return (
    <span className="ref-resource-chips">
      {entries.map((r) => (
        <span className="ref-resource-chip" key={r}>
          <ResourceIcon resource={r} />
          {resources[r]!.toLocaleString('ru-RU')}
        </span>
      ))}
    </span>
  );
}

function NodeGainList({ gains }: { gains: NodeGain }) {
  const entries = NODE_ORDER.filter((n) => gains[n]);
  if (entries.length === 0) {
    return <p className="ref-section-desc">Эта покупка не добавляет новых нод на карте.</p>;
  }
  return (
    <div className="ref-node-gains">
      {entries.map((n) => (
        <span className="ref-node-chip" key={n}>
          <img src={NODE_ICONS[n]} alt="" className="gc-res-icon" />
          {NODE_LABELS[n]} +{gains[n]}
        </span>
      ))}
    </div>
  );
}

function StagePreview({ stage, ascensionLevel }: { stage: Stage; ascensionLevel?: number }) {
  const [imageFailed, setImageFailed] = useState(false);
  const gains = nodeGainsForStage(stage);
  const count = landImageCountForStage(stage);
  const islandName =
    stage.group === 'ascension' ? ascensionIslandName(ascensionLevel ?? 1) : landLevelImageIslandName(stage.group);

  return (
    <div className="ref-stage-preview">
      <div className="ref-stage-preview-image-col">
        <img
          className="gc-island-render"
          src={imageFailed ? `/sprites/icons/islands/${stage.group === 'ascension' ? islandName : stage.group}.webp` : landLevelImageUrl(islandName, count)}
          alt={imageFailed ? 'Иконка острова' : `Остров с ${count} расширениями`}
          data-fallback={imageFailed}
          onError={() => setImageFailed(true)}
          loading="lazy"
        />
      </div>
      <div className="ref-stage-preview-nodes-col">
        <h4 className="ref-stage-preview-title">Расширение №{stage.number} — новые ноды</h4>
        {gains ? <NodeGainList gains={gains} /> : <p className="ref-section-desc">Нет данных.</p>}
      </div>
    </div>
  );
}

function StageTable({
  stages: baseStages,
  ascensionLevel,
  boosts,
}: {
  stages: Stage[];
  ascensionLevel?: number;
  boosts: ExpansionBoosts;
}) {
  const stages = applyExpansionBoosts(baseStages, boosts);
  const total = sumStages(stages);
  const prices = useItemPrices(EXPANSION_PRICE_NAMES);
  const { rate: coinRate } = useCoinRate();
  const oilPrice = useOilPrice();
  const hasPrices = !!prices && Object.values(prices).some((price) => price != null && Number.isFinite(price) && price > 0);
  const knownPrice = (price: number | null | undefined): price is number =>
    price != null && Number.isFinite(price) && price > 0;
  const stageFlower = (cost: { resources: Parameters<typeof resourcesPrice>[0]; coins: number }) => {
    if (!prices || EXPANSION_PRICE_NAMES.some((r) => (cost.resources[r] ?? 0) > 0 && !knownPrice(prices[r]))) return null;
    if (cost.coins > 0 && !knownPrice(coinRate)) return null;
    if ((cost.resources.Oil ?? 0) > 0 && (!knownPrice(coinRate) || !knownPrice(oilPrice))) return null;
    return resourcesPrice(cost.resources, prices) +
      (coinRate ? coinsToFlower(cost.coins, coinRate) : 0) +
      (cost.resources.Oil ?? 0) * (oilPrice ?? 0);
  };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const previewId = useId();
  const columns = hasPrices ? 6 : 5;
  function flowerCell(cost: Parameters<typeof stageFlower>[0]) {
    const value = stageFlower(cost);
    return <td data-label="≈ FLOWER" className="ref-exp-stat" role="cell">
      {value == null ? <span title="Нет части цен">—</span> : <FlowerAmount compact value={value} />}
    </td>;
  }

  return (
    <div className="ref-table-wrap ref-exp-table-wrap">
      <table className="ref-table ref-exp-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Этап</th>
            <th role="columnheader" scope="col">Ресурсы</th>
            <th role="columnheader" scope="col"><CoinsIcon /> Монеты</th>
            {hasPrices && <th role="columnheader" scope="col">≈ FLOWER</th>}
            <th role="columnheader" scope="col">Время</th>
            <th role="columnheader" scope="col">Ур. бампкина</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {stages.map((s) => {
            const expanded = selectedId === s.id;
            return (
              <Fragment key={s.id}>
                <tr role="row" className={s.isTransition ? 'ref-table-transition' : expanded ? 'ref-table-row-selected' : undefined}>
                  <th scope="row" role="rowheader" className="ref-exp-stage">
                    {s.isTransition ? 'Переход' : (
                      <button
                        type="button"
                        className="ref-exp-preview-toggle"
                        aria-expanded={expanded}
                        aria-controls={expanded ? previewId : undefined}
                        onClick={() => setSelectedId(expanded ? null : s.id)}
                      >№{s.number} <span aria-hidden="true">{expanded ? '−' : '+'}</span></button>
                    )}
                  </th>
                  <td role="cell" className="ref-table-resources ref-exp-resources">
                    {s.isTransition && <span className="ref-table-transition-label">{s.label}</span>}
                    <ResourceChips resources={s.cost.resources} />
                  </td>
                  <td role="cell" className="ref-exp-stat" data-label="Монеты">{s.cost.coins.toLocaleString('ru-RU')}</td>
                  {hasPrices && flowerCell(s.cost)}
                  <td role="cell" className="ref-exp-stat" data-label="Время">{formatDuration(s.cost.seconds)}</td>
                  <td role="cell" className="ref-exp-stat" data-label="Ур. бампкина">{s.cost.level}</td>
                </tr>
                {expanded && <tr role="row" className="ref-exp-preview-row">
                  <td role="cell" colSpan={columns} id={previewId}><StagePreview key={`${s.id}-${ascensionLevel ?? 0}`} stage={s} ascensionLevel={ascensionLevel} /></td>
                </tr>}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot role="rowgroup">
          <tr role="row">
            <th scope="row" role="rowheader" className="ref-exp-stage">Итого</th>
            <td role="cell" className="ref-table-resources ref-exp-resources"><ResourceChips resources={total.resources} /></td>
            <td role="cell" className="ref-exp-stat" data-label="Монеты">{total.coins.toLocaleString('ru-RU')}</td>
            {hasPrices && flowerCell(total)}
            <td role="cell" className="ref-exp-stat" data-label="Время">{formatDuration(total.seconds)}</td>
            <td role="cell" className="ref-exp-stat" data-label="Ур. бампкина">{stages[stages.length - 1]?.cost.level ?? '—'}</td>
          </tr>
        </tfoot>
      </table>
      {hasPrices && (
        <>
          <p className="ref-section-desc ref-section-desc--spaced">
            Оценка по минимальным ценам маркета, нефть по себестоимости добычи, без учёта гемов.
            Прочерк означает, что части цен нет.
          </p>
          <CoinRateNote rate={coinRate} />
        </>
      )}
    </div>
  );
}

const ISLAND_GROUPS: Exclude<IslandGroup, 'ascension'>[] = ['basic', 'spring', 'desert', 'volcano'];

function IslandAccordion({
  group,
  defaultOpen,
  boosts,
}: {
  group: Exclude<IslandGroup, 'ascension'>;
  defaultOpen?: boolean;
  boosts: ExpansionBoosts;
}) {
  const stages = stagesForIsland(group);
  const expansionsCount = stages.filter((s) => !s.isTransition).length;
  return (
    <details className="ref-accordion" open={defaultOpen}>
      <summary className="ref-accordion-summary">
        {ISLAND_GROUP_LABELS[group]}
        <span className="ref-accordion-count">{expansionsCount} расширений + переход</span>
      </summary>
      <div className="ref-accordion-body">
        <StageTable stages={stages} boosts={boosts} />
      </div>
    </details>
  );
}

function AscensionAccordion({ boosts }: { boosts: ExpansionBoosts }) {
  const [level, setLevel] = useState(1);
  const stages = stagesForAscensionLevel(Math.max(1, level));

  return (
    <details className="ref-accordion" open>
      <summary className="ref-accordion-summary">
        Возвышение (Ascension)
        <span className="ref-accordion-count">12 расширений + переход на уровень</span>
      </summary>
      <div className="ref-accordion-body">
        <p className="ref-section-desc">
          После Вулкана каждое Возвышение полностью сбрасывает ферму и заново отстраивает те же
          12 участков — но дороже (стоимость × 1.3 за каждый следующий уровень). В конце таблицы —
          отдельная стоимость перехода на следующее Возвышение (растёт ×1,4 за уровень).
        </p>
        <label className="ref-level-picker">
          <span>Уровень Возвышения</span>
          <NumberStepper value={level} onChange={setLevel} min={1} max={50} />
        </label>
        <StageTable stages={stages} ascensionLevel={Math.max(1, level)} boosts={boosts} />
      </div>
    </details>
  );
}

function ExpansionTablesSection() {
  const [boosts, setBoosts] = useFarmSetting('expansion',NO_EXPANSION_BOOSTS,expansionFromFarm);
  const [island, setIsland] = useState<IslandGroup>(ISLAND_GROUPS[0]);
  return (
    <section className="ref-section">
      <ExpansionCalculator embedded sharedBoosts={boosts} onBoostsChange={setBoosts} />
      <details className="gc-ref-explainer gc-exp-base-prices">
        <summary>Справочная таблица по этапам</summary>
      <div className="gc-ref-fields">
        <label>Остров
          <select aria-label="Остров" value={island} onChange={(e) => setIsland(e.target.value as IslandGroup)}>
            {ISLAND_GROUPS.map(g => <option key={g} value={g}>{ISLAND_GROUP_LABELS[g]}</option>)}
            <option value="ascension">Возвышение</option>
          </select>
        </label>
      </div>
      <p className="ref-section-desc">
        Бусты пересчитывают стоимость самих расширений во всех таблицах ниже. На единоразовый
        переход между островами и уровнями Возвышения они не действуют.
      </p>
      <div className="ref-accordion-list">
        {island === 'ascension' ? <AscensionAccordion boosts={boosts} /> :
          <IslandAccordion key={island} group={island} defaultOpen boosts={boosts} />}
      </div>
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Стоимость каждого расширения по островам — от Базового до полного Вулкана, и отдельно
        Возвышение. В конце каждой таблицы — выделенная строка с ценой самого перехода на
        следующий остров или уровень Возвышения (действие «Апгрейд фермы»), отдельно от стоимости
        расширений.
      </p>
      </details>
      </details>
    </section>
  );
}

function SkillIcon({ skill }: { skill: Skill }) {
  return (
    <span className={`ref-skill-book ref-skill-book--tier${skill.tier}`} aria-hidden="true">
      {skill.icon ? (
        <img src={skill.icon} alt="" className="ref-skill-icon-img" />
      ) : (
        <span className="ref-skill-icon-emoji">{SKILL_TREE_EMOJI[skill.tree]}</span>
      )}
    </span>
  );
}

function SkillEntry({ skill, rank, maxRank, onOpen }: {
  skill: Skill;
  rank: number;
  maxRank: number;
  onOpen: () => void;
}) {
  const learned = rank > 0;
  const label = learned ? (skill.upgrade ? `Ранг ${rank}/${skill.upgrade.maxLevel}` : 'Изучен') : maxRank <= 0 ? 'Закрыт' : null;
  return (
    <button type="button" className="ref-skill-entry" data-learned={learned} aria-haspopup="dialog" onClick={onOpen}>
      <SkillIcon skill={skill} />
      <span className="ref-skill-entry-label"><strong>{skill.name}</strong><small>Тир {skill.tier}</small></span>
      {label && <span className="ref-skill-entry-status">{label}</span>}
    </button>
  );
}

function SkillDialog({ skill, rank, maxRank, onRankChange, onClose }: {
  skill: Skill;
  rank: number;
  maxRank: number;
  onRankChange: (rank: number) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const upgrade = skill.upgrade;
  const live = liveSkillDescription(skill, rank);
  const maxLevel = upgrade?.maxLevel ?? 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      className="ref-skill-dialog"
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="ref-skill-dialog-panel">
        <header className="ref-skill-dialog-head">
          <SkillIcon skill={skill} />
          <div className="ref-skill-dialog-title">
            <small>Тир {skill.tier} · {ISLAND_GROUP_LABELS[skill.island]}</small>
            <h2 id={titleId}>{skill.name}</h2>
          </div>
          <button type="button" className="ref-skill-dialog-close" aria-label="Закрыть" autoFocus onClick={() => dialogRef.current?.close()}>×</button>
        </header>
        <div className="ref-skill-dialog-body">
          <div className="ref-skill-dialog-effect">
            <small>{rank > 0 ? 'Текущий эффект' : 'Эффект после изучения'}</small>
            <p>{live.description}</p>
            {live.debuffDescription && <p className="ref-skill-debuff">{live.debuffDescription}</p>}
            {skill.cooldownSeconds != null && <small>Откат: {formatDuration(skill.cooldownSeconds)}</small>}
          </div>
          {upgrade && <p className="ref-skill-dialog-hint">Указана стоимость каждого шага прокачки.</p>}
          <div className="ref-skill-options" role="group" aria-label="Прокачка навыка">
            {Array.from({ length: maxLevel }, (_, index) => {
              const nextRank = index + 1;
              const selected = rank === nextRank;
              const locked = nextRank > maxRank;
              const current = costForSkillRank(skill, index);
              const next = costForSkillRank(skill, nextRank);
              const points = next.points - current.points;
              const shards = next.shards - current.shards;
              const requiredTier = getSkillRankTierRequirement(skill.tier, index);
              const effect = upgrade ? describeSkillRank(upgrade.effect, index as 0 | 1 | 2) : null;
              const label = upgrade ? `Ранг ${nextRank}` : 'Изучение';
              return (
                <div className="ref-skill-option" data-selected={selected} key={nextRank}>
                  <div className="ref-skill-option-info">
                    <strong>{label}</strong>
                    {effect && <span>{effect.text}{effect.debuffText ? ` (${effect.debuffText})` : ''}</span>}
                    <small>{points} {pointsLabel(points)}
                      {shards > 0 && <> + {shards} {shardsLabel(shards)} Возвышения</>}
                    </small>
                    {locked && <small className="ref-skill-option-lock">Нужен тир {requiredTier} ветки</small>}
                  </div>
                  <button
                    className="ref-skill-pick"
                    type="button"
                    disabled={locked || selected}
                    aria-label={`${selected ? 'Выбран' : locked ? 'Недоступен' : 'Выбрать'}: ${label}`}
                    onClick={() => onRankChange(nextRank)}
                  >
                    {selected ? 'Выбран' : locked ? 'Закрыт' : upgrade ? 'Выбрать' : 'Изучить'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        <footer className="ref-skill-dialog-actions">
          {rank > 0 && <button type="button" className="ref-skill-dialog-clear" onClick={() => onRankChange(0)}>Снять навык</button>}
          <button type="button" className="ref-skill-dialog-done" onClick={() => dialogRef.current?.close()}>Готово</button>
        </footer>
      </div>
    </dialog>
  );
}

function SkillTreeAccordion({
  tree,
  ranks,
  onRankChange,
  defaultOpen,
}: {
  tree: SkillTree;
  ranks: Record<string, number>;
  onRankChange: (name: string, rank: number) => void;
  defaultOpen?: boolean;
}) {
  const [activeSkill, setActiveSkill] = useState<Skill | null>(null);
  const skills = skillsForTree(tree);
  const total = totalPointsForTree(tree);
  const spent = skills.reduce((sum, s) => sum + costForSkillRank(s, ranks[s.name] ?? 0).points, 0);
  const unlockedTier = getUnlockedTierForTree(tree, ranks);

  return (
    <details className="ref-accordion ref-skill-tree" open={defaultOpen}>
      <summary className="ref-accordion-summary">
        <span>{SKILL_TREE_LABELS[tree]}</span>
        <span className="ref-accordion-count">
          Тир {unlockedTier} открыт · {spent}/{total} очков · {skills.length} навыков
        </span>
      </summary>
      <div className="ref-accordion-body">
        <div className="ref-skill-cards">
          {skills.map((skill) => (
            <SkillEntry
              key={skill.name}
              skill={skill}
              rank={ranks[skill.name] ?? 0}
              maxRank={maxAchievableRank(skill, ranks)}
              onOpen={() => setActiveSkill(skill)}
            />
          ))}
        </div>
        {activeSkill && (
          <SkillDialog
            skill={activeSkill}
            rank={ranks[activeSkill.name] ?? 0}
            maxRank={maxAchievableRank(activeSkill, ranks)}
            onRankChange={(rank) => onRankChange(activeSkill.name, rank)}
            onClose={() => setActiveSkill(null)}
          />
        )}
      </div>
    </details>
  );
}

function SkillsSection() {
  const [ranks, setRanks] = useFarmSetting<Record<string,number>>('skills',{},skillsFromFarm);
  const [tree, setTree] = useState<(typeof SKILL_TREE_ORDER)[number]>(SKILL_TREE_ORDER[0]);
  const spentByTree = pointsSpentByTree(ranks);
  const totalSpent = totalPointsSpent(ranks);
  const totalShards = totalShardsSpent(ranks);

  function setRank(name: string, rank: number) {
    setRanks((prev) => {
      const next = { ...prev };
      if (rank <= 0) delete next[name];
      else next[name] = rank;
      // Снижение/снятие одного навыка может "закрыть" тир дерева, на котором
      // держались другие уже выбранные ранги — подрезаем их до валидного состояния.
      return normalizeRanks(next);
    });
  }

  function reset() {
    setRanks({});
  }

  return (
    <section className="ref-section">
      <div className="ref-skills-summary gc-ref-skill-ledger">
        <div className="ref-skills-summary-total">
          <span>Выбрано очков навыков</span>
          <strong>{totalSpent}</strong>
          {totalShards > 0 && (
            <span className="ref-skills-summary-shards">
              {totalShards} {shardsLabel(totalShards)} Возвышения
            </span>
          )}
          {(totalSpent > 0 || totalShards > 0) && (
            <button type="button" className="ref-skills-reset" onClick={reset}>
              Сбросить
            </button>
          )}
        </div>
      </div>
      <div className="gc-ref-fields">
        <label>Ветка навыков
          <select aria-label="Ветка навыков" value={tree} onChange={(e) => setTree(e.target.value as typeof tree)}>
            {SKILL_TREE_ORDER.map(t => <option key={t} value={t}>{SKILL_TREE_LABELS[t]} · {spentByTree[t]}/{totalPointsForTree(t)}</option>)}
          </select>
        </label>
      </div>
      <SkillTreeAccordion key={tree} tree={tree} ranks={ranks} onRankChange={setRank} defaultOpen />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Полное дерево навыков бампкина — {SKILLS.length} навыков в {SKILL_TREE_ORDER.length} ветках.
        Часть навыков после изучения можно ещё прокачать до ранга 2 и 3 за очки навыков и Осколки
        Возвышения. Нажмите на навык, чтобы посмотреть его ранги и изменить прокачку.
        Вверху показано, сколько очков и осколков требует ваша сборка.
      </p>
      </details>
    </section>
  );
}

interface MarvelRow {
  marvel: string;
  marvelIcon: string;
  fish: string;
  fishIcon: string;
  odds: number;
}

const CURRENT_CHAPTER_MARVELS: MarvelRow[] = [
  { marvel: 'Macropinna', marvelIcon: '/sprites/sfts/macropinna.webp', fish: 'Moray Eel', fishIcon: '/sprites/fish/moray_eel.png', odds: 1.5 },
  { marvel: 'Macropinna', marvelIcon: '/sprites/sfts/macropinna.webp', fish: 'Coelacanth', fishIcon: '/sprites/fish/coelacanth.png', odds: 1 },
  { marvel: 'Betta', marvelIcon: '/sprites/sfts/betta.webp', fish: 'Zebra Turkeyfish', fishIcon: '/sprites/fish/zebra_turkeyfish.png', odds: 1 },
  { marvel: 'Betta', marvelIcon: '/sprites/sfts/betta.webp', fish: 'Muskellunge', fishIcon: '/sprites/fish/muskellunge.png', odds: 2 },
  { marvel: 'Betta', marvelIcon: '/sprites/sfts/betta.webp', fish: 'Blowfish', fishIcon: '/sprites/fish/blowfish.png', odds: 1 },
  { marvel: 'Manatee', marvelIcon: '/sprites/sfts/manatee.webp', fish: 'Whale Shark', fishIcon: '/sprites/fish/whale_shark.png', odds: 0.4 },
  { marvel: 'Manatee', marvelIcon: '/sprites/sfts/manatee.webp', fish: 'Sea Bass', fishIcon: '/sprites/fish/sea_bass.png', odds: 0.2 },
];

const PREVIOUS_CHAPTER_MARVELS: MarvelRow[] = [
  { marvel: 'Crocodile', marvelIcon: '/sprites/sfts/crocodile.webp', fish: 'Red Snapper', fishIcon: '/sprites/fish/red_snapper.png', odds: 0.5 },
  { marvel: 'Crocodile', marvelIcon: '/sprites/sfts/crocodile.webp', fish: 'Moray Eel', fishIcon: '/sprites/fish/moray_eel.png', odds: 1.5 },
  { marvel: 'Dumbo Octopus', marvelIcon: '/sprites/sfts/dumbo_octopus.webp', fish: 'Olive Flounder', fishIcon: '/sprites/fish/olive_flounder.png', odds: 0.5 },
  { marvel: 'Dumbo Octopus', marvelIcon: '/sprites/sfts/dumbo_octopus.webp', fish: 'Napoleanfish', fishIcon: '/sprites/fish/napoleonfish.png', odds: 0.5 },
  { marvel: 'Seahorse Dad', marvelIcon: '/sprites/sfts/seahorse_dad.webp', fish: 'Angelfish', fishIcon: '/sprites/fish/angel_fish.png', odds: 0.1 },
  { marvel: 'Seahorse Dad', marvelIcon: '/sprites/sfts/seahorse_dad.webp', fish: 'Porgy', fishIcon: '/sprites/fish/porgy.png', odds: 1 },
];

const SALT_AWAKENING_MARVELS: MarvelRow[] = [
  { marvel: 'Crystal Shrimp', marvelIcon: '/sprites/fish/crystal_shrimp.webp', fish: 'Tuna', fishIcon: '/sprites/fish/tuna.png', odds: 0.8 },
  { marvel: 'Crystal Shrimp', marvelIcon: '/sprites/fish/crystal_shrimp.webp', fish: 'Sea Bass', fishIcon: '/sprites/fish/sea_bass.png', odds: 3 },
  { marvel: 'Deep Sea Slug', marvelIcon: '/sprites/fish/deep_sea_slug.webp', fish: 'Surgeonfish', fishIcon: '/sprites/fish/surgeonfish.png', odds: 0.1 },
  { marvel: 'Deep Sea Slug', marvelIcon: '/sprites/fish/deep_sea_slug.webp', fish: 'Barred Knifejaw', fishIcon: '/sprites/fish/barred_knifejaw.png', odds: 1 },
  { marvel: 'Deep Sea Pig', marvelIcon: '/sprites/fish/deep_sea_pig.webp', fish: 'Sunfish', fishIcon: '/sprites/fish/sunfish.png', odds: 0.5 },
  { marvel: 'Deep Sea Pig', marvelIcon: '/sprites/fish/deep_sea_pig.webp', fish: 'Coelacanth', fishIcon: '/sprites/fish/coelacanth.png', odds: 0.5 },
];

const BASE_MARVELS: MarvelRow[] = [
  { marvel: 'Starlight Tuna', marvelIcon: '/sprites/fish/starlight_tuna.png', fish: 'Halibut', fishIcon: '/sprites/fish/halibut.png', odds: 2.5 },
  { marvel: 'Starlight Tuna', marvelIcon: '/sprites/fish/starlight_tuna.png', fish: 'Horse Mackerel', fishIcon: '/sprites/fish/horse_mackerel.png', odds: 36 },
  { marvel: 'Twilight Anglerfish', marvelIcon: '/sprites/fish/twilight_anglerfish.png', fish: 'Clownfish', fishIcon: '/sprites/fish/clownfish.png', odds: 2.5 },
  { marvel: 'Twilight Anglerfish', marvelIcon: '/sprites/fish/twilight_anglerfish.png', fish: 'Parrotfish', fishIcon: '/sprites/fish/parrot_fish.png', odds: 21 },
  { marvel: 'Gilded Swordfish', marvelIcon: '/sprites/fish/gilded_swordfish.png', fish: 'Rock Blackfish', fishIcon: '/sprites/fish/rock_blackfish.png', odds: 5 },
  { marvel: 'Gilded Swordfish', marvelIcon: '/sprites/fish/gilded_swordfish.png', fish: 'White Shark', fishIcon: '/sprites/fish/white_shark.png', odds: 30 },
  { marvel: 'Radiant Ray', marvelIcon: '/sprites/fish/radiant_ray.png', fish: 'Trout', fishIcon: '/sprites/fish/trout.png', odds: 2 },
  { marvel: 'Radiant Ray', marvelIcon: '/sprites/fish/radiant_ray.png', fish: 'Hammerhead shark', fishIcon: '/sprites/fish/hammerhead_shark.png', odds: 5 },
  { marvel: 'Phantom Barracuda', marvelIcon: '/sprites/fish/phantom_barracuda.png', fish: 'Mahi Mahi', fishIcon: '/sprites/fish/mahi_mahi.png', odds: 0.18 },
  { marvel: 'Phantom Barracuda', marvelIcon: '/sprites/fish/phantom_barracuda.png', fish: 'Squid', fishIcon: '/sprites/fish/squid.png', odds: 5 },
];

const CRABS_AND_TRAPS_MARVELS: MarvelRow[] = [
  { marvel: 'Giant Isopod', marvelIcon: '/sprites/fish/isopod.webp', fish: 'Anchovy', fishIcon: '/sprites/fish/anchovy.png', odds: 0.8 },
  { marvel: 'Giant Isopod', marvelIcon: '/sprites/fish/isopod.webp', fish: 'Oarfish', fishIcon: '/sprites/fish/oarfish.png', odds: 3 },
  { marvel: 'Nautilus', marvelIcon: '/sprites/fish/nautilus.webp', fish: 'Sea Horse', fishIcon: '/sprites/fish/seahorse.png', odds: 1 },
  { marvel: 'Nautilus', marvelIcon: '/sprites/fish/nautilus.webp', fish: 'Tuna', fishIcon: '/sprites/fish/tuna.png', odds: 0.2 },
  { marvel: 'Dollocaris', marvelIcon: '/sprites/fish/dollocaris.webp', fish: 'Sunfish', fishIcon: '/sprites/fish/sunfish.png', odds: 0.5 },
  { marvel: 'Dollocaris', marvelIcon: '/sprites/fish/dollocaris.webp', fish: 'Football fish', fishIcon: '/sprites/fish/football_fish.png', odds: 0.5 },
];

const PAW_PRINTS_MARVELS: MarvelRow[] = [
  { marvel: 'Super Star', marvelIcon: '/sprites/sfts/starfish_marvel.webp', fish: 'Red Snapper', fishIcon: '/sprites/fish/red_snapper.png', odds: 1 },
  { marvel: 'Super Star', marvelIcon: '/sprites/sfts/starfish_marvel.webp', fish: 'Whale Shark', fishIcon: '/sprites/fish/whale_shark.png', odds: 10 },
];

const ARCHIVED_MARVELS = [
  { marvel: 'Crimson Carp', icon: '/sprites/fish/crimson_carp.png' },
  { marvel: 'Battle Fish', icon: '/sprites/fish/battle_fish.webp' },
  { marvel: 'Lemon Shark', icon: '/sprites/fish/lemon_shark.webp' },
  { marvel: 'Longhorn Cowfish', icon: '/sprites/fish/cow_fish.webp' },
  { marvel: 'Pink Dolphin', icon: '/sprites/fish/pink_dolphin.webp' },
  { marvel: 'Poseidon', icon: '/sprites/sfts/poseidon_fish.webp' },
  { marvel: 'Jellyfish', icon: '/sprites/fish/jellyfish.webp' },
];

interface MarvelBoosts {
  navigationTable: boolean;
  deepSeaHelm: boolean;
  fullMoon: boolean;
  guardian: boolean;
}

function marvelMultiplier(boosts: MarvelBoosts): number {
  let multiplier = 1;
  if (boosts.navigationTable) multiplier += 1;
  if (boosts.deepSeaHelm) multiplier += 1;
  if (boosts.fullMoon) multiplier += 1;
  if (boosts.guardian) multiplier += 1;
  return multiplier;
}

function MarvelBoostWidget({ boosts, onChange }: { boosts: MarvelBoosts; onChange: (b: MarvelBoosts) => void }) {
  const multiplier = marvelMultiplier(boosts);

  function toggle(key: keyof MarvelBoosts) {
    const next = { ...boosts, [key]: !boosts[key] };
    if (key === 'fullMoon' && !next.fullMoon) next.guardian = false;
    onChange(next);
  }

  return (
    <BoostPanel title="Бусты морских марвелов" status={multiplier > 1 ? `×${multiplier} к шансу` : 'выкл.'}>
      <div className="ref-marvel-boost-widget">
        <label className="ref-marvel-boost-check">
          <input type="checkbox" checked={boosts.navigationTable} onChange={() => toggle('navigationTable')} />
          <img className="ref-marvel-icon" src="/sprites/sfts/navigation_table.webp" alt="" />
          <span>Navigation Table (+100%)</span>
        </label>
        <label className="ref-marvel-boost-check">
          <input type="checkbox" checked={boosts.deepSeaHelm} onChange={() => toggle('deepSeaHelm')} />
          <img className="ref-marvel-icon" src="/sprites/wearables/255.webp" alt="" />
          <span>Deep Sea Helm (+100%)</span>
        </label>
        <label className="ref-marvel-boost-check">
          <input type="checkbox" checked={boosts.fullMoon} onChange={() => toggle('fullMoon')} />
          <span>🌕 Full Moon</span>
        </label>
        <label className="ref-marvel-boost-check ref-marvel-boost-check--nested">
          <input type="checkbox" checked={boosts.guardian} disabled={!boosts.fullMoon} onChange={() => toggle('guardian')} />
          <span>🛡️ Season Guardian (только вместе с Full Moon)</span>
        </label>
        <p className="ref-marvel-boost-total">
          <strong>{multiplier > 1 ? `Множитель: ×${multiplier}` : 'Выберите бонус'}</strong>
        </p>
      </div>
    </BoostPanel>
  );
}

const formatMarvelProbability = (percent: number) =>
  `${percent.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%`;

function MarvelCards({ rows, multiplier, current = false }: { rows: MarvelRow[]; multiplier: number; current?: boolean }) {
  const groups = new Map<string, MarvelRow[]>();
  for (const row of rows) {
    const group = groups.get(row.marvel) ?? [];
    group.push(row);
    groups.set(row.marvel, group);
  }
  return (
    <div className="ref-marvel-cards">
      {[...groups].map(([name, fish]) => (
        <article className="ref-marvel-card" key={name}>
          <div className="ref-marvel-card-head">
            <img className="ref-marvel-card-icon" src={fish[0].marvelIcon} alt="" />
            <div>
              <h4>{name}</h4>
              {current && name === 'Macropinna' && <small>+0,1 Obsidian за сбор в Lava Pit</small>}
              {current && name === 'Manatee' && <small>Талисман главы</small>}
            </div>
          </div>
          <div className="ref-marvel-card-labels" aria-hidden="true"><span>Рыба и наживка</span><span>Шанс фрагмента</span></div>
          <ul className="ref-marvel-fish-list">
            {[...fish].sort((a, b) => b.odds - a.odds).map((row) => {
              const chance = Math.min(row.odds * multiplier, 100);
              const baits = guaranteedBaitsFor(row.fish);
              return (
                <li className="ref-marvel-fish-row" key={row.fish}>
                  <div className="ref-marvel-catch">
                    <span className="ref-marvel-fish-name"><img className="ref-marvel-icon" src={row.fishIcon} alt="" />{row.fish}</span>
                    <div className="ref-marvel-fish-baits">
                      {baits.length > 0 ? baits.map((bait) => (
                        <span className="ref-marvel-bait" key={bait} title={`Гарантирующая наживка: ${bait}`}>
                          <img src={GUARANTEED_INFO[bait].icon} alt="" />{bait}
                        </span>
                      )) : <small>Без гарантии улова</small>}
                    </div>
                  </div>
                  <span className="ref-marvel-fish-odds">
                    <strong className={multiplier > 1 ? 'ref-marvel-odds--boosted' : undefined}>
                      {formatMarvelProbability(chance)}
                    </strong>
                    {multiplier > 1 && <small>база {formatMarvelProbability(row.odds)}</small>}
                  </span>
                </li>
              );
            })}
          </ul>
        </article>
      ))}
    </div>
  );
}

function MarvelsSection() {
  const [boosts, setBoosts] = useFarmSetting<MarvelBoosts>('marvels',{navigationTable:false,deepSeaHelm:false,fullMoon:false,guardian:false},marvelsFromFarm);
  const multiplier = marvelMultiplier(boosts);

  return (
    <section className="ref-section ref-marvel-section">
      <div className="ref-marvel-intro">
        <p>Наживка гарантирует рыбу, но не фрагмент карты. На одного марвела нужно <strong>9 фрагментов</strong>.</p>
        <MarvelBoostWidget boosts={boosts} onChange={setBoosts} />
      </div>
      <div className="ref-marvel-current">
        <small>Глава</small>
        <h3>Cave Dwellers</h3>
      </div>
      <MarvelCards rows={CURRENT_CHAPTER_MARVELS} multiplier={multiplier} current />

      <div className="ref-accordion-list">
        <details className="ref-accordion">
          <summary className="ref-accordion-summary">
            Базовые марвелы (доступны постоянно)
            <span className="ref-accordion-count">{BASE_MARVELS.length / 2} марвелов</span>
          </summary>
          <div className="ref-accordion-body">
            <MarvelCards rows={BASE_MARVELS} multiplier={multiplier} />
          </div>
        </details>

        <details className="gc-ref-explainer"><summary>Архив прошлых глав</summary>
        <details className="ref-accordion">
          <summary className="ref-accordion-summary">
            Марвелы прошлой главы — Ascension Age
            <span className="ref-accordion-count">{new Set(PREVIOUS_CHAPTER_MARVELS.map((r) => r.marvel)).size} марвела</span>
          </summary>
          <div className="ref-accordion-body">
            <MarvelCards rows={PREVIOUS_CHAPTER_MARVELS} multiplier={multiplier} />
          </div>
        </details>

        <details className="ref-accordion">
          <summary className="ref-accordion-summary">
            Марвелы прошлых глав: Salt Awakening
          </summary>
          <div className="ref-accordion-body">
            <MarvelCards rows={SALT_AWAKENING_MARVELS} multiplier={multiplier} />
          </div>
        </details>

        <details className="ref-accordion">
          <summary className="ref-accordion-summary">
            Марвелы прошлых глав: Crabs and Traps
          </summary>
          <div className="ref-accordion-body">
            <MarvelCards rows={CRABS_AND_TRAPS_MARVELS} multiplier={multiplier} />
          </div>
        </details>

        <details className="ref-accordion">
          <summary className="ref-accordion-summary">
            Марвелы прошлых глав: Paw Prints
          </summary>
          <div className="ref-accordion-body">
            <MarvelCards rows={PAW_PRINTS_MARVELS} multiplier={multiplier} />
          </div>
        </details>

        <details className="ref-accordion">
          <summary className="ref-accordion-summary">
            Архив (данные не сохранились)
          </summary>
          <div className="ref-accordion-body">
            <p className="ref-section-desc">
              Эти марвелы тоже привязаны к главам, но триггеры и точные шансы дропа фрагментов для
              них в текущей версии игры больше не хранятся — их главы уже завершились раньше, и
              данные были вычищены из кода.
            </p>
            <div className="ref-bait-fish">
              {ARCHIVED_MARVELS.map((m) => (
                <span className="ref-fish-chip" key={m.marvel}>
                  <img className="ref-marvel-icon" src={m.icon} alt="" />
                  {m.marvel}
                </span>
              ))}
            </div>
          </div>
        </details>
        </details>
      </div>
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Марвелы (Marine Marvels) — самые редкие виды рыбы в игре. Ни один марвел не ловится
        напрямую удочкой — чтобы его получить, нужно случайно найти все 9 фрагментов карты, ловя
        определённую обычную рыбу. Часть марвелов доступна постоянно ("базовые"), часть привязана
        к текущей или прошлой сюжетной главе.
      </p>
      <p className="ref-section-desc">
        Для каждого марвела есть одна или несколько триггерных рыб — обычных видов, которые вы
        ловите как всегда. При каждой поимке такой рыбы есть шанс получить фрагмент карты нужного
        марвела; когда собраны все 9, марвела можно забрать. Шанс относится именно к дропу
        фрагмента после успешной поимки рыбы, а не к шансу поймать саму рыбу.
      </p>
      <p className="ref-section-desc">
        Прямых бустов, повышающих шанс поимки самой рыбы, нет — все бусты влияют на шанс дропа
        фрагмента карты после того, как рыба уже поймана: <strong>Navigation Table</strong>{' '}
        (коллекционный предмет, +100%), <strong>Deep Sea Helm</strong> (корона за milestone Deep
        Sea Diver, +100%), 🌕 <strong>Full Moon</strong> (календарное событие раз в месяц) и{' '}
        🛡️ <strong>Season Guardian</strong> (усиливает Full Moon в свой сезон, недоступен без
        активного события).
      </p>
      </details>
    </section>
  );
}

function FoodSection() {
  return (
    <section className="ref-section">
      <FoodCatalogTable />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Вся еда, которую можно приготовить в игре, разбита по кухням: <strong>Fire Pit</strong>,{' '}
        <strong>Kitchen</strong>, <strong>Bakery</strong>, <strong>Deli</strong> и{' '}
        <strong>Smoothie Shack</strong>. Для каждого блюда показаны опыт, время готовки и нужные
        ингредиенты. Отдельная вкладка <strong>Рыба</strong> — сырую рыбу можно съесть сразу без
        готовки, а после соления в Aging Shed она даёт заметно больше опыта (подробности — в
        статье «Соление рыбы»).
      </p>
      <p className="ref-section-desc">
        Откройте «Настроить бусты», чтобы посмотреть, как навыки, предметы и масло в здании
        меняют время готовки и получаемый опыт. Таблица пересчитывается сразу. Буст от масла зависит от конкретного
        здания (Swift Sizzle/Turbo Fry/Fry Frenzy повышают процент по рангу для Fire Pit/Kitchen/
        Deli — у Bakery и Smoothie Shack фиксированный процент без скилла).
      </p>
      </details>
    </section>
  );
}

function ToolsSection() {
  return (
    <section className="ref-section">
      <ToolCostCalculator />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Сколько монет и ресурсов уходит на инструменты: топоры и кирки в <strong>Workbench</strong>,
        удочки, ловушки, грабли для соли, а также лопата и бур для раскопок. Укажите нужное количество — внизу появится итог по монетам, ресурсам и их
        примерной рыночной стоимости во Flower (по floor-ценам маркетплейса).
      </p>
      <p className="ref-section-desc">
        Скидки складываются умножением, как в игре: например, Frugal Miner ранга 3 (×0.6) и бейдж
        Artist (×0.9) дают кирку за 20 × 0.6 × 0.9 = 10.8 монет. Навык <strong>Oil Rig</strong>{' '}
        меняет рецепт Oil Drill — шерсть вместо кожи. Нефть на маркетплейсе не продаётся, поэтому
        для Sand Drill она считается по себестоимости добычи (блок под таблицей). «Запас» под названием — сколько штук магазин
        продаёт за одно пополнение; навыки More Axes и More Picks его увеличивают.
      </p>
      </details>
    </section>
  );
}

function CoinRateSection() {
  return (
    <section className="ref-section">
      <CoinRateTable />
      <details className="gc-ref-explainer"><summary>Как считается курс</summary>
        <p>Курс равен цене у Бетти, делённой на минимальную цену лота. Берём среднее по трём лучшим результатам. Это ориентир до комиссии; фактическая цена зависит от доступных лотов и объёма покупки. Coin Swindler влияет только на урожай.</p>
      </details>
    </section>
  );
}

function CompostSection() {
  return (
    <section className="ref-section">
      <ComposterCosts />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Компостер перерабатывает урожай, фрукты и яйца в компост и червей. <strong>Компост</strong>{' '}
        улучшает грядки и плодовые деревья, а <strong>черви</strong> — наживка для рыбалки (см.
        раздел «Рыбалка»). Для запуска нужен набор предметов, который зависит от сезона года
        в игре, поэтому ниже все четыре сезона. Цена — по рыночным ценам ингредиентов; у самого
        компоста и червей рыночной цены нет, и запуск даёт оба продукта сразу, поэтому цена одной
        штуки приведена условно: если считать, что запуск делался ради компоста, и если ради червя.
      </p>
      </details>
    </section>
  );
}

function FermentationSection() {
  return (
    <section className="ref-section">
      <FermentationRecipes />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        В <strong>Aging Shed</strong> три стойки. Здесь — две из них: <strong>ферментация</strong> (маринады из
        урожая и соли, соль из отходов, теплица Greenhouse Glow/Goodie, смеси для грядок и наживки из
        выдержанной рыбы) и <strong>специи</strong> (Refined Salt, Salt Lick, Honey Treat, Truffle Seasoning).
        Выдержка самой рыбы — в разделе «Еда и готовка». Слотов на каждой стойке по одному на уровень
        Aging Shed, максимум 6.
      </p>
      <p className="ref-section-desc">
        Цена — по floor-ценам ингредиентов; предметы без рынка (маринады, Refined Salt) считаются по
        себестоимости рецепта (значок «≈»), Crab — по цене продажи Бетти. Бусты включаются на панели ниже.
        <strong> Ager</strong> умножает и выход, и расход, поэтому цена штуки не меняется, зато слот даёт
        больше за то же время; Astrolabe и Refiner показаны в среднем (математическое ожидание), а Refiner
        работает только для Refined Salt. Наживка из выдержанной рыбы: берётся самая дешёвая по соли рыба
        ранга, а Prime Aged рыба даёт вдвое больше наживки при той же цене рецепта.
      </p>
      </details>
    </section>
  );
}

function AnimalsSection() {
  return (
    <section className="ref-section">
      <AnimalsCalculator />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Куры живут в <strong>Hen House</strong>, коровы и овцы — в <strong>Barn</strong>, свиньи — в{' '}
        <strong>Pigpen</strong>. Цикл у всех одинаковый: после сбора продукции животное спит (база 24 ч), во сне его
        можно погладить два раза — после первой и второй трети сна, а проснувшись, оно съедает столько порций
        любимого корма, сколько нужно до следующего уровня, и даёт продукцию нового уровня. На 15-м уровне цикл —
        один «круг» опыта последнего уровня.
      </p>
      <p className="ref-section-desc">
        <strong>Поглаживания</strong> тоже дают опыт и экономят корм. Чем гладить, животное выбирает случайно:
        Petting Hand, Brush или Music Box, и с уровнем растёт шанс на инструменты дороже. Поэтому опыт за
        поглаживание считается средним по шансам уровня (инструменты не тратятся). Если гладить некогда, поставьте
        0 или 1. Порции корма — тоже среднее: лишний опыт не сгорает, а переходит в следующий цикл. Цена корма — по
        floor ингредиентов (Kernel Blend = Corn, Hay = Wheat, NutriBarley = Barley, Mixed Grain = все три),
        помои для свиней — самый дешёвый по рынку вариант из списка. Omnifeed даёт столько же опыта, сколько
        любимый корм, и стоит 1 Gem — цена гема считается по выбранному паку (по умолчанию 15 500 за $129,99, можно
        учесть скидку 20% за оплату Flower) и текущему курсу Flower.
        Лакомства из стойки специй считаются по себестоимости рецепта, делённой на число сборов, которое они
        держатся. Бад засчитывается один — лучший (тип Retreat, стебель Egg Head, множитель ауры). Шанс
        Buckaroo (двойной сбор) бросает сервер, поэтому его нужно указать самому. Не учтены болезни (шанс тоже
        решает сервер; лечение — 1 Barn Delight).
      </p>
      </details>
    </section>
  );
}

function FlowerSection() {
  return (
    <section className="ref-section">
      <FlowerRecipes />
      <details className="gc-ref-explainer"><summary>Как это работает</summary>
      <p className="ref-section-desc">
        Цветы растут на грядках для цветов из семян и скрещиваются: к семени добавляется один предмет
        (урожай, фрукт или другой цветок), и от него зависит, какой цветок вырастет. Ниже у каждого
        семени — все цветы и предметы, из которых они получаются; самый дешёвый вариант выделен. Цветы
        на маркетплейсе не продаются, поэтому цена цветка — себестоимость: семя (монеты по курсу монет) +
        самый дешёвый предмет скрещивания; урожай и фрукты — по floor, а если предмет сам цветок — по его
        себестоимости, и так по цепочке (значок «≈»). Себестоимость одного цветка = (семя + предмет скрещивания)
        ÷ ожидаемый выход за посадку. Бусты урожая, цены семян и времени роста включаются на панели ниже
        (по умолчанию выключены). В каждой строке 💰 — самый дешёвый рецепт, ⚡ — самый быстрый; справа их
        себестоимость и время до готового цветка. Если предмет скрещивания сам цветок, его сначала нужно
        вырастить: у такого рецепта стоит «+N» — сколько дней это добавляет, и время складывается по
        цепочке; клик по названию цветка-ингредиента ведёт к его рецепту. Рецепты, где цветок-ингредиент растёт дольше 3 дней, скрыты (кнопка «+N долгих» или галочка «Показывать долгие рецепты»); самый дешёвый и самый быстрый видны всегда. Бледные рецепты проигрывают другому и по цене, и по времени — брать их нет смысла.
        Переключатель меняет порядок рецептов в строке: сначала быстрые (по умолчанию) или сначала дешёвые. Какой цветок получится из пары
        «семя + предмет», в коде игры не записано — сервер выбирает результат сам, поэтому таблица
        рецептов собрана по данным сообщества и сверена с игрой только по составу предметов и количеству.
      </p>
      </details>
    </section>
  );
}

interface RefSection {
  id: string;
  icon: string;
  label: string;
  Content: () => JSX.Element;
}

const REF_SECTIONS: RefSection[] = [
  { id: 'optimizer', icon: '📊', label: 'Калькулятор фермы', Content: FarmOptimizer },
  { id: 'skills', icon: '🎓', label: 'Навыки', Content: SkillsSection },
  { id: 'chests', icon: '🗝️', label: 'Награды из сундуков', Content: ChestRewards },
  { id: 'expansions', icon: '🌋', label: 'Стоимость расширений', Content: ExpansionTablesSection },
  { id: 'layout', icon: '📐', label: 'Зоны действия и планировка', Content: FarmLayoutPlanner },
  { id: 'tools', icon: '🪓', label: 'Стоимость инструментов', Content: ToolsSection },
  { id: 'coins', icon: '🪙', label: 'Курс монет', Content: CoinRateSection },
  { id: 'prices', icon: '📈', label: 'История цен', Content: RefPriceHistory },
  { id: 'levels', icon: '⭐', label: 'Опыт и Возвышение', Content: LevelsAndAscensionSection },
  { id: 'bait', icon: '🎣', label: 'Рыбалка', Content: BaitFishSection },
  { id: 'cave', icon: '⛏️', label: 'Пещера и торговец', Content: CaveReference },
  { id: 'digging', icon: '⛏️', label: 'Раскопки', Content: DiggingReference },
  { id: 'crustaceans', icon: '🦀', label: 'Раки', Content: CrustaceanSection },
  { id: 'compost', icon: '🪱', label: 'Компостер', Content: CompostSection },
  { id: 'potion', icon: '🧪', label: 'Potion Room', Content: PotionReference },
  { id: 'workshop', icon: '🧵', label: 'Мастерская', Content: WorkshopReference },
  { id: 'fermentation', icon: '🫙', label: 'Ферментация и специи', Content: FermentationSection },
  { id: 'crops', icon: '🌾', label: 'Урожай и посадка', Content: CropsReference },
  { id: 'fruits', icon: '🍎', label: 'Фруктовые участки', Content: FruitsReference },
  { id: 'greenhouse', icon: '🌿', label: 'Теплица', Content: GreenhouseReference },
  { id: 'mining', icon: '⛏️', label: 'Добыча ресурсов', Content: MiningReference },
  { id: 'salt', icon: '🧂', label: 'Соляная ферма', Content: SaltReference },
  { id: 'honey', icon: '🍯', label: 'Мёд и пчёлы', Content: HoneyReference },
  { id: 'cropmachine', icon: '⚙️', label: 'Crop Machine', Content: MachineReference },
  { id: 'operations', icon: '📋', label: 'Задания, доставки и запасы', Content: OperationsReference },
  { id: 'deliveries', icon: '🚚', label: 'Экономика доставок', Content: () => <DeliveryAnalytics mode="reference"/> },
  { id: 'animals', icon: '🐔', label: 'Животные', Content: AnimalsSection },
  { id: 'pet-calculator', icon: '🐾', label: 'Питомцы и добыча', Content: PetCalculator },
  { id: 'chapter-race', icon: '🎟️', label: 'Прогноз главы', Content: ChapterRacePlanner },
  { id: 'flowers', icon: '🌸', label: 'Цветы', Content: FlowerSection },
  { id: 'npcgifts', icon: '🎁', label: 'Подарки NPC', Content: NpcGiftSection },
  { id: 'upgrades', icon: '⛏️', label: 'Улучшение ресурсных нод', Content: ResourceUpgradeSection },
  { id: 'obsidian', icon: '🌋', label: 'Обсидиан (Lava Pit)', Content: ObsidianSection },
  { id: 'marvels', icon: '🐋', label: 'Морские марвелы', Content: MarvelsSection },
  { id: 'food', icon: '🍳', label: 'Еда и готовка', Content: FoodSection },
];

function resolveInitialId(ref: string | null | undefined): string {
  return REF_SECTIONS.some((s) => s.id === ref) ? ref! : REF_SECTIONS[0].id;
}

interface ReferenceCatalogProps {
  // Передаётся с сервера (Astro.url.searchParams.get('ref')) — без этого
  // SSR всегда рендерил первую секцию (Навыки), а клиент после гидратации
  // читал ?ref= из window.location и мог тут же переключиться на другую,
  // что React считает hydration mismatch (расхождение SSR/клиент разметки).
  initialRef?: string | null;
}

// Единый список навигации живёт теперь на уровне страницы (codex/index.astro,
// класс .gc-ref-nav-item) — он вперемешку показывает и эти React-таблицы, и
// markdown-статьи коллекции mechanics, поэтому переключение между
// ВСЕМИ пунктами идёт через общий show/hide в <script> той страницы,
// а не через стейт этого компонента. Здесь остаётся только сам стейт "какая
// из таблиц активна" — используется, когда общий сайдбар кликает по одной
// из ref-таблиц; для markdown-пунктов этот компонент просто продолжает
// показывать последнюю выбранную таблицу под капотом, невидимо (родитель
// прячет весь ref-content целиком через CSS).
export default function ReferenceCatalog({ initialRef }: ReferenceCatalogProps) {
  const [activeId, setActiveId] = useState(() => resolveInitialId(initialRef));
  // Таблицы рендерим только после монтирования на клиенте. SSR раньше отдавал
  // дефолтную секцию ("Навыки") целиком — ~210K HTML на каждый просмотр
  // /codex, хотя таблица видна только если открыть вкладку "Справочник".
  // SSR и первый клиентский рендер — пустой контейнер, гидратация без
  // расхождений, таблица появляется сразу после монтирования.
  const [mounted, setMounted] = useState(false);
  const active = REF_SECTIONS.find((s) => s.id === activeId) ?? REF_SECTIONS[0];
  const ActiveContent = active.Content;

  // Слушаем клики по общему сайдбару страницы (data-ref-id) — так внешняя
  // Astro-навигация может переключать таблицу без прямого доступа к стейту.
  useEffect(() => {
    setMounted(true);
    // gc:ref-select мог прилететь ДО гидратации этого острова (клик по
    // сайдбару сразу после открытия вкладки) — синхронизируемся с URL, который
    // страница уже успела обновить через history.replaceState.
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref && REF_SECTIONS.some((s) => s.id === ref)) setActiveId(ref);

    function onRefSelect(e: Event) {
      const id = (e as CustomEvent<string>).detail;
      if (REF_SECTIONS.some((s) => s.id === id)) setActiveId(id);
    }
    window.addEventListener('gc:ref-select', onRefSelect);
    return () => window.removeEventListener('gc:ref-select', onRefSelect);
  }, []);

  return (
    <div className="ref-content">
      {mounted ? <FarmCalculatorProvider live={activeId==="digging"||activeId==="cave"} refreshPurpose={activeId==="digging"||activeId==="cave"?"digging":"normal"} refreshMap={activeId==="cave"?"cave":"digging"}>{activeId!=="prices"&&activeId!=="potion"&&<FarmSettingsBar centralized localRefreshStatus={activeId==="digging"||activeId==="cave"} supported={["optimizer","skills","levels","upgrades","deliveries","operations","expansions","tools","coins","bait","digging","cave","crustaceans","compost","fermentation","workshop","animals","flowers","npcgifts","marvels","food","crops","fruits","greenhouse","mining","salt","honey","cropmachine","obsidian","pet-calculator","chapter-race","layout"].includes(activeId)} statusOnly={activeId==="operations"||activeId==="chapter-race"}/>} {["optimizer","crops","fruits","greenhouse","mining","salt","honey","cropmachine","animals","compost","fermentation","bait","crustaceans","obsidian","cave","operations","food","pet-calculator"].includes(activeId)&&<CalculationConditions modalOnly={activeId==="cave"}/>}<CompactReference.Provider value><ActiveContent /></CompactReference.Provider></FarmCalculatorProvider> : <p className="ref-section-desc" role="status">Загружаем справочник…</p>}
    </div>
  );
}
