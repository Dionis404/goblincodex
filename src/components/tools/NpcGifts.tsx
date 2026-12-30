import {nextFriendshipThreshold} from '../../lib/farm-friendship';
import { useFarmSetting,useFarmCalculator } from '../FarmCalculatorContext';
import { blossomFromFarm,flowersFromFarm } from '../../lib/farm-presets';
import { useId, useMemo, useRef, useState } from 'react';
import './FishCatalog.css';
import './FlowerRecipes.css';
import './NpcGifts.css';
import BoostPanel from '../BoostPanel';
import { FlowerAmount } from '../ResourceIcon';
import { useItemPrices } from '../../lib/useItemPrices';
import { useCoinRate } from '../../lib/useCoinRate';
import { SKILL_ICONS } from '../../lib/skills';
import { pluralRu } from '../../lib/formatRelativeTime';
import type { SkillRank } from '../../lib/toolCosts';
import { FLOWER_PRICE_NAMES, NO_FLOWER_BOOSTS, flowerCosts, flowerIcon, flowerTimes, formatDays } from '../../lib/flowers';
import {
  NPC_NAMES,
  bestFor,
  blossomBonus,
  describeGift,
  favoriteFlowers,
  flowersToReach,
  giftRows,
  milestones,
  npcLabel,
  repeatGift,
  repeatStep,
  sortGiftRows,
  type GiftRow,
  type GiftSort,
} from '../../lib/npcGifts';

const SORTS: { key: GiftSort; label: string; hint: string }[] = [
  { key: 'value', label: '💰 Выгоднее всего', hint: 'Больше очков дружбы на 1 Flower себестоимости цветка' },
  { key: 'points', label: '❤️ Больше очков', hint: 'Максимум очков за один цветок' },
  { key: 'fast', label: '⚡ Быстрее всего', hint: 'Цветок, который быстрее вырастить (вся цепочка посадок)' },
];

const TOP_ROWS = 10;

/** Game NPCs are assembled from clothing layers; there are no standalone
 * portraits in the local sprites. Use a labelled monogram instead of a broken
 * image or an unrelated NPC graphic. */
function NpcAvatar({ npc, size = 'sm' }: { npc: string; size?: 'sm' | 'lg' }) {
  return <span aria-hidden="true" className={`ref-npc-avatar ref-npc-avatar--${size} ref-npc-avatar-fallback`}>{npcLabel(npc).slice(0, 1)}</span>;
}
const NPC_CHOICES = NPC_NAMES.slice().sort((a, b) => a.localeCompare(b, 'en'));

function NpcPicker({ selected, onSelect }: { selected: string; onSelect: (npc: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const searchId = useId();
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const matches = NPC_CHOICES.filter((name) => name.includes(term));

  function open() {
    setQuery('');
    dialog.current?.showModal();
    if (window.matchMedia('(pointer: fine)').matches) search.current?.focus();
  }

  return (
    <div className="ref-npc-picker">
      <button ref={trigger} type="button" className="ref-npc-change" aria-haspopup="dialog" onClick={open}>
        Сменить персонажа
      </button>
      <dialog ref={dialog} className="ref-npc-dialog" aria-labelledby={titleId}
        onClose={() => trigger.current?.focus({ preventScroll: true })}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="ref-npc-dialog-inner">
          <div className="ref-npc-dialog-head">
            <h2 id={titleId}>Выбор персонажа</h2>
            <button type="button" className="ref-npc-close" aria-label="Закрыть" onClick={() => dialog.current?.close()}>×</button>
          </div>
          <div className="ref-npc-search">
            <label htmlFor={searchId}>Имя персонажа</label>
            <input id={searchId} ref={search} type="search" autoComplete="off" placeholder="Например, Finley"
              value={query} onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  dialog.current?.close();
                }
              }} />
          </div>
          <div className="ref-npc-options">
            {matches.map((name) => (
              <button key={name} type="button" className="ref-npc-choice" aria-pressed={name === selected}
                onClick={() => { onSelect(name); dialog.current?.close(); }}>
                <NpcAvatar npc={name} />
                <span>{npcLabel(name)}</span>
                {name === selected && <small aria-hidden="true">✓</small>}
              </button>
            ))}
            {!matches.length && <p role="status">Никого не нашли. Попробуйте другое имя.</p>}
          </div>
        </div>
      </dialog>
    </div>
  );
}

const FAVORITE_ICONS = 5;

function fmtValue(v: number | null): string {
  if (v == null) return '—';
  return v.toLocaleString('ru-RU', { maximumFractionDigits: v >= 100 ? 0 : 1 });
}

function FlowerChip({ row, label }: { row: GiftRow; label: string }) {
  return (
    <span className="ref-npc-chip" title={`${row.flower}: ${row.points} очков`}>
      <img src={flowerIcon(row.flower)} alt="" className="ref-fish-icon" style={{ width: 22, height: 22 }} />
      <span>
        <strong>{row.flower}</strong>
        <span className="ref-price-hint"> {label}</span>
      </span>
    </span>
  );
}

export default function NpcGifts() {
  const prices = useItemPrices(FLOWER_PRICE_NAMES);
  const { rate } = useCoinRate();
  const [blossom, setBlossom] = useFarmSetting<SkillRank>('npc-gifts',0,blossomFromFarm);
  const [npc, setNpc] = useState<string>(NPC_NAMES[0]);
  const [sort, setSort] = useState<GiftSort>('value');
  const [showAll, setShowAll] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const ctx=useFarmCalculator(),farm=ctx?.selection.mode==='farm'?ctx.snapshot:null;
  const [pointsByNpc, setPointsByNpc] = useFarmSetting<Record<string, number>>('npc-friendship-points',{},s=>Object.fromEntries(Object.entries(s.friendship??{}).map(([name,value])=>[name,value.points])));
  const [flowerBoosts]=useFarmSetting('flowers',NO_FLOWER_BOOSTS,flowersFromFarm);
  const actualFriendship=farm?.friendship?.[npc];
  const current = pointsByNpc[npc] ?? 0;

  const costs = useMemo(() => (prices ? flowerCosts(prices, rate,flowerBoosts) : null), [prices, rate,flowerBoosts]);
  const times = useMemo(() => flowerTimes(flowerBoosts), [flowerBoosts]);
  const loaded = costs != null;

  // Строки по каждому NPC нужны для обзорной таблицы, поэтому считаем сразу все.
  const byNpc = useMemo(
    () => Object.fromEntries(NPC_NAMES.map((n) => [n, giftRows(n, costs ?? {}, times, blossom)])),
    [costs, times, blossom],
  );

  const rows = byNpc[npc];
  const sorted = sortGiftRows(rows, sort);
  const shown = showAll ? sorted : sorted.slice(0, TOP_ROWS);
  const best = bestFor(rows);
  const giftRow = rows.find((r) => r.flower === chosen) ?? best.value ?? best.points;
  // Запланированные награды — строками; повторяющаяся (бесконечная) одна строка в конце.
  const marks = milestones(npc, 0);
  const lastPlanned = marks.at(-1)?.points ?? 0;
  const repeatReward = repeatGift(npc);
  const step = repeatStep(npc);
  const claimed=actualFriendship?.claimedAtPoints!=null&&actualFriendship.claimedAtPoints<=current?actualFriendship.claimedAtPoints:null;
  const nextTarget=nextFriendshipThreshold(marks.map(m=>m.points),step??null,current,claimed);
  const nextMark=marks.find(m=>m.points===nextTarget);
  const repeatTarget=nextFriendshipThreshold([],step??null,current,claimed===null?null:Math.max(lastPlanned,claimed));
  const repeatLeft=step==null?0:claimed===null?(current>=lastPlanned?step-((current-lastPlanned)%step):step):repeatTarget===null?0:Math.max(0,repeatTarget-current);
  const repeatFlowers=giftRow?flowersToReach(repeatLeft,0,giftRow.points):0;
  const nextGift=nextMark?.gift??repeatReward;
  const remaining=nextTarget===null?null:Math.max(0,nextTarget-current);
  const giftsNeeded = remaining == null || !giftRow ? null : flowersToReach(remaining, 0, giftRow.points);

  function selectNpc(n: string) {
    if (npc === n) return;
    setNpc(n);
    setChosen(null);
    setShowAll(false);
  }

  function pickNpc(n: string) {
    selectNpc(n);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('npc-details')?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' });
  }

  return (
    <div className="ref-npc-calc">
      <BoostPanel title="Бонус навыка" status={blossom > 0 ? `ранг ${blossom}` : 'выкл.'}>
        <div className="ref-marvel-boost-widget">
          <label className="ref-marvel-boost-check">
            {SKILL_ICONS['Blossom Bonding'] && (
              <img src={SKILL_ICONS['Blossom Bonding']} alt="" className="ref-marvel-icon ref-food-icon--sm" />
            )}
            <span>
              Blossom Bonding <span className="ref-price-hint">(+очков за каждый цветок)</span>
            </span>
            <select
              value={blossom}
              onChange={(e) => setBlossom(Number(e.target.value) as SkillRank)}
              className="ref-food-rank-select"
            >
              <option value={0}>выкл</option>
              {[1, 2, 3].map((r) => (
                <option key={r} value={r}>ранг {r} · +{blossomBonus(r as SkillRank)}</option>
              ))}
            </select>
          </label>
        </div>
      </BoostPanel>



      <div className="ref-bait-card ref-npc-details" id="npc-details">
        <div className="ref-comp-head">
          <NpcAvatar key={npc} npc={npc} size="lg" />
          <div>
            <strong className="ref-comp-name">{npcLabel(npc)}</strong>
            <span className="ref-tool-sub">
              {favoriteFlowers(npc).length} любимых цветов · {rows.length} цветов можно подарить
              {blossom > 0 && <> · Blossom Bonding +{blossomBonus(blossom)} к каждому</>}
            </span>
          </div>
          <NpcPicker selected={npc} onSelect={selectNpc} />
        </div>

        <div className="ref-npc-controls">
          <label className="ref-npc-input">
            <span className="ref-price-hint">Сейчас очков дружбы:</span>
            <input
              type="number"
              min={0}
              step={1}
              value={current}
              onChange={(e) => {
                const value = Number(e.target.value);
                const points = Number.isFinite(value) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.trunc(value))) : 0;
                setPointsByNpc((prev) => ({ ...prev, [npc]: points }));
              }}
              className="ref-npc-number"
            />
          </label>
          {farm&&<small className="ref-price-hint">{actualFriendship?current===actualFriendship.points?'Из снимка фермы · '+current+' оч.':'Ручной сценарий · на ферме '+actualFriendship.points: 'Нет данных о дружбе; расчёт условный'}{actualFriendship?.claimedAtPoints!=null&&' · последнее получение на '+actualFriendship.claimedAtPoints+' оч.'}</small>}
          {giftRow && (
            <span className="ref-npc-using">
              Считаем по цветку:{' '}
              <FlowerChip row={giftRow} label={`${giftRow.points} оч.`} />
            </span>
          )}
        </div>

        <section className="ref-npc-next" aria-live="polite">
          <div>
            <small>Ближайшая награда</small>
            <strong>{nextGift && nextTarget != null ? describeGift(nextGift).join(', ') : 'Все награды получены'}</strong>
          </div>
          {remaining != null && <div>
            <small>{remaining===0&&claimed!==null?'Можно забрать':'Осталось'}</small>
            <strong>{remaining.toLocaleString('ru-RU')} оч.{giftsNeeded != null && <> · {giftsNeeded.toLocaleString('ru-RU')} {pluralRu(giftsNeeded, 'цветок', 'цветка', 'цветков')}</>}</strong>
          </div>}
        </section>

        <div className="ref-flower-sort" role="group" aria-label="Порядок цветов">
          <span className="ref-price-hint">Сначала:</span>
          {SORTS.map((o) => (
            <button
              key={o.key}
              type="button"
              className={`gc-btn-secondary ref-flower-sort-btn${sort === o.key ? ' ref-flower-sort-btn--on' : ''}`}
              aria-pressed={sort === o.key}
              title={o.hint}
              onClick={() => setSort(o.key)}
            >
              {o.label}
            </button>
          ))}
        </div>

        <div className="ref-table-wrap">
          <table className="ref-table ref-npc-flowers">
            <thead>
              <tr>
                <th>Цветок</th>
                <th>Очки</th>
                <th>Себестоимость</th>
                <th>Очков на 1 Flower</th>
                <th>Время</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const isBest = best.value?.flower === r.flower;
                return (
                  <tr
                    key={r.flower}
                    className={`ref-npc-flower-row${giftRow?.flower === r.flower ? ' ref-npc-row--on' : ''}`}
                  >
                    <td data-label="Цветок">
                      <button type="button" className="ref-flower-name ref-npc-gift-pick" aria-pressed={giftRow?.flower === r.flower}
                        onClick={() => setChosen(r.flower)} title="Посчитать награды по этому цветку">
                        <img src={flowerIcon(r.flower)} alt="" className="ref-fish-icon" style={{ width: 26, height: 26 }} />
                        <span>{r.flower}</span>
                        {r.bonus > 0 && <span className="ref-npc-love" title="Любимый цветок: бонус к очкам">❤ +{r.bonus}</span>}
                        {isBest && <span title="Самый выгодный для этого NPC">💰</span>}
                      </button>
                    </td>
                    <td data-label="Очки">
                      <strong>{r.points}</strong>
                      <span className="ref-price-hint"> ({r.base}{r.bonus > 0 ? ` +${r.bonus}` : ''}{r.skill > 0 ? ` +${r.skill}` : ''})</span>
                    </td>
                    <td data-label="Себестоимость">{r.cost != null ? <>≈ <FlowerAmount compact value={r.cost} /></> : (loaded ? '—' : '…')}</td>
                    <td data-label="Очков на 1 Flower">{fmtValue(r.value)}</td>
                    <td data-label="Время">{r.days != null ? formatDays(r.days) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sorted.length > TOP_ROWS && (
          <button type="button" className="gc-btn-secondary ref-flower-sort-btn" onClick={() => setShowAll(!showAll)}>
            {showAll ? `Только лучшие ${TOP_ROWS}` : `Показать все ${sorted.length} цветов`}
          </button>
        )}

        <h4 className="ref-npc-h">Награды за дружбу</h4>
        <div className="ref-table-wrap">
          <table className="ref-table ref-npc-rewards">
            <thead>
              <tr>
                <th>Очков</th>
                <th>Награда</th>
                <th>Осталось очков</th>
                <th>Цветков</th>
                <th>Стоимость</th>
              </tr>
            </thead>
            <tbody>
              {marks.map((m, i) => {
                const left = Math.max(0, m.points - current);
                const n = giftRow ? flowersToReach(m.points, current, giftRow.points) : 0;
                const total = giftRow?.cost != null ? n * giftRow.cost : null;
                return (
                  <tr key={`${m.points}-${i}`} className={m.points <= (claimed??current) ? 'ref-npc-reward--done' : undefined}>
                    <td data-label="Очков"><strong>{m.points}</strong></td>
                    <td data-label="Награда">{describeGift(m.gift).join(', ') || '—'}</td>
                    <td data-label="Осталось очков">{left > 0 ? left : claimed!==null&&m.points>claimed?'Можно забрать':'✓'}</td>
                    <td data-label="Цветков">{left > 0 ? n : '—'}</td>
                    <td data-label="Стоимость">{left > 0 && total != null ? <>≈ <FlowerAmount compact value={total} /></> : '—'}</td>
                  </tr>
                );
              })}
              {step != null && repeatReward && (
                <tr className="ref-npc-repeat-row">
                  <td data-label="Очков">
                    <strong>каждые {step}</strong>
                    <span className="ref-price-hint"> (после {lastPlanned}, бесконечно)</span>
                  </td>
                  <td data-label="Награда">{describeGift(repeatReward).join(', ') || '—'}</td>
                  <td data-label="Осталось очков">
                    {repeatLeft}
                    <span className="ref-price-hint">{current >= lastPlanned ? ' до следующей' : ' на каждую'}</span>
                  </td>
                  <td data-label="Цветков">{repeatFlowers}</td>
                  <td data-label="Стоимость">
                    {giftRow?.cost != null ? <>≈ <FlowerAmount compact value={repeatFlowers * giftRow.cost} /></> : '—'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <details className="gc-ref-explainer"><summary>Сравнить всех персонажей</summary>
      <div className="ref-table-wrap">
        <table className="ref-table ref-npc-table">
          <thead>
            <tr>
              <th>NPC</th>
              <th>Любит больше всего</th>
              <th>💰 Выгоднее всего</th>
              <th>❤️ Больше очков</th>
              <th>⚡ Быстрее всего</th>
            </tr>
          </thead>
          <tbody>
            {NPC_NAMES.map((n) => {
              const favs = favoriteFlowers(n);
              const b = bestFor(byNpc[n]);
              return (
                <tr key={n} className={n === npc ? 'ref-npc-row--on' : undefined}>
                  <td data-label="NPC">
                    <span className="ref-npc-who">
                      <NpcAvatar npc={n} />
                      <button type="button" className="ref-npc-name" onClick={() => pickNpc(n)} title="Показать подробности">
                        {npcLabel(n)}
                      </button>
                    </span>
                  </td>
                  <td data-label="Любит больше всего">
                    <span className="ref-npc-favs">
                      {favs.slice(0, FAVORITE_ICONS).map((f) => (
                        <span className="ref-npc-fav" key={f.flower} title={`${f.flower}: +${f.bonus} к очкам`}>
                          <img src={flowerIcon(f.flower)} alt={f.flower} />
                          <b>+{f.bonus}</b>
                        </span>
                      ))}
                      {favs.length > FAVORITE_ICONS && (
                        <button type="button" className="ref-flower-hidden" onClick={() => pickNpc(n)} title="Показать всех любимых">
                          ещё {favs.length - FAVORITE_ICONS}
                        </button>
                      )}
                    </span>
                  </td>
                  <td data-label="Выгоднее всего">
                    {b.value ? <FlowerChip row={b.value} label={`${b.value.points} оч. · ${fmtValue(b.value.value)} оч./Flower`} /> : <span className="ref-price-hint">{loaded ? '—' : '…'}</span>}
                  </td>
                  <td data-label="Больше очков">
                    {b.points && <FlowerChip row={b.points} label={`${b.points.points} оч.`} />}
                  </td>
                  <td data-label="Быстрее всего">
                    {b.fast ? <FlowerChip row={b.fast} label={`${b.fast.points} оч. · ${formatDays(b.fast.days!)}`} /> : <span className="ref-price-hint">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </details>
    </div>
  );
}
