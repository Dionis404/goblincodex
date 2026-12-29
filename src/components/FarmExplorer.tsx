import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import type { Asset, AssetGroup, FarmProfile, PriceMode } from '../lib/farm-valuation';
import './FarmExplorer.css';
import BumpkinAvatar from './BumpkinAvatar';
import { farmUsdValue, type FarmFx } from '../lib/farm-fx';
import {useMarketFx} from '../lib/useMarketFx';
import { FARM_SELECTION_EVENT,readFarmSelection,saveFarmSelection,publishFarmIdentity,farmRefLink } from '../lib/farm-calculator-data';
import { groups, topics, topicSprites } from '../lib/sfl-reference-topics';
import { FarmDashboard } from './FarmDashboard';
import type { FarmOperations } from '../lib/farm-operations';
import type { FarmReadiness } from '../lib/farm-readiness';
import { FarmBonusPanel,FarmEconomyPanel,FarmWorldPanel } from './FarmInsights';
import type { FarmEconomy,BonusKind } from '../lib/farm-economy';
type Summary=Omit<FarmProfile,'assets'|'analysis'>&{operations:FarmOperations;readiness:FarmReadiness;economy:FarmEconomy;bonusCounts:Record<BonusKind,number>};
type Ready={status:'ready';summary:Summary;rows:Asset[];page:number;pages:number;matched:number};
const GROUPS: {id:'all'|AssetGroup;label:string}[]=[
  {id:'all',label:'Все предметы'},{id:'resources',label:'Ресурсы'},{id:'collectibles',label:'NFT'},{id:'wearables',label:'Одежда'},{id:'buds',label:'Buds'},{id:'pets',label:'Питомцы'}
];
const MODES:{id:PriceMode;label:string;desc:string}[]=[
  {id:'floor',label:'По лотам',desc:'Минимальные известные цены выставленных лотов'},
  {id:'sale',label:'По последним продажам',desc:'Последняя известная цена совершённой сделки'},
  {id:'offer',label:'По оферам',desc:'Лучшие известные предложения покупателей'}
];
const ISLANDS:Record<string,string>={basic:'Базовый остров',spring:'Лепестковый рай',desert:'Пустыня',volcano:'Вулкан',swamp:'Болото',spooky:'Призрачный',crystal:'Кристальный',galaxy:'Галактический',marble:'Мраморный'};
const ICONS:Record<string,string>={Wood:'/sprites/resources/wood.png',Stone:'/sprites/resources/stone.png',Iron:'/sprites/resources/iron_ore.png',Gold:'/sprites/resources/gold_ore.png',Crimstone:'/sprites/resources/crimstone.png',Sunflower:'/sprites/crops/sunflower/crop.png'};
function format(n:number|null,digits=2){if(n==null)return '—';return n.toLocaleString('ru-RU',{maximumFractionDigits:n!==0&&n<0.01?6:digits});}
const timestamp=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC':'—';
const validId=(x:string)=>/^[1-9]\d{0,15}$/.test(x)&&Number.isSafeInteger(Number(x));
function Value({value,digits=2,rate}:{value:number|null;digits?:number;rate?:FarmFx|null}) {
  const usd=farmUsdValue(value,rate);
  const usdText=usd==null?null:usd.toLocaleString('ru-RU',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',minimumFractionDigits:2,maximumFractionDigits:usd>0&&usd<0.01?6:2});
  return <span className="farm-money"><span className="farm-value">{format(value,digits)}{value!=null&&<img src="/sprites/icons/flower_token.webp" alt=" FLOWER" width="17" height="17"/>}</span>{usdText&&<small className="farm-usd">≈ {usdText}</small>}</span>;
}
export default function FarmExplorer({initialId='',centralized=false}:{initialId?:string;centralized?:boolean}) {
  const [input,setInput]=useState(initialId);
  const [id,setId]=useState(validId(initialId)?initialId:'');
  useEffect(()=>{if(!initialId){const saved=readFarmSelection();if(validId(saved.id)){setId(saved.id);setInput(saved.id);}}},[initialId]);
  const [insightTab,setInsightTab]=useState<'dashboard'|'assets'|'bonuses'|'economy'|'world'>('dashboard');
  const [group,setGroup]=useState<'all'|AssetGroup>('all');
  const [sort,setSort]=useState<PriceMode>('sale');
  const [query,setQuery]=useState('');
  const [q,setQ]=useState('');
  const [missing,setMissing]=useState(false);
  const [unit,setUnit]=useState(false);
  const [page,setPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [data,setData]=useState<Ready|null>(null);
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const [refreshing,setRefreshing]=useState(false),[refreshInfo,setRefreshInfo]=useState('');
  const refreshAbort=useRef<AbortController|null>(null);
  useEffect(()=>()=>{refreshAbort.current?.abort()},[]);
  const [formError,setFormError]=useState(initialId&&!validId(initialId)?'Введите корректный Farm ID.':'');
  const tableRef=useRef<HTMLElement|null>(null);
  useEffect(()=>{const t=setTimeout(()=>{setQ(query.trim());setPage(1);},350);return()=>clearTimeout(t)},[query]);
  useEffect(()=>{
    if(!id)return;
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined, attempts=0;
    setBusy(true);setError('');setPending(false);
    const load=async()=>{
      try{
        const params=new URLSearchParams({id,category:group,sort,q,page:String(page),missing:missing?'1':'0'});
        const r=await fetch('/api/farm-profile.json?'+params,{signal:controller.signal});
        const result=await r.json();
        if(controller.signal.aborted)return;
        if(r.status===202){
          setPending(true);
          if(attempts++<9){timer=setTimeout(load,4000);return}
          setBusy(false);setPending(false);setError('Снимок ещё не получен. Возможно, ферма не найдена или ожидает обновления. Попробуйте позже.');return;
        }
        if(!r.ok||result.status!=='ready'){
          setError(r.status===429?'Слишком много запросов. Подождите минуту и попробуйте снова.':'Данные фермы временно недоступны. Попробуйте позже.');
          setBusy(false);setPending(false);return;
        }
        if(result.summary?.id!==id)throw Error('Ферма изменилась');publishFarmIdentity(result.summary);setData(result);setBusy(false);setPending(false);
      }catch{if(!controller.signal.aborted){setError('Не удалось загрузить ферму. Проверьте соединение и попробуйте ещё раз.');setBusy(false);setPending(false);}}
    };
    void load();
    return()=>{controller.abort();if(timer)clearTimeout(timer)};
  },[id,group,sort,q,missing,page,revision]);
  const selectFarm=(clean:string)=>{
    refreshAbort.current?.abort();setRefreshing(false);setRefreshInfo('');setFormError('');setData(null);setInsightTab('dashboard');setBusy(true);setError('');setGroup('all');setSort('sale');setQuery('');setQ('');setMissing(false);setPage(1);setInput(clean);setId(clean);setRevision(n=>n+1);
  };
  useEffect(()=>{
    if(!centralized)return;
    const sync=()=>{const saved=readFarmSelection();if(validId(saved.id)&&saved.id!==id)selectFarm(saved.id);};
    const onSelection=(event:Event)=>{const next=(event as CustomEvent<{id:string}>).detail;if(next&&validId(next.id)&&next.id!==id)selectFarm(next.id);};
    window.addEventListener(FARM_SELECTION_EVENT,onSelection);window.addEventListener('storage',sync);
    // In case the header island hydrated first, honour its selection without a second request.
    if(!initialId)sync();
    return()=>{window.removeEventListener(FARM_SELECTION_EVENT,onSelection);window.removeEventListener('storage',sync);};
  },[centralized,id,initialId]);
  const submit=(e:SubmitEvent)=>{
    e.preventDefault();const clean=input.trim().replace(/^#\s*/,'');
    if(!validId(clean)){setFormError('Введите Farm ID: положительное целое число.');return}
    selectFarm(clean);saveFarmSelection({id:clean,mode:'farm'});
    const url=new URL(window.location.href);url.searchParams.set('id',clean);window.history.replaceState(null,'',url);
  };
  const summary=data?.summary;
  const {rate:fx}=useMarketFx(summary?.flowerRate);
  // Observe the existing Collector, not game API calls or an unconditional refresh.
  useEffect(()=>{
    if(!summary||summary.id!==id||insightTab!=='dashboard'||busy||refreshing)return;
    const controller=new AbortController();let pending=false;
    const check=async()=>{if(pending||document.visibilityState!=='visible')return;pending=true;
      try{const r=await fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'stamp'}),{signal:controller.signal});if(!r.ok||controller.signal.aborted)return;const d=await r.json();if(d.status==='ready'&&Date.parse(d.capturedAt)>Date.parse(summary.capturedAt)&&!controller.signal.aborted)setRevision(n=>n+1);}catch{/* manual refresh remains available */}finally{pending=false;}};
    const t=setInterval(check,60_000);const visibility=()=>{if(document.visibilityState==='visible')void check();};document.addEventListener('visibilitychange',visibility);
    return()=>{clearInterval(t);controller.abort();document.removeEventListener('visibilitychange',visibility);};
  },[id,insightTab,summary?.capturedAt,busy,refreshing]);
  const refreshSnapshot=async()=>{
    if(!summary||refreshing)return;const controller=new AbortController();refreshAbort.current=controller;
    setRefreshing(true);setRefreshInfo('');
    try{
      const base='/api/farm-profile.json?id='+encodeURIComponent(summary.id);
      const r=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:controller.signal});
      const result=await r.json().catch(()=>({status:'unavailable'}));
      if(r.status===429){setRefreshInfo('Лимит обновлений. Попробуйте чуть позже.');return;}
      if(!r.ok)throw Error('Не удалось запросить новый снимок.');
      if(result.status==='fresh'){setRefreshInfo('Снимок обновлялся менее 5 минут назад.');setRevision(n=>n+1);return;}
      setRefreshInfo('Запрос поставлен в очередь Collector. Ожидаем новый снимок…');
      for(let i=0;i<6;i++){
        await new Promise(resolve=>setTimeout(resolve,10000));if(controller.signal.aborted)return;
        const check=await fetch(base+'&view=stamp',{signal:controller.signal});
        if(check.status===429)break;
        const stamp=await check.json();
        if(check.ok&&Date.parse(stamp.capturedAt)>Date.parse(summary.capturedAt)){setRevision(n=>n+1);setRefreshInfo('Получен новый снимок.');return;}
      }
      setRefreshInfo('Обновление ещё в очереди. Повторите проверку позже.');
    }catch(e){if(!controller.signal.aborted)setRefreshInfo(e instanceof Error?e.message:'Обновление недоступно.');}
    finally{if(!controller.signal.aborted)setRefreshing(false);}
  };

  return <div className="farm-explorer">
    {!centralized&&<form className="farm-search farm-panel" onSubmit={submit}>
      <div><label htmlFor="gc-farm-id">Найти ферму</label><p>Введите ID из игры. Не нужен кошелёк или регистрация.</p></div>
      <div className="farm-search-controls"><input id="gc-farm-id" type="text" inputMode="numeric" autoComplete="off" maxLength={20} value={input} onChange={e=>{setInput(e.target.value);setFormError('')}} placeholder="Например, 12345" required/><button type="submit" className="farm-primary" disabled={busy}>Посмотреть</button></div>
      {formError&&<span className="farm-error" role="alert">{formError}</span>}
    </form>}
    {busy&&!summary&&<div className="farm-panel farm-status" role="status"><span className="farm-spinner"/> <strong>{pending?'Ожидаем снимок фермы':'Загружаем данные фермы'}</strong><p>{pending?'Ферма поставлена в общую очередь обновления. Иногда это занимает несколько десятков секунд.':'Читаем снимок и рыночные цены.'}</p></div>}
    {error&&<div className="farm-panel farm-error-box" role="alert"><p>{error}</p><button className="farm-secondary" onClick={()=>setRevision(n=>n+1)} disabled={busy}>Повторить</button></div>}
    {!id&&!summary&&<section className="farm-empty"><div className="farm-panel"><img src="/sprites/icons/flower_token.webp" alt="" width="34" height="34"/><h2>Сколько стоит ферма?</h2><p>Три независимые оценки продаваемых ресурсов, NFT, одежды, Buds и питомцев.</p></div><div className="farm-panel"><img src="/images/brand/sunflower-land.webp" alt="" width="45" height="45"/><h2>Профиль игрока</h2><p>Уровень, остров, навыки, балансы и состояние коллекции по последнему снимку.</p></div><div className="farm-panel"><span className="farm-mark">i</span><h2>Публичные данные</h2><p>Просмотр не совершает сделки. Снимки и цены не являются гарантией фактической продажи.</p></div></section>}
    {summary&&<>
      <section className="farm-panel farm-profile-top">
        <div className="farm-avatar" aria-hidden="true"><BumpkinAvatar token={summary.avatarToken} size={64}/></div>
        <div className="farm-profile-main"><span className="farm-kicker">Публичный профиль · #{summary.id}</span><h2>{summary.name}</h2><div className="farm-profile-tags"><span>{ISLANDS[summary.island]??(summary.island==='unknown'?'Остров неизвестен':summary.island)}</span><span>{summary.level!=null?`Уровень ${summary.level}`:'Уровень неизвестен'}</span>{summary.ascension>0&&<span>Возвышение {summary.ascension}</span>}{summary.vip&&<span className="farm-vip">VIP</span>}</div><p>Снимок фермы: {timestamp(summary.capturedAt)}</p></div>
        <a className="farm-primary" href={farmRefLink(summary.id,'optimizer')} onClick={()=>saveFarmSelection({id:summary.id,mode:'farm'})}>Рассчитать прибыль</a>
        <a className="farm-secondary" href={`https://sunflower-land.com/play/#/visit/${summary.id}`} target="_blank" rel="noopener noreferrer">Открыть в игре</a>
      </section>
      <nav className="fi-tabs" aria-label="Разделы профиля">
        <button type="button" aria-pressed={insightTab==='dashboard'} onClick={()=>setInsightTab('dashboard')}>Обзор<small>Таймеры и сводка</small></button>
        <button type="button" aria-pressed={insightTab==='assets'} onClick={()=>setInsightTab('assets')}>Имущество<small>{Object.values(summary.counts).reduce((a,b)=>a+b,0)} позиций</small></button>
        <button type="button" aria-pressed={insightTab==='bonuses'} onClick={()=>setInsightTab('bonuses')}>Бонусы<small>{Object.values(summary.bonusCounts??{}).reduce((a,b)=>a+b,0)} источников</small></button>
        <button type="button" aria-pressed={insightTab==='economy'} onClick={()=>setInsightTab('economy')}>Доходность<small>Добыча и доставки</small></button>
        <button type="button" aria-pressed={insightTab==='world'} onClick={()=>setInsightTab('world')}>Ферма<small>Прогресс и инфраструктура</small></button>
      </nav>
      {insightTab==='dashboard'&&summary.readiness&&<FarmDashboard key={summary.id} data={summary.readiness} farmId={summary.id} operations={summary.operations} capturedAt={summary.capturedAt} busy={refreshing} refreshInfo={refreshInfo} rate={fx} onReload={()=>void refreshSnapshot()}/>}
      {insightTab==='dashboard'&&<section className="farm-panel farm-ref-links"><div className="farm-section-head"><div><p className="farm-kicker">Калькуляторы и справочник</p><h2>Расчёты для этой фермы</h2></div><span className="farm-caption">Настройки подставятся автоматически</span></div><div className="farm-ref-link-grid">{['optimizer','crops','mining','animals','pet-calculator','operations','chapter-race','layout','skills'].map(ref=>{const t=topics.find(t=>t.id===ref)!;return <a key={ref} className="farm-ref-card" href={farmRefLink(summary.id,ref)} onClick={()=>saveFarmSelection({id:summary.id,mode:'farm'})}><img src={'/sprites/'+topicSprites[ref]} alt=""/><span>{t.label}</span></a>})}</div><details className="farm-ref-more"><summary>Все разделы справочника</summary>{groups.map(g=><div key={g.id}><h3>{g.label}</h3><div className="farm-ref-link-grid">{topics.filter(t=>t.group===g.id&&!('article' in t)).map(t=><a key={t.id} className="farm-ref-card" href={farmRefLink(summary.id,t.id)} onClick={()=>saveFarmSelection({id:summary.id,mode:'farm'})}><img src={'/sprites/'+topicSprites[t.id]} alt=""/><span>{t.label}</span></a>)}</div></div>)}</details></section>}
      {insightTab==='dashboard'&&<section className="farm-panel fd-assets-mini"><div className="farm-section-head"><div><p className="farm-kicker">Стоимость фермы</p><h2>Имущество</h2></div><button type="button" className="farm-secondary" onClick={()=>setInsightTab('assets')}>Полная оценка</button></div><div className="fd-assets-grid">{MODES.map(m=>{const t=summary.totals[m.id];return <button key={m.id} type="button" onClick={()=>{setSort(m.id);setPage(1);setInsightTab('assets')}}><small>{m.label}</small><strong><Value value={t.priced?t.gross:null} rate={fx}/></strong><span>{t.priced} оценено · {t.missing} без цены</span></button>;})}</div></section>}
      {insightTab==='assets'&&<>
      <div className="farm-section-head"><div><p className="farm-kicker">Рыночная аналитика</p><h2>Стоимость имущества</h2></div><div className="farm-caption farm-exchange">FLOWER · последнее изменение цены {timestamp(summary.marketAt)}<br/>{fx?<span><b>1 FLOWER = {format(fx.usdPerFlower,6)} $</b> · {timestamp(fx.capturedAt)}</span>:<span>Курс USD временно недоступен</span>}</div></div>
      {!summary.marketAvailable&&<p className="farm-error-box farm-panel">Рыночный источник пока недоступен. Инвентарь показан, цены не подменены нулём.</p>}
      <div className="farm-valuations">{MODES.map(m=>{
        const t=summary.totals[m.id], has=t.priced>0||Object.values(summary.counts).every(n=>n===0);
        return <button key={m.id} type="button" className={'farm-panel farm-valuation'+(sort===m.id?' is-selected':'')} onClick={()=>{setSort(m.id);setPage(1);setInsightTab('assets')}} aria-pressed={sort===m.id}>
          <div className="farm-valuation-label"><span>{m.label}</span><span className="farm-dot"/></div><strong><Value value={has?t.gross:null} rate={fx}/></strong>
          <div className="farm-net">После игровой комиссии <b><Value value={has?t.net:null} rate={fx}/></b></div>
          <p>{m.desc}</p><div className="farm-coverage"><span>{t.priced} оценено · {t.missing} без цены</span><div className="farm-progress"><i style={{width:`${(t.priced/(t.priced+t.missing||1))*100}%`}}/></div></div>
        </button>
      })}</div>
      <p className="farm-note">Это оценки предметов доступного инвентаря, а не цена продажи аккаунта. Баланс FLOWER не включён в итог. Глубина рынка, количество в оферах, индивидуальные ограничения и время исполнения сделки не учитываются. Обсидиан оценивается по всему запасу, но продать можно только 1 шт. в неделю. Комиссии ресурсов рассчитаны по острову, VIP и Trading Shrine на момент просмотра; для обсидиана и других предметов — 10%. Не учтены активы вне фермы, отдельные экономики и вещи в торговом эскроу.</p>
      <div className="farm-stats">
        <div className="farm-panel"><span>Баланс в игре</span><strong><Value value={summary.balance} rate={fx}/></strong></div>
        <div className="farm-panel"><span>Монеты</span><strong>{format(summary.coins,0)}</strong></div>
        <div className="farm-panel"><span>Опыт Bumpkin</span><strong>{format(summary.xp,0)}</strong></div>
        <div className="farm-panel"><span>{summary.ticketName??'Билеты главы'}</span><strong>{format(summary.tickets,0)}</strong></div>
      </div>
      </>}
      {insightTab==='bonuses'&&summary.economy&&<section className="farm-panel"><div className="farm-section-head"><div><p className="farm-kicker">Числовые эффекты</p><h2>Расчёты добычи перенесены в справочник</h2><p>Средний сбор, постоянные бонусы, тиры и скорость по этой ферме.</p></div><a className="farm-secondary" href={farmRefLink(summary.id,'mining')}>Открыть расчёт добычи</a></div></section>}
      {insightTab==='bonuses'&&summary.bonusCounts&&<FarmBonusPanel key={summary.id} id={summary.id} counts={summary.bonusCounts} catalogAvailable={summary.catalogAvailable}/>}
      {insightTab==='economy'&&summary.economy&&<FarmEconomyPanel economy={summary.economy} rate={fx}/>}
      {insightTab==='world'&&<FarmWorldPanel key={summary.id} id={summary.id}/>}
      {insightTab==='assets'&&<section className="farm-panel farm-inventory" ref={tableRef}>
        <div className="farm-table-head"><div><h2>Продаваемые предметы</h2><p>{Object.values(summary.counts).reduce((a,b)=>a+b,0)} позиций · {summary.excluded} неторгуемых или нераспознанных позиций исключено</p></div>
          <div className="farm-table-search"><input type="search" aria-label="Поиск предмета" placeholder="Поиск по названию" value={query} onChange={e=>setQuery(e.target.value)}/></div>
        </div>
        <div className="farm-filter-bar">{GROUPS.map(g=><button type="button" key={g.id} aria-pressed={group===g.id} onClick={()=>{setGroup(g.id);setPage(1)}} className={group===g.id?'is-active':''}>{g.label}{g.id!=='all'&&<small>{summary.counts[g.id]}</small>}</button>)}</div>
        {group!=='all'&&<div className="farm-subtotals">{MODES.map(m=><div key={m.id}><small>{m.label} · {summary.groups[group][m.id].priced} позиций</small><b><Value value={summary.groups[group][m.id].priced?summary.groups[group][m.id].gross:null} rate={fx}/></b></div>)}</div>}
        <div className="farm-table-options"><label><input type="checkbox" checked={missing} onChange={e=>{setMissing(e.target.checked);setPage(1)}}/> Без цены в выбранном сценарии</label><label><input type="checkbox" checked={unit} onChange={e=>setUnit(e.target.checked)}/> Цена за 1 шт.</label><span>{busy?'Загрузка…':`Показано ${data?.matched??0}`}</span></div>
        <div className="farm-table-scroll" aria-busy={busy}><table className="farm-table"><thead><tr><th>Предмет</th><th>Количество</th>{MODES.map(m=><th key={m.id}><button className={sort===m.id?'is-sort':''} onClick={()=>{setSort(m.id);setPage(1)}}>{m.label}</button></th>)}</tr></thead><tbody>
          {data?.rows.map(a=><tr key={a.group+':'+a.name}><td><div className="farm-item">{(a.sprite||ICONS[a.name])?<img src={a.sprite||ICONS[a.name]} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>:<span className="farm-item-icon" aria-hidden="true">{a.group==='buds'?'B':a.group==='pets'?'P':'•'}</span>}<div><strong>{a.name}</strong><small>{GROUPS.find(g=>g.id===a.group)?.label} · {a.capturedAt?timestamp(a.capturedAt):'Нет данных рынка'}</small>{a.weeklySaleLimit&&<small>Ограниченная продажа: {a.weeklySaleLimit} шт./нед.</small>}</div></div></td><td>{format(a.quantity,4)}</td>{MODES.map(m=><td key={m.id} className={sort===m.id?'farm-focus-price':''}><Value value={a.prices[m.id]==null?null:a.prices[m.id]!*(unit?1:a.quantity)} digits={4} rate={fx}/></td>)}</tr>)}
          {!data?.rows.length&&<tr><td colSpan={5} className="farm-table-empty">{busy?'Загружаем…':'Нет предметов по фильтру'}</td></tr>}
        </tbody></table></div>
        <div className="farm-pagination"><button className="farm-secondary" disabled={busy||!data||data.page<=1} onClick={()=>setPage(p=>p-1)}>Назад</button><span>Страница {data?.page??1} из {data?.pages??1}</span><button className="farm-secondary" disabled={busy||!data||data.page>=data.pages} onClick={()=>setPage(p=>p+1)}>Далее</button></div>
      </section>}
      {insightTab==='assets'&&<details className="farm-panel farm-details"><summary>Навыки и экипировка <span>{summary.skills.length} навыков</span></summary><h3>Навыки Bumpkin</h3><div className="farm-chip-list">{summary.skills.map(s=><span key={s.name}>{s.name} · {s.rank}</span>)}</div><h3>Экипировка</h3><div className="farm-chip-list">{summary.equipped.map(s=><span key={s}>{s}</span>)}</div></details>}
    </>}
  </div>;
}
