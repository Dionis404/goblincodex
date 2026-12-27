import {openCalculationConditions,useCalculationConditions} from './useCalculationConditions';
import SflItemIcon from '../SflItemIcon';
import {CompactPager,useCompactPage} from './CompactPager';
import {useMemo,useState} from 'react';
import {FlowerAmount} from '../ResourceIcon';
import {prngForecast} from '../../lib/farm-prng-forecast';
import type {FarmCalculatorSnapshot} from '../../lib/farm-calculator-data';
import type {MechanicSetup,GrowScenario} from '../../lib/sfl-growing';
import type {OptimizerMarket} from '../../lib/farm-optimizer-market';
import type {OptimizerOptions,PlanEntry} from '../../lib/farm-optimizer';
import './FarmMechanicSections.css';
const fmt=(n:number|null|undefined,d=4)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:d});
const money=(n:number|null)=><>{n===null?'—':<FlowerAmount value={n} compact digits={4}/>}</>;
const date=(t:number|null,offset=0)=>t===null||!Number.isFinite(t)?'—':new Date(t+offset*60000).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
export type ForecastProps={entry:PlanEntry;setup:MechanicSetup;market:OptimizerMarket;options:OptimizerOptions;snapshot:FarmCalculatorSnapshot|null;period:number;scenario?:GrowScenario};
export default function PrngForecastPanel(p:ForecastProps){
 const [open,setOpen]=useState(false),[started,setStarted]=useState(Date.now());
 const f=useMemo(()=>open?prngForecast(p.entry,p.setup,p.market,p.options,p.snapshot,p.period,started,p.scenario):null,[open,started,p.entry,p.setup,p.market,p.options,p.snapshot,p.period,p.scenario]);
 return <section className="gcm-panel gcm-prng-panel"><div className="gcm-head"><div><p className="farm-kicker">04 · PRNG и готовность</p><h3>Прогноз по счётчикам игры</h3></div>{p.snapshot&&<span>Farm #{p.snapshot.id} · снимок {date(Date.parse(p.snapshot.capturedAt),p.options.schedule?.utcOffsetMinutes)}</span>}</div>
 {!p.snapshot?<p className="gcm-muted">Выбери Farm ID выше: PRNG требует номер фермы и реальные счётчики действий.</p>:!p.snapshot.prngCounters?<p className="gcm-muted">Счётчики недоступны на этом снимке. Обнови ферму.</p>:<>
 <p className="gcm-muted">Выход по PRNG вычисляется для последовательности действий, а не случайным броском. Прогноз условный: предполагает выбранный график, порядок из снимка, постоянные бонусы и отсутствие сторонних сборов.</p>
 {!open?<button className="gc-btn-secondary" type="button" onClick={()=>{setStarted(Date.now());setOpen(true)}}>Рассчитать PRNG за {p.period} ч</button>:f?<><div className="gcm-metrics"><div className="gcm-metric"><small>Сборов по графику</small><strong>{fmt(f.actions,0)}</strong><small>{p.entry.group==='machine'?'Семян в партиях':f.actualNodes?'По текущим объектам':'Плановые объекты'}</small></div><div className="gcm-metric"><small>Потенциальный урожай по PRNG</small><strong>{fmt(f.amount)} шт.</strong><small>Среднее с действия: {fmt(f.average)}</small></div><div className="gcm-metric"><small>Прибыль по прогнозу</small><strong>{money(f.net)}</strong><small>Условия и цены текущего расчёта</small></div><div className="gcm-metric"><small>Первый сбор</small><strong>{date(f.nextAt,p.options.schedule?.utcOffsetMinutes)}</strong><small>{f.nextAt===null?'Нет сборов в периоде':'По заданному графику'}</small></div></div>
 {f.restock&&<div className="gcm-chips"><span>Платных рестоков: <b>{f.restock.paid} из {f.restock.needed} требуемых</b></span><span>Стоимость: {money(f.restock.cost)}</span></div>}
 {f.restock&&(f.restock.short.length>0||f.restock.unknown.length>0)&&<p className="gcm-warning">Показан условный выход при наличии запасов; бюджет магазина не подтверждает полную последовательность.</p>}
 <div className="gcm-chips">{f.returnedSeeds>0&&<span>Вернутся семена: <b>{fmt(f.returnedSeeds,0)}</b></span>}{f.bonusGold>0&&<span>Доп. золото: <b>{fmt(f.bonusGold)}</b></span>}{f.bonusCoins>0&&<span>Доп. монеты: <b>{fmt(f.bonusCoins,0)}</b></span>}{f.tools>0&&<span>Инструменты: <b>{fmt(f.tools)}</b></span>}{f.oil>0&&<span>Нефть: <b>{fmt(f.oil)}</b></span>}</div>
 {f.unknownCounters.length>0&&<p className="gcm-warning">Нет счётчиков: {f.unknownCounters.join(', ')}.</p>}{f.truncated&&<p className="gcm-warning">Лимит 20 000 действий: прогноз неполный, прибыль не выводится. Сократи период.</p>}
 {f.first.length>0&&<details className="gcm-adjust" open={f.first.length<=5}><summary>Первые {f.first.length} действия и срабатывания</summary><div className="farm-table-scroll"><table className="farm-table gcm-table gcm-prng-table"><thead><tr><th>Время</th><th>Поток / счётчик</th><th>Выход</th><th>Срабатывания</th></tr></thead><tbody>{f.first.map((a,i)=><tr key={i}><td>{date(a.at,p.options.schedule?.utcOffsetMinutes)}</td><td>{a.stream} #{a.counter}</td><td><strong>{fmt(a.amount)} шт.</strong></td><td>{a.hits.join(' · ')||'Обычный сбор'}</td></tr>)}</tbody></table></div></details>}
 {f.notes.map((n,i)=><p className="gcm-muted" key={i}>{n}</p>)}<button className="gc-btn-secondary" type="button" onClick={()=>setStarted(Date.now())}>Пересчитать от текущего времени</button></>:<p className="gcm-warning">Для этой механики недостаточно данных для PRNG. Средний прогноз остаётся доступен.</p>}
 </>}
 </section>;
}
export function PrngPortfolioPanel({entries,setup,market,options,snapshot}:{entries:PlanEntry[];setup:MechanicSetup;market:OptimizerMarket;options:OptimizerOptions;snapshot:FarmCalculatorSnapshot|null}){
 const {period}=useCalculationConditions(),[open,setOpen]=useState(false),[started,setStarted]=useState(Date.now());
 const rows=useMemo(()=>open?entries.map(e=>({e,f:prngForecast(e,setup,market,options,snapshot,period,started)})):[],[open,entries,setup,market,options,snapshot,period,started]);
 const pager=useCompactPage(rows);
 const byStream=new Map<string,number>();rows.forEach(({f})=>f?.streamKeys.forEach(k=>byStream.set(k,(byStream.get(k)??0)+1)));const shared=[...byStream].filter(([,n])=>n>1).map(([k])=>k);
 return <section className="fo-panel"><div className="fo-head"><h3>PRNG на выбранный период</h3><span>Только подтверждённые механики</span></div><details className="fo-help"><summary>Как работает прогноз</summary><p className="fo-note">Долгосрочная окупаемость использует среднее; здесь детерминированные последовательности по снимку и дневному графику. Для одного ресурса в грядках и Crop Machine общий счётчик, поэтому независимые прогнозы этих строк нельзя суммировать. Запас магазина проверяется для каждой строки отдельно; совместный бюджет всех механик в основном плане.</p></details><p className="fo-note">Период: {period} ч. <button className="fo-text-link" type="button" onClick={openCalculationConditions}>Изменить условия</button></p>
 {!snapshot?.prngCounters?<p className="fo-warning">Выбери ферму с доступным снимком счётчиков.</p>:<button className="gc-btn-secondary" type="button" onClick={()=>{setOpen(true);setStarted(Date.now());pager.setPage(0)}}>Рассчитать по графику</button>}
 {rows.length>0&&<><div className="farm-table-scroll"><table className="farm-table fo-table fo-prng-table"><thead><tr><th>Механика</th><th>Сборов</th><th>PRNG выход</th><th>Прибыль</th><th>Первый сбор</th></tr></thead><tbody>{pager.items.map(({e,f})=><tr key={e.id}><td><span className="gc-item-label"><SflItemIcon name={e.name} size={20}/>{e.name} · {e.count}</span><small>{f?.actualNodes?'По снимку':'План / среднее'}{f?.restock?.short.length||f?.restock?.unknown.length?' · дефицит запаса':''}</small></td><td>{fmt(f?.actions,0)}</td><td>{fmt(f?.amount)}</td><td>{money(f?.net??null)}</td><td>{date(f?.nextAt??null,options.schedule?.utcOffsetMinutes)}</td></tr>)}</tbody></table></div><CompactPager {...pager}/>{shared.length>0&&<p className="fo-warning">Общие счётчики: {shared.join(', ')}. Прогнозы этих строк по отдельности, суммарная прибыль PRNG не выводится.</p>}<p className="fo-note">Строки без точного PRNG (например, животные и мёд) остаются в основном среднем расчёте. Прогноз зависит от состояния и порядка сбора. Максимум 20 000 действий на строку.</p></>}
 </section>;
}
