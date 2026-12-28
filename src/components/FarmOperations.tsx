import SflItemIcon from './SflItemIcon';
import './FarmDashboard.css';
import './FarmExplorer.css';
import './FarmInsights.css';
import { useState,useMemo } from 'react';
import {valueOperation,type FarmOperations,type FarmOrder,type FarmReward,type FarmTaskValuation,type RewardBoost,type FarmRequirement} from '../lib/farm-operations';
import {useResourceEconomics,ResourceMoney} from './tools/ResourceEconomics';
import {optimizerBuyPrice,optimizerToolCost,optimizerOilCost} from '../lib/farm-optimizer';
import {createValuer,choreSpend} from '../lib/rewardValue';
import {setupFromFarm,EMPTY_SETUP} from '../lib/sfl-growing';
import {TOOLS} from '../lib/toolCosts';
import './FarmOperations.css';
import type { FarmReadiness } from '../lib/farm-readiness';
const fmt=(n:number|null)=>n===null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:4});
function remaining(at:number,now:number){const m=Math.ceil((at-now)/60000);if(m<=0)return 'Готово';const h=Math.floor(m/60);return h?h+' ч '+m%60+' мин':m+' мин';}
function orderStatus(o:FarmOrder,now:number){if(o.status==='completed')return 'Выполнено';if(o.status==='skipped')return 'Пропущено';if(o.blocked)return 'Недоступно';if(o.readyAt===null)return 'Нет данных';if(o.readyAt>now)return remaining(o.readyAt,now);if(!o.items.length)return 'Нет списка';if(o.items.some(i=>i.available===null))return 'Нет данных';return o.items.every(i=>i.available!>=i.required)?'Можно сдать':'Не хватает';}
function Rewards({reward,boosts=[]}:{reward:FarmReward;boosts?:RewardBoost[]}){return <div className="fop-rewards">{reward.flower!==null&&reward.flower>0&&<span><ResourceMoney value={reward.flower}/></span>}{reward.coins!==null&&reward.coins>0&&<span><SflItemIcon name="coins" size={18}/>{fmt(reward.coins)} монет</span>}{reward.items.map(i=><span key={i.name}><SflItemIcon name={i.name} size={18}/>{fmt(i.count)} {i.name}</span>)}{!(reward.coins||reward.flower||reward.items.length)&&<span>Не указана</span>}{boosts.length>0&&<details><summary>Бонусы · {boosts.length}</summary>{boosts.map((b,i)=><small key={i}><SflItemIcon name={b.name} size={16}/> {b.name}: {b.value}</small>)}</details>}</div>;}
function Requirements({items}:{items:FarmRequirement[]}){return <div>{items.length?items.map(x=><div key={x.name} className="fd-order-ingredient"><span className="gc-item-label"><SflItemIcon name={x.name} size={18}/>{x.name}</span><b className={x.available!==null&&x.available>=x.required?'fd-done':''}>{fmt(x.available)} / {fmt(x.required)}{x.available!==null&&x.available<x.required&&<small className="fop-missing">Не хватает {fmt(x.required-x.available)}</small>}</b></div>):'—'}</div>;}
function Valuation({value,reward,ticket}:{value:FarmTaskValuation|undefined;reward?:FarmReward;ticket?:string}){if(!value)return <>—</>;const count=reward?.items.find(i=>i.name===ticket)?.count??0;return <div className="fop-value"><small>Расход <ResourceMoney value={value.cost}/></small><small>Получение недостающего <ResourceMoney value={value.replacementCost}/></small><small>Денежная награда <ResourceMoney value={value.rewardFlower}/></small><b className={value.profit!==null&&value.profit>=0?'fd-done':value.profit!==null?'fop-missing':''}>Денежный итог <ResourceMoney value={value.profit}/></b>{value.missingPrices.length>0&&<small title={value.missingPrices.join(', ')}>Не хватает цен: {value.missingPrices.join(', ')}</small>}{count>0&&<small>За 1 тикет <ResourceMoney value={value.cost===null?null:value.cost/count}/></small>}{value.nonCash&&<small>Тикеты / предметы отдельно</small>}</div>;}
export function FarmOperationsSummary({data,now}:{data:FarmOperations;now:number}){
 const daily=data.daily,ready=data.orders.filter(o=>orderStatus(o,now)==='Можно сдать').length;
 const collected=daily.chestCollectedAt==null?null:new Date(daily.chestCollectedAt).toISOString().slice(0,10);
 const today=new Date(now).toISOString().slice(0,10);
 return <div className="fd-metrics fd-daily">
   <div><small>Ежедневный сундук</small><strong>{collected===null?'—':collected===today?'Забран':'Ранее'}</strong><span>{collected?'Последний сбор '+collected:'Нет данных'}</span></div>
   <div><small>Серия наград</small><strong>{fmt(daily.streak)}</strong><span>Из сохранённого состояния</span></div>
   <div><small>Доставки · по ресурсам</small><strong>{ready} / {data.orders.filter(o=>o.status==='open').length}</strong><span>Открытые заказы</span></div>
   <div><small>Попытки рыбалки</small><strong>{fmt(daily.fishingAttempts)}</strong><span>За {daily.fishingDate} UTC</span></div>
  </div>;
}
export function FarmOperationsPanel({data,readiness,now}:{data:FarmOperations;readiness:FarmReadiness;now:number}){
 const econ=useResourceEconomics(),setup=econ.snapshot?setupFromFarm(econ.snapshot):EMPTY_SETUP;
 const baseValuer=useMemo(()=>createValuer(Object.fromEntries(Object.keys(econ.market).map(name=>[name,optimizerBuyPrice(econ.market,name,econ.options.saleMode)])),econ.options.coinRate),[econ.market,econ.options.saleMode,econ.options.coinRate]);
 const valuation={price:(name:string)=>{const market=optimizerBuyPrice(econ.market,name,econ.options.saleMode);if(market!==null)return market;if(name==='Oil')return optimizerOilCost(setup,econ.market,econ.options);const tool=TOOLS.find(t=>t.name===name);if(tool)return optimizerToolCost(tool.name,setup,econ.market,econ.options);return baseValuer.unit(name).unit??baseValuer.unit(name.replace(/'/g,'’')).unit;},coinRate:econ.options.coinRate};
 const [taskTab,setTaskTab]=useState<'orders'|'chores'|'bounties'>('orders'),[page,setPage]=useState(0);
 const [orderFilter,setOrderFilter]=useState<'all'|'open'|'completed'|'skipped'>('open'),[stockFilter,setStockFilter]=useState<'all'|'seeds'|'tools'|'other'>('all');
 const orders=data.orders.filter(o=>orderFilter==='all'||o.status===orderFilter);
 const count=taskTab==='orders'?orders.length:taskTab==='chores'?data.chores?.length??0:data.bounties?.length??0,pageSize=6,pages=Math.max(1,Math.ceil(count/pageSize)),currentPage=Math.min(page,pages-1),slice=<T,>(rows:T[])=>rows.slice(currentPage*pageSize,(currentPage+1)*pageSize);
 const ready=data.orders.filter(o=>orderStatus(o,now)==='Можно сдать').length;
 const stocks=data.stock.filter(o=>stockFilter==='all'||o.category===stockFilter);
 return <div className="fd-operations">
  <FarmOperationsSummary data={data} now={now}/>
  <details className="farm-panel fd-operation-panel">
   <summary>Ресурсы и запасы <small>{data.resources.length} позиций</small></summary>
   <div className="farm-table-scroll"><table className="farm-table fd-stock-table"><thead><tr><th>Ресурс</th><th>В инвентаре</th><th>Готовых нод / участков</th><th>Ближайший таймер</th></tr></thead><tbody>{data.resources.map(r=>{
    const timers=readiness.timers.filter(t=>t.name===r.name&&['crops','fruit','greenhouse','mining','production'].includes(t.group));
    const current=timers.filter(t=>t.at!==null&&t.at<=now).reduce((sum,t)=>sum+t.count,0);
    const future=timers.filter(t=>t.at!==null&&t.at>now).map(t=>t.at!);const next=future.length?Math.min(...future):null;
    return <tr key={r.name}><td><div className="farm-item"><SflItemIcon name={r.name} src={r.icon}/><b>{r.label}</b></div></td><td>{fmt(r.count)}</td><td className={current?'fd-done':''}>{timers.length?current:'—'}</td><td>{next===null?(current?'Готово':'—'):remaining(next,now)}</td></tr>
   })}</tbody></table></div><p className="farm-note">Количество в инвентаре из снимка; готовность — по сохранённым таймерам. Это количество объектов, не гарантированный объём будущего сбора.</p>
  </details>
  <section className="farm-panel fd-operation-panel fop-tasks">
   <h3>Задания и награды</h3>
   <div className="farm-filter-bar">{([['orders','Доставки'],['chores','Задания'],['bounties','Баунти']] as const).map(([v,l])=><button type="button" className={taskTab===v?'is-active':''} key={v} onClick={()=>{setTaskTab(v);setPage(0);}}>{l} · {v==='orders'?data.orders.length:v==='chores'?(data.chores?.length??'—'):(data.bounties?.length??'—')}</button>)}</div>
   {taskTab==='orders'&&<>
    <div className="farm-filter-bar">{([['all','Все'],['open','Открытые'],['completed','Выполненные'],['skipped','Пропущенные']] as const).map(([v,l])=><button type="button" className={orderFilter===v?'is-active':''} key={v} onClick={()=>{setOrderFilter(v);setPage(0);}}>{l}</button>)}</div>
    <div className="farm-table-scroll"><table className="farm-table fd-order-table fop-table"><thead><tr><th>NPC / статус</th><th>Награда с бонусами</th><th>Предметы · есть / нужно</th><th>Экономика в FLOWER</th></tr></thead><tbody>{slice(orders).map((o,i)=><tr key={i}><td><b>{o.npc}</b><small className={'fi-cell-note '+(orderStatus(o,now)==='Можно сдать'?'fd-done':'')}>{orderStatus(o,now)==='Можно сдать'?'Ресурсы есть':orderStatus(o,now)}</small>{o.note&&<small className="fi-cell-note">{o.note}</small>}</td><td><Rewards reward={o.projectedReward??o.reward} boosts={o.boosts}/></td><td><Requirements items={o.items}/></td><td><Valuation value={o.status==='open'&&o.items.length?valueOperation(o.items,o.projectedReward??o.reward,valuation):undefined} reward={o.projectedReward??o.reward} ticket={data.chapterTicket}/></td></tr>)}{orders.length===0&&<tr><td colSpan={4}>Нет заказов</td></tr>}</tbody></table></div>
    <p className="farm-note">Доступность каждого заказа проверяется отдельно: общий запас не резервируется, Double Delivery действует только на первую сдачу NPC за UTC-день. Награда завершённых заказов показана базовой из снимка.</p>
   </>}
   {taskTab==='chores'&&<>{!data.chores?<p className="farm-note">Снимок не содержит задания.</p>:<div className="fop-chore-grid">{slice(data.chores).map((c,i)=>{
    const progress=c.progress,need=c.requirement,done=c.status==='completed'||progress!==null&&need!==null&&progress>=need;
    const spend=c.status==='open'&&progress!==null&&need!==null&&need>0&&progress<need?choreSpend(c.name):null;const direct=spend?.items?Object.entries(spend.items).map(([name,q])=>({name,required:q*Math.max(0,need!-progress!)/need!,available:null})):null;const directValue=direct?valueOperation(direct,c.reward,valuation):null;const tickets=c.reward.items.find(i=>i.name===data.chapterTicket)?.count??0;
    return <article className="fop-chore" key={i}><div className="fop-chore-top"><small>{c.kind==='npc'?c.npc:'Фракция'}</small><b className={done?'fd-done':''}>{c.status==='completed'?'Выполнено':c.status==='skipped'?'Пропущено':c.status==='pending'?'Ожидает':done?'Можно получить':'В процессе'}</b></div><strong>{c.icon&&<SflItemIcon name={c.name} src={c.icon} size={22}/>} {c.name}</strong><div><span>{fmt(progress)} / {fmt(need)}</span>{progress!==null&&need!==null&&need>0&&<progress value={Math.min(progress,need)} max={need}/>}</div><Rewards reward={c.reward} boosts={c.boosts}/>{directValue&&<div className="fop-value"><small>Прямой расход оставшихся действий <ResourceMoney value={directValue.cost}/></small>{tickets>0&&<small>За 1 тикет <ResourceMoney value={directValue.cost===null?null:directValue.cost/tickets}/></small>}<small>{spend?.note} · оценка части расходов, не полная себестоимость задания</small></div>}{c.resetsAt!==null&&<small>Обновление: {remaining(c.resetsAt,now)}</small>}{c.note&&<small>{c.note}</small>}</article>;
   })}{data.chores.length===0&&<p>Нет заданий</p>}</div>}</>}
   {taskTab==='bounties'&&<>{!data.bounties?<p className="farm-note">Снимок не содержит доску баунти.</p>:<div className="farm-table-scroll"><table className="farm-table fd-order-table fop-table"><thead><tr><th>Баунти</th><th>Награда с бонусами</th><th>Требования</th><th>Экономика</th></tr></thead><tbody>{slice(data.bounties).map((b,i)=><tr key={i}><td><span className="gc-item-label"><SflItemIcon name={b.name}/><b>{b.name}</b></span><small className="fi-cell-note">{b.status==='completed'?'Выполнено':'Открыто'}</small></td><td><Rewards reward={b.reward} boosts={b.boosts}/>{b.sickReward&&<details className="fop-sick"><summary>Для больного животного</summary><Rewards reward={b.sickReward}/></details>}</td><td>{b.level!==undefined?<div><b>Уровень {b.level}+</b><small className="fi-cell-note">Бодрствующих здоровых: {fmt(b.eligibleHealthy??null)} · больных: {fmt(b.eligibleSick??null)}</small></div>:<Requirements items={b.items}/>} {b.note&&<small className="fi-cell-note">{b.note}</small>}</td><td><Valuation value={b.status==='open'&&b.items.length?valueOperation(b.items,b.reward,valuation):undefined} reward={b.reward} ticket={data.chapterTicket}/></td></tr>)}{data.bounties.length===0&&<tr><td colSpan={4}>Нет баунти</td></tr>}</tbody></table></div>}</>}
   {pages>1&&<div className="farm-pagination fop-pagination"><button type="button" className="farm-secondary" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Назад</button><span>{currentPage+1} / {pages} · {count} позиций</span><button type="button" className="farm-secondary" disabled={currentPage+1>=pages} onClick={()=>setPage(currentPage+1)}>Далее</button></div>}
   <p className="farm-note">Расход оценивается по {econ.options.saleMode==='average'?'медиане минимальных цен за 7 дней':'текущим минимальным лотам'} и выбранному курсу монет. Для неторгуемых блюд и материалов — базовая себестоимость ингредиентов без времени/топлива и временных усилений, для инструментов и нефти учитываются настройки фермы. Чистый денежный результат не включает ценность непереводимых наград, тикетов или предметов. Отсутствие цены не означает нулевую стоимость.</p>{econ.error&&<p className="farm-note">Цены рынка недоступны. <button onClick={econ.reload}>Повторить запрос</button></p>}
  </section>
  <details className="farm-panel fd-operation-panel">
   <summary>Остатки в магазине <small>{data.stock.length} позиций</small></summary>
   <div className="farm-filter-bar">{([['all','Все'],['seeds','Семена и растения'],['tools','Инструменты'],['other','Прочее']] as const).map(([v,l])=><button type="button" key={v} className={stockFilter===v?'is-active':''} onClick={()=>setStockFilter(v)}>{l}</button>)}</div>
   <div className="fi-stat-grid">{stocks.map(s=><div key={s.name}><small className="gc-item-label"><SflItemIcon name={s.name} kind="inventory" size={20}/>{s.name}</small><strong>{fmt(s.count)}</strong></div>)}</div><p className="farm-note">Остатки магазина из последнего снимка, без прогнозирования будущего пополнения.</p>
  </details>
 </div>;
}
