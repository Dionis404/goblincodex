import FarmNeedsSummary from '../FarmNeedsSummary';
import { useFarmSetting,useFarmCalculator,FarmCalculatorProvider,FarmSettingsBar } from '../FarmCalculatorContext';
import { expansionFromFarm } from '../../lib/farm-presets';
import { useMemo, useState } from 'react';
import '../../styles/calculator.css';
import './ExpansionPlanner.css';
import ResourceIcon, { CoinsIcon, NodeIcon, FlowerAmount } from '../ResourceIcon';
import CoinRateNote from '../CoinRateNote';
import { useCoinRate } from '../../lib/useCoinRate';
import { useOilPrice } from '../../lib/useOilPrice';
import { coinsToFlower } from '../../lib/coinRate';
import { useItemPrices } from '../../lib/useItemPrices';
import ExpansionBoostToggles from '../ExpansionBoostToggles';
import {
  buildStages,
  applyExpansionBoosts,
  NO_EXPANSION_BOOSTS,
  type ExpansionBoosts,
  sumRange,
  sumNodeGains,
  formatDuration,
  islandRange,
  ISLAND_GROUPS_ORDER,
  ISLAND_GROUP_LABELS,
  EXPANSIONS_PER_ASCENSION,
  RESOURCE_LABELS,
  RESOURCE_ORDER,
  EXPANSION_PRICE_NAMES,
  resourcePrice,
  resourcesPrice,
  NODE_LABELS,
  NODE_ORDER,
  nodeGainsForStage,
  ASCENSION_STARTING_EXPANSIONS,
  ascensionIslandName,
  type NodeKey,
  type IslandGroup,
  type Stage,
} from '../../lib/expansions';

function fmt(value: number): string {
  return value.toLocaleString('ru-RU');
}

type IslandChainGroup = Exclude<IslandGroup, 'ascension'>;

type Selection =
  | { kind: 'start' }
  | { kind: 'island'; island: IslandChainGroup; number: number }
  | { kind: 'ascension'; level: number; number: number };

function resolveIndex(sel: Selection, stages: Stage[]): number {
  if (sel.kind === 'start') return -1;
  if (sel.kind === 'island') {
    // "min - 1" — виртуальный пункт "ничего ещё не построено на этом острове":
    // индекс сразу перед первым расширением острова (для Базового это -1, т.е. "с нуля").
    if (sel.number === islandRange(sel.island).min - 1) {
      const firstIndex = stages.findIndex((s) => s.group === sel.island);
      return firstIndex - 1;
    }
    return stages.findIndex((s) => s.group === sel.island && s.number === sel.number);
  }
  // number === 0 — виртуальный пункт "уровень ещё не начат": индекс сразу перед
  // первым расширением этого уровня Возвышения (для уровня 1 это конец Вулкана).
  if (sel.number === 0) {
    const firstIndex = stages.findIndex((s) => s.id === `ascension-${sel.level}-1`);
    return firstIndex - 1;
  }
  return stages.findIndex((s) => s.id === `ascension-${sel.level}-${sel.number}`);
}

function rangeOptions(min: number, max: number): number[] {
  const opts: number[] = [];
  for (let n = min; n <= max; n++) opts.push(n);
  return opts;
}

function StagePicker({ label, value, onChange, allowStart }: {
  label: string;
  value: Selection;
  onChange: (selection: Selection) => void;
  allowStart?: boolean;
}) {
  const group = value.kind === 'island' ? value.island : value.kind;
  const level = value.kind === 'ascension' ? value.level : 1;
  const number = value.kind === 'start' ? 0 : value.number;
  const range = value.kind === 'ascension' ? { min: 1, max: EXPANSIONS_PER_ASCENSION }
    : islandRange(value.kind === 'island' ? value.island : 'basic');
  const min = range.min - (allowStart ? 1 : 0);
  function setGroup(next: IslandGroup | 'start') {
    if (next === 'start') return onChange({ kind: 'start' });
    if (next === 'ascension') return onChange({ kind: 'ascension', level: 1, number: allowStart ? 0 : 1 });
    onChange({ kind: 'island', island: next, number: islandRange(next).min - (allowStart ? 1 : 0) });
  }
  return (
    <div className="gc-exp-pick-controls">
      <select aria-label={`${label}: остров`} value={group} onChange={(e) => setGroup(e.target.value as IslandGroup | 'start')}>
        {allowStart && <option value="start">С нуля</option>}
        {ISLAND_GROUPS_ORDER.map((island) => <option key={island} value={island}>{ISLAND_GROUP_LABELS[island]}</option>)}
        <option value="ascension">Возвышение</option>
      </select>
      {value.kind === 'ascension' && (
        <select aria-label={`${label}: уровень Возвышения`} value={level}
          onChange={(e) => onChange({ ...value, level: Number(e.target.value) })}>
          {rangeOptions(1, 50).map((n) => <option key={n} value={n}>Возвышение {n}</option>)}
        </select>
      )}
      {value.kind !== 'start' && (
        <select aria-label={`${label}: участок`} value={number}
          onChange={(e) => onChange({ ...value, number: Number(e.target.value) })}>
          {rangeOptions(min, range.max).map((n) => (
            <option key={n} value={n}>{n < range.min ? 'Старт острова' : `Участок №${n}`}</option>
          ))}
        </select>
      )}
    </div>
  );
}

// Rectangular spiral as in the game's public land origins (centre, east, north, west, south).
function mapPlots(size: number) {
  const positions = [{ x: 0, y: 0 }];
  const directions = [[1, 0], [0, -1], [-1, 0], [0, 1]];
  let x = 0, y = 0;
  for (let turn = 0; positions.length < size; turn++) {
    const [dx, dy] = directions[turn % directions.length];
    const length = Math.floor(turn / 2) + 1;
    for (let i = 0; i < length && positions.length < size; i++) {
      x += dx;
      y += dy;
      positions.push({ x, y });
    }
  }
  return positions;
}

function ExpansionMap({ side, value, onChange, stages, filter, activeOnPhone }: {
  side: 'from' | 'to';
  value: Selection;
  onChange: (selection: Selection) => void;
  stages: Stage[];
  filter: NodeKey | null;
  activeOnPhone: boolean;
}) {
  const label = side === 'from' ? 'Сейчас' : 'Цель';
  const group = value.kind === 'island' ? value.island : value.kind === 'ascension' ? 'ascension' : 'basic';
  const level = value.kind === 'ascension' ? value.level : 1;
  const selected = value.kind === 'start' ? islandRange('basic').min - 1 : value.number;
  const ascension = group === 'ascension';
  const range = group === 'ascension' ? { min: 1, max: EXPANSIONS_PER_ASCENSION } : islandRange(group);
  const oldPlots = ascension ? ASCENSION_STARTING_EXPANSIONS : 0;
  const legalMin = range.min - (side === 'from' ? 1 : 0);
  const mapStages = new Map(stages.filter((s) => !s.isTransition && s.group === group &&
    (!ascension || s.ascensionLevel === level)).map((s) => [s.number, s]));
  const plots = mapPlots(oldPlots + range.max);
  const minX = Math.min(...plots.map((p) => p.x));
  const minY = Math.min(...plots.map((p) => p.y));
  const cols = Math.max(...plots.map((p) => p.x)) - minX + 1;
  const rows = Math.max(...plots.map((p) => p.y)) - minY + 1;
  const art = ascension ? ascensionIslandName(level) : group;
  const physicalSelected = oldPlots + selected;

  return (
    <section className="gc-exp-map-panel" data-side={side} data-mobile-active={activeOnPhone}>
      <div className="gc-exp-map-head">
        <h3><span aria-hidden="true" />{label}</h3>
        <span className="gc-exp-isle-caption">
          <img src={`/sprites/icons/islands/${art}.webp`} alt="" />
          {ascension ? `Возвышение ${level}` : ISLAND_GROUP_LABELS[group]}
        </span>
      </div>
      <StagePicker label={label} value={value} onChange={onChange} allowStart={side === 'from'} />
      <div className="gc-exp-map" data-island={art} style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
        aspectRatio: `${cols} / ${rows}`,
      }} aria-label={`Карта: ${label.toLowerCase()}`}>
        {plots.map(({ x, y }, index) => {
          const physicalNumber = index + 1;
          const n = physicalNumber - oldPlots;
          const chosen = physicalNumber === physicalSelected;
          const gained = mapStages.get(n);
          const nodes = gained ? nodeGainsForStage(gained) : null;
          const types = NODE_ORDER.filter((key) => !!nodes?.[key]);
          const visibleNodes = filter ? types.filter((key) => key === filter) : types.slice(0, 2);
          const name = n < range.min ? (n === range.min - 1 ? 'Старт острова' : 'Стартовый участок') : `Участок №${n}`;
          const hint = types.map((key) => `${NODE_LABELS[key]} +${nodes?.[key]}`).join(', ');
          const position = { gridColumn: x - minX + 1, gridRow: y - minY + 1 };
          return (
            <button type="button" className="gc-exp-plot" style={position} key={physicalNumber}
              data-owned={physicalNumber <= physicalSelected} data-marked={chosen}
              data-highlight={filter && !!nodes?.[filter] ? true : undefined}
              disabled={n < legalMin} aria-pressed={chosen} aria-label={hint ? `${name}: ${hint}` : name}
              title={hint || name}
              onClick={() => onChange(group === 'ascension'
                ? { kind: 'ascension', level, number: n }
                : { kind: 'island', island: group, number: n })}>
              <span className="gc-exp-plot-index">{n > 0 ? n : '·'}</span>
              {chosen && <span className="gc-exp-plot-pin">{side === 'from' ? 'С' : 'Ц'}</span>}
              {visibleNodes.length > 0 && <span className="gc-exp-plot-nodes" aria-hidden="true">
                {visibleNodes.map((key) => <span key={key}><NodeIcon node={key} />{nodes?.[key]}</span>)}
              </span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

type ExpansionCalculatorProps={embedded?:boolean;sharedBoosts?:ExpansionBoosts;onBoostsChange?:(boosts:ExpansionBoosts)=>void};
export default function ExpansionCalculator(props:ExpansionCalculatorProps){
 const ctx=useFarmCalculator();
 return ctx?<ExpansionCalculatorContent {...props}/>:<FarmCalculatorProvider><FarmSettingsBar/><ExpansionCalculatorContent {...props}/></FarmCalculatorProvider>;
}
function ExpansionCalculatorContent({embedded=false,sharedBoosts,onBoostsChange}:ExpansionCalculatorProps){
  const [from,setFrom]=useFarmSetting<Selection>('expansion-from',embedded?{kind:'island',island:'basic',number:3}:{kind:'start'},s=>{
    if(s.land!==null&&ISLAND_GROUPS_ORDER.includes(s.island as IslandChainGroup)){
      const island=s.island as IslandChainGroup,range=islandRange(island);
      if(Number.isInteger(s.land)&&s.land>=range.min-1&&s.land<=range.max)return {kind:'island',island,number:s.land};
    }
    if(['swamp','spooky','crystal','galaxy','marble'].includes(s.island)&&s.ascension>0&&s.land!==null&&s.land>=ASCENSION_STARTING_EXPANSIONS&&s.land<=ASCENSION_STARTING_EXPANSIONS+EXPANSIONS_PER_ASCENSION)
      return {kind:'ascension',level:s.ascension,number:s.land-ASCENSION_STARTING_EXPANSIONS};
    return embedded?{kind:'island',island:'basic',number:3}:{kind:'start'};
  });
  const [to,setTo]=useFarmSetting<Selection>('expansion-to',embedded?{kind:'island',island:'basic',number:4}:{kind:'island',island:'volcano',number:30},s=>{
    if(s.land!==null&&ISLAND_GROUPS_ORDER.includes(s.island as IslandChainGroup)){
      const island=s.island as IslandChainGroup,range=islandRange(island);
      if(Number.isInteger(s.land)&&s.land>=range.min-1&&s.land<range.max)return {kind:'island',island,number:s.land+1};
      const next=ISLAND_GROUPS_ORDER[ISLAND_GROUPS_ORDER.indexOf(island)+1];
      if(next&&s.land===range.max)return {kind:'island',island:next,number:islandRange(next).min};
      if(island==='volcano'&&s.land===range.max)return {kind:'ascension',level:1,number:1};
    }
    if(['swamp','spooky','crystal','galaxy','marble'].includes(s.island)&&s.ascension>0&&s.land!==null&&s.land>=ASCENSION_STARTING_EXPANSIONS&&s.land<ASCENSION_STARTING_EXPANSIONS+EXPANSIONS_PER_ASCENSION)
      return {kind:'ascension',level:s.ascension,number:s.land-ASCENSION_STARTING_EXPANSIONS+1};
    return {kind:'island',island:'volcano',number:30};
  });
  const [localBoosts, setLocalBoosts] = useFarmSetting('expansion',NO_EXPANSION_BOOSTS,expansionFromFarm);
  const boosts = sharedBoosts ?? localBoosts;
  const setBoosts = onBoostsChange ?? setLocalBoosts;

  const [phoneSide, setPhoneSide] = useState<'from' | 'to'>('to');
  const [filter, setFilter] = useState<NodeKey | null>(null);

  // Из Возвышения нельзя вернуться на остров — если "У меня есть" переключают
  // на Возвышение, "Хочу дойти до" следует за ним на следующий шаг того же уровня.
  function handleFromChange(next: Selection) {
    setFrom(next);
    if (next.kind === 'ascension' && to.kind !== 'ascension') {
      setTo(
        next.number >= EXPANSIONS_PER_ASCENSION
          ? { kind: 'ascension', level: Math.min(next.level + 1, 50), number: EXPANSIONS_PER_ASCENSION }
          : { kind: 'ascension', level: next.level, number: next.number + 1 }
      );
    }
  }

  const maxAscensionLevel = Math.max(
    3,
    from.kind === 'ascension' ? from.level : 0,
    to.kind === 'ascension' ? to.level : 0
  );
  const stages = useMemo(() => buildStages(maxAscensionLevel), [maxAscensionLevel]);

  const fromIndex = resolveIndex(from, stages);
  const toIndex = resolveIndex(to, stages);

  // Стоимость считаем по этапам с учётом бустов; индексы и ноды — по исходным.
  const boostedStages = useMemo(() => applyExpansionBoosts(stages, boosts), [stages, boosts]);
  const total = sumRange(boostedStages, fromIndex, toIndex);
  const prices = useItemPrices(EXPANSION_PRICE_NAMES);
  const { rate: coinRate } = useCoinRate();
  const coinsFlower = coinRate ? coinsToFlower(total.coins, coinRate) : null;
  // Oil не торгуется — по себестоимости добычи без бустов (useOilPrice).
  const oilPrice = useOilPrice();
  const oilFlower = oilPrice ? (total.resources.Oil ?? 0) * oilPrice : 0;
  const validPrice = (value: number | null | undefined) => value != null && Number.isFinite(value) && value > 0;
  const hasPrices = !!prices && Object.values(prices).some(validPrice);
  const completeEstimate = hasPrices && !!prices &&
    !EXPANSION_PRICE_NAMES.some((r) => (total.resources[r] ?? 0) > 0 && !validPrice(prices[r])) &&
    (total.coins <= 0 || validPrice(coinRate)) &&
    (!(total.resources.Oil) || (validPrice(oilPrice) && validPrice(coinRate)));
  const invalidRange = toIndex <= fromIndex;
  const requiredLevel = invalidRange ? 0 : stages[toIndex].cost.level;
  const nodeGains = sumNodeGains(stages, fromIndex, toIndex);
  const nodeEntries = NODE_ORDER.filter((n) => nodeGains[n]);

  return (
    <div className="gc-calc gc-exp-calculator">
      <section className="gc-exp-planner" aria-label="Калькулятор маршрута">
        {!invalidRange && <div className="gc-exp-route-summary" aria-live="polite">
          <div><small>Монеты</small><strong><CoinsIcon /> {fmt(total.coins)}</strong></div>
          <div><small>Ур. бампкина</small><strong>{requiredLevel}</strong></div>
          <div><small>Время</small><strong>{formatDuration(total.seconds)}</strong></div>
          <div><small>Новые участки</small><strong>{total.stagesCount}</strong></div>
        </div>}
        {!invalidRange&&<FarmNeedsSummary resources={total.resources} coins={total.coins}/>}
        <div className="gc-exp-plan-options">
          <ExpansionBoostToggles boosts={boosts} onChange={setBoosts} stages={stages.slice(Math.max(0,fromIndex+1),toIndex+1)}/>
          <details className="gc-exp-node-filter">
            <summary>Подсветить ноды{filter ? `: ${NODE_LABELS[filter]}` : ''}</summary>
            <div className="gc-exp-filter-options">
              {NODE_ORDER.map((key) => <button key={key} type="button" aria-pressed={filter === key}
                onClick={() => setFilter(filter === key ? null : key)}><NodeIcon node={key} />{NODE_LABELS[key]}</button>)}
            </div>
          </details>
        </div>
        <div className="gc-exp-phone-tabs" role="group" aria-label="Карта на телефоне">
          <button type="button" aria-pressed={phoneSide === 'from'} onClick={() => setPhoneSide('from')}>Сейчас</button>
          <button type="button" aria-pressed={phoneSide === 'to'} onClick={() => setPhoneSide('to')}>Цель</button>
        </div>
        <div className="gc-exp-pair">
          <ExpansionMap side="from" value={from} onChange={handleFromChange} stages={stages} activeOnPhone={phoneSide === 'from'} filter={filter} />
          <ExpansionMap side="to" value={to} onChange={setTo} stages={stages} activeOnPhone={phoneSide === 'to'} filter={filter} />
        </div>
        <p className="gc-exp-map-note">Нажми на участок на карте или выбери его из списка. Бусты не меняют цену переходов между островами и уровнями Возвышения.</p>
      </section>

      {invalidRange ? (
        <div className="gc-calc-card">
          <p className="gc-calc-note">
            Целевое расширение должно быть дальше того, что уже есть — выбери другой диапазон.
          </p>
        </div>
      ) : (
        <div className="gc-calc-card">
          <div className="gc-exp-results-grid gc-exp-plan-results">
            <div>
              <h2 className="gc-calc-h2">Итого ресурсов</h2>
              <div className="gc-calc-table-wrap">
                <table className="gc-calc-table">
                  <thead>
                    <tr>
                      <th>Ресурс</th>
                      <th>Количество</th>
                      {hasPrices && <th>Цена</th>}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="gc-calc-res-label">
                        <CoinsIcon />
                        Монеты (Coins)
                      </td>
                      <td className="gc-calc-num">
                        {fmt(total.coins)}
                        {total.transitionCoins > 0 && (
                          <span className="gc-calc-transition-note">
                            переход: {fmt(total.transitionCoins)}
                          </span>
                        )}
                      </td>
                      {hasPrices && (
                        <td className="gc-calc-num">
                          {coinsFlower != null ? <FlowerAmount compact value={coinsFlower} /> : '—'}
                        </td>
                      )}
                    </tr>
                    {RESOURCE_ORDER.filter((r) => total.resources[r]).map((r) => (
                      <tr key={r}>
                        <td className="gc-calc-res-label">
                          <ResourceIcon resource={r} />
                          {RESOURCE_LABELS[r]}
                        </td>
                        <td className="gc-calc-num">
                          {fmt(total.resources[r]!)}
                          {total.transitionResources[r] ? (
                            <span className="gc-calc-transition-note">
                              переход: {fmt(total.transitionResources[r]!)}
                            </span>
                          ) : null}
                        </td>
                        {hasPrices && (
                          <td className="gc-calc-num">
                            {r === 'Oil' && oilPrice
                              ? <FlowerAmount compact value={total.resources.Oil! * oilPrice} />
                              : EXPANSION_PRICE_NAMES.includes(r) && prices?.[r] != null
                                ? <FlowerAmount compact value={resourcePrice(r, total.resources[r]!, prices)} />
                                : '—'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  {hasPrices && (
                    <tfoot>
                      <tr>
                        <td className="gc-calc-res-label">Итого во Flower</td>
                        <td />
                        <td className="gc-calc-num">
                          {completeEstimate && prices ? <FlowerAmount value={resourcesPrice(total.resources, prices) + (coinsFlower ?? 0) + oilFlower} /> : '—'}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              {hasPrices && (
                <p className="gc-calc-note">
                  Цена ресурсов — по текущему floor на маркете. Oil — по себестоимости добычи
                  (без бустов): он не продаётся. Гемы не учтены. Прочерк в итоге означает, что части цен нет.
                </p>
              )}
              {hasPrices && <CoinRateNote rate={coinRate} className="gc-calc-note" />}
              {total.transitionsCount > 0 && (
                <p className="gc-calc-note">
                  <span className="gc-calc-transition-swatch" /> Выделено — часть стоимости, которая
                  приходится на переход между островами/уровнями Возвышения, а не на сами расширения.
                </p>
              )}
            </div>

            <div>
              <h2 className="gc-calc-h2">Ноды при открытии</h2>
              {nodeEntries.length > 0 ? (
                <div className="gc-calc-table-wrap">
                  <table className="gc-calc-table">
                    <thead>
                      <tr>
                        <th>Нода</th>
                        <th>Количество</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nodeEntries.map((n) => (
                        <tr key={n}>
                          <td className="gc-calc-res-label">
                            <NodeIcon node={n} />
                            {NODE_LABELS[n]}
                          </td>
                          <td className="gc-calc-num">{fmt(nodeGains[n]!)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="gc-calc-note">
                  В этом диапазоне новых нод не появится — только переход между островами/уровнями Возвышения.
                </p>
              )}
            </div>


          </div>
        </div>
      )}
    </div>
  );
}
