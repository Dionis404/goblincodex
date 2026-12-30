import React from 'react';
import type { RaffleItemHistory } from '../lib/auction-raffles';
import type { ForecastRow } from '../lib/auction-forecast';

export type AuctionForecastRow = ForecastRow & { sprite:string|null; boosts:string[]; treasuryBalance:number|null; polygonSupply:number|null; mintHeadroom:number|null; outsideTreasury?:number|null; raffleHistory?:RaffleItemHistory|null };
const fmt=(n:number)=>new Intl.NumberFormat('ru-RU').format(n);
const types={wearable:'Одежда',collectible:'Коллекционный',nft:'NFT'};
function historicalInterval(row:AuctionForecastRow) {
  if (!row.gaps.length) return 'В доступной истории повторных появлений нет.';
  const from=Math.min(...row.gaps), to=Math.max(...row.gaps);
  return `Между прошлыми появлениями: ${from===to?from:from+'–'+to} гл.${row.gaps.length===1?' (один наблюдаемый интервал).':'.'} Это не срок следующего появления.`;
}
export default function AuctionForecastCard({row:r}:{row:AuctionForecastRow}) {
  const headroom=typeof r.polygonSupply==='number'&&r.polygonSupply>r.total?'Выше лимита':typeof r.mintHeadroom==='number'?fmt(r.mintHeadroom):'—';
  const outside=typeof r.outsideTreasury==='number'?fmt(r.outsideTreasury):'—';
  const raffle=r.raffleHistory;
  const treasury=typeof r.treasuryBalance==='number'?fmt(r.treasuryBalance):'—';
  return <article className="af-card">
    <div className="af-card-top">
      <div className="af-icon"><img loading="lazy" src={'/sprites/'+(r.sprite??'icons/gem.webp')} alt="" width="42" height="42"/></div>
      <div className="af-card-name"><strong>{r.name==='Pet'?'NFT-питомец (Pet)':r.name}</strong><small>{types[r.type]}{r.legacyOnly?' · Старый архив':''}</small></div>
    </div>
    {!!r.boosts.length&&<p className="af-bonus">{r.boosts.join(' · ')}</p>}
    <div className="af-card-metrics">
      <div className={r.mintHeadroom===0?'af-metric-muted':''}><span>До лимита выпуска</span><strong>{headroom}</strong></div>
      <div className={typeof r.treasuryBalance==='number'&&r.treasuryBalance>0?'af-metric-treasury':''}><span>В казне игры</span><strong>{treasury}</strong></div>
    </div>
    <p className={'af-card-status'+(r.gaps.length?' af-status-repeat':'')}>
      {r.gaps.length?'Уже возвращался':'Повторы не найдены'}{raffle?.events.length?' · Есть в розыгрышах':''}
    </p>
    <details className="af-card-details"><summary>Тираж и история</summary>
      <div className="af-detail-body">
        <p className="af-detail-label">Баланс выпуска</p>
        <dl className="af-detail-grid">
          <div><dt>Выпущено в Polygon</dt><dd>{typeof r.polygonSupply==='number'?fmt(r.polygonSupply)+' / '+fmt(r.total):'—'}</dd></div>
          <div><dt>Вне казны</dt><dd>{outside}</dd></div>
        </dl>
        <p className="af-detail-label">Аукционы</p>
        <dl className="af-detail-grid"><div><dt>Выставлено раньше</dt><dd>{fmt(r.ended)} шт.</dd></div><div><dt>Текущие и будущие лоты</dt><dd>{fmt(r.upcoming)} шт.</dd></div></dl>
        <div className={'af-forecast'+(r.gaps.length?' af-repeat':'')}><strong>{r.gaps.length?`Повторов в истории: ${r.gaps.length}`:'Повторы не найдены'}</strong><span>{historicalInterval(r)}</span></div>
        <p className="af-detail-label">Аукционы по главам</p>
        <ul className="af-history">{r.chapters.map(c=><li key={c.order}><span>Гл. {c.order} · {c.name}</span><b>{fmt(c.supply)} шт.</b>{c.upcoming>0&&<small>в планах {fmt(c.upcoming)}</small>}</li>)}</ul>{!r.chapters.length&&<p>Даты вне известного расписания глав.</p>}
        <section className="af-raffles" aria-label="Розыгрыши"><p className="af-detail-label">Розыгрыши</p>
          {raffle?.events.length?<><dl className="af-detail-grid"><div><dt>Призы в завершившихся</dt><dd>{fmt(raffle.ended)} шт.</dd></div><div><dt>Призы в предстоящих</dt><dd>{fmt(raffle.upcoming)} шт.</dd></div></dl>
          <p className="af-raffle-note">Объявленные призы, не подтверждение получения.</p>
          <details className="af-raffle-dates"><summary>По датам ({raffle.events.length})</summary><ul className="af-history">{raffle.events.map(e=><li key={e.id}><span>{new Date(e.endAt).toLocaleDateString('ru-RU',{timeZone:'UTC'})}{e.chapter!==null?` · гл. ${e.chapter}`:''}{!e.ended?' · запланировано':''}</span><b>{fmt(e.count)} шт.</b></li>)}</ul></details></>:<p className="af-raffle-note">В доступной истории розыгрышей не найден.</p>}
        </section>
      </div>
    </details>
  </article>;
}
