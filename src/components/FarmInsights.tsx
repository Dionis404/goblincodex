import SflItemIcon from './SflItemIcon';
import { useEffect, useState } from 'react';
import { farmUsdValue,type FarmFx } from '../lib/farm-fx';
import type { FarmEconomy,FarmBonus,BonusKind } from '../lib/farm-economy';
import { RESOURCE_FILTERS } from '../lib/catalog-resource-filters';
import './FarmInsights.css';
type BonusResponse={items:FarmBonus[];matched:number;page:number;pages:number;counts:Record<BonusKind,number>;catalogAvailable:boolean;resources?:Record<string,number>};
const labels:{id:'all'|BonusKind;label:string}[]=[{id:'all',label:'Все'},{id:'placed',label:'Коллекционки'},{id:'wearable',label:'Одежда'},{id:'bud',label:'Buds'},{id:'skill',label:'Навыки'},{id:'badge',label:'Бейджи'},{id:'temporary',label:'Временные'}];
const num=(n:number|null,digits=2)=>n==null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:Math.abs(n)>0&&Math.abs(n)<.01?5:digits});
function Cash({value,rate,positive=false}:{value:number|null;rate:FarmFx|null;positive?:boolean}) {
  const dollars=farmUsdValue(value,rate);
  return <span className={'fi-cash'+(positive&&value!=null?(value<0?' fi-negative':' fi-positive'):'')}><b>{num(value)}{value!=null&&<img src="/sprites/icons/flower_token.webp" width="17" height="17" alt=" FLOWER"/>}</b>{dollars!=null&&<small>≈ {dollars.toLocaleString('ru-RU',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',maximumFractionDigits:2})}</small>}</span>;
}
const icons:Record<string,string>={Wood:'/sprites/resources/wood.png',Stone:'/sprites/resources/stone.png',Iron:'/sprites/resources/iron_ore.png',Gold:'/sprites/resources/gold_ore.png',Crimstone:'/sprites/resources/crimstone.png'};
export function FarmBonusPanel({id,counts,catalogAvailable}:{id:string;counts:Record<BonusKind,number>;catalogAvailable:boolean}) {
  const [resource,setResource]=useState('all');
  const [kind,setKind]=useState<'all'|BonusKind>('all'),[input,setInput]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(1),[data,setData]=useState<BonusResponse|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{const t=setTimeout(()=>{setQuery(input.trim());setPage(1)},300);return()=>clearTimeout(t)},[input]);
  useEffect(()=>{
    const controller=new AbortController();setBusy(true);setError('');
    fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'bonuses',kind,resource,q:query,page:String(page)}),{signal:controller.signal})
      .then(async r=>{if(!r.ok||r.status===202)throw Error(r.status===429?'Слишком много запросов. Повторите через минуту.':'Не удалось получить бонусы.');return r.json()})
      .then(d=>{if(controller.signal.aborted)return;setData(d);setBusy(false)})
      .catch(e=>{if(!controller.signal.aborted){setError(e instanceof Error?e.message:'Ошибка загрузки');setBusy(false)}});
    return()=>controller.abort();
  },[id,kind,resource,query,page,retry]);
  const count=Object.values(counts).reduce((a,b)=>a+b,0);
  return <section className="farm-panel fi-panel" aria-label="Бонусы фермы">
    <div className="farm-table-head"><div><p className="farm-kicker">Усиления и навыки</p><h2>Бонусы фермы</h2><p>{count} известных источников эффектов. Учитывается размещение, экипировка Bumpkin и помощников, изученные навыки.</p></div><div className="farm-table-search"><input type="search" aria-label="Поиск бонуса" placeholder="Название или эффект" value={input} onChange={e=>setInput(e.target.value)}/></div></div>
    {!catalogAvailable&&<p className="farm-note">Каталог NFT временно недоступен. Коллекционки и экипировка могут отображаться не полностью.</p>}
    <div className="farm-filter-bar">{labels.map(l=><button type="button" className={kind===l.id?'is-active':''} aria-pressed={kind===l.id} key={l.id} onClick={()=>{setKind(l.id);setPage(1)}}>{l.label}{l.id!=='all'&&<small>{counts[l.id]}</small>}</button>)}</div>
    <label className="fd-resource-select"><span>Эффекты по ресурсу</span><select value={resource} onChange={e=>{setResource(e.target.value);setPage(1)}}><option value="all">Все ресурсы</option>{RESOURCE_FILTERS.filter(r=>data?.resources?.[r.id]).map(r=><option key={r.id} value={r.id}>{r.name} · {data?.resources?.[r.id]}</option>)}</select></label>
    <p className="farm-note">Размещение или экипировка — это наличие источника бонуса, не гарантия совместимости. Условные эффекты зависят от ресурса, зоны, сезона и механики игры. Buds рассчитаны по сильнейшему подходящему размещённому Bud для каждой категории, без суммирования.</p>
    {error&&<div className="farm-error-box"><p>{error}</p><button className="farm-secondary" onClick={()=>setRetry(x=>x+1)}>Повторить</button></div>}
    <div className="fi-bonus-grid" aria-busy={busy}>
      {data?.items.map(b=><article className="fi-bonus" key={b.id}><div className="fi-bonus-top">{b.icon?<img src={b.icon} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>:<span className="fi-bonus-mark" aria-hidden="true">{(b.kind==='bud'?'B':b.kind==='skill'?'S':b.kind==='temporary'?'T':'•')}</span>}<div><strong>{b.name}</strong><small>{b.label}{b.count&&b.count>1?` · ${b.count} шт.`:''}</small></div></div>{b.effects.length?<ul>{b.effects.map((effect,i)=><li key={i}>{effect.split(/([+−–-]?\d+(?:[.,]\d+)?%?|[×x]\d+(?:[.,]\d+)?)/g).map((part,k)=>/\d/.test(part)?<strong className="fd-bonus-number" key={k}>{part}</strong>:part)}</li>)}</ul>:<p>Временной эффект зарегистрирован в снимке.</p>}</article>)}
      {!data?.items.length&&<p className="farm-caption">{busy?'Загружаем бонусы…':'Нет бонусов по выбранному фильтру.'}</p>}
    </div>
    {data&&<div className="farm-pagination"><button className="farm-secondary" disabled={busy||data.page<=1} onClick={()=>setPage(v=>v-1)}>Назад</button><span>Страница {data.page} из {data.pages} · {data.matched} позиций</span><button className="farm-secondary" disabled={busy||data.page>=data.pages} onClick={()=>setPage(v=>v+1)}>Далее</button></div>}
  </section>;
}
export function FarmEconomyPanel({economy,rate}:{economy:FarmEconomy;rate:FarmFx|null}) {
  const productive=economy.production.filter(r=>r.nodes>0);
  const knownGross=productive.filter(r=>r.gross!=null), knownNet=productive.filter(r=>r.net!=null);
  const gross=knownGross.length?knownGross.reduce((s,r)=>s+r.gross!,0):null;
  const net=knownNet.length?knownNet.reduce((s,r)=>s+r.net!,0):null;
  const t=economy.tracked;
  return <div className="fi-economy">
    <section className="farm-panel fi-panel">
      <div className="farm-section-head"><div><p className="farm-kicker">Оценка производительности</p><h2>Доходность добычи</h2></div><span className="farm-caption">Средний расчёт за 24 часа · 5 ресурсов</span></div>
      <div className="fi-summary">
        <article><span>Рыночная выручка</span><strong><Cash value={gross} rate={rate}/></strong><small>По последним продажам · {knownGross.length} из {productive.length} ресурсов</small></article>
        <article className="fi-highlight"><span>После комиссии и инструментов</span><strong><Cash value={net} rate={rate} positive/></strong><small>Ориентировочная маржа · {knownNet.length} из {productive.length} ресурсов</small></article>
        <article><span>Ноды добычи</span><strong>{productive.reduce((s,r)=>s+r.nodes,0)}</strong><small>{productive.reduce((s,r)=>s+r.covered,0)} учтено в расчёте</small></article>
      </div>
      <div className="farm-table-scroll"><table className="farm-table fi-production"><thead><tr><th>Ресурс / ноды</th><th>Добыча / сутки</th><th>Выручка</th><th>После комиссии</th><th>Инструменты</th><th>Маржа</th></tr></thead><tbody>
      {economy.production.map(r=><tr key={r.name}><td><div className="farm-item"><img src={icons[r.name]} alt="" loading="lazy"/><div><strong>{r.label}</strong><small>{r.covered} из {r.nodes} нод</small></div></div></td><td><b>{num(r.quantity)}</b><small className="fi-cell-note">{num(r.cycles)} сборов</small></td><td><Cash value={r.gross} rate={rate}/></td><td><Cash value={r.afterFee} rate={rate}/></td><td><Cash value={r.cost} rate={rate}/><small className="fi-cell-note">{num(r.tools)} × {r.toolName}</small><small className="fi-cell-note">{num(r.coins)} монет</small></td><td><Cash value={r.net} rate={rate} positive/></td></tr>)}
      </tbody></table></div>
      <p className="farm-note">Модель предполагает сбор без простоев 24/7, по текущим навыкам, экипировке и размещению. Учтены уровень ноды, постоянные бонусы, соседство черепах, средние шансы критов и мгновенного восстановления, полный цикл кримстоуна. Не учтены время кликов, временные ускорения, погода, лимиты торговли и изменение экипировки. Инструменты оцениваются по стоимости ингредиентов и монетам по условному курсу покупки; монеты нельзя напрямую обменять обратно в FLOWER. Это потенциальная маржа добычи, не фактический доход всей фермы. {economy.coinRate!=null?`Оценочный курс: ${num(economy.coinRate,0)} монет за 1 FLOWER.`: 'Курс монет неизвестен.'}</p>
    </section>
    <section className="farm-panel fi-panel"><div className="farm-section-head"><div><p className="farm-kicker">Персональные задания</p><h2>FLOWER-доставки</h2></div><span className="farm-caption">Базовая награда, без динамических баффов</span></div>
      {economy.delivery.length?<div className="farm-table-scroll"><table className="farm-table fi-delivery"><thead><tr><th>NPC и необходимые предметы</th><th>Награда</th><th>Оценка затрат</th><th>Разница</th></tr></thead><tbody>{economy.delivery.map((o,i)=><tr key={o.name+i}><td><strong>{o.name}</strong><small className={o.ready?'fi-ready':'fi-cell-note'}>{o.ready?'Можно сдать по снимку':'Ожидает предметы / время'}</small><small className="fi-cell-note">{o.items.map(x=>`${x.name} ×${num(x.quantity,0)}`).join(', ')}</small>{o.missing.length>0&&<small className="fi-cell-note">Без цены: {o.missing.join(', ')}</small>}</td><td><Cash value={o.reward} rate={rate}/></td><td><Cash value={o.cost} rate={rate}/></td><td><Cash value={o.profit} rate={rate} positive/></td></tr>)}</tbody></table></div>:<p>Нет открытых заданий с наградой FLOWER в полученном снимке.</p>}
      <p className="farm-note">Оценка стоимости замены предметов по лотам (или рецептам и инструментам). Скидки, баффы NPC, двойные доставки и время приготовления не учтены; если нет цены хотя бы одного ингредиента, разница не рассчитана.</p>
    </section>
    <section className="farm-panel fi-panel">
      <div className="farm-section-head"><div><p className="farm-kicker">Счётчики игры</p><h2>Экономическая статистика</h2></div><span className="farm-caption">За всё время · не журнал транзакций</span></div>
      <div className="fi-stat-grid">{[
        ['FLOWER получено (SFL Earned)',t.flowerEarned,true],
        ['SFL Spent (старый счётчик)',t.sflSpent,true],
        ['FLOWER Spent',t.flowerSpent,true],
        ['Комиссии маркетплейса',t.marketFee,true],
        ['Монет получено',t.coinsEarned,false],
        ['Монет потрачено',t.coinsSpent,false],
        ['FLOWER-заказы',t.flowerOrders,false],
        ['Заказы за монеты',t.coinOrders,false],
        ['Заказы за билеты',t.ticketOrders,false],
        ['Всего выполнено доставок',t.fulfilledOrders,false]
      ].map(([label,v,isFlower])=><div key={String(label)}><small>{label}</small><strong>{isFlower?<Cash value={v as number|null} rate={rate}/>:num(v as number|null,0)}</strong></div>)}</div>
      <p className="farm-note">Это отдельные накопительные счетчики из игрового API. Старый SFL Spent и FLOWER Spent не складываем, не считаем чистую прибыль и не переводим в исторические доллары по неизвестному старому курсу. Долларовый эквивалент по текущему курсу — лишь ориентир.</p>
    </section>
    <section className="farm-panel fi-panel"><h2>Инфраструктура</h2><div className="fi-stat-grid">{economy.infrastructure.map(x=><div key={x.label}><small>{x.label}</small><strong>{x.count}</strong></div>)}</div></section>
  </div>;
}

type WorldResponse={world:import('../lib/farm-economy').FarmWorld;otherCount:number};
type InventoryResponse={items:import('../lib/farm-economy').FarmOtherItem[];page:number;pages:number;matched:number};
export function FarmWorldPanel({id}:{id:string}) {
  const [detail,setDetail]=useState<WorldResponse|null>(null),[error,setError]=useState(''),[inventory,setInventory]=useState<InventoryResponse|null>(null);
  const [showInventory,setShowInventory]=useState(false),[search,setSearch]=useState(''),[q,setQ]=useState(''),[page,setPage]=useState(1),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0),[invError,setInvError]=useState('');
  useEffect(()=>{
    const c=new AbortController();setDetail(null);setError('');
    fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'overview'}),{signal:c.signal}).then(async r=>{if(!r.ok||r.status===202)throw Error('Не удалось получить данные фермы.');return r.json()}).then(x=>{if(!c.signal.aborted)setDetail(x)}).catch(e=>{if(!c.signal.aborted)setError(String(e.message))});
    return()=>c.abort();
  },[id,retry]);
  useEffect(()=>{const t=setTimeout(()=>{setQ(search.trim());setPage(1)},300);return()=>clearTimeout(t)},[search]);
  useEffect(()=>{
    if(!showInventory)return;const c=new AbortController();setBusy(true);setInvError('');
    fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'inventory',q,page:String(page)}),{signal:c.signal}).then(async r=>{if(!r.ok||r.status===202)throw Error('Не удалось получить инвентарь.');return r.json()}).then(x=>{if(!c.signal.aborted){setInventory(x);setBusy(false)}}).catch(e=>{if(!c.signal.aborted){setInvError(String(e.message));setBusy(false)}});
    return()=>c.abort();
  },[id,showInventory,q,page,retry]);
  if(error)return <section className="farm-panel"><p role="alert">{error}</p><button className="farm-secondary" onClick={()=>setRetry(x=>x+1)}>Повторить</button></section>;
  if(!detail)return <section className="farm-panel farm-status"><span className="farm-spinner"/>Загружаем состояние фермы…</section>;
  const w=detail.world;
  const groups=[['Грядки · культуры',w.fields],['Фруктовые участки',w.fruit],['Теплица · культуры',w.greenhouse],['Животные',w.animals],['Здания',w.buildings],['Ноды ресурсов',w.nodes]] as const;
  const factions:Record<string,string>={bumpkins:'Bumpkins',goblins:'Goblins',nightshades:'Nightshades',sunflorians:'Sunflorians'};
  return <div className="fi-economy">
    <section className="farm-panel fi-panel">
      <div className="farm-section-head"><div><p className="farm-kicker">Прогресс</p><h2>Паспорт фермы</h2></div><span className="farm-caption">По последнему игровому снимку</span></div>
      <div className="fi-stat-grid">{[
        ['Расширения (Basic Land)',w.land],['Фракция',factions[w.faction]??(w.faction||'—')],['Очки фракции',w.factionPoints],['Сезон',w.season||'—'],['Помощники Bumpkin',w.farmHands],['Пустые грядки',w.emptyPlots],['Нефть в теплице',w.greenhouseOil],['Уровень соляной фермы',w.saltLevel],['Питомцы',w.pets.length],['Задания недели',w.chores.filter(c=>c.done).length+' / '+w.chores.length],['Баунти',w.fulfilledBounties+' / '+w.bounties]
      ].map(([label,v])=><div key={String(label)}><small>{label}</small><strong>{typeof v==='number'?num(v,0):v??'—'}</strong></div>)}</div>
    </section>
    <section className="farm-panel fi-panel"><h2>Размещение и производство</h2><p>Состояние участков, зданий и животных; не расчёт момента готовности.</p><div className="fi-world-grid">{groups.map(([label,rows])=><article key={label} className="fi-world-group"><h3>{label}<small>{rows.reduce((s,r)=>s+r.count,0)}</small></h3>{rows.length?<div>{rows.map(r=><p key={r.name}><span className="gc-item-label"><SflItemIcon name={r.name} size={20}/>{r.name}</span><b>{r.count}</b></p>)}</div>:<p>Нет данных или участков.</p>}</article>)}</div></section>
    <section className="farm-panel fi-panel"><h2>Питомцы</h2>{w.pets.length?<div className="fi-stat-grid">{w.pets.map(p=><div key={p.name}><small>{p.type}</small><strong>{p.name}</strong><small>Опыт: {num(p.xp,0)}</small></div>)}</div>:<p>Нет питомцев в снимке.</p>}</section>
    {w.chores.length>0&&<details className="farm-panel farm-details"><summary>Задания недели <span>{w.chores.filter(c=>c.done).length} из {w.chores.length}</span></summary><div className="fi-chore-list">{w.chores.map((c,i)=><div key={i}><span>{c.name}</span><b className={c.done?'fi-ready':''}>{c.done?'Готово':'Не выполнено'}</b></div>)}</div></details>}
    <section className="farm-panel fi-panel">
      <div className="farm-table-head"><div><h2>Остальной инвентарь</h2><p>{detail.otherCount} позиций, которые не включены в рыночную оценку.</p></div><button className="farm-secondary" aria-expanded={showInventory} onClick={()=>setShowInventory(v=>!v)}>{showInventory?'Скрыть':'Показать'}</button></div>
      {showInventory&&<><label className="farm-table-search"><input type="search" aria-label="Поиск неторгуемого предмета" placeholder="Поиск по названию" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        {invError&&<p role="alert">{invError}</p>}
        <div className="farm-table-scroll" aria-busy={busy}><table className="farm-table fi-other-table"><thead><tr><th>Название</th><th>Категория</th><th>Количество</th></tr></thead><tbody>{inventory?.items.map(i=><tr key={i.group+i.name}><td><span className="gc-item-label"><SflItemIcon name={i.name} kind={i.group==='Одежда'?'wearable':'any'}/>{i.name}</span></td><td>{i.group}</td><td>{num(i.quantity,4)}</td></tr>)}{!inventory?.items.length&&<tr><td colSpan={3} className="farm-table-empty">{busy?'Загрузка…':'Нет предметов по фильтру'}</td></tr>}</tbody></table></div>
        {inventory&&<div className="farm-pagination"><button className="farm-secondary" disabled={busy||inventory.page<=1} onClick={()=>setPage(v=>v-1)}>Назад</button><span>Страница {inventory.page} из {inventory.pages} · {inventory.matched} позиций</span><button className="farm-secondary" disabled={busy||inventory.page>=inventory.pages} onClick={()=>setPage(v=>v+1)}>Далее</button></div>}
      </>}
      <p className="farm-note">Неторгуемые, ещё не открытые для торговли и нераспознанные позиции. Активы вне игрового инвентаря не показываются.</p>
    </section>
  </div>;
}
