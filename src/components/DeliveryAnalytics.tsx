import {useEffect,useMemo,useState,type ReactNode} from 'react';
import type {DeliveryNpcHistory,DeliveryKind,DeliveryValue} from '../lib/delivery-analytics';
import SflItemIcon from './SflItemIcon';
import {FarmCalculatorProvider,useFarmCalculator,FarmRefreshStatus} from './FarmCalculatorContext';
import {summarizeDeliveryRows,evaluateDeliveryTotal,type DeliveryDayTotal} from '../lib/delivery-totals';
import {deliveryRewardBonus} from '../lib/delivery-bonuses';
import {NPC_PORTRAITS} from '../lib/npc-portraits.generated';
import './DeliveryAnalytics.css';
import PersonalDeliveryAnalytics from './PersonalDeliveryAnalytics';
import CalculationModeToggle from './CalculationModeToggle';
import TicketVariantStatistics from './TicketVariantStatistics';

type Result={kind:DeliveryKind;source:string;detailActive:boolean;days:number;chapter:string|null;ticketName:string|null;capturedAt:string|null;observations:number;current:DeliveryValue[];npcHistory:DeliveryNpcHistory[];dailyTotals:DeliveryDayTotal[]};
const fmt=(n:number|null,digits=4)=>n===null||!Number.isFinite(n)?'—':Math.abs(n)>0&&Math.abs(n)<10**(-digits)?n.toLocaleString('ru-RU',{maximumSignificantDigits:3}):n.toLocaleString('ru-RU',{maximumFractionDigits:digits});
const day=(v:string)=>new Date(v.length===10?v+'T00:00:00Z':v).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const npcName=(npc:string)=>npc==="pumpkin' pete"?'Pumpkin Pete':npc.split(/\s+/).map(s=>s.slice(0,1).toUpperCase()+s.slice(1)).join(' ');
function FlowerAmount({value,lower=false}:{value:number|null;lower?:boolean}){
 if(value===null||!Number.isFinite(value))return <>—</>;
 return <span className="da-flower-amount">{lower?'≥ ':''}{fmt(value)}<img src="/sprites/icons/flower_token.webp" width="17" height="17" alt="FLOWER" title="FLOWER" className="da-currency-icon"/></span>;
}
function Portrait({npc,small=false}:{npc:string;small?:boolean}){
 const file=Object.hasOwn(NPC_PORTRAITS,npc)?NPC_PORTRAITS[npc]:null;
 return <span aria-hidden="true" className={'da-npc-portrait'+(small?' da-npc-portrait-sm':'')}>{file?<img src={'/sprites/npcs/'+file+'.webp'} alt="" loading="lazy" decoding="async"/>:<span>{npcName(npc).slice(0,1)}</span>}</span>;
}
function CurrencyIcon({kind,ticket}:{kind:DeliveryKind;ticket?:string|null}){
 if(kind==='tickets')return ticket?<SflItemIcon name={ticket} size={19}/>:null;
 return <img className="da-currency-icon" src={kind==='coins'?'/sprites/ui/coins.png':'/sprites/icons/flower_token.webp'} width="19" height="19" alt={kind==='flower'?'FLOWER':''} loading="lazy"/>;
}
function Items({items}:{items:DeliveryValue['items']}){
 return <div className="da-items">{Object.entries(items??{}).map(([name,n])=><span key={name}><SflItemIcon name={name} size={22}/><b>{fmt(n)}</b> {name}</span>)}</div>;
}
export default function DeliveryAnalytics({mode}:{mode:'chapter'|'reference'}){
 // The chapter is its own Astro island; reference already has the provider.
 return mode==='chapter'?<FarmCalculatorProvider><DeliveryContent mode={mode}/></FarmCalculatorProvider>:<DeliveryContent mode={mode}/>;
}
function DeliveryContent({mode}:{mode:'chapter'|'reference'}){
 const ctx=useFarmCalculator(),farmMode=ctx?.selection.mode==='farm'&&!!ctx.selection.id;
 const [community,setCommunity]=useState(false),[chapterView,setChapterView]=useState<'current'|'history'|'community'>('current'),[chapterEconomy,setChapterEconomy]=useState(false);
 if(!farmMode)return <CommunityDeliveryContent mode={mode}/>;
 if(mode==='chapter'){
  const navigation=<div className="da-tabs pd-chapter-nav" role="group" aria-label="Разделы доставок"><button type="button" aria-pressed={chapterView==='current'} onClick={()=>setChapterView('current')}>Мои заказы</button><button type="button" aria-pressed={chapterView==='history'} onClick={()=>setChapterView('history')}>История сдач <span className="da-wip-badge">Бета</span></button><button type="button" aria-pressed={chapterView==='community'} onClick={()=>{setChapterEconomy(false);setChapterView('community')}}>Статистика</button></div>;
  if(chapterView==='community')return chapterEconomy?<CommunityDeliveryContent mode={mode} navigation={<div className="tv-economy-nav">{navigation}<button type="button" className="da-more tv-economy-back" onClick={()=>setChapterEconomy(false)}>К вариантам</button></div>}/>:<TicketVariantStatistics navigation={navigation} onEconomy={()=>setChapterEconomy(true)}/>;
  return <PersonalDeliveryAnalytics mode={mode} selectedView={chapterView} navigation={navigation}/>;
 }
 return <><div className="da-tabs" role="group" aria-label="Источник доставок"><button type="button" aria-pressed={!community} onClick={()=>setCommunity(false)}>Заказы фермы</button><button type="button" aria-pressed={community} onClick={()=>setCommunity(true)}>Статистика всех ферм</button></div>{community?<CommunityDeliveryContent mode={mode}/>:<PersonalDeliveryAnalytics mode={mode}/>}</>;
}
function CommunityDeliveryContent({mode,navigation}:{mode:'chapter'|'reference';navigation?:ReactNode}){
 const ctx=useFarmCalculator(),farmMode=ctx?.selection.mode==='farm';
 const farm=farmMode&&ctx?.snapshot?.id===ctx.selection.id?ctx.snapshot:null;
 const collected=farm?.operations?.deliveryBonuses;
 const [kind,setKind]=useState<DeliveryKind>(mode==='chapter'?'tickets':'coins');
 const [data,setData]=useState<Result|null>(null),[error,setError]=useState(false),[reload,setReload]=useState(0);
 const personal=kind==='tickets'&&data?.chapter!==collected?.chapter?undefined:collected;
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{if(!ctx?.refreshNotice?.retryAt)return;setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[ctx?.refreshNotice?.retryAt]);
 const [npc,setNpc]=useState('all'),[view,setView]=useState<'current'|'history'>('current'),[historyMode,setHistoryMode]=useState<'daily'|'npc'>('daily'),[limit,setLimit]=useState(24);
 const [vip,setVip]=useState(false),[bonus,setBonus]=useState(0),[double,setDouble]=useState(false);
 const [cashSort,setCashSort]=useState<'profit'|'cost'>('profit');
 const [scenario,setScenario]=useState<'buy'|'sell'>('buy'),[manualFee,setResourceFee]=useState(.15);
 const resourceFee=farm?.resourceFee??manualFee;
 const feeChoices=[...new Set([.05,.075,.10,.125,.15,.225,.25,.275,.475,.5,.525,.55,.975,1,resourceFee])].sort((a,b)=>a-b);
 useEffect(()=>{
  const controller=new AbortController();setData(null);setError(false);
  fetch('/api/deliveries/analytics.json?v=7&kind='+kind,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('fetch');return r.json();}).then((r:Result)=>{if(!Array.isArray(r.current)||!Array.isArray(r.npcHistory)||!Array.isArray(r.dailyTotals))throw Error('shape');setData(r);}).catch(()=>{if(!controller.signal.aborted)setError(true)});
  return()=>controller.abort();
 },[kind,reload]);
 useEffect(()=>{setNpc('all');setLimit(24)},[kind,view]);
 useEffect(()=>setLimit(24),[npc,historyMode]);
 const names=useMemo(()=>[...new Set([...(data?.current??[]),...(data?.npcHistory??[])].map(r=>r.npc))].sort(),[data]);
 const rows=(data?.current??[]).filter(r=>npc==='all'||npc===r.npc);
 const history=(data?.npcHistory??[]).filter(r=>npc==='all'||npc===r.npc);
 const currency=kind==='tickets'?data?.ticketName??'билетов':kind==='coins'?'монет':'FLOWER';
 const label=kind==='tickets'?'Цена 1 билета':'Прибыль';
 const costLabel=scenario==='buy'?'Стоимость доставки':'Продажа вместо доставки';
 const net=(bulk:number|null,fixed:number|null)=>bulk===null||fixed===null?null:bulk*(1-resourceFee)+fixed*.9;
 const cost=(r:DeliveryValue)=>scenario==='buy'?r.cost:r.sale&&!r.sale.missing.length?net(r.sale.bulk,r.sale.fixed):null;
 const personalBonus=(r:DeliveryValue)=>personal?deliveryRewardBonus(r.npc,Object.keys(r.items??{}),r.kind,personal):null;
 const multiplier=(r:DeliveryValue)=>personalBonus(r)?.multiplier??1;
 const profit=(r:DeliveryValue)=>cost(r)!==null&&r.rewardFlower!==null?r.rewardFlower*multiplier(r)-cost(r)!:null;
 const histCost=(r:DeliveryNpcHistory)=>scenario==='buy'?r.avgCost:net(r.avgSaleBulk,r.avgSaleFixed);
 const histProfit=(r:DeliveryNpcHistory)=>scenario==='buy'?r.avgProfit:r.avgSellReward!==null&&histCost(r)!==null?r.avgSellReward-histCost(r)!:null;
 const histTicket=(r:DeliveryNpcHistory)=>scenario==='buy'?r.perTicket:net(r.sellTicketBulk,r.sellTicketFixed);
 const ticketReward=(r:DeliveryValue)=>{
  const p=personalBonus(r);
  if(p)return p.blocked?0:(r.reward+p.add)*p.multiplier;
  return (r.reward+(farmMode?0:(vip?2:0)+bonus))*(farmMode?1:double?2:1);
 };
 const ticketPrice=(r:DeliveryValue)=>cost(r)!==null&&ticketReward(r)>0?cost(r)!/ticketReward(r):null;
 const currentReward=(r:DeliveryValue)=>r.kind==='tickets'?ticketReward(r):r.reward*multiplier(r);
 const orderRows=[...rows].sort((a,b)=>kind==='tickets'?((ticketPrice(a)??Infinity)-(ticketPrice(b)??Infinity)||a.npc.localeCompare(b.npc)):cashSort==='cost'?(cost(a)??Infinity)-(cost(b)??Infinity)||b.count-a.count:(profit(b)??-Infinity)-(profit(a)??-Infinity)||b.count-a.count);
 const cheapest=kind==='tickets'&&orderRows[0]&&ticketPrice(orderRows[0])!==null?orderRows[0]:null;
 const dailyTotals=data?.dailyTotals??[];
 // The daily summary is independent of NPC filter and pagination. Current
 // personal modifiers are applied per variant before taking the NPC mean.
 const currentTotal=summarizeDeliveryRows(data?.current??[],r=>({reward:currentReward(r),rewardFlower:r.rewardFlower===null?null:r.rewardFlower*multiplier(r)}));
 const totalEval=evaluateDeliveryTotal(currentTotal,kind,scenario,resourceFee);
 const renderCount=view==='current'?rows.length:historyMode==='daily'?dailyTotals.length:history.length;
 const fullCost=(cost:number|null,known:number|null)=><FlowerAmount value={cost??known} lower={cost===null&&known!==null}/>;
 const rewardAmount=(value:number|null)=>value===null?<>—</>:kind==='flower'?<FlowerAmount value={value}/>:<span className="da-total-reward"><CurrencyIcon kind={kind} ticket={data?.ticketName}/>{fmt(value,kind==='coins'?1:2)} {currency}</span>;
 const totalLabel=kind==='tickets'?'Средняя цена билета':'Итоговая прибыль';
 return <section className="da-root" aria-label="Экономика доставок">
  <header className="da-head"><div><small>{mode==='chapter'?'БИЛЕТЫ ГЛАВЫ':'ЭКОНОМИКА NPC'}</small><h3>{mode==='chapter'?'Доставки за билеты':'Доставки за монеты и FLOWER'}</h3><p>{mode==='chapter'?'Сравнивайте стоимость заказов и цену одного билета главы.':'Сколько стоят ресурсы, сколько даёт NPC и что остаётся после сдачи.'}</p></div>
  {mode==='reference'&&<div className="da-tabs" role="group" aria-label="Валюта доставки">{(['coins','flower'] as const).map(k=><button type="button" aria-pressed={kind===k} key={k} onClick={()=>setKind(k)}><CurrencyIcon kind={k}/>{k==='coins'?'Монеты':'FLOWER'}</button>)}</div>}</header>
  {navigation}
  <div className="da-scenario"><CalculationModeToggle mode={scenario} onChange={setScenario}/>{scenario==='sell'&&<label>Комиссия ресурсов {farmMode&&farm?.resourceFee!=null?<strong>{fmt(resourceFee*100,2)}% · по ферме</strong>:<select value={resourceFee} onChange={e=>setResourceFee(Number(e.target.value))}>{feeChoices.map(v=><option key={v} value={v}>{fmt(v*100,2)}%</option>)}</select>}</label>}</div>
  <div className="da-tabs" role="group" aria-label="Период"><button type="button" aria-pressed={view==='current'} onClick={()=>setView('current')}>Сейчас</button><button type="button" aria-pressed={view==='history'} onClick={()=>setView('history')}>История <span className="da-wip-badge">В работе</span></button></div>
  {error?<div className="da-empty">Не удалось загрузить доставки. <button onClick={()=>setReload(r=>r+1)}>Повторить</button></div>:(!data?<div className="da-empty" role="status">Загружаем заказы и цены…</div>:<>
   <div className="da-note">{kind==='tickets'?'Самый частый открытый заказ каждого NPC среди проверенных ферм. Показываем типичные заказы, а не только задания вашей фермы.':'Открытые заказы из свежего кэша ферм (до 24 часов), не единый заказ для всех игроков. В режиме «По ферме» награды учитывают личные бонусы.'} {data.capturedAt&&<>Снимок: {new Date(data.capturedAt).toLocaleString('ru-RU',{timeZone:'UTC',dateStyle:'short',timeStyle:'short'})} UTC.</>}</div>
   {data.capturedAt&&Date.now()-Date.parse(data.capturedAt)>24*3600000&&<div className="da-note da-warning">Последний снимок старше суток. Не считайте эти заказы текущими.</div>}
   {view==='current'&&farmMode&&<div className="da-farm-bonuses">
    <strong>{farm?'Бонусы фермы · '+farm.name+' #'+farm.id:'Бонусы выбранной фермы'}</strong>
    {personal?<><div className="da-bonus-chips">{kind==='tickets'?<><span>VIP {personal.vip?'+2':'нет'}</span>{personal.chapterItems.length?personal.chapterItems.map(name=><span key={name}><SflItemIcon name={name} size={19}/> {name} +1</span>):<span>Предметы главы: нет</span>}</>:<span>Навыки и одежда учитываются по составу заказа</span>}<span>{personal.doubleActive?'Double Delivery · ×2 только у доступных NPC':'Double Delivery не активен'}</span></div>
    {kind==='tickets'&&personal.ticketHoliday&&<small>Тикетные доставки сейчас закрыты на каникулах.</small>}
    <small>Награды пересчитаны по снимку фермы. История остаётся базовой.</small></>:<small>{ctx?.busy?'Загружаем бонусы…':'Бонусы пока не подтверждены; показаны базовые награды.'}</small>}
    {farm&&<div className="da-farm-foot"><small>Снимок: {new Date(farm.capturedAt).toLocaleString('ru-RU',{timeZone:'UTC',dateStyle:'short',timeStyle:'short'})} UTC</small><button type="button" className="da-more" onClick={()=>ctx?.refresh()} disabled={ctx?.busy||ctx?.refreshing||!!ctx?.refreshNotice?.retryAt&&ctx.refreshNotice.retryAt>now}>{ctx?.refreshing?'Обновляем…':'Обновить ферму'}</button></div>}
    <FarmRefreshStatus notice={ctx?.refreshNotice??null} now={now}/>
   </div>}
   {kind==='tickets'&&view==='current'&&!farmMode&&<details className="da-method"><summary>Рассчитать с бонусами</summary><div className="da-bonuses"><label><input type="checkbox" checked={vip} onChange={e=>setVip(e.target.checked)}/> VIP (+2)</label><label>Предметы главы (+1 каждый) <select value={bonus} onChange={e=>setBonus(Number(e.target.value))}>{[0,1,2,3].map(n=><option key={n}>{n}</option>)}</select></label><label><input type="checkbox" checked={double} onChange={e=>setDouble(e.target.checked)}/> Double Delivery (×2)</label></div><p>Ручной сценарий; удвоение действует только на первую сдачу NPC за UTC-день. История остаётся базовой.</p></details>}
   {kind==='tickets'&&view==='current'&&cheapest&&<div className="da-highlight"><span>{scenario==='buy'?'Самый дешёвый билет среди оценённых заказов':'Минимум упущенной выручки за билет среди оценённых заказов'}</span><strong>{npcName(cheapest.npc)} · <FlowerAmount value={ticketPrice(cheapest)}/></strong></div>}
   {view==='current'&&currentTotal.npcs>0&&<section className="da-total-panel" aria-label="Общая сумма доставок">
    <div className="da-total-head"><strong>Итого по всем NPC</strong><small>{currentTotal.npcs} {kind==='tickets'?'доставок':'NPC'}</small></div>
    <div className="da-total-grid">
      <div><span>{scenario==='buy'?'Общая стоимость':'Упущенная выручка'}</span><strong>{fullCost(totalEval.cost,totalEval.knownCost)}</strong></div>
      <div><span>Общая награда</span><strong>{rewardAmount(currentTotal.reward)}</strong></div>
      <div><span>{totalLabel}</span><strong className={kind==='tickets'?'':totalEval.profit===null?'':totalEval.profit>=0?'da-good':'da-bad'}><FlowerAmount value={kind==='tickets'?(totalEval.pricePerTicket??totalEval.knownPricePerTicket):totalEval.profit} lower={kind==='tickets'&&totalEval.pricePerTicket===null&&totalEval.knownPricePerTicket!==null}/></strong></div>
    </div>
    <small>{kind==='tickets'?'По одному типичному заказу каждого NPC. Цена билета = общая стоимость / все билеты.':'Сумма средних заказов каждого NPC (по одному на NPC), не сумма наблюдений разных ферм.'}{kind==='tickets'&&farmMode&&personal?' Учтены бонусы выбранной фермы.':''} {totalEval.pricedNpcs<currentTotal.npcs?('Полностью оценены '+totalEval.pricedNpcs+' из '+currentTotal.npcs+' NPC. ≥ — известный минимум; полный итог пока неизвестен.'):''}</small>
   </section>}
   {view==='history'&&<div className="da-tabs" role="group" aria-label="Вид истории"><button type="button" aria-pressed={historyMode==='daily'} onClick={()=>setHistoryMode('daily')}>Итоги по дням</button><button type="button" aria-pressed={historyMode==='npc'} onClick={()=>setHistoryMode('npc')}>Сводка по NPC</button></div>}
   {(view==='current'||historyMode==='npc')&&<div className="da-controls"><label>NPC <select value={npc} onChange={e=>setNpc(e.target.value)}><option value="all">Все NPC</option>{names.map(n=><option key={n} value={n}>{npcName(n)}</option>)}</select></label>{kind!=='tickets'&&view==='current'&&<label>Сортировка <select value={cashSort} onChange={e=>{setCashSort(e.target.value as typeof cashSort);setLimit(24)}}><option value="profit">Сначала выгодные</option><option value="cost">Самые дешёвые</option></select></label>}<span>{view==='current'?rows.length+' вариантов':history.length+' NPC'}</span></div>}
   {view==='current'?(!rows.length?<div className="da-empty">В доступном снимке нет таких открытых заказов.</div>:<div className="da-grid">{orderRows.slice(0,limit).map((r,i)=><article className="da-card" key={r.npc+JSON.stringify(r.items)+i}>
    <div className="da-card-title"><div className="da-npc-name"><Portrait npc={r.npc}/><strong>{npcName(r.npc)}</strong></div></div>
    <Items items={r.items}/>
    <div className="da-values"><div><span>{costLabel}</span><strong><FlowerAmount value={scenario==='buy'&&r.cost===null?r.knownCost:cost(r)} lower={scenario==='buy'&&r.cost===null&&r.knownCost!==null}/></strong></div><div><span>Награда{kind!=='tickets'&&r.minReward!==r.maxReward?' средняя':''}</span><strong className="da-currency-value"><CurrencyIcon kind={kind} ticket={data.ticketName}/>{kind==='tickets'&&personalBonus(r)?.blocked?'Закрыто':fmt(currentReward(r),kind==='coins'?1:4)} {kind==='flower'?'':currency}</strong>{r.minReward!==r.maxReward&&<small>{fmt(r.minReward*multiplier(r))}–{fmt(r.maxReward*multiplier(r))}</small>}</div><div><span>{label}</span><strong className={kind==='tickets'?'':profit(r)===null?'':profit(r)!>=0?'da-good':'da-bad'}><FlowerAmount value={kind==='tickets'&&scenario==='buy'&&r.cost===null&&r.knownCost!==null&&ticketReward(r)>0?r.knownCost/ticketReward(r):kind==='tickets'?ticketPrice(r):profit(r)} lower={kind==='tickets'&&scenario==='buy'&&r.cost===null&&r.knownCost!==null&&ticketReward(r)>0}/></strong></div></div>
    {personalBonus(r)?.boosts.length?<div className="da-bonus-chips da-order-bonuses">{personalBonus(r)!.boosts.map(b=><span key={b.name}>{b.name} {b.value}</span>)}</div>:null}
    {scenario==='buy'&&r.missing.length>0&&<small className="da-muted">{r.knownCost!==null?'Частичная оценка — нет цены: ':'Нет цены: '}{r.missing.join(', ')}</small>}{r.estimates.length>0&&<details className="da-ingredients-note"><summary>{scenario==='buy'?'Расчётная себестоимость':'Основание оценки'}</summary><small>{r.estimates.join(' · ')}</small></details>}{scenario==='sell'&&r.sale&&r.sale.excluded.length>0&&<small className="da-muted">Не входит в выручку: {r.sale.excluded.join(', ')}</small>}{scenario==='sell'&&r.sale&&r.sale.missing.length>0&&<small className="da-muted">Нет данных о рынке: {r.sale.missing.join(', ')}</small>}
   </article>)}</div>):<>
    <p className="da-note da-warning"><strong>История пока неполная.</strong> Продолжаем расширять архив доставок. Последние {data.days} дней, даты UTC. {kind==='tickets'?'Последний доступный снимок каждого дня; базовая награда, цена по рынку на момент снимка.':'Точные исторические цены доступны только за дни с записанным составом и количеством ресурсов. В старом архиве сохранялись награды открытых и завершённых заказов без количества ресурсов; их стоимость не восстанавливаем из текущих цен.'}</p>
    {historyMode==='daily'?dailyTotals.length?<><p className="da-note">Итог за день по одному типичному заказу каждого NPC; исторические награды базовые, текущие личные бонусы не применяются задним числом. Суммы восстановлены из сохранённых заказов и цен на дату снимка. Если стоимость не известна полностью, указываем минимум или прочерк. {scenario==='sell'?'Выбранная комиссия применяется к историческим ценам продажи.':''}</p><div className="da-table-wrap"><table className="da-table da-daily-table"><thead><tr><th>Дата, UTC</th><th>NPC</th><th>{scenario==='buy'?'Общая стоимость':'Упущенная выручка'} <CurrencyIcon kind="flower"/></th><th>Общая награда</th><th>{totalLabel} <CurrencyIcon kind="flower"/></th><th>Оценено NPC</th></tr></thead><tbody>{dailyTotals.slice(0,limit).map(r=>{const t=evaluateDeliveryTotal(r,kind,scenario,resourceFee);return <tr key={r.day}><th>{day(r.day)}</th><td>{r.npcs}</td><td>{fullCost(t.cost,t.knownCost)}</td><td>{rewardAmount(r.reward)}</td><td className={kind==='tickets'?'':t.profit===null?'':t.profit>=0?'da-good':'da-bad'}><FlowerAmount value={kind==='tickets'?(t.pricePerTicket??t.knownPricePerTicket):t.profit} lower={kind==='tickets'&&t.pricePerTicket===null&&t.knownPricePerTicket!==null}/></td><td>{t.pricedNpcs}/{r.npcs}</td></tr>;})}</tbody></table></div></>:<div className="da-empty">Дневная история пока недоступна.</div>:history.length?<><p className="da-note">Одна строка на персонажа за весь доступный период. Средние значения взвешены по записанным заказам. Стоимость и прибыль рассчитаны только по заказам с известными ценами; старые записи без состава учитываются только в средней награде.</p><div className="da-table-wrap"><table className="da-table"><thead><tr><th>NPC</th><th>Средняя награда ({currency})</th><th>Средняя {scenario==='buy'?'стоимость':'выручка от продажи'} <CurrencyIcon kind="flower"/></th><th>{kind==='tickets'?'Средняя цена билета':'Средняя прибыль'} <CurrencyIcon kind="flower"/></th></tr></thead><tbody>{history.slice(0,limit).map(r=><tr key={r.npc}><td><span className="da-npc-name"><Portrait npc={r.npc} small/>{npcName(r.npc)}</span><small className="da-muted"> · {r.days} дн.</small></td><td>{kind==='flower'?<FlowerAmount value={r.avgReward}/>:fmt(r.avgReward)}</td><td><FlowerAmount value={histCost(r)}/>{(scenario==='buy'?r.priced:r.sellPriced)<r.count&&<small className="da-muted"> {histCost(r)===null?'Нет цен':'Неполные данные'}</small>}</td><td className={kind==='tickets'?'':histProfit(r)===null?'':histProfit(r)!>=0?'da-good':'da-bad'}><FlowerAmount value={kind==='tickets'?histTicket(r):histProfit(r)}/></td></tr>)}</tbody></table></div></>:<div className="da-empty">История пока недоступна.</div>}
   </>}
   {limit<renderCount&&<button type="button" className="da-more" onClick={()=>setLimit(n=>n+24)}>Показать ещё {Math.min(24,renderCount-limit)}</button>}
   <details className="da-method"><summary>Как считаем стоимость</summary><p>Покупка: рыночный floor на момент снимка; предметы, которые нельзя купить, оцениваем по известным рецептам без бустов; для сокровищ без рынка используем отмеченный ориентир цены продажи NPC в монетах. Рецепты сообщества отмечены отдельно. Для червей — полный расход компостера на средний выход червей, без вычета компоста. Продажа: учитываем только продаваемые ресурсы (или ингредиенты до изготовления непродаваемого предмета), по лучшим заявкам покупателей, за вычетом выбранной комиссии для ресурсов и 10% для коллекционных. Объём заявок не проверяется. Монеты и непродаваемые ингредиенты не дают прямой выручки в FLOWER. Acorn оцениваем через энергию: при покупке — средняя цена кормления обычного питомца 20 уровня, при продаже — альтернативные продаваемые ресурсы за эту энергию. Если нет нужной цены, показываем прочерк, а не ноль. Награду в монетах переводим в расчётный FLOWER по курсу трёх самых выгодных товаров для продажи NPC. История отражает наблюдения, а не выполненные доставки.</p></details>
  </>)}
 </section>;
}
