import React from 'react';
import type { ForecastRow } from '../lib/auction-forecast';

export type AuctionForecastRow = ForecastRow & { sprite:string|null; boosts:string[]; treasuryBalance:number|null; polygonSupply:number|null; mintHeadroom:number|null };
const fmt=(n:number)=>new Intl.NumberFormat('ru-RU').format(n);
const types={wearable:'Одежда',collectible:'Коллекционный',nft:'NFT'};
function forecast(row:AuctionForecastRow,current:number|null) {
  if (row.possibleTeamReserve) return 'Может целиком остаться у разработчиков';
  if (row.lowReturnLikelihood) return 'Малый остаток; возврат на аукцион маловероятен';
  if (!row.pastChapters.length) return 'История возвращений ещё не сформирована';
  if (!row.gaps.length) return 'Повтор пока не зафиксирован';
  if (!row.window) return 'Есть повтор, недостаточно данных о сроке';
  const {from,to}=row.window;
  if (current!==null && to < current) return `Историческое окно до главы ${to} уже прошло`;
  if (current!==null && to === current) return `Исторический ориентир: текущая глава ${to}`;
  const next = current === null ? from : Math.max(current+1,from);
  return `${row.gaps.length===1?'Если повторится интервал':'По прошлым интервалам'}: гл. ${next===to ? to : next+'–'+to}${row.gaps.length===1?' (мало данных)':''}`;
}
export default function AuctionForecastCard({row:r,current}:{row:AuctionForecastRow;current:number|null}) {
  const headroom=typeof r.polygonSupply==='number'&&r.polygonSupply>r.total?'Выше лимита':typeof r.mintHeadroom==='number'?fmt(r.mintHeadroom):'—';
  const treasury=typeof r.treasuryBalance==='number'?fmt(r.treasuryBalance):'—';
  const estimated=r.likelyAvailable.min===r.likelyAvailable.max?fmt(r.likelyAvailable.max):fmt(r.likelyAvailable.min)+'–'+fmt(r.likelyAvailable.max);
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
    <p className={'af-card-status'+(r.lowReturnLikelihood?' af-status-low':r.gaps.length?' af-status-repeat':'')}>
      {r.lowReturnLikelihood?'Возврат маловероятен':r.gaps.length?'Уже возвращался':'Повторы не найдены'}
    </p>
    <details className="af-card-details"><summary>Тираж и история</summary>
      <div className="af-detail-body">
        <p className="af-detail-label">Тираж по данным Polygon и игры</p>
        <dl className="af-detail-grid">
          <div><dt>Выпущено в Polygon</dt><dd>{typeof r.polygonSupply==='number'?fmt(r.polygonSupply):'—'}</dd></div>
          <div><dt>Общий лимит</dt><dd>{fmt(r.total)}</dd></div>
          <div><dt>Выставлено раньше</dt><dd>{fmt(r.ended)}</dd></div>
          <div><dt>Лоты в планах</dt><dd>{fmt(r.upcoming)}</dd></div>
          <div><dt>Остаток по лотам</dt><dd>{fmt(r.remaining)}</dd></div>
          <div><dt>Оценка после резерва</dt><dd>{estimated}</dd></div>
        </dl>
        <div className="af-meter" role="img" aria-label={`Выставлено ${r.ended}, запланировано ${r.upcoming}, лимит ${r.total}`}><i style={{width:100*r.ended/r.total+'%'}}/><i style={{width:100*r.upcoming/r.total+'%'}}/></div>
        <div className={'af-forecast'+(r.gaps.length&&!r.lowReturnLikelihood?' af-repeat':'')}><strong>{r.lowReturnLikelihood?'Низкая вероятность':r.gaps.length?`Повтор: ${r.gaps.length} раз`:'Пока без повторов'}</strong><span>{forecast(r,current)}</span></div>
        <p className="af-detail-label">История по главам</p>
        <ul className="af-history">{r.chapters.map(c=><li key={c.order}><span>Гл. {c.order} · {c.name}</span><b>{fmt(c.supply)} шт.</b>{c.upcoming>0&&<small>в планах {fmt(c.upcoming)}</small>}</li>)}</ul>{!r.chapters.length&&<p>Даты вне известного расписания глав.</p>}
      </div>
    </details>
  </article>;
}
