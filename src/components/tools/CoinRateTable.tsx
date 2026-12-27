import { useFarmSetting } from '../FarmCalculatorContext';
import { coinsFromFarm } from '../../lib/farm-presets';
import { useState } from 'react';
import { CoinsIcon } from '../ResourceIcon';
import { useItemPrices } from '../../lib/useItemPrices';
import { SKILL_ICONS } from '../../lib/skills';
import type { SkillRank } from '../../lib/toolCosts';
import BoostPanel from '../BoostPanel';
import { CompactPager, useCompactPage } from './CompactPager';
import {
  NO_COIN_SELL_BOOSTS,
  OFFICIAL_COIN_PACKAGES,
  SELLABLE_GROUP_LABELS,
  SELLABLE_PRICE_NAMES,
  coinRateRows,
  coinRateSummary,
  coinSwindlerRanks,
  type CoinSellBoosts,
  type SellableGroup,
} from '../../lib/coinRate';

function formatCoins(n: number): string {
  return n.toLocaleString('ru-RU', { maximumFractionDigits: n < 10 ? 2 : 0 });
}

/** Цена урожая на рынке — доли Flower, держим 2 значащие цифры. */
function formatFloor(n: number): string {
  return n.toLocaleString('ru-RU', { maximumSignificantDigits: 2 });
}

export default function CoinRateTable() {
  const prices = useItemPrices(SELLABLE_PRICE_NAMES);
  const [boosts, setBoosts] = useFarmSetting('coin-rate',NO_COIN_SELL_BOOSTS,coinsFromFarm);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'all' | SellableGroup>('all');

  const rows = prices ? coinRateRows(prices, boosts) : null;
  const summary = rows ? coinRateSummary(rows) : null;
  // Сначала самые выгодные для обмена (больше монет за 1 Flower), без цены — в конце.
  const sorted = rows
    ? [...rows].sort((a, b) => (b.coinsPerFlower ?? -1) - (a.coinsPerFlower ?? -1))
    : null;
  const normalizedQuery = query.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
  const filtered = (sorted ?? []).filter(({ item }) => (group === 'all' || group === item.group)
    && [item.name, item.labelRu].some(label => label.toLocaleLowerCase('ru').replace(/ё/g, 'е').includes(normalizedQuery)));
  const pager = useCompactPage(filtered, 8, 5);

  const swindlerRanks = coinSwindlerRanks();
  const bestOfficialRate = Math.max(...OFFICIAL_COIN_PACKAGES.map((p) => p.coins / p.flower));

  return (
    <div className="ref-coin-calc">
      <div className="gc-ref-stat-grid" aria-label="Сравнение курса монет">
        <div className="gc-ref-stat gc-ref-stat--primary">
          <span>Купить на рынке, продать Бетти</span>
          <strong>{summary == null ? '…' : summary.rate == null ? '—' : `≈ ${formatCoins(summary.rate)}`}</strong>
          <small>{summary == null ? 'Загружаем цены' : summary.rate == null ? 'Нет рыночных данных' : 'Монет за 1 Flower · до комиссии'}</small>
        </div>
        <div className="gc-ref-stat"><span>Обмен в игре</span><strong>до {formatCoins(bestOfficialRate)}</strong><small>Монет за 1 Flower · лучший пакет</small></div>
      </div>
      {!!summary?.top.length && <section className="gc-ref-top">
        <h3>На чём считается курс</h3>
        <ol>{summary.top.map(r => <li key={r.item.name}>
          <img src={r.item.icon} alt="" /><span>{r.item.name}</span><b>{formatCoins(r.coinsPerFlower!)}</b>
        </li>)}</ol>
      </section>}
      <details className="gc-ref-explainer"><summary>Пакеты обменника</summary><p>
        {OFFICIAL_COIN_PACKAGES.map(p => `${p.flower} Flower за ${formatCoins(p.coins)} монет`).join(' · ')}
      </p></details>
      <BoostPanel title="Бусты курса" status={[boosts.coinSwindler ? `Coin Swindler, ранг ${boosts.coinSwindler}` : '', boosts.greenThumbLegacy ? 'Green Thumb' : ''].filter(Boolean).join(', ') || 'выкл.'}>
        <div className="ref-marvel-boost-widget">
          <div className="ref-food-boost-checks">
            <label className="ref-marvel-boost-check">
              {SKILL_ICONS['Coin Swindler'] && (
                <img src={SKILL_ICONS['Coin Swindler']} alt="" className="ref-marvel-icon ref-food-icon--sm" />
              )}
              <span>
                Coin Swindler <span className="ref-price-hint">(урожай)</span>
              </span>
              <select
                value={boosts.coinSwindler}
                onChange={(e) => setBoosts((b) => ({ ...b, coinSwindler: Number(e.target.value) as SkillRank }))}
                className="ref-food-rank-select"
              >
                <option value={0}>выкл</option>
                {swindlerRanks.map((r, i) => (
                  <option key={i} value={i + 1}>
                    ранг {i + 1} · +{Math.round(r * 100)}%
                  </option>
                ))}
              </select>
            </label>
            <label className="ref-marvel-boost-check">
              <input
                type="checkbox"
                checked={boosts.greenThumbLegacy}
                onChange={(e) => setBoosts((b) => ({ ...b, greenThumbLegacy: e.target.checked }))}
              />
              <img src="/sprites/skills/land/crops/green_thumb_LE.png" alt="" className="ref-marvel-icon ref-food-icon--sm" />
              <span>
                Green Thumb <span className="ref-price-hint">(старый навык в инвентаре, +5% за урожай)</span>
              </span>
            </label>
          </div>
        </div>
      </BoostPanel>

      <section className="ref-coin-list" aria-label="Сравнение всех предметов">
      <div className="ref-coin-list-heading"><h3>Сравнение всех предметов</h3><span aria-live="polite">{sorted ? `${filtered.length} из ${sorted.length}` : 'Загружаем цены'}</span></div>
      <div className="ref-coin-filters">
        <label><span>Поиск предмета</span><input type="search" value={query} placeholder="Например, морковь или carrot" onChange={event => { setQuery(event.target.value); pager.setPage(0); }} /></label>
        <label><span>Категория</span><select value={group} onChange={event => { setGroup(event.target.value as 'all' | SellableGroup); pager.setPage(0); }}><option value="all">Все предметы</option>{Object.entries(SELLABLE_GROUP_LABELS).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      </div>
      <div className="ref-table-wrap">
        <table className="ref-table ref-coin-table">
          <thead>
            <tr>
              <th>Предмет</th>
              <th>Бетти, монет</th>
              <th>Рынок, Flower</th>
              <th>Монет за 1 Flower</th>
            </tr>
          </thead>
          <tbody>
            {sorted == null ? (
              <tr>
                <td colSpan={4}>…</td>
              </tr>
            ) : !filtered.length ? (
              <tr><td colSpan={4}>Ничего не найдено</td></tr>
            ) : (
              pager.items.map((r) => {
                // Подсвечиваем предметы, из которых посчитан курс.
                const inRate = summary?.top.includes(r) ?? false;
                return (
                  <tr key={r.item.name} className={inRate ? 'ref-coin-row--best' : undefined}>
                    <td className="ref-table-name">
                      <span className="ref-tool-name">
                        <img src={r.item.icon} alt="" className="ref-tool-icon" />
                        <span>
                          {r.item.name}
                          <span className="ref-tool-sub">
                            {r.item.labelRu} · {SELLABLE_GROUP_LABELS[r.item.group].toLowerCase()}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="ref-coin-cell--betty">
                      <span className="ref-resource-chip">
                        <CoinsIcon />
                        {formatCoins(r.betty)}
                      </span>
                    </td>
                    <td className="ref-coin-cell--floor">
                      {r.floor == null ? 'нет данных' : (
                        <span className="ref-flower-compact">
                          {formatFloor(r.floor)}{' '}
                          <img className="ref-recipe-icon" src="/sprites/icons/flower_token.webp" alt="Flower" />
                        </span>
                      )}
                    </td>
                    <td className={`ref-coin-cell--rate${inRate ? ' ref-coin-rate--good' : ''}`}>
                      {r.coinsPerFlower == null ? '—' : formatCoins(r.coinsPerFlower)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <CompactPager {...pager} />
      </section>
    </div>
  );
}
