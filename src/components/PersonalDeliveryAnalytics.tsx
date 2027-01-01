import {useEffect,useState} from 'react';
import {useFarmCalculator,FarmRefreshStatus} from './FarmCalculatorContext';
import {summarizeDeliveryRows,evaluateDeliveryTotal} from '../lib/delivery-totals';
import type {DeliveryKind,DeliveryValue} from '../lib/delivery-analytics';
import type {FarmDeliveryCurrent,FarmDeliveryHistory,PersonalDeliveryResult} from '../lib/personal-deliveries';
import {NPC_PORTRAITS} from '../lib/npc-portraits.generated';
import SflItemIcon from './SflItemIcon';
import './DeliveryAnalytics.css';

const fmt=(n:number|null,digits=4)=>n===null||!Number.isFinite(n)?'—':Math.abs(n)>0&&Math.abs(n)<10**(-digits)?n.toLocaleString('ru-RU',{maximumSignificantDigits:3}):n.toLocaleString('ru-RU',{maximumFractionDigits:digits});
const when=(t:string|number)=>new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'})+' UTC';
const npcName=(npc:string)=>npc==="pumpkin' pete"?'Pumpkin Pete':npc.split(/\s+/).map(s=>s.slice(0,1).toUpperCase()+s.slice(1)).join(' ');
const coin='/sprites/ui/coins.png',flower='/sprites/icons/flower_token.webp';
function Money({value,lower=false}:{value:number|null;lower?:boolean}){
 return value===null?<span>—</span>:<span className="da-flower-amount">{lower?'≥ ':''}{fmt(value)}<img src={flower} alt="FLOWER" width="17" height="17"/></span>;
}
function Reward({kind,ticket,count}:{kind:DeliveryKind;ticket:string|null;count:number|null}){
 if(count===null)return <>—</>;
 if(kind==='flower')return <Money value={count}/>;
 return <span className="da-total-reward">{kind==='tickets'?ticket?<SflItemIcon name={ticket} size={19}/>:null:<img className="da-currency-icon" src={coin} alt="" width="19" height="19"/>}{fmt(count,2)} {kind==='tickets'?ticket??'билетов':'монет'}</span>;
}
function Npc({npc}:{npc:string}){
 const file=Object.hasOwn(NPC_PORTRAITS,npc)?NPC_PORTRAITS[npc]:null;
 return <span className="da-npc-name"><span className="da-npc-portrait" aria-hidden="true">{file?<img src={'/sprites/npcs/'+file+'.webp'} alt="" loading="lazy"/>:npcName(npc).slice(0,1)}</span><strong>{npcName(npc)}</strong></span>;
}
function Items({items,available}:{items:DeliveryValue['items'];available?:Record<string,number|null>}){
 return <div className="da-items">{Object.entries(items??{}).map(([name,n])=>{const have=available?.[name];return <span key={name} className={have!==undefined&&have!==null?(have+1e-8>=n?'da-item-enough':'da-item-short'):''}><SflItemIcon name={name} size={22}/><b>{fmt(n)}</b> {name}{have!==undefined&&have!==null&&have+1e-8<n?<small> · есть {fmt(have)}</small>:null}</span>})}</div>;
}
const costOf=(r:DeliveryValue,scenario:'buy'|'sell',fee:number)=>scenario==='buy'?r.cost:r.sale&&!r.sale.missing.length?r.sale.bulk*(1-fee)+r.sale.fixed*.9:null;
const ready=(r:FarmDeliveryCurrent,at:number)=>!r.blocked&&r.readyAt!==null&&r.readyAt<=at&&Object.entries(r.items??{}).every(([name,n])=>r.available[name]!==null&&r.available[name]!==undefined&&r.available[name]!+1e-8>=n);
const ratio=(r:DeliveryValue,cost:number|null)=>cost===null?null:r.kind==='tickets'?r.reward>0?cost/r.reward:null:r.rewardFlower===null?null:r.rewardFlower-cost;
export default function PersonalDeliveryAnalytics({mode}:{mode:'chapter'|'reference'}){
 const ctx=useFarmCalculator(),farm=ctx?.snapshot?.id===ctx?.selection.id?ctx?.snapshot:null,id=ctx?.selection.id??'';
 const [kind,setKind]=useState<DeliveryKind>(mode==='chapter'?'tickets':'coins'),[view,setView]=useState<'current'|'history'>('current'),[scenario,setScenario]=useState<'buy'|'sell'>('buy');
 const [data,setData]=useState<PersonalDeliveryResult|null>(null),[error,setError]=useState(false),[reload,setReload]=useState(0),[now,setNow]=useState(Date.now),[onlyReady,setOnlyReady]=useState(false),[limit,setLimit]=useState(24);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[]);
 useEffect(()=>{
  setData(null);setError(false);setLimit(24);if(!id||!farm?.capturedAt)return;
  const c=new AbortController();
  fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'personal-deliveries',kind,history:view==='history'?'1':'0'}),{signal:c.signal,cache:'no-store'}).then(async r=>{if(!r.ok||r.status===202)throw Error('fetch');const d=await r.json();if(d.id!==id||d.kind!==kind||!Array.isArray(d.current)||!Array.isArray(d.history)||!Array.isArray(d.unmatched))throw Error('shape');return d as PersonalDeliveryResult;}).then(d=>{if(!c.signal.aborted)setData(d)}).catch(()=>{if(!c.signal.aborted)setError(true)});
  return()=>c.abort();
 },[id,kind,view,farm?.capturedAt,reload]);
 useEffect(()=>setLimit(24),[view,onlyReady,scenario]);
 const result=data?.id===id&&data.kind===kind?data:null;
 const at=result?Date.parse(result.capturedAt):now,fee=farm?.resourceFee??.15;
 const orders=result?.current??[],available=orders.filter(r=>ready(r,at)),active=orders.filter(r=>!r.blocked);
 const evalRow=(r:DeliveryValue)=>ratio(r,costOf(r,scenario,fee));
 const sorted=(onlyReady?available:orders).slice().sort((a,b)=>Number(ready(b,at))-Number(ready(a,at))||(kind==='tickets'?(evalRow(a)??Infinity)-(evalRow(b)??Infinity):(evalRow(b)??-Infinity)-(evalRow(a)??-Infinity))||a.npc.localeCompare(b.npc));
 const total=summarizeDeliveryRows(active,undefined,true),evaluated=evaluateDeliveryTotal(total,kind,scenario,fee);
 const label=kind==='tickets'?'Цена 1 билета':'Прибыль (экв.)',costLabel=scenario==='buy'?'Стоимость доставки':'Продажа вместо сдачи';
 const hist=result?.history??[];
 return <section className="da-root" aria-label="Персональные доставки">
  <header className="da-head"><div><small>ЗАКАЗЫ ФЕРМЫ</small><h3>{mode==='chapter'?'Доставки за билеты':'Доставки за монеты и FLOWER'}</h3><p>Реальные заказы, личные бонусы и остатки ресурсов выбранной фермы.</p></div>
   {mode==='reference'&&<div className="da-tabs" role="group" aria-label="Награда">{(['coins','flower'] as const).map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={()=>setKind(k)}><img className="da-currency-icon" src={k==='coins'?coin:flower} alt="" width="19" height="19"/>{k==='coins'?'Монеты':'FLOWER'}</button>)}</div>}
  </header>
  <div className="da-farm-bonuses"><strong>{farm?farm.name+' #'+farm.id:'Ферма #'+id}</strong><div className="da-farm-foot"><small>{result?'Снимок: '+when(result.capturedAt):farm?'Снимок: '+when(farm.capturedAt):'Загружаем данные фермы…'}</small><button type="button" className="da-more" onClick={()=>ctx?.refresh()} disabled={!farm||ctx?.busy||ctx?.refreshing||!!ctx?.refreshNotice?.retryAt&&ctx.refreshNotice.retryAt>now}>{ctx?.refreshing?'Обновляем…':'Обновить ферму'}</button></div><FarmRefreshStatus notice={ctx?.refreshNotice??null} now={now}/></div>
  <div className="da-tabs" role="group" aria-label="Персональная история"><button type="button" aria-pressed={view==='current'} onClick={()=>setView('current')}>Мои заказы</button><button type="button" aria-pressed={view==='history'} onClick={()=>setView('history')}>История сдач <span className="da-wip-badge">Бета</span></button></div>
  <div className="da-scenario"><div className="da-tabs" role="group" aria-label="Способ расчёта"><button type="button" aria-pressed={scenario==='buy'} onClick={()=>setScenario('buy')}>Купить / произвести</button><button type="button" aria-pressed={scenario==='sell'} onClick={()=>setScenario('sell')}>Продать вместо сдачи</button></div>{scenario==='sell'&&<small>Комиссия {fmt(fee*100,2)}% · по ферме</small>}</div>
  {error?<div className="da-empty">Не удалось загрузить заказы. <button onClick={()=>setReload(n=>n+1)}>Повторить</button></div>:!result?<div className="da-empty" role="status">{ctx?.message||'Загружаем реальные заказы…'}</div>:<>
   {now-at>24*3600000&&<div className="da-note da-warning">Снимок старше суток. Обновите ферму, чтобы проверить актуальность заказов.</div>}
   {view==='current'?<>
    <section className="da-total-panel"><div className="da-total-head"><strong>Итого по открытым заказам</strong><small>Хватает ресурсов: <b className="da-good">{available.length}/{orders.length}</b></small></div>
     <div className="da-total-grid"><div><span>{scenario==='buy'?'Общая стоимость':'Упущенная выручка'}</span><strong><Money value={evaluated.cost??evaluated.knownCost} lower={evaluated.cost===null&&evaluated.knownCost!==null}/></strong></div><div><span>Общая награда</span><strong><Reward kind={kind} ticket={result.ticketName} count={total.reward}/></strong></div><div><span>{kind==='tickets'?'Средняя цена билета':'Итоговая прибыль (экв.)'}</span><strong><Money value={kind==='tickets'?evaluated.pricePerTicket:evaluated.profit}/></strong></div></div>
     <small>Все открытые заказы, кроме заблокированных. Награда уже с бонусами фермы; готовность проверена по ресурсам каждого заказа отдельно, без резервирования между заказами. Игровые ограничения проверяйте в игре. {evaluated.pricedNpcs<active.length?'Полностью оценены '+evaluated.pricedNpcs+' из '+active.length+'. ≥ — известный минимум.':''}</small>
    </section>
    <div className="da-controls"><label><input type="checkbox" checked={onlyReady} onChange={e=>setOnlyReady(e.target.checked)}/> Только доступные по ресурсам</label><span>{sorted.length} заказов</span></div>
    {!sorted.length?<div className="da-empty">Нет {onlyReady?'доступных':'открытых'} заказов этого типа в снимке.</div>:<div className="da-grid">{sorted.map((r,i)=>{
     const cost=costOf(r,scenario,fee),value=evalRow(r),isReady=ready(r,at);
     const state=r.blocked?'Закрыто':r.readyAt===null?'Время неизвестно':r.readyAt>at?'Ожидает':isReady?'Хватает ресурсов':'Не хватает ресурсов';
     return <article className="da-card" key={r.npc+JSON.stringify(r.items)+i}><div className="da-card-title"><Npc npc={r.npc}/><span className={isReady?'da-good':'da-muted'}>{state}</span></div><Items items={r.items} available={r.available}/>
      <div className="da-values"><div><span>{costLabel}</span><strong><Money value={scenario==='buy'&&cost===null?r.knownCost:cost} lower={scenario==='buy'&&cost===null&&r.knownCost!==null}/></strong></div><div><span>Награда</span><strong>{r.blocked?'Закрыто':<Reward kind={kind} ticket={r.ticket} count={r.reward}/>}</strong></div><div><span>{label}</span><strong className={kind==='tickets'||value===null?'':value>=0?'da-good':'da-bad'}><Money value={value}/></strong></div></div>
      {r.readyAt!==null&&r.readyAt>at&&<small className="da-muted">Откроется: {when(r.readyAt)}</small>}{r.note&&<small className="da-muted">{r.note}</small>}{r.boosts.length>0&&<div className="da-bonus-chips da-order-bonuses">{r.boosts.map(b=><span key={b.name}>{b.name} {b.value}</span>)}</div>}{scenario==='buy'&&r.missing.length>0&&<small className="da-muted">Нет цены: {r.missing.join(', ')}</small>}{scenario==='sell'&&r.sale?.excluded.length? <small className="da-muted">Не входит в выручку: {r.sale.excluded.join(', ')}</small>:null}{scenario==='sell'&&r.sale?.missing.length?<small className="da-muted">Нет данных рынка: {r.sale.missing.join(', ')}</small>:null}{r.estimates.length>0&&<details className="da-ingredients-note"><summary>Основание оценки</summary><small>{r.estimates.join(' · ')}</small></details>}
     </article>;
    })}</div>}
   </>:<>
    <div className={'da-note '+(result.archive==='ready'?'':'da-warning')}><strong>{result.archive==='ready'?'История сохраняется автоматически':'Архив не доступен'}</strong><p>{result.archive==='ready'?'Сбор начат '+(result.since?when(result.since):'с первого снимка')+'. Архив учитывает обновления кэша фермы; старые заказы, которых не было в снимках, не восстановить.':'Показаны только завершённые заказы текущего снимка. Сохранение пока не подтверждено.'} Бета: проверяем историю на реальных сдачах. Награда в истории базовая: бонусы в момент сдачи API не хранит. Стоимость оценена по историческим ценам, если они доступны. По счётчику сдача подтверждается, но состав исчезнувшего заказа предполагаемый.</p></div>
    {!hist.length?<div className="da-empty">История этого типа пока пуста. Не нужно отмечать сдачи вручную: после следующего снимка появятся подтверждённые записи.</div>:<div className="da-grid">{hist.slice(0,limit).map(r=><HistoryCard key={r.key} r={r} scenario={scenario} fee={fee}/>)}</div>}
    {limit<hist.length&&<button type="button" className="da-more" onClick={()=>setLimit(n=>n+24)}>Показать ещё</button>}
    {result.unmatched.length>0&&<details className="da-method"><summary>Сдачи без восстановленного заказа</summary><p>Счётчики NPC выросли между снимками, но конкретные корзины не удалось однозначно определить. Не включаем в расчёт стоимости или награды; тип заказа также может быть неизвестен.</p>{result.unmatched.map(r=><div key={r.key} className="da-note">{npcName(r.npc)} · {r.count} · {when(r.at)}</div>)}</details>}
   </>}
  </>}
 </section>;
}
function HistoryCard({r,scenario,fee}:{r:FarmDeliveryHistory;scenario:'buy'|'sell';fee:number}){
 const value=r.value,cost=value?costOf(value,scenario,fee):null,estimate=value?ratio(value,cost):null;
 return <article className="da-card"><div className="da-card-title"><Npc npc={r.npc}/><span className={r.source==='completed'?'da-good':'da-muted'}>{r.source==='completed'?'Сдано':'По счётчику'}</span></div><small className="da-muted">{r.from?when(r.from)+' — ':''}{when(r.at)}</small><Items items={r.items}/><div className="da-values"><div><span>{scenario==='buy'?'Стоимость на дату':'Продажа по ценам на дату'}</span><strong><Money value={cost??(scenario==='buy'?value?.knownCost??null:null)} lower={cost===null&&scenario==='buy'&&value?.knownCost!=null}/></strong></div><div><span>Базовая награда</span><strong>{r.kind?<Reward kind={r.kind} ticket={r.ticket} count={r.base}/>:<>—</>}</strong></div><div><span>{r.kind==='tickets'?'Цена базового билета':'Расчётная прибыль без бонусов'}</span><strong><Money value={estimate}/></strong></div></div>{r.source==='counter'&&<small className="da-muted">Состав последнего наблюдавшегося заказа; точная дата сдачи неизвестна.</small>}</article>;
}
