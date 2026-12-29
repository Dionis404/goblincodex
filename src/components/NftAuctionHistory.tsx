import { useEffect, useState } from 'react';
import { CHAPTERS } from '../lib/chapters';
import { estimateNftAuctionToday, type AuctionAmount, type NftAuctionRecord } from '../lib/nft-auction-history';
import { useMarketFx } from '../lib/useMarketFx';

const date = (value: string) => new Date(value).toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const amount = (bid: AuctionAmount[]) => bid.map(x => `${x.amount.toLocaleString('ru-RU', { maximumFractionDigits: 4 })} ${x.currency}`).join(' + ');
const dollars = (x: number) => '$' + x.toLocaleString('ru-RU', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
type Archive = { auctions: NftAuctionRecord[]; truncated: boolean };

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
  if (!knownAuction && (!state || state === 'error' || !state.auctions.length)) return null;
  if (!state || state === 'error' || !state.auctions.length) return <div className="bc-auction-history">
    <strong>Цена на аукционе</strong>
    <p>{!state ? 'Ищем результаты в архиве…' : state === 'error' ? 'Архив сейчас недоступен.' : 'Исторические ставки не сохранились в доступном архиве.'}</p>
  </div>;
  const groups = new Map<number, NftAuctionRecord[]>();
  for (const auction of state.auctions) {
    const time = Date.parse(auction.startAt);
    const chapter = CHAPTERS.find(c => Date.parse(c.startDate) <= time && time < Date.parse(c.endDate));
    const key = chapter?.order ?? 0;
    groups.set(key, [...(groups.get(key) ?? []), auction]);
  }
  return <div className="bc-auction-history">
    <strong>Цена на аукционе</strong>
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
    {state.truncated && <p>Показаны 200 последних аукционов.</p>}
  </div>;
}
