import { useId, useMemo, useRef, useState } from 'react';
import { CompactPager, useCompactPage } from './CompactPager';
import './FishCatalog.css';
import './FlowerRecipes.css';
import '../BoostPanel.css';
import { FlowerAmount, CoinsIcon } from '../ResourceIcon';
import { FLOWER_SEEDS } from '../../lib/flowerData.generated';
import {
  SEED_ORDER,
  flowerIcon,
  flowerPlans,
  formatDays,
  ingredientIcon,
  pickPlan,
  planSteps,
  seedIcon,
  type FlowerBoosts,
  type FlowerPlan,
  type PlanMode,
} from '../../lib/flowers';

const MODES: { key: PlanMode; label: string; hint: string }[] = [
  { key: 'balanced', label: 'Оптимально', hint: 'Баланс цены и времени: из всех стоящих вариантов берётся тот, где «цена × время» меньше всего' },
  { key: 'cheap', label: 'Дешевле всего', hint: 'Минимальная себестоимость, даже если это дольше' },
  { key: 'fast', label: 'Быстрее всего', hint: 'Минимальное время всей цепочки, даже если это дороже' },
];

const MODE_ICON: Record<PlanMode, string> = { balanced: '⚖️', cheap: '💰', fast: '⚡' };

function Summary({ plan }: { plan: FlowerPlan }) {
  return (
    <>
      ≈ <FlowerAmount compact value={plan.cost} /> · {formatDays(plan.days)}
    </>
  );
}

export default function FlowerHelper({
  prices,
  coinRate,
  boosts,
  onJump,
}: {
  prices: Record<string, number | null> | null;
  coinRate: number | null | undefined;
  boosts: FlowerBoosts;
  onJump: (flower: string) => void;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [mode, setMode] = useState<PlanMode>('balanced');
  const [query, setQuery] = useState('');
  const [seedFilter, setSeedFilter] = useState('all');
  const matchingFlowers = SEED_ORDER.flatMap(seed => FLOWER_SEEDS[seed].flowers.map(flower => ({ seed, flower })))
    .filter(({ seed, flower }) => (seedFilter === 'all' || seedFilter === seed) && flower.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const pager = useCompactPage(matchingFlowers, 12, 8);
  const plans = useMemo(() => (prices ? flowerPlans(prices, coinRate, boosts) : null), [prices, coinRate, boosts]);

  const options = target && plans ? plans[target] : [];
  const plan = pickPlan(options, mode);
  const steps = plan && prices ? planSteps(plan, prices, coinRate, boosts) : [];
  const chain = plan?.planting ?? 0;
  // Другие приоритеты; если два приводят к одному плану, показываем их одной кнопкой.
  const alternatives: { modes: PlanMode[]; plan: FlowerPlan }[] = [];
  for (const m of ['balanced', 'cheap', 'fast'] as PlanMode[]) {
    if (m === mode) continue;
    const p = pickPlan(options, m);
    if (!p || p === plan) continue;
    const same = alternatives.find((x) => x.plan === p);
    if (same) same.modes.push(m);
    else alternatives.push({ modes: [m], plan: p });
  }

  return (
    <>
      <details className="ref-boost-disclosure" open>
        <summary className="ref-boost-disclosure-summary">Помощник: подобрать рецепт</summary>
        <div className="ref-flower-picker">
          <div className="ref-flower-picker-filters gc-ref-fields">
            <label>Найти цветок<input type="search" value={query} placeholder="Например, Red Pansy" onChange={event => { setQuery(event.target.value); pager.setPage(0); }} /></label>
            <label>Семя<select value={seedFilter} onChange={event => { setSeedFilter(event.target.value); pager.setPage(0); }}><option value="all">Все семена</option>{SEED_ORDER.map(seed => <option key={seed} value={seed}>{seed}</option>)}</select></label>
            <small aria-live="polite">Найдено: {matchingFlowers.length}</small>
          </div>
          {!matchingFlowers.length && <p className="ref-section-desc">Цветы не найдены.</p>}
          {SEED_ORDER.filter(seed => pager.items.some(entry => entry.seed === seed)).map((seed) => (
            <section className="ref-flower-picker-group" key={seed}>
              <h3 className="ref-flower-picker-seed">
                <img src={seedIcon(seed)} alt="" width="20" height="20" />
                {seed}
              </h3>
              <div className="ref-flower-picker-items">
                {pager.items.filter(entry => entry.seed === seed).map(({ flower }) => (
                  <button
                    key={flower}
                    type="button"
                    className="ref-flower-pick"
                    aria-haspopup="dialog"
                    onClick={() => {
                      setTarget(flower);
                      dialogRef.current?.showModal();
                    }}
                  >
                    <img src={flowerIcon(flower)} alt="" width="24" height="24" />
                    <span>{flower}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
          <CompactPager {...pager} />
        </div>
      </details>

      <dialog className="gc-boost-dialog ref-flower-dialog" ref={dialogRef} aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div className="gc-boost-shell">
          <div className="gc-boost-head">
            <div className="ref-flower-result-head">
              {target && <img src={flowerIcon(target)} alt="" className="ref-flower-result-icon" />}
              <div>
                <small>Рецепт цветка</small>
                <h2 id={titleId}>{target ?? 'Рецепт цветка'}</h2>
              </div>
            </div>
            <button type="button" className="gc-boost-close" aria-label="Закрыть" onClick={() => dialogRef.current?.close()}>×</button>
          </div>

          <div className="ref-flower-sort" role="group" aria-label="Что важнее">
            <span className="ref-price-hint">Что важнее:</span>
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                className={`gc-btn-secondary ref-flower-sort-btn${mode === m.key ? ' ref-flower-sort-btn--on' : ''}`}
                aria-pressed={mode === m.key}
                title={m.hint}
                onClick={() => setMode(m.key)}
              >
                {MODE_ICON[m.key]} {m.label}
              </button>
            ))}
          </div>

          <div className="gc-boost-body">
            {target && (!plans ? (
              <p className="ref-price-hint">Загружаю цены…</p>
            ) : !plan ? (
              <p className="ref-price-hint">Для «{target}» не удалось посчитать рецепт: нет цены на предметы или курса монет.</p>
            ) : (
              <div className="ref-flower-result">
                <p className="ref-price-hint">
                  {MODE_ICON[mode]} {MODES.find((m) => m.key === mode)!.label}: <Summary plan={plan} />
                </p>

                <ol className="ref-flower-steps">
                  {steps.map((s, i) => (
                    <li key={`${s.flower}-${i}`} className="ref-flower-step">
                      <span className="ref-flower-step-n">{i + 1}</span>
                      <span className="ref-flower-step-body">
                        Посадите <strong>{s.seed}</strong>
                        <img src={seedIcon(s.seed)} alt="" className="ref-fish-icon" style={{ width: 18, height: 18 }} />
                        {s.seedFlower != null && (
                          <span className="ref-price-hint">
                            {' '}(<CoinsIcon /> ≈ <FlowerAmount compact value={s.seedFlower} />)
                          </span>
                        )}{' '}
                        и скрестите с{' '}
                        <span className="ref-bait-ing">
                          <img src={ingredientIcon(s.ingredient)} alt="" className="ref-fish-icon" style={{ width: 18, height: 18 }} />
                          <strong>{s.amount > 1 ? `${s.amount}× ` : ''}{s.ingredient}</strong>
                          {s.isFlower && <span className="ref-price-hint"> (цветок из шага {i})</span>}
                          {!s.isFlower && s.ingredientTotal != null && (
                            <span className="ref-price-hint"> <FlowerAmount compact value={s.ingredientTotal} /></span>
                          )}
                        </span>
                        {' · результат: '}
                        <img src={flowerIcon(s.flower)} alt="" className="ref-fish-icon" style={{ width: 18, height: 18 }} />
                        <strong>{s.flower}</strong>
                        <span className="ref-price-hint"> · растёт {formatDays(s.days)}</span>
                      </span>
                    </li>
                  ))}
                </ol>

                <p className="ref-flower-totals">
                  Всего по цепочке: <strong>{formatDays(plan.days)}</strong> · на посадки уйдёт <strong>≈ <FlowerAmount compact value={chain} /></strong>
                  {steps.length > 1 && ' (по одной посадке каждого шага)'}.{' '}
                  <span className="ref-price-hint">
                    Себестоимость одного цветка с учётом выхода ≈ <FlowerAmount compact value={plan.cost} />.
                  </span>
                </p>

                {alternatives.length > 0 && (
                  <div className="ref-flower-alts">
                    <span className="ref-price-hint">Другие варианты:</span>
                    {alternatives.map((a) => (
                      <button key={a.modes.join()} type="button" className="ref-flower-alt" onClick={() => setMode(a.modes[0])}>
                        {a.modes.map((m) => MODE_ICON[m]).join('')} {a.modes.map((m, i) => { const l = MODES.find((x) => x.key === m)!.label; return i === 0 ? l : l.toLowerCase(); }).join(' и ')}: <Summary plan={a.plan} />
                      </button>
                    ))}
                  </div>
                )}
                {options.length > 1 && alternatives.length === 0 && (
                  <p className="ref-price-hint">Для этого цветка один рецепт одновременно самый дешёвый и самый быстрый.</p>
                )}
              </div>
            ))}
          </div>
          <footer className="gc-boost-footer">
            {target && <button type="button" onClick={() => {
              dialogRef.current?.close();
              onJump(target);
            }}>Все рецепты цветка</button>}
            <button type="button" className="gc-boost-done" onClick={() => dialogRef.current?.close()}>Готово</button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
