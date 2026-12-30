import {useEffect,useMemo,useState} from 'react';
import type {DeliveryHistory,DeliveryKind,DeliveryValue} from '../lib/delivery-analytics';
import SflItemIcon from './SflItemIcon';
import {NPC_PORTRAITS} from '../lib/npc-portraits.generated';
import './DeliveryAnalytics.css';

type Result={kind:DeliveryKind;source:string;detailActive:boolean;days:number;chapter:string|null;ticketName:string|null;capturedAt:string|null;observations:number;current:DeliveryValue[];history:DeliveryHistory[]};
const fmt=(n:number|null,digits=4)=>n===null||!Number.isFinite(n)?'—':Math.abs(n)>0&&Math.abs(n)<10**(-digits)?n.toLocaleString('ru-RU',{maximumSignificantDigits:3}):n.toLocaleString('ru-RU',{maximumFractionDigits:digits});
const day=(v:string)=>new Date(v.length===10?v+'T00:00:00Z':v).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const npcName=(npc:string)=>npc==="pumpkin' pete"?'Pumpkin Pete':npc.split(/\s+/).map(s=>s.slice(0,1).toUpperCase()+s.slice(1)).join(' ');
const flower=(n:number|null)=>n===null?'—':fmt(n)+' FLOWER';
function Portrait({npc,small=false}:{npc:string;small?:boolean}){
 const file=Object.hasOwn(NPC_PORTRAITS,npc)?NPC_PORTRAITS[npc]:null;
 return <span aria-hidden="true" className={'da-npc-portrait'+(small?' da-npc-portrait-sm':'')}>{file?<img src={'/sprites/npcs/'+file+'.webp'} alt="" loading="lazy" decoding="async"/>:<span>{npcName(npc).slice(0,1)}</span>}</span>;
}
function CurrencyIcon({kind,ticket}:{kind:DeliveryKind;ticket?:string|null}){
 if(kind==='tickets')return ticket?<SflItemIcon name={ticket} size={19}/>:null;
 return <img className="da-currency-icon" src={kind==='coins'?'/sprites/ui/coins.png':'/sprites/icons/flower_token.webp'} width="19" height="19" alt="" loading="lazy"/>;
}
function Items({items}:{items:DeliveryValue['items']}){
 return <div className="da-items">{Object.entries(items??{}).map(([name,n])=><span key={name}><SflItemIcon name={name} size={22}/><b>{fmt(n)}</b> {name}</span>)}</div>;
}
export default function DeliveryAnalytics({mode}:{mode:'chapter'|'reference'}){
 const [kind,setKind]=useState<DeliveryKind>(mode==='chapter'?'tickets':'coins');
 const [data,setData]=useState<Result|null>(null),[error,setError]=useState(false),[reload,setReload]=useState(0);
 const [npc,setNpc]=useState('all'),[view,setView]=useState<'current'|'history'>('current'),[limit,setLimit]=useState(24);
 const [vip,setVip]=useState(false),[bonus,setBonus]=useState(0),[double,setDouble]=useState(false);
 const [cashSort,setCashSort]=useState<'profit'|'cost'>('profit');
 const [scenario,setScenario]=useState<'buy'|'sell'>('buy'),[resourceFee,setResourceFee]=useState(.15);
 useEffect(()=>{
  const controller=new AbortController();setData(null);setError(false);
  fetch('/api/deliveries/analytics.json?kind='+kind,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('fetch');return r.json();}).then((r:Result)=>{if(!Array.isArray(r.current)||!Array.isArray(r.history))throw Error('shape');setData(r);}).catch(()=>{if(!controller.signal.aborted)setError(true)});
  return()=>controller.abort();
 },[kind,reload]);
 useEffect(()=>{setNpc('all');setLimit(24)},[kind,view]);
 useEffect(()=>setLimit(24),[npc]);
 const names=useMemo(()=>[...new Set([...(data?.current??[]),...(data?.history??[])].map(r=>r.npc))].sort(),[data]);
 const rows=(data?.current??[]).filter(r=>npc==='all'||npc===r.npc);
 const history=(data?.history??[]).filter(r=>npc==='all'||npc===r.npc);
 const currency=kind==='tickets'?data?.ticketName??'билетов':kind==='coins'?'монет':'FLOWER';
 const label=kind==='tickets'?'Цена 1 билета':'Прибыль';
 const costLabel=scenario==='buy'?'Стоимость доставки':'Продажа вместо доставки';
 const net=(bulk:number|null,fixed:number|null)=>bulk===null||fixed===null?null:bulk*(1-resourceFee)+fixed*.9;
 const cost=(r:DeliveryValue)=>scenario==='buy'?r.cost:r.sale&&!r.sale.missing.length?net(r.sale.bulk,r.sale.fixed):null;
 const profit=(r:DeliveryValue)=>cost(r)!==null&&r.rewardFlower!==null?r.rewardFlower-cost(r)!:null;
 const histCost=(r:DeliveryHistory)=>scenario==='buy'?r.avgCost:net(r.avgSaleBulk,r.avgSaleFixed);
 const histProfit=(r:DeliveryHistory)=>scenario==='buy'?r.avgProfit:r.avgSellReward!==null&&histCost(r)!==null?r.avgSellReward-histCost(r)!:null;
 const histTicket=(r:DeliveryHistory)=>scenario==='buy'?r.perTicket:net(r.sellTicketBulk,r.sellTicketFixed);
 const ticketReward=(r:DeliveryValue)=>(r.reward+(vip?2:0)+bonus)*(double?2:1);
 const ticketPrice=(r:DeliveryValue)=>cost(r)!==null&&ticketReward(r)>0?cost(r)!/ticketReward(r):null;
 const orderRows=[...rows].sort((a,b)=>kind==='tickets'?((ticketPrice(a)??Infinity)-(ticketPrice(b)??Infinity)||a.npc.localeCompare(b.npc)):cashSort==='cost'?(cost(a)??Infinity)-(cost(b)??Infinity)||b.count-a.count:(profit(b)??-Infinity)-(profit(a)??-Infinity)||b.count-a.count);
 const cheapest=kind==='tickets'&&orderRows[0]&&ticketPrice(orderRows[0])!==null?orderRows[0]:null;
 const priced=rows.filter(r=>cost(r)!==null).reduce((n,r)=>n+r.count,0);
 const total=rows.reduce((n,r)=>n+r.count,0);
 return <section className="da-root" aria-label="Экономика доставок">
  <header className="da-head"><div><small>{mode==='chapter'?'БИЛЕТЫ ГЛАВЫ':'ЭКОНОМИКА NPC'}</small><h3>{mode==='chapter'?'Доставки за билеты':'Доставки за монеты и FLOWER'}</h3><p>{mode==='chapter'?'Сравнивайте стоимость заказов и цену одного билета главы.':'Сколько стоят ресурсы, сколько даёт NPC и что остаётся после сдачи.'}</p></div>
  {mode==='reference'&&<div className="da-tabs" role="group" aria-label="Валюта доставки">{(['coins','flower'] as const).map(k=><button type="button" aria-pressed={kind===k} key={k} onClick={()=>setKind(k)}>{k==='coins'?'🪙 Монеты':'🌸 FLOWER'}</button>)}</div>}</header>
  <div className="da-scenario"><div className="da-tabs" role="group" aria-label="Способ оценки"><button type="button" aria-pressed={scenario==='buy'} onClick={()=>setScenario('buy')}>🛒 Купить / произвести</button><button type="button" aria-pressed={scenario==='sell'} onClick={()=>setScenario('sell')}>💰 Продать вместо сдачи</button></div>{scenario==='sell'&&<label>Комиссия ресурсов <select value={resourceFee} onChange={e=>setResourceFee(Number(e.target.value))}>{[.05,.075,.10,.125,.15,.225,.25,.275,.475,.5,.525,.55,.975,1].map(v=><option key={v} value={v}>{fmt(v*100,1)}%</option>)}</select></label>}</div>
  <div className="da-tabs" role="group" aria-label="Период"><button type="button" aria-pressed={view==='current'} onClick={()=>setView('current')}>Сейчас</button><button type="button" aria-pressed={view==='history'} onClick={()=>setView('history')}>История</button></div>
  {error?<div className="da-empty">Не удалось загрузить доставки. <button onClick={()=>setReload(r=>r+1)}>Повторить</button></div>:(!data?<div className="da-empty" role="status">Загружаем заказы и цены…</div>:<>
   <div className="da-note">{kind==='tickets'?'Самый частый открытый заказ каждого NPC среди проверенных ферм. Награда базовая, без VIP, одежды и Double Delivery.':'Открытые заказы из свежего кэша ферм (до 24 часов), не единый заказ для всех игроков. Награды базовые, без личных бонусов.'} {data.capturedAt&&<>Снимок: {new Date(data.capturedAt).toLocaleString('ru-RU',{timeZone:'UTC',dateStyle:'short',timeStyle:'short'})} UTC.</>}</div>
   {data.capturedAt&&Date.now()-Date.parse(data.capturedAt)>24*3600000&&<div className="da-note da-warning">Последний снимок старше суток. Не считайте эти заказы текущими.</div>}
   {kind==='tickets'&&view==='current'&&<details className="da-method"><summary>Рассчитать с бонусами</summary><div className="da-bonuses"><label><input type="checkbox" checked={vip} onChange={e=>setVip(e.target.checked)}/> VIP (+2)</label><label>Предметы главы (+1 каждый) <select value={bonus} onChange={e=>setBonus(Number(e.target.value))}>{[0,1,2,3].map(n=><option key={n}>{n}</option>)}</select></label><label><input type="checkbox" checked={double} onChange={e=>setDouble(e.target.checked)}/> Double Delivery (×2)</label></div><p>Ручной сценарий; удвоение действует только на первую сдачу NPC за UTC-день. История остаётся базовой.</p></details>}
   {kind==='tickets'&&view==='current'&&cheapest&&<div className="da-highlight"><span>{scenario==='buy'?'Самый дешёвый билет среди оценённых заказов':'Минимум упущенной выручки за билет среди оценённых заказов'}</span><strong>{npcName(cheapest.npc)} · {flower(ticketPrice(cheapest))}</strong></div>}
   {kind!=='tickets'&&view==='current'&&<div className="da-summary"><div><span>Заказов в выборке</span><strong>{fmt(total,0)}</strong></div><div><span>Оценено по стоимости</span><strong>{fmt(priced,0)} / {fmt(total,0)}</strong></div></div>}
   <div className="da-controls"><label>NPC <select value={npc} onChange={e=>setNpc(e.target.value)}><option value="all">Все NPC</option>{names.map(n=><option key={n} value={n}>{npcName(n)}</option>)}</select></label>{kind!=='tickets'&&view==='current'&&<label>Сортировка <select value={cashSort} onChange={e=>{setCashSort(e.target.value as typeof cashSort);setLimit(24)}}><option value="profit">Сначала выгодные</option><option value="cost">Самые дешёвые</option></select></label>}<span>{view==='current'?rows.length+' вариантов':history.length+' дней / NPC'}</span></div>
   {view==='current'?(!rows.length?<div className="da-empty">В доступном снимке нет таких открытых заказов.</div>:<div className="da-grid">{orderRows.slice(0,limit).map((r,i)=><article className="da-card" key={r.npc+JSON.stringify(r.items)+i}>
    <div className="da-card-title"><div className="da-npc-name"><Portrait npc={r.npc}/><strong>{npcName(r.npc)}</strong></div></div>
    <Items items={r.items}/>
    <div className="da-values"><div><span>{costLabel}</span><strong>{scenario==='buy'&&r.cost===null&&r.knownCost!==null?'≥ '+flower(r.knownCost):flower(cost(r))}</strong></div><div><span>Награда{kind!=='tickets'&&r.minReward!==r.maxReward?' средняя':''}</span><strong className="da-currency-value"><CurrencyIcon kind={kind} ticket={data.ticketName}/>{fmt(kind==='tickets'?ticketReward(r):r.reward,kind==='coins'?1:4)} {currency}</strong>{r.minReward!==r.maxReward&&<small>{fmt(r.minReward)}–{fmt(r.maxReward)}</small>}</div><div><span>{label}</span><strong className={kind==='tickets'?'':profit(r)===null?'':profit(r)!>=0?'da-good':'da-bad'}>{kind==='tickets'&&scenario==='buy'&&r.cost===null&&r.knownCost!==null?'≥ '+flower(r.knownCost/ticketReward(r)):flower(kind==='tickets'?ticketPrice(r):profit(r))}</strong></div></div>
    {scenario==='buy'&&r.missing.length>0&&<small className="da-muted">{r.knownCost!==null?'Частичная оценка — нет цены: ':'Нет цены: '}{r.missing.join(', ')}</small>}{r.estimates.length>0&&<details className="da-ingredients-note"><summary>{scenario==='buy'?'Расчётная себестоимость':'Основание оценки'}</summary><small>{r.estimates.join(' · ')}</small></details>}{scenario==='sell'&&r.sale&&r.sale.excluded.length>0&&<small className="da-muted">Не входит в выручку: {r.sale.excluded.join(', ')}</small>}{scenario==='sell'&&r.sale&&r.sale.missing.length>0&&<small className="da-muted">Нет данных о рынке: {r.sale.missing.join(', ')}</small>}
   </article>)}</div>):<>
    <p className="da-note">Последние {data.days} дней, даты UTC. {kind==='tickets'?'Последний доступный снимок каждого дня; цена по рынку на момент снимка.':'Точные исторические цены доступны только за дни с записанным составом и количеством ресурсов. В старом архиве сохранялись награды открытых и завершённых заказов без количества ресурсов; их стоимость не восстанавливаем из текущих цен.'}</p>
    {history.length?<div className="da-table-wrap"><table className="da-table"><thead><tr><th>Дата</th><th>NPC</th>{kind==='tickets'&&<th>Ресурсы</th>}<th>Награда в среднем ({currency})</th><th>{costLabel}, FLOWER</th><th>{label}, FLOWER</th><th title="Число наблюдавшихся заказов с полной оценкой стоимости / всего заказов в выборке">Оценено заказов</th></tr></thead><tbody>{history.slice(0,limit).map(r=><tr key={r.day+r.npc}><td>{day(r.day)}</td><td><span className="da-npc-name"><Portrait npc={r.npc} small/>{npcName(r.npc)}</span>{r.legacy&&<small className="da-muted"> · архив</small>}</td>{kind==='tickets'&&<td><Items items={r.items}/></td>}<td>{fmt(r.avgReward)}</td><td>{fmt(histCost(r))}</td><td className={kind==='tickets'?'':histProfit(r)===null?'':histProfit(r)!>=0?'da-good':'da-bad'}>{fmt(kind==='tickets'?histTicket(r):histProfit(r))}</td><td>{scenario==='buy'?r.priced:r.sellPriced}/{r.count}</td></tr>)}</tbody></table></div>:<div className="da-empty">История пока недоступна.</div>}
   </>}
   {limit<(view==='current'?rows.length:history.length)&&<button type="button" className="da-more" onClick={()=>setLimit(n=>n+24)}>Показать ещё {Math.min(24,(view==='current'?rows.length:history.length)-limit)}</button>}
   <details className="da-method"><summary>Как считаем стоимость</summary><p>Покупка: рыночный floor на момент снимка; предметы, которые нельзя купить, оцениваем по известным рецептам без бустов; для сокровищ без рынка используем отмеченный ориентир цены продажи NPC в монетах. Рецепты сообщества отмечены отдельно. Для червей — полный расход компостера на средний выход червей, без вычета компоста. Продажа: учитываем только продаваемые ресурсы (или ингредиенты до изготовления непродаваемого предмета), по лучшим заявкам покупателей, за вычетом выбранной комиссии для ресурсов и 10% для коллекционных. Объём заявок не проверяется. Монеты и непродаваемые ингредиенты не дают прямой выручки в FLOWER. Acorn оцениваем через энергию: при покупке — средняя цена кормления обычного питомца 20 уровня, при продаже — альтернативные продаваемые ресурсы за эту энергию. Если нет нужной цены, показываем прочерк, а не ноль. Награду в монетах переводим в расчётный FLOWER по курсу трёх самых выгодных товаров для продажи NPC. История отражает наблюдения, а не выполненные доставки.</p></details>
  </>)}
 </section>;
}
