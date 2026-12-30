import { useEffect, useMemo, useState } from 'react';
import type { ForecastRow, analyzeAuctionForecast } from '../lib/auction-forecast';
import './AuctionForecast.css';

type Row = ForecastRow & { sprite:string|null; boosts:string[] };
type Data = Omit<ReturnType<typeof analyzeAuctionForecast>,'rows'> & { rows:Row[] };
const num = new Intl.NumberFormat('ru-RU');
const types = { wearable:'Одежда', collectible:'Коллекционный', nft:'NFT' };
const fmt = (n:number)=>num.format(n);

function forecast(row:Row,current:number|null) {
  if (row.possibleTeamReserve) return 'Может целиком остаться у разработчиков';
  if (!row.pastChapters.length) return 'История возвращений ещё не сформирована';
  if (!row.gaps.length) return 'Повтор пока не зафиксирован';
  if (!row.window) return 'Есть повтор, недостаточно данных о сроке';
  const {from,to}=row.window;
  if (current!==null && to < current) return `Историческое окно до главы ${to} уже прошло`;
  if (current!==null && to === current) return `Исторический ориентир: текущая глава ${to}`;
  const next = current === null ? from : Math.max(current+1,from);
  return `${row.gaps.length===1?'Если повторится интервал':'По прошлым интервалам'}: гл. ${next===to ? to : next+'–'+to}${row.gaps.length===1?' (мало данных)':''}`;
}
export default function AuctionForecast() {
  const [data,setData] = useState<Data|null>(null);
  const [error,setError] = useState(false);
  const [reload,setReload] = useState(0);
  const [filter,setFilter] = useState('potential');
  const [sort,setSort] = useState('return');
  const [search,setSearch] = useState('');
  const [limit,setLimit] = useState(24);
  useEffect(()=>{
    const controller=new AbortController();
    setError(false);
    fetch('/api/auctions/forecast.json',{signal:controller.signal})
      .then(r=>{if(!r.ok)throw Error('fetch');return r.json();})
      .then((r:Data)=>{if(!Array.isArray(r.rows))throw Error('shape');setData(r);})
      .catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[reload]);
  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    const rows=(data?.rows??[]).filter(r=>
      (!q||r.name.toLowerCase().includes(q)||r.boosts.some(b=>b.toLowerCase().includes(q))) &&
      (filter==='all'||(filter==='potential'&&!r.possibleTeamReserve)||(filter==='reserve'&&r.possibleTeamReserve)||(filter==='repeat'&&r.gaps.length>0&&!r.possibleTeamReserve)||(filter==='first'&&!r.gaps.length)||
        (filter==='old'&&r.legacyOnly)||r.type===filter));
    if(sort==='remaining') rows.sort((a,b)=>b.remaining-a.remaining||a.name.localeCompare(b.name));
    if(sort==='last') rows.sort((a,b)=>(a.lastChapter??-1)-(b.lastChapter??-1)||b.remaining-a.remaining);
    if(sort==='name') rows.sort((a,b)=>a.name.localeCompare(b.name));
    return rows;
  },[data,filter,sort,search]);
  useEffect(()=>setLimit(24),[filter,sort,search]);
  if(error&&!data) return <div className="af-empty">Не удалось загрузить тиражи. <button onClick={()=>setReload(x=>x+1)}>Повторить</button></div>;
  if(!data) return <div className="af-empty" role="status">Загружаем историю и лимиты тиражей…</div>;
  const updated=data.updatedAt?new Date(data.updatedAt):null;
  const stale=updated&&Date.now()-updated.getTime()>72*3600_000;
  return <section className="af-root" aria-label="Будущие аукционы">
    <div className="af-heading">
      <div><small>ПРОГНОЗ АУКЦИОНОВ</small><h3>Что ещё может вернуться</h3>
        <p>Сравниваем общий лимит игры с уже прошедшими и запланированными лотами. Учитываем возможный резерв команды в 5–10 экземпляров. Остаток не гарантирует новый выпуск.</p></div>
      {updated&&<span className="af-stamp">Тиражи: {updated.toLocaleDateString('ru-RU',{timeZone:'UTC'})} UTC</span>}
    </div>
    {stale&&<p className="af-warning">Снимок тиражей старше трёх суток. Данные могут измениться.</p>}
    <div className="af-stats">
      <div><span>Возможный возврат</span><strong>{fmt(data.rows.filter(r=>!r.possibleTeamReserve).length)}</strong><small>предметов сверх резерва</small></div>
      <div><span>Возвращались раньше</span><strong>{fmt(data.rows.filter(r=>r.gaps.length&&!r.possibleTeamReserve).length)}</strong><small>в разные главы</small></div>
      <div><span>Интервал возврата</span><strong>{data.stats.medianGap===null?'—':fmt(data.stats.medianGap)+' гл.'}</strong><small>медиана {fmt(data.stats.repeats)} повторов</small></div>
    </div>
    <details className="af-explain"><summary>Как устроен прогноз и что показывает остаток</summary>
      <p>Остаток = общий тираж − все известные лоты (включая будущие). Считаем выставленные экземпляры, а не количество предметов у игроков. Неразыгранные или невостребованные лоты могут учитываться игрой иначе; старые записи неполны. Поэтому это ориентир, а не гарантированное число для следующих глав.</p>
      <p>По наблюдениям игроков, разработчики обычно оставляют себе 5–10 экземпляров. Показываем ориентир после такого резерва отдельно от полного остатка; это предположение, а не официальное правило, и для NFT-яиц его не применяем. {fmt(data.rows.filter(r=>r.possibleTeamReserve).length)} позиций с остатком до 10 вынесены в фильтр «Возможный резерв».</p>
      <p>Повторы в одной главе считаются одним появлением. Окно следующей главы ориентируется на фактические интервалы и уже объявленные лоты. При одном повторе это лишь сценарий с малым количеством данных; даже несколько повторов не гарантируют новый выпуск. Для предметов без повторов дату не выдумываем.</p>
      <p>Учтено {fmt(data.liveLots)} лотов из базы и {fmt(data.archiveLots)} записей старого архива (совпадения удаляются). {fmt(data.exhausted)} позиций полностью покрыты известными лотами; {fmt(data.unmatched+data.inconsistent+data.nonLimited)} исключено из прогноза из-за отсутствия надёжного сопоставления, конфликта или неограниченного тиража.</p>
      {!!data.stats.frequency.length&&<div className="af-distribution" aria-label="Исторические интервалы появления">{data.stats.frequency.map(({gap,count})=><span key={gap}>{gap} гл. · {count} повторов</span>)}</div>}
    </details>
    <div className="af-controls">
      <input type="search" aria-label="Поиск предметов" placeholder="Название или бонус…" value={search} onChange={e=>setSearch(e.target.value)}/>
      <select aria-label="Фильтр" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="potential">Возможны на аукционах</option><option value="reserve">Возможный резерв</option><option value="all">Все остатки</option><option value="repeat">Уже возвращались</option><option value="first">Без повторов</option><option value="old">Старый архив</option>
        <option value="collectible">Коллекционные</option><option value="wearable">Одежда</option><option value="nft">NFT</option>
      </select>
      <select aria-label="Сортировка" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="return">Сначала повторявшиеся</option><option value="remaining">По остатку</option><option value="last">Давно не появлялись</option><option value="name">По названию</option>
      </select>
    </div>
    <p className="af-count" aria-live="polite">Найдено: {fmt(filtered.length)}</p>
    {!filtered.length?<div className="af-empty">Нет предметов по выбранным условиям.</div>:<div className="af-grid">
      {filtered.slice(0,limit).map(r=><article key={r.type+':'+r.name} className="af-card">
        <div className="af-card-top">
          <div className="af-icon"><img loading="lazy" src={'/sprites/'+(r.sprite??'icons/gem.webp')} alt="" width="42" height="42"/></div>
          <div className="af-card-name"><strong>{r.name==='Pet'?'NFT-питомец (Pet)':r.name}</strong><small>{types[r.type]}{r.legacyOnly?' · Старый архив':''}</small></div>
          <div className={"af-remaining"+(r.possibleTeamReserve?" af-reserve":"")}><b>{r.likelyAvailable.min===r.likelyAvailable.max?fmt(r.likelyAvailable.max):fmt(r.likelyAvailable.min)+"–"+fmt(r.likelyAvailable.max)}</b><small>{r.possibleTeamReserve?"возможный резерв":r.type==="nft"?"возможно ещё":"после резерва"}</small></div>
        </div>
        {!!r.boosts.length&&<p className="af-bonus">{r.boosts.join(' · ')}</p>}
        <div className="af-meter" role="img" aria-label={`Выставлено ${r.ended}, запланировано ${r.upcoming}, лимит ${r.total}`}>
          <i style={{width:100*r.ended/r.total+'%'}}/><i style={{width:100*r.upcoming/r.total+'%'}}/>
        </div>
        <div className="af-numbers"><span>Прошло <b>{fmt(r.ended)}</b></span><span>В планах <b>{fmt(r.upcoming)}</b></span><span>Лимит <b>{fmt(r.total)}</b></span><span>Полный остаток <b>{fmt(r.remaining)}</b></span></div>
        <div className={'af-forecast'+(r.gaps.length&&!r.possibleTeamReserve?' af-repeat':'')}><strong>{r.gaps.length?`Повтор: ${r.gaps.length} раз`:'Пока без повторов'}</strong><span>{forecast(r,data.current)}</span></div>
        <details><summary>История по главам ({r.chapters.length})</summary><ul className="af-history">{r.chapters.map(c=><li key={c.order}><span>Гл. {c.order} · {c.name}</span><b>{fmt(c.supply)} шт.</b>{c.upcoming>0&&<small>в планах {fmt(c.upcoming)}</small>}</li>)}</ul>{!r.chapters.length&&<p>Даты вне известного расписания глав.</p>}</details>
      </article>)}
    </div>}
    {limit<filtered.length&&<button className="af-more" type="button" onClick={()=>setLimit(n=>n+24)}>Показать ещё {Math.min(24,filtered.length-limit)}</button>}
  </section>;
}
