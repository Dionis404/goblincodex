import SflItemIcon from './SflItemIcon';
import './FarmDashboard.css';
import './FarmExplorer.css';
import './FarmInsights.css';
import { useState } from 'react';
import type { FarmOperations,FarmOrder } from '../lib/farm-operations';
import type { FarmReadiness } from '../lib/farm-readiness';
const fmt=(n:number|null)=>n===null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:4});
function remaining(at:number,now:number){const m=Math.ceil((at-now)/60000);if(m<=0)return 'Готово';const h=Math.floor(m/60);return h?h+' ч '+m%60+' мин':m+' мин';}
function orderStatus(o:FarmOrder,now:number){if(o.status==='completed')return 'Выполнено';if(o.status==='skipped')return 'Пропущено';if(o.readyAt===null)return 'Нет данных';if(o.readyAt>now)return remaining(o.readyAt,now);if(!o.items.length)return 'Нет списка';if(o.items.some(i=>i.available===null))return 'Нет данных';return o.items.every(i=>i.available!>=i.required)?'Можно сдать':'Не хватает';}
const reward=(o:FarmOrder)=>[o.reward.flower!=null&&o.reward.flower>0?fmt(o.reward.flower)+' FLOWER':null,o.reward.coins!=null&&o.reward.coins>0?fmt(o.reward.coins)+' монет':null,...o.reward.items.map(i=>fmt(i.count)+' '+i.name)].filter(Boolean).join(' · ')||'Не указана';
export function FarmOperationsSummary({data,now}:{data:FarmOperations;now:number}){
 const daily=data.daily,ready=data.orders.filter(o=>orderStatus(o,now)==='Можно сдать').length;
 const collected=daily.chestCollectedAt==null?null:new Date(daily.chestCollectedAt).toISOString().slice(0,10);
 const today=new Date(now).toISOString().slice(0,10);
 return <div className="fd-metrics fd-daily">
   <div><small>Ежедневный сундук</small><strong>{collected===null?'—':collected===today?'Забран':'Ранее'}</strong><span>{collected?'Последний сбор '+collected:'Нет данных'}</span></div>
   <div><small>Серия наград</small><strong>{fmt(daily.streak)}</strong><span>Из сохранённого состояния</span></div>
   <div><small>Доставки доступны</small><strong>{ready} / {data.orders.filter(o=>o.status==='open').length}</strong><span>Открытые заказы</span></div>
   <div><small>Попытки рыбалки</small><strong>{fmt(daily.fishingAttempts)}</strong><span>За {daily.fishingDate} UTC</span></div>
  </div>;
}
export function FarmOperationsPanel({data,readiness,now}:{data:FarmOperations;readiness:FarmReadiness;now:number}){
 const [orderFilter,setOrderFilter]=useState<'all'|'open'|'completed'|'skipped'>('open'),[stockFilter,setStockFilter]=useState<'all'|'seeds'|'tools'|'other'>('all');
 const orders=data.orders.filter(o=>orderFilter==='all'||o.status===orderFilter);
 const ready=data.orders.filter(o=>orderStatus(o,now)==='Можно сдать').length;
 const stocks=data.stock.filter(o=>stockFilter==='all'||o.category===stockFilter);
 return <div className="fd-operations">
  <FarmOperationsSummary data={data} now={now}/>
  <details className="farm-panel fd-operation-panel" open>
   <summary>Ресурсы и запасы <small>{data.resources.length} позиций</small></summary>
   <div className="farm-table-scroll"><table className="farm-table fd-stock-table"><thead><tr><th>Ресурс</th><th>В инвентаре</th><th>Готовых нод / участков</th><th>Ближайший таймер</th></tr></thead><tbody>{data.resources.map(r=>{
    const timers=readiness.timers.filter(t=>t.name===r.name&&['crops','fruit','greenhouse','mining','production'].includes(t.group));
    const current=timers.filter(t=>t.at!==null&&t.at<=now).reduce((sum,t)=>sum+t.count,0);
    const future=timers.filter(t=>t.at!==null&&t.at>now).map(t=>t.at!);const next=future.length?Math.min(...future):null;
    return <tr key={r.name}><td><div className="farm-item"><SflItemIcon name={r.name} src={r.icon}/><b>{r.label}</b></div></td><td>{fmt(r.count)}</td><td className={current?'fd-done':''}>{timers.length?current:'—'}</td><td>{next===null?(current?'Готово':'—'):remaining(next,now)}</td></tr>
   })}</tbody></table></div><p className="farm-note">Количество в инвентаре из снимка; готовность — по сохранённым таймерам. Это количество объектов, не гарантированный объём будущего сбора.</p>
  </details>
  <details className="farm-panel fd-operation-panel">
   <summary>Все доставки <small>{data.orders.length} заказов · {ready} можно сдать</small></summary>
   <div className="farm-filter-bar">{([['all','Все'],['open','Открытые'],['completed','Выполненные'],['skipped','Пропущенные']] as const).map(([v,l])=><button type="button" className={orderFilter===v?'is-active':''} key={v} onClick={()=>setOrderFilter(v)}>{l}</button>)}</div>
   <div className="farm-table-scroll"><table className="farm-table fd-order-table"><thead><tr><th>NPC / статус</th><th>Награда</th><th>Предметы · есть / нужно</th></tr></thead><tbody>{orders.map((o,i)=><tr key={i}><td><b>{o.npc}</b><small className={'fi-cell-note '+(orderStatus(o,now)==='Можно сдать'?'fd-done':'')}>{orderStatus(o,now)}</small></td><td>{reward(o)}</td><td>{o.items.length?o.items.map(x=><div key={x.name} className="fd-order-ingredient"><span className="gc-item-label"><SflItemIcon name={x.name} size={18}/>{x.name}</span><b className={x.available!==null&&x.available>=x.required?'fd-done':''}>{fmt(x.available)} / {fmt(x.required)}</b></div>):'—'}</td></tr>)}{orders.length===0&&<tr><td colSpan={3}>Нет заказов</td></tr>}</tbody></table></div><p className="farm-note">Показываем сохранённую базовую награду, не подставляем неизвестную награду. Если одни и те же материалы требуются нескольким заказам, каждый проверяется отдельно.</p>
  </details>
  <details className="farm-panel fd-operation-panel">
   <summary>Остатки в магазине <small>{data.stock.length} позиций</small></summary>
   <div className="farm-filter-bar">{([['all','Все'],['seeds','Семена и растения'],['tools','Инструменты'],['other','Прочее']] as const).map(([v,l])=><button type="button" key={v} className={stockFilter===v?'is-active':''} onClick={()=>setStockFilter(v)}>{l}</button>)}</div>
   <div className="fi-stat-grid">{stocks.map(s=><div key={s.name}><small className="gc-item-label"><SflItemIcon name={s.name} kind="inventory" size={20}/>{s.name}</small><strong>{fmt(s.count)}</strong></div>)}</div><p className="farm-note">Остатки магазина из последнего снимка, без прогнозирования будущего пополнения.</p>
  </details>
 </div>;
}
