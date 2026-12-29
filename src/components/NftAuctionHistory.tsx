import { useEffect, useState } from 'react';
import { CHAPTERS } from '../lib/chapters';
import { estimateNftAuctionToday, type AuctionAmount, type NftAuctionRecord } from '../lib/nft-auction-history';
import { useMarketFx } from '../lib/useMarketFx';
import type { LegacyAuction } from '../lib/nft-legacy-history';
import type { OpenSeaArchive, OpenSeaSale } from '../lib/nft-opensea-history';

const date = (value: string) => new Date(value).toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const amount = (bid: AuctionAmount[]) => bid.map(x => `${x.amount.toLocaleString('ru-RU', { maximumFractionDigits: 4 })} ${x.currency}`).join(' + ');
const dollars = (x: number) => '$' + x.toLocaleString('ru-RU', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
type Archive = { auctions: NftAuctionRecord[]; truncated: boolean; legacyAuctions?: LegacyAuction[]; opensea?: OpenSeaArchive | null };
const dateTime = (value: string) => new Date(value).toLocaleString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmt = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 8 });

function LegacyAuctions({ rows }: { rows: LegacyAuction[] }) {
  const groups = new Map<number, LegacyAuction[]>();
  for (const row of rows) groups.set(row.chapter, [...(groups.get(row.chapter) ?? []), row]);
  return <div className="bc-legacy-auctions">
    <strong>Исторические аукционы</strong>
    <p>Архив SFL World: расписание и минимальная победная ставка, где она сохранилась.</p>
    {[...groups].map(([chapter, auctions]) => {
      const info = CHAPTERS.find(c => c.order === chapter);
      const withPrice = auctions.filter(a => a.minimum !== null);
      const supply = auctions.reduce((sum, a) => sum + a.supply, 0);
      const sfl = withPrice.filter(a => a.currency === 'SFL');
      const bounds = sfl.length ? [Math.min(...sfl.map(a=>a.minimum!)), Math.max(...sfl.map(a=>a.minimum!))] : null;
      const dollarsKnown = sfl.filter(a=>a.historicalUsd!==null).map(a=>a.historicalUsd!);
      const usdBounds = dollarsKnown.length===sfl.length && dollarsKnown.length ? [Math.min(...dollarsKnown),Math.max(...dollarsKnown)] : null;
      return <details key={chapter} className="bc-auction-group">
        <summary><span>Глава {chapter}: {info?.name ?? 'Архив'}<small className="bc-auction-latest-date">{auctions.length} лотов · {supply} шт. по расписанию</small></span>
          <span className="bc-auction-price">{bounds ? `${fmt(bounds[0])}${bounds[1]!==bounds[0]?`–${fmt(bounds[1])}`:''} SFL` : withPrice.length ? `${withPrice.length}/${auctions.length} со ставками` : 'Ставки неизвестны'}{usdBounds && <small className="bc-auction-latest-date">≈ {dollars(usdBounds[0])}{usdBounds[1]!==usdBounds[0] ? `–${dollars(usdBounds[1])}` : ''}</small>}</span>
        </summary>
        <div className="bc-auction-drops">
          {auctions.map(a => <div className="bc-auction-drop" key={`${a.startAt}:${a.tokenId}`}>
            <div className="bc-auction-drop-head"><strong>{dateTime(a.startAt)} UTC</strong><span>{a.supply} шт.</span></div>
            <div>Валюта / условия: <strong>{a.terms}</strong></div>
            {a.minimum !== null ? <><div>Минимальная победная ставка: <strong>{fmt(a.minimum)} {a.currency}</strong></div>
              {a.historicalUsd !== null && <div className="bc-auction-price">≈ {dollars(a.historicalUsd)} по историческому курсу SFL</div>}</> : <p>Итоговая ставка не найдена.</p>}
          </div>)}
          <p><a className="bc-origin-source" href={`https://sfl.world/info/auctions/s${String(chapter).padStart(2,'0')}`} target="_blank" rel="noopener noreferrer">Источник аукционов: SFL World</a>{withPrice.some(a=>a.historicalUsd!==null) && <> · <a className="bc-origin-source" href="https://api-docs.defillama.com/" target="_blank" rel="noopener noreferrer">Исторический курс: DefiLlama</a></>}</p>
        </div>
      </details>;
    })}
  </div>;
}
function OpenSeaHistory({ history }: { history: OpenSeaArchive }) {
  const first = history.sales[0];
  const renderSale = (sale: OpenSeaSale, index: number) => <div className="bc-auction-drop" key={`${sale.tx}:${index}`}>
    <div className="bc-auction-drop-head"><strong>{dateTime(new Date(sale.t*1000).toISOString())} UTC</strong><a className="bc-origin-source" href={`https://polygonscan.com/tx/${sale.tx}`} target="_blank" rel="noopener noreferrer">Транзакция</a></div>
    <div>{fmt(sale.perItem)} {sale.currency}{sale.quantity>1 ? ` за 1 шт. · продано ${sale.quantity} шт.` : ''}{sale.historicalUsd!==null ? <strong> · ≈ {dollars(sale.historicalUsd)}</strong> : ''}</div>
  </div>;
  return <div className="bc-opensea-history">
    <strong>Продажи OpenSea до игрового рынка</strong>
    <p>Сделки между игроками до 16 декабря 2024 года, не ставки на аукционах.</p>
    <details className="bc-auction-group">
      <summary><span>Первая найденная продажа<small className="bc-auction-latest-date">{date(new Date(first.t*1000).toISOString())} · {history.count} сделок{history.complete ? '' : ' · частичный архив'}</small></span>
        <span className="bc-auction-price">{first.historicalUsd!==null ? `≈ ${dollars(first.historicalUsd)}` : `${fmt(first.perItem)} ${first.currency}`}</span></summary>
      <div className="bc-auction-drops">
        {!history.complete && <p>История пока собрана не полностью.</p>}
        {history.sales.slice(0,20).map(renderSale)}
        {history.sales.length>20 && <details className="bc-auction-group"><summary>Ещё {history.sales.length-20} сделок</summary>{history.sales.slice(20).map(renderSale)}</details>}
        {history.truncated && <p>Показаны первые и последние 100 сделок.</p>}
        <p>USD — примерная стоимость на дату сделки по дневному курсу базового токена. <a className="bc-origin-source" href={history.url} target="_blank" rel="noopener noreferrer">OpenSea</a> · <a className="bc-origin-source" href="https://api-docs.defillama.com/" target="_blank" rel="noopener noreferrer">Курс DefiLlama</a></p>
      </div>
    </details>
  </div>;
}

export function NftAuctionHistory({ name, type, knownAuction }: { name: string; type: string; knownAuction: boolean }) {
  const [state, setState] = useState<Archive | 'error' | null>(null);
  const { rate } = useMarketFx();
  useEffect(() => {
    if (type !== 'wearable' && type !== 'collectible') return;
    const abort = new AbortController();
    setState(null);
    fetch(`/api/auctions/item-history.json?${new URLSearchParams({ name, type })}`, { signal: abort.signal })
      .then(r => { if (!r.ok) throw Error('archive unavailable'); return r.json() as Promise<Archive>; })
      .then(setState).catch(() => { if (!abort.signal.aborted) setState('error'); });
    return () => abort.abort();
  }, [name, type]);
  if (!state || state === 'error') return knownAuction ? <div className="bc-auction-history"><strong>Цена на аукционе</strong><p>{!state ? 'Ищем результаты в архиве…' : 'Архив сейчас недоступен.'}</p></div> : null;
  if (!state.auctions.length && !state.legacyAuctions?.length && !state.opensea) return knownAuction ? <div className="bc-auction-history"><strong>Цена на аукционе</strong><p>Исторические ставки не сохранились в доступном архиве.</p></div> : null;
  const groups = new Map<number, NftAuctionRecord[]>();
  for (const auction of state.auctions) {
    const time = Date.parse(auction.startAt);
    const chapter = CHAPTERS.find(c => Date.parse(c.startDate) <= time && time < Date.parse(c.endDate));
    const key = chapter?.order ?? 0;
    groups.set(key, [...(groups.get(key) ?? []), auction]);
  }
  return <div className="bc-auction-history">
    {state.auctions.length > 0 && <><strong>Цена на аукционе</strong>
    <p>Ставка последнего победителя каждого аукциона, а не цена на рынке.</p>
    {[...groups].map(([key, auctions]) => {
      const chapter = CHAPTERS.find(c => c.order === key);
      const latest = auctions.find(a => a.winning) ?? auctions[0];
      const usdToday = latest.winning && latest.historicalUsd === null ? estimateNftAuctionToday(latest.winning, rate?.usdPerFlower) : null;
      return <details key={key} className="bc-auction-group">
        <summary><span>{chapter ? `Глава ${chapter.order}: ${chapter.name}` : 'Архив'} · {auctions.length} {auctions.length % 10 === 1 && auctions.length % 100 !== 11 ? 'лот' : auctions.length % 10 >= 2 && auctions.length % 10 <= 4 && (auctions.length % 100 < 12 || auctions.length % 100 > 14) ? 'лота' : 'лотов'}<small className="bc-auction-latest-date">{date(latest.endAt)}</small></span>
          <span className="bc-auction-price">{latest.winning ? (latest.historicalUsd !== null ? `≈ ${dollars(latest.historicalUsd)}` : usdToday !== null ? `≈ ${dollars(usdToday)} сегодня` : amount(latest.winning)) : 'Нет ставок'}</span>
        </summary>
        <div className="bc-auction-drops">{auctions.map(a => {
          const estimate = a.winning && a.historicalUsd === null ? estimateNftAuctionToday(a.winning, rate?.usdPerFlower) : null;
          return <div className="bc-auction-drop" key={a.id}>
            <div className="bc-auction-drop-head"><strong>{date(a.endAt)}</strong><span>{a.supply} шт.</span></div>
            {a.winning ? <><div>Ставка победителя №{a.winningRank}: <strong>{amount(a.winning)}</strong></div>
              {a.historicalUsd !== null ? <div className="bc-auction-price">≈ {dollars(a.historicalUsd)} по курсу на дату аукциона</div> : estimate !== null ? <div className="bc-auction-price">≈ {dollars(estimate)} в пересчёте по текущей цене{a.winning.some(b => b.currency === 'Gem') ? ' (Gem: $129,99 / 15 500)' : ''}</div> : <p>Достоверная оценка в $ недоступна.</p>}</>
              : <p>{a.result === 'no-bids' ? 'Участников не было.' : a.result === 'incomplete' ? 'Результаты неполные.' : 'Ставки победителей не сохранились.'}</p>}
            {a.opening.length > 0 && <p>Стартовая ставка: {amount(a.opening)}</p>}
          </div>;
        })}</div>
      </details>;
    })}
    {state.truncated && <p>Показаны 200 последних аукционов.</p>}</>}
    {!!state.legacyAuctions?.length && <LegacyAuctions rows={state.legacyAuctions} />}
    {state.opensea && <OpenSeaHistory history={state.opensea} />}
  </div>;
}
