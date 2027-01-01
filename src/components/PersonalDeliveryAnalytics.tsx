import {useEffect,useState,type ReactNode} from 'react';
import {useFarmCalculator,FarmRefreshStatus} from './FarmCalculatorContext';
import {summarizeDeliveryRows,evaluateDeliveryTotal,summarizeCompletedDeliveryCosts} from '../lib/delivery-totals';
import type {DeliveryKind,DeliveryValue} from '../lib/delivery-analytics';
import type {FarmDeliveryCurrent,FarmDeliveryHistory,PersonalDeliveryResult} from '../lib/personal-deliveries';
import {NPC_PORTRAITS} from '../lib/npc-portraits.generated';
import SflItemIcon from './SflItemIcon';
import './DeliveryAnalytics.css';
import './PersonalDeliveryAnalytics.css';
import CalculationModeToggle from './CalculationModeToggle';

const fmt=(n:number|null,digits=4)=>n===null||!Number.isFinite(n)?'—':Math.abs(n)>0&&Math.abs(n)<10**(-digits)?n.toLocaleString('ru-RU',{maximumSignificantDigits:3}):n.toLocaleString('ru-RU',{maximumFractionDigits:digits});
const when=(t:string|number)=>new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'})+' UTC';
const npcName=(npc:string)=>npc==="pumpkin' pete"?'Pumpkin Pete':npc.split(/\s+/).map(s=>s.slice(0,1).toUpperCase()+s.slice(1)).join(' ');
const coin='/sprites/ui/coins.png',flower='/sprites/icons/flower_token.webp';
function Money({value,lower=false}:{value:number|null;lower?:boolean}){
 return value===null?<span>—</span>:<span className="da-flower-amount">{lower?'≥ ':''}{fmt(value)}<img src={flower} alt="FLOWER" width="17" height="17"/></span>;
}
function Reward({kind,ticket,count,compact=false}:{kind:DeliveryKind;ticket:string|null;count:number|null;compact?:boolean}){
 if(count===null)return <>—</>;
 if(kind==='flower')return <Money value={count}/>;
 const unit=kind==='tickets'?ticket??'билетов':'монет';
 return <span className="da-total-reward" title={compact?fmt(count,2)+' '+unit:undefined} aria-label={compact?fmt(count,2)+' '+unit:undefined}>{kind==='tickets'?ticket?<SflItemIcon name={ticket} size={19}/>:null:<img className="da-currency-icon" src={coin} alt="" width="19" height="19"/>}{fmt(count,2)}{(!compact||kind==='tickets'&&!ticket)&&' '+unit}</span>;
}
function Npc({npc}:{npc:string}){
 const file=Object.hasOwn(NPC_PORTRAITS,npc)?NPC_PORTRAITS[npc]:null;
 return <span className="da-npc-name"><span className="da-npc-portrait da-npc-portrait-sm" aria-hidden="true">{file?<img src={'/sprites/npcs/'+file+'.webp'} alt="" loading="lazy"/>:npcName(npc).slice(0,1)}</span><strong>{npcName(npc)}</strong></span>;
}
function Items({items,available}:{items:DeliveryValue['items'];available?:Record<string,number|null>}){
 return <div className="da-items">{Object.entries(items??{}).map(([name,n])=>{const have=available?.[name];return <span key={name} className={have!==undefined&&have!==null?(have+1e-8>=n?'da-item-enough':'da-item-short'):''}><SflItemIcon name={name} size={22}/><b>{fmt(n)}</b> {name}{have!==undefined&&have!==null&&have+1e-8<n?<small> · есть {fmt(have)}</small>:null}</span>})}</div>;
}
const costOf=(r:DeliveryValue,scenario:'buy'|'sell',fee:number)=>scenario==='buy'?r.cost:r.sale&&!r.sale.missing.length?r.sale.bulk*(1-fee)+r.sale.fixed*.9:null;
const knownCostOf=(r:DeliveryValue,scenario:'buy'|'sell',fee:number)=>scenario==='buy'?r.knownCost:r.sale&&(r.sale.bulk>0||r.sale.fixed>0)?r.sale.bulk*(1-fee)+r.sale.fixed*.9:null;
const ready=(r:FarmDeliveryCurrent,at:number)=>!r.blocked&&r.readyAt!==null&&r.readyAt<=at&&Object.entries(r.items??{}).every(([name,n])=>r.available[name]!==null&&r.available[name]!==undefined&&r.available[name]!+1e-8>=n);
const ratio=(r:DeliveryValue,cost:number|null)=>cost===null?null:r.kind==='tickets'?r.reward>0?cost/r.reward:null:r.rewardFlower===null?null:r.rewardFlower-cost;
export default function PersonalDeliveryAnalytics({mode,selectedView,navigation}:{mode:'chapter'|'reference';selectedView?:'current'|'history';navigation?:ReactNode}){
 const ctx=useFarmCalculator(),farm=ctx?.snapshot?.id===ctx?.selection.id?ctx?.snapshot:null,id=ctx?.selection.id??'';
 const [kind,setKind]=useState<DeliveryKind>(mode==='chapter'?'tickets':'coins'),[localView,setView]=useState<'current'|'history'>('current'),[scenario,setScenario]=useState<'buy'|'sell'>('buy');
 const view=selectedView??localView,compactChapter=mode==='chapter'&&!!navigation;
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
 const orders=result?.current??[],available=orders.filter(r=>ready(r,now)),active=orders.filter(r=>!r.blocked);
 const evalRow=(r:DeliveryValue)=>ratio(r,costOf(r,scenario,fee));
 const sorted=(onlyReady?available:orders).slice().sort((a,b)=>Number(ready(b,now))-Number(ready(a,now))||(kind==='tickets'?(evalRow(a)??Infinity)-(evalRow(b)??Infinity):(evalRow(b)??-Infinity)-(evalRow(a)??-Infinity))||a.npc.localeCompare(b.npc));
 const total=summarizeDeliveryRows(active,undefined,true),evaluated=evaluateDeliveryTotal(total,kind,scenario,fee);
 const label=kind==='tickets'?'Цена билета':'Прибыль (экв.)',costLabel=scenario==='buy'?'Стоимость':'Вместо сдачи';
 const hist=result?.history??[];
 const completed=result?.completedCurrent??[];
 return <section className={"da-root da-personal"+(compactChapter?" pd-chapter":"")} aria-label="Персональные доставки">
  <header className="pd-header">
   <div><h3>{mode==='chapter'?'Доставки за билеты':'Доставки за монеты и FLOWER'}</h3><div className="pd-farm"><strong>{farm?farm.name+' #'+farm.id:'Ферма #'+id}</strong><small>{result?'Снимок: '+when(result.capturedAt):farm?'Снимок: '+when(farm.capturedAt):'Загружаем данные…'}</small></div></div>
   <button type="button" className="da-more pd-refresh" aria-label="Обновить ферму" onClick={()=>ctx?.refresh()} disabled={!farm||ctx?.busy||ctx?.refreshing||!!ctx?.refreshNotice?.retryAt&&ctx.refreshNotice.retryAt>now}>{ctx?.refreshing?'Обновляем…':compactChapter?'Обновить':'Обновить ферму'}</button>
   <FarmRefreshStatus notice={ctx?.refreshNotice??null} now={now}/>
  </header>
  <div className="pd-toolbar">
   {navigation??<div className="da-tabs" role="group" aria-label="Персональная история"><button type="button" aria-pressed={view==='current'} onClick={()=>setView('current')}>Мои заказы</button><button type="button" aria-pressed={view==='history'} onClick={()=>setView('history')}>История сдач <span className="da-wip-badge">Бета</span></button></div>}
   {mode==='reference'&&<div className="da-tabs" role="group" aria-label="Награда">{(['coins','flower'] as const).map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={()=>setKind(k)}><img className="da-currency-icon" src={k==='coins'?coin:flower} alt="" width="19" height="19"/>{k==='coins'?'Монеты':'FLOWER'}</button>)}</div>}
   <div className="pd-scenario"><CalculationModeToggle mode={scenario} onChange={setScenario}/><small className="pd-scenario-fee" aria-hidden={scenario!=='sell'}>Комиссия {fmt(fee*100,2)}%</small></div>
  </div>
  {error?<div className="da-empty">Не удалось загрузить заказы. <button onClick={()=>setReload(n=>n+1)}>Повторить</button></div>:!result?<div className="da-empty" role="status">{ctx?.message||'Загружаем реальные заказы…'}</div>:<>
   {now-at>24*3600000&&<div className="da-note da-warning">Снимок старше суток. Обновите ферму, чтобы проверить актуальность заказов.</div>}
   {view==='current'?<>
    <section className="da-total-panel pd-total"><div className="da-total-head"><strong>Итого по открытым заказам</strong>{!compactChapter&&<small><b className="da-good">{available.length} из {orders.length}</b> доступны по ресурсам</small>}</div>
     <div className="da-total-grid"><div><span>{scenario==='buy'?'Общая стоимость':'Упущенная выручка'}</span><strong><Money value={evaluated.cost??evaluated.knownCost} lower={evaluated.cost===null&&evaluated.knownCost!==null}/></strong></div><div><span>Общая награда</span><strong><Reward kind={kind} ticket={result.ticketName} count={total.reward}/></strong></div><div><span>{kind==='tickets'?'Средняя цена билета':'Итоговая прибыль (экв.)'}</span><strong className={kind==='tickets'||evaluated.profit===null?'':evaluated.profit>=0?'da-good':'da-bad'}><Money value={kind==='tickets'?(evaluated.pricePerTicket??evaluated.knownPricePerTicket):evaluated.profit} lower={kind==='tickets'&&evaluated.pricePerTicket===null&&evaluated.knownPricePerTicket!==null}/></strong></div></div>
     {evaluated.pricedNpcs<active.length&&<small className="pd-partial">Нет полной цены у {active.length-evaluated.pricedNpcs} из {active.length} заказов. ≥ — известная часть стоимости.</small>}
     <details className="pd-help"><summary>Как считаем итог</summary><p>Все открытые заказы, кроме заблокированных. Награда уже с бонусами фермы. Ресурсы из снимка проверены отдельно для каждого заказа, без резервирования между заказами. Время открытия проверяется по текущему времени. Сортировка: сначала доступные, затем {kind==='tickets'?'дешевле билет':'выше прибыль'}. Игровые ограничения проверяйте в игре. {scenario==='sell'?'Выручка за продаваемые ресурсы (или ингредиенты) после комиссии.':'Цена покупки, оценка производства или эквивалент продажи NPC за монеты. Неизвестные цены не подменяем нулём.'}</p></details>
    </section>
    <div className="pd-list-head">{compactChapter?<><label className="pd-ready-filter"><input type="checkbox" checked={onlyReady} onChange={e=>setOnlyReady(e.target.checked)}/> Только доступные <b>{available.length}/{orders.length}</b></label><small>По каждому заказу, без резерва</small></>:<><div className="da-tabs pd-filter" role="group" aria-label="Фильтр заказов"><button type="button" aria-pressed={!onlyReady} onClick={()=>setOnlyReady(false)}>Все <b>{orders.length}</b></button><button type="button" aria-pressed={onlyReady} onClick={()=>setOnlyReady(true)}>Есть ресурсы <b>{available.length}</b></button></div><small>Сначала доступные · {kind==='tickets'?'дешевле билет':'выше прибыль'}</small></>}</div>
    {!sorted.length?<div className="da-empty">Нет {onlyReady?'доступных':'открытых'} заказов этого типа в снимке.</div>:<div className="pd-grid">{sorted.map((r,i)=>{
     const cost=costOf(r,scenario,fee),known=knownCostOf(r,scenario,fee),value=evalRow(r),isReady=ready(r,now);
     const knownTicket=kind==='tickets'&&!r.blocked&&cost===null&&known!==null&&r.reward>0?known/r.reward:null;
     const state=r.blocked?'Закрыто':r.readyAt===null?'Время неизвестно':r.readyAt>now?'Ожидает':isReady?'Ресурсы есть':Object.values(r.available).some(n=>n==null)?'Остатки неизвестны':'Не хватает ресурсов';
     const missing=scenario==='buy'?r.missing:r.sale?.missing??[];
     const excluded=scenario==='sell'?r.sale?.excluded??[]:[];
     return <article className={'da-card pd-card'+(isReady?' pd-card-ready':'')} key={r.npc+JSON.stringify(r.items)+i}>
      <div className="da-card-title"><Npc npc={r.npc}/><span className={'pd-status'+(isReady?' pd-status-ready':'')}>{state}</span></div>
      <Items items={r.items} available={r.available}/>
      <dl className="pd-metrics"><Metric label={costLabel}><Money value={cost??known} lower={cost===null&&known!==null}/></Metric><Metric label="Награда">{r.blocked?'Закрыто':<Reward kind={kind} ticket={r.ticket} count={r.reward} compact/>}</Metric><Metric label={label} featured tone={kind==='tickets'||value===null?'':value>=0?'da-good':'da-bad'}><Money value={value??knownTicket} lower={value===null&&knownTicket!==null}/></Metric></dl>
      {cost===null&&!r.blocked&&<small className="pd-partial">{r.knownCost!==null&&scenario==='buy'?'Частичная оценка':'Нет полной цены'}</small>}
      {r.readyAt!==null&&r.readyAt>now&&<small className="da-muted">Откроется: {when(r.readyAt)}</small>}
      {(r.note||r.boosts.length>0||missing.length>0||excluded.length>0||r.estimates.length>0)&&<details className="pd-details"><summary>Детали расчёта{r.boosts.length>0&&<span className="pd-details-label"> · бонусы учтены</span>}</summary>
       {r.note&&<p>{r.note}</p>}
       {r.boosts.length>0&&<div className="da-bonus-chips da-order-bonuses">{r.boosts.map(b=><span key={b.name}>{b.name} {b.value}</span>)}</div>}
       {missing.length>0&&<p>{scenario==='buy'?'Нет цены: ':'Нет данных рынка: '}{missing.join(', ')}</p>}
       {excluded.length>0&&<p>Не входит в выручку: {excluded.join(', ')}</p>}
       {r.estimates.length>0&&<p>{r.estimates.join(' · ')}</p>}
      </details>}
     </article>;
    })}</div>}
    <CompletedOrders rows={completed} now={now} kind={kind} scenario={scenario} fee={fee}/>
   </>:<>
    <section className={'pd-history-intro '+(result.archive==='ready'?'':'da-warning')}>
     <div><strong>{result.archive==='ready'?'История сохраняется автоматически':'Архив недоступен'}</strong></div>
     <small>{result.archive==='ready'?(result.since?'Сбор с '+when(result.since):'С первого снимка')+' · '+hist.length+' записей':'Сохранение пока не подтверждено.'}</small>
     <details className="pd-help"><summary>О данных и точности</summary><p>{result.archive==='ready'?'Архив учитывает обновления кэша фермы; старые заказы, которых не было в снимках, не восстановить.':'Показаны только завершённые заказы текущего снимка.'} Бета: проверяем историю на реальных сдачах. Награда в истории базовая: бонусы в момент сдачи API не хранит. Стоимость оценена по историческим ценам, если они доступны. В историю входят только заказы с собственной отметкой о сдаче. Изменения счётчиков без такой отметки не оцениваем.</p></details>
    </section>
    {!hist.length?<div className="da-empty pd-empty-history"><strong>Сдач пока нет в истории</strong><span>Выполните заказ в игре. После обновления снимка подтверждённые сдачи появятся здесь автоматически.</span></div>:<div className="pd-grid">{hist.slice(0,limit).map(r=><HistoryCard key={r.key} r={r} scenario={scenario} fee={fee}/>)}</div>}
    {limit<hist.length&&<button type="button" className="da-more" onClick={()=>setLimit(n=>n+24)}>Показать ещё</button>}
    {result.unmatched.length>0&&<details className="da-method"><summary>Неподтверждённые изменения счётчиков</summary><p>Счётчики NPC выросли между снимками, но у конкретных заказов нет подтверждения сдачи. Не считаем их отдельными сданными заказами и не оцениваем стоимость или награду.</p>{result.unmatched.map(r=><div key={r.key} className="da-note">{npcName(r.npc)} · {r.count} · {when(r.at)}</div>)}</details>}
   </>}
  </>}
 </section>;
}
function CompletedOrders({rows,now,kind,scenario,fee}:{rows:FarmDeliveryHistory[];now:number;kind:DeliveryKind;scenario:'buy'|'sell';fee:number}){
 const time=(at:string)=>Math.floor(Date.parse(at)/86400000)===Math.floor(now/86400000)?new Date(at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC':when(at);
 const total=summarizeCompletedDeliveryCosts(rows.map(r=>r.value??null),kind,scenario,fee);
 return <details className="pd-completed" open>
  <summary><span className="pd-completed-title"><span className="pd-completed-check" aria-hidden="true">✓</span> Сданные заказы <b>{rows.length}</b></span>{rows.length>0&&<span className="pd-completed-total"><small>Итого</small><strong><Money value={total.cost??total.knownCost} lower={total.cost===null&&total.knownCost!==null}/></strong></span>}</summary>
  {!rows.length?<p className="pd-completed-note">В текущем списке фермы нет сданных заказов.</p>:<div className="pd-completed-list">{rows.map(r=>{
   const value=r.value,cost=value?costOf(value,scenario,fee):null,known=value?knownCostOf(value,scenario,fee):null;
   const missing=value?(scenario==='buy'?value.missing:value.sale?.missing??[]):[];
   return <article key={r.key} className="pd-completed-row">
    <Npc npc={r.npc}/><Items items={r.items}/>
    <span className="pd-completed-value" title={cost===null?(missing.length?'Нет цены: '+missing.join(', '):'Нет полной исторической оценки'):scenario==='buy'?'Оценка стоимости на дату сдачи':'Оценка продажи на дату сдачи'}><Money value={cost??known} lower={cost===null&&known!==null}/></span>
    <span className="pd-completed-time" title={when(r.at)}><span>Сдано</span><small>{time(r.at)}</small></span>
   </article>;
  })}</div>}
  {rows.length>0&&<p className="pd-completed-note">{scenario==='buy'?'Оценка стоимости':'Упущенная выручка с учётом комиссии'} по ценам на момент сдачи. {total.priced<total.count&&<>Нет полной цены у {total.count-total.priced} из {total.count}. ≥ — известный минимум. </>}Сданные не входят в итог по открытым.</p>}
 </details>;
}
function Metric({label,children,featured=false,tone=''}:{label:string;children:ReactNode;featured?:boolean;tone?:string}){
 return <div className={featured?'pd-metric-featured':''}><dt>{label}</dt><dd className={tone}>{children}</dd></div>;
}
function HistoryCard({r,scenario,fee}:{r:FarmDeliveryHistory;scenario:'buy'|'sell';fee:number}){
 const value=r.value,cost=value?costOf(value,scenario,fee):null,known=value?knownCostOf(value,scenario,fee):null,estimate=value?ratio(value,cost):null;
 const knownTicket=value?.kind==='tickets'&&cost===null&&known!==null&&value.reward>0?known/value.reward:null;
 return <article className="da-card pd-card"><div className="da-card-title"><Npc npc={r.npc}/><span className="pd-status pd-status-ready">Сдано</span></div><small className="da-muted">{r.from?when(r.from)+' — ':''}{when(r.at)}</small><Items items={r.items}/><dl className="pd-metrics"><Metric label={scenario==='buy'?'Стоимость на дату':'Продажа на дату'}><Money value={cost??known} lower={cost===null&&known!==null}/></Metric><Metric label="Базовая награда">{r.kind?<Reward kind={r.kind} ticket={r.ticket} count={r.base} compact/>:<>—</>}</Metric><Metric label={r.kind==='tickets'?'Цена базового билета':'Прибыль без бонусов'} featured><Money value={estimate??knownTicket} lower={estimate===null&&knownTicket!==null}/></Metric></dl></article>;
}
