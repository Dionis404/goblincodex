import { useEffect, useState } from 'react';
import { GEM_USD, SUPPLY_EXPONENT, SUPPLY_REFERENCE } from '../lib/auctionTiers';
import { pluralRu } from '../lib/formatRelativeTime';
import './AuctionTiers.css';

interface Boost {
  labelType: string;
  text: string;
}

interface TopRange {
  from: number;
  to: number;
}

interface TierRow {
  name: string;
  type: 'collectible' | 'wearable' | 'nft';
  tier: number;
  supply: number;
  drops: number;
  priceUsd: number;
  source: 'market' | 'auction';
  marketUsd: number | null;
  marketFlower: number | null;
  auctionUsd: number | null;
  auctionFlower: number | null;
  auctionGems: number | null;
  auctionFlowerWinners: number;
  auctionGemWinners: number;
  winners: number;
  multiplier: number;
  score: number;
  ticketSupply: number;
  ticket: string | null;
  topRange: TopRange | null;
  sprite: string | null;
  boosts: Boost[];
}

interface PendingItem {
  name: string;
  type: 'collectible' | 'wearable' | 'nft';
  supply: number;
  firstStart: number;
  ticketSupply: number;
  ticketDrops: number;
  ticket: string | null;
  prelimTier: number | null;
  boost: boolean;
  topRange: TopRange | null;
  sprite: string | null;
  boosts: Boost[];
}

interface Payload {
  chapterName: string | null;
  chapterOrder?: number;
  rows: TierRow[];
  pending: PendingItem[];
  auctionsTotal: number;
  auctionsEnded: number;
  flowerRateNow: number | null;
  statsReadyAt: number | null;
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: Payload };

const TYPE_ICON = { collectible: '📦', wearable: '👕', nft: '🐾' } as const;

const usd = (v: number | null) =>
  v == null ? '—' : `$${v.toLocaleString('ru-RU', { minimumFractionDigits: v < 10 ? 2 : 0, maximumFractionDigits: v < 10 ? 2 : 0 })}`;
const num = (v: number | null, digits = 0) =>
  v == null ? '—' : v.toLocaleString('ru-RU', { maximumFractionDigits: digits });
const date = (ms: number) => new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const drops = (n: number) => `${n} ${pluralRu(n, 'дроп', 'дропа', 'дропов')}`;
const pieces = (n: number) => `${num(n)} ${pluralRu(n, 'штука', 'штуки', 'штук')}`;
const bids = (n: number) => `${n} ${pluralRu(n, 'ставка', 'ставки', 'ставок')}`;
const place = (r: TopRange) => (r.from === r.to ? `${r.from}` : `${r.from}–${r.to}`);

function Boosts({ boosts }: { boosts: Boost[] }) {
  if (boosts.length === 0) return null;
  return (
    <span className="ct-boosts">
      {boosts.map((b, i) => (
        <span key={i}>
          {i > 0 && ' · '}
          <span className={`ct-boost-txt ct-boost-txt--${b.labelType}`}>{b.text}</span>
        </span>
      ))}
    </span>
  );
}

function ItemSprite({ sprite, type, name }: { sprite: string | null; type: TierRow['type']; name: string }) {
  if (!sprite) return <span className="ct-type-icon">{TYPE_ICON[type]}</span>;
  return <img src={`/sprites/${sprite}`} alt={name} loading="lazy" />;
}

export default function AuctionTiers() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [ticketsOnly, setTicketsOnly] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auctions/tiers.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Payload>;
      })
      .then((data) => { if (!cancelled) setState({ status: 'ready', data }); })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    return () => { cancelled = true; };
  }, []);

  if (state.status === 'loading') {
    return <div className="ct-loading">Считаем тиры по ставкам и рынку…</div>;
  }
  if (state.status === 'error' || !state.data.chapterName) {
    return <div className="ct-loading">Не удалось загрузить тиры аукционов.</div>;
  }

  const { rows, pending, auctionsTotal, auctionsEnded, flowerRateNow, statsReadyAt, chapterName, chapterOrder } = state.data;

  const needle = query.trim().toLowerCase();
  const shown = rows.filter(r => (!ticketsOnly || r.ticketSupply > 0) && r.name.toLowerCase().includes(needle));
  const pendingShown = pending.filter(r => (!ticketsOnly || r.ticketSupply > 0) && r.name.toLowerCase().includes(needle));

  return (
    <div className="ct-root">
      <div className="ct-heading">
        <h3>Тиры предметов</h3>
        <p>Оценка ценности и прогноз мест за тикеты. Это не проходная ставка.</p>
      </div>
      <div className="ct-filters">
        <input type="search" aria-label="Найти предмет в тирах" placeholder="Найти предмет..." value={query} onChange={e => setQuery(e.target.value)} />
        <button type="button" aria-pressed={ticketsOnly} onClick={() => setTicketsOnly(v => !v)}>Только за тикеты</button>
      </div>
      <details className="ct-how">
        <summary>Как считается тир</summary>
        <p className="ct-sub">Глава {chapterOrder}: {chapterName} · завершено аукционов: {auctionsEnded} из {auctionsTotal}.
          {flowerRateNow != null && ` Курс Flower: ${usd(flowerRateNow)}.`}
          {statsReadyAt != null && statsReadyAt > Date.now() && ` Ожидаемая дата сбора статистики: ${date(statsReadyAt)}.`}
        </p>
        <ol>
          <li>
            <b>Цена предмета в $.</b> Если предмет уже торгуется на маркетплейсе — его floor в $.
            Если нет — медиана ставок победителей на уже прошедших дропах за Flower и Gem: Flower по
            курсу на момент аукциона, Gem по цене пака (15 500 gems за $129,99, то есть {usd(GEM_USD * 1000)}
            {' '}за 1000 gems). Медиана считается отдельно по каждой валюте — дроп разыгрывается за Flower
            <i> или</i> за Gem, поэтому видны обе цены и число ставок в каждой. Дропы за тикеты главы в цену
            не входят. Питомцы (NFT) оцениваются по
            самому дешёвому питомцу на маркетплейсе — яйцо с аукциона может достаться любой.
          </li>
          <li>
            <b>Поправка на саплай.</b> Чем меньше штук разыграно, тем предмет ценнее:
            цена × ({SUPPLY_REFERENCE} ÷ саплай)<sup>{SUPPLY_EXPONENT}</sup>.
          </li>
          <li>
            <b>Место в топе</b> — на каких местах рейтинга по тикетам главы игрок забирает предмет,
            если все игроки выше разбирают более высокие тиры.
          </li>
        </ol>
        <p className="ct-note">
          Рейтинг пересчитывается по мере прохождения дропов: чем больше ставок, тем точнее цена.
          Полная версия с пояснениями — на странице <a href="/codex/chapter/auction-tiers">тиров аукционов</a>.
        </p>
      </details>

      {shown.length > 0 ? (
        <div className="ct-compare">
          <div className="ct-compare-head" aria-hidden="true">
            <span>Тир</span><span>Предмет</span><span>Всего в лотах</span>
            <span>Оценка</span><span>Прогноз места</span><span></span>
          </div>
          {shown.map(r => (
            <details className="ct-compare-row" key={r.name}>
              <summary>
                <span className={`ct-tier-badge${r.tier <= 3 ? ' ct-tier-badge--top' : ''}`} aria-label={`Тир ${r.tier}`}>{r.tier}</span>
                <span className="ct-item">
                  <ItemSprite sprite={r.sprite} type={r.type} name="" />
                  <strong>{r.name}</strong>
                </span>
                <span className="ct-compare-supply"><strong>{num(r.supply)} шт.</strong><small>{drops(r.drops)}</small></span>
                <span className="ct-compare-price"><strong>{usd(r.priceUsd)}</strong><small>{r.source === 'market' ? 'Рынок' : 'Медиана ставок'}</small></span>
                <span className="ct-compare-place">
                  {r.topRange ? <><strong>{place(r.topRange)}</strong><small>места за тикеты</small></> : <small>не за тикеты</small>}
                </span>
                <span className="ct-compare-toggle" aria-hidden="true"></span>
              </summary>
              <div className="ct-compare-details">
                <Boosts boosts={r.boosts} />
                <dl>
                  <div><dt>Рынок</dt><dd>{usd(r.marketUsd)}{r.marketFlower != null && ` · ${num(r.marketFlower, 2)} Flower`}</dd></div>
                  <div><dt>Медиана ставок</dt><dd>{usd(r.auctionUsd)}</dd>
                    <dd className="ct-hint">{[
                      r.auctionFlower != null ? `${num(r.auctionFlower, 2)} Flower (${bids(r.auctionFlowerWinners)})` : '',
                      r.auctionGems != null ? `${num(r.auctionGems)} Gem (${bids(r.auctionGemWinners)})` : '',
                    ].filter(Boolean).join(' · ')}</dd></div>
                  <div><dt>Поправка на количество</dt><dd>×{num(r.multiplier, 2)}</dd></div>
                  <div><dt>Итоговый балл</dt><dd>{num(r.score, 2)}</dd></div>
                  {r.ticket && r.ticketSupply > 0 && <div><dt>За {r.ticket}</dt><dd>{pieces(r.ticketSupply)}</dd></div>}
                </dl>
              </div>
            </details>
          ))}
        </div>
      ) : pendingShown.length === 0 && (
        <div className="ct-empty">{needle || ticketsOnly ? 'Нет предметов по выбранным фильтрам.' : 'Пока нет данных рынка и завершённых ставок для оценки предметов.'}</div>
      )}

      {pendingShown.length > 0 && (
        <>
          <h3 className="ct-h3">⏳ Предварительный тир</h3>
          <p className="ct-note">
            Цены у этих предметов ещё нет. Место оценено по саплаю дропов за тикеты главы —
            меньше штук за тикеты → выше тир; бонусные выше декора. Настоящий тир появится
            после первого дропа за Flower или Gem.
          </p>
          <ul className="ct-pending">
            {pendingShown.map((p) => (
              <li key={p.name} className="ct-pending-item">
                <span className="ct-tier-badge ct-tier-badge--prelim" title="Предварительный тир">{p.prelimTier ?? '—'}</span>
                <ItemSprite sprite={p.sprite} type={p.type} name={p.name} />
                <span>
                  {p.name}
                  <Boosts boosts={p.boosts} />
                  <span className="ct-hint">
                    {p.boost ? 'бонус' : 'декор'} ·{' '}
                    {p.ticket
                      ? `за ${p.ticket}: ${pieces(p.ticketSupply)} (${drops(p.ticketDrops)})`
                      : 'дропов за тикеты нет'}
                  </span>
                  {p.topRange && <span className="ct-place">место в топе: {place(p.topRange)}</span>}
                  <span className="ct-hint">всего саплай {num(p.supply)} · первый аукцион {date(p.firstStart)}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
