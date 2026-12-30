import { useEffect, useMemo, useState } from 'react';
import type { analyzeAuctionForecast } from '../lib/auction-forecast';
import type { raffleArchiveMeta } from '../lib/auction-raffles';
import type { TreasurySummary } from '../lib/auction-treasury';
import './AuctionForecast.css';

import AuctionForecastCard, { type AuctionForecastRow as Row } from './AuctionForecastCard';

type Data = Omit<ReturnType<typeof analyzeAuctionForecast>,'rows'> & { rows:Row[]; treasury?:TreasurySummary; raffleArchive?:ReturnType<typeof raffleArchiveMeta> };
const num = new Intl.NumberFormat('ru-RU');
const fmt = (n:number)=>num.format(n);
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
      (filter==='all'||(filter==='potential'&&!r.lowReturnLikelihood)||(filter==='reserve'&&r.lowReturnLikelihood)||(filter==='repeat'&&r.gaps.length>0)||(filter==='first'&&!r.gaps.length)||
        (filter==='old'&&r.legacyOnly)||(filter==='raffle'&&!!r.raffleHistory?.events.length)||(filter==='mintroom'&&typeof r.mintHeadroom==='number'&&r.mintHeadroom>0)||(filter==='atlimit'&&r.polygonSupply===r.total)||(filter==='treasury'&&typeof r.treasuryBalance==='number'&&r.treasuryBalance>0)||r.type===filter));
    if(sort==='mintroom') rows.sort((a,b)=>(b.mintHeadroom??-1)-(a.mintHeadroom??-1)||b.remaining-a.remaining||a.name.localeCompare(b.name));
    if(sort==='treasury') rows.sort((a,b)=>(b.treasuryBalance??-1)-(a.treasuryBalance??-1)||b.remaining-a.remaining||a.name.localeCompare(b.name));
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
  const treasury=data.treasury;
  const treasuryAt=treasury?new Date(treasury.timestamp):null;
  const treasuryStale=treasuryAt&&Date.now()-treasuryAt.getTime()>12*3600_000;
  return <section className="af-root" aria-label="Аналитика тиражей NFT">
    <div className="af-heading">
      <div><small>АНАЛИТИКА GOBLINCODEX</small><h3>Тиражи и история NFT</h3>
        <p>Сопоставляем известные аукционы, тиражи Polygon, запасы казны и розыгрыши предметов с игровыми бонусами.</p></div>
      {updated&&<span className="af-stamp">Тиражи: {updated.toLocaleDateString('ru-RU',{timeZone:'UTC'})} UTC</span>}
    </div>
    <aside className="af-disclaimer" aria-label="Об ограничениях аналитики">
      <span className="af-disclaimer-icon" aria-hidden="true">ⓘ</span>
      <div><strong>Анализ данных, а не анонс будущих аукционов</strong><p>Это независимое исследование GoblinCodex по доступным данным. Остатки и прошлые появления не означают, что NFT обязательно вернутся или больше никогда не появятся. Планы команды игры нам неизвестны, а архив может быть неполным.</p></div>
    </aside>
    {stale&&<p className="af-warning">Снимок тиражей старше трёх суток. Данные могут измениться.</p>}
    <div className="af-stats">
      <div><span>В выборке</span><strong>{fmt(data.rows.length)}</strong><small>предметов с бонусами</small></div>
      <div><span>Возвращались раньше</span><strong>{fmt(data.rows.filter(r=>r.gaps.length).length)}</strong><small>в разные главы</small></div>
      <div><span>Лимит − лоты &gt; 25</span><strong>{fmt(data.rows.filter(r=>!r.lowReturnLikelihood).length)}</strong><small>предметов в основной группе</small></div>
      <div><span>Прошлый интервал</span><strong>{data.stats.medianGap===null?'—':fmt(data.stats.medianGap)+' гл.'}</strong><small>медиана {fmt(data.stats.repeats)} повторов</small></div>
    </div>
    {treasury&&<div className="af-treasury-summary">
      <div><small>КАЗНА ИГРЫ · POLYGON</small><strong>{fmt(treasury.copies)} экз.</strong><span>на официальном кошельке · {fmt(treasury.positive)} из {fmt(treasury.checked)} проверенных предметов{treasury.unknown>0?` · ${fmt(treasury.unknown)} без данных`:''}</span>{typeof treasury.supplyChecked==='number'&&<span>Тираж достиг лимита: {fmt(treasury.supplyAtLimit)} из {fmt(treasury.supplyChecked)}{treasury.supplyOverLimit>0?` · ${fmt(treasury.supplyOverLimit)} выше лимита`:''}</span>}</div>
      <div><small>{treasuryStale?'Устаревший снимок':'Снимок блокчейна'}</small><span>{treasuryAt?.toLocaleString('ru-RU',{timeZone:'UTC',dateStyle:'short',timeStyle:'short'})} UTC</span><a href={'https://polygonscan.com/block/'+treasury.block} target="_blank" rel="noreferrer">Блок #{fmt(treasury.block)}</a></div>
    </div>}
    {data.raffleArchive&&<p className="af-raffle-summary">🎟 Розыгрыши: {fmt(data.raffleArchive.totalRaffles)} в официальном списке · {fmt(data.raffleArchive.matchedItems)} предметов из выборки в призах · снимок {new Date(data.raffleArchive.capturedAt).toLocaleDateString('ru-RU',{timeZone:'UTC'})} UTC</p>}
    <details className="af-explain"><summary>Как читать данные и что они означают</summary>
      <p>Фактический баланс Polygon: выпущено = в казне + вне казны. Разница между игровым лимитом и выпущенным тиражом показывается отдельно. История аукционов и розыгрышей не равна распределению: лоты и призы могли не забрать, а другие способы получения могут отсутствовать в архиве.</p>
      <p>Разница с лотами = игровой лимит минус количество экземпляров во всех известных аукционных лотах (включая объявленные будущие). Для удобства выделяем разницу более 25 и до 25. Это условная группировка данных, а не вероятность возврата или доступный запас NFT. Для NFT-яиц действует отдельная схема тиражей.</p>
      <p>«В казне игры» показывает фактический баланс NFT официального Goblin Treasury в Polygon на одном блоке. Это отдельная величина, не вычитаем её из остатка тиража: предметы могут быть предназначены для призов, наград или будущих аукционов. Нулевой баланс не запрещает новые выпуски; «—» означает, что баланс не подтверждён.</p>
      <p>«Выпущено в Polygon» = текущий totalSupply конкретного NFT из контракта (не историческое число чеканок при возможных сжиганиях). «До лимита выпуска» = игровой лимит − текущий on-chain тираж. Это не обещание новых NFT, а разница двух величин; они могут учитывать другие сети, резервы и изменения правил по-разному. Если тираж достиг лимита, повторный аукцион всё ещё может использовать запас казны. Случай превышения лимита показываем явно, без отрицательного остатка.</p>
      <p>Розыгрыши взяты из официального списка призов. Завершившийся розыгрыш означает, что наступила дата окончания; число объявленных призов не подтверждает их получение победителями. Призы не суммируем с аукционными лотами для расчёта выпущенного тиража.</p>
      <p>Повторы в одной главе считаются одним появлением. Прошлые интервалы показывают только наблюдаемую историю и не позволяют надёжно определить следующую главу появления. При отсутствии повторов не делаем выводов о будущих выпусках.</p>
      <p>Учтено {fmt(data.liveLots)} лотов из базы и {fmt(data.archiveLots)} записей старого архива (совпадения удаляются). Показываем только позиции с подтверждёнными активными бонусами: {fmt(data.noConfirmedBonus)} позиций без такого бонуса исключено, {fmt(data.exhausted)} полностью покрыты известными лотами; {fmt(data.unmatched+data.inconsistent+data.nonLimited)} исключено из выборки из-за отсутствия надёжного сопоставления, конфликта или неограниченного тиража.</p>
      {!!data.stats.frequency.length&&<div className="af-distribution" aria-label="Исторические интервалы появления">{data.stats.frequency.map(({gap,count})=><span key={gap}>{gap} гл. · {count} повторов</span>)}</div>}
    </details>
    <div className="af-controls">
      <input type="search" aria-label="Поиск предметов" placeholder="Название или бонус…" value={search} onChange={e=>setSearch(e.target.value)}/>
      <select aria-label="Фильтр" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="potential">Разница с лотами: больше 25</option><option value="reserve">Разница с лотами: до 25</option><option value="all">Все предметы выборки</option><option value="repeat">Уже возвращались</option><option value="first">Без повторов</option><option value="old">Старый архив</option>
        <option value="treasury">Есть в казне игры</option><option value="raffle">Есть в розыгрышах</option><option value="mintroom">Есть запас до лимита</option><option value="atlimit">Тираж достиг лимита</option><option value="collectible">Коллекционные</option><option value="wearable">Одежда</option>{data.rows.some(r=>r.type==='nft')&&<option value="nft">NFT</option>}
      </select>
      <select aria-label="Сортировка" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="return">По группе и числу повторов</option><option value="remaining">По разнице с лотами</option><option value="treasury">По запасу в казне</option><option value="mintroom">По запасу до лимита</option><option value="last">Давно не появлялись</option><option value="name">По названию</option>
      </select>
    </div>
    <p className="af-count">Разница с лотами — лимит минус известные аукционные лоты, не количество доступных NFT.</p>
    <p className="af-count" aria-live="polite">Найдено: {fmt(filtered.length)}</p>
    {!filtered.length?<div className="af-empty">Нет предметов по выбранным условиям.</div>:<div className="af-grid">
      {filtered.slice(0,limit).map(r=><AuctionForecastCard key={r.type+':'+r.name} row={r}/>)}
    </div>}
    {limit<filtered.length&&<button className="af-more" type="button" onClick={()=>setLimit(n=>n+24)}>Показать ещё {Math.min(24,filtered.length-limit)}</button>}
  </section>;
}
