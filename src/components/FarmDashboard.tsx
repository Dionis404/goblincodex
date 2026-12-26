import { useEffect,useState } from 'react';
import type { FarmReadiness,FarmTimer,TimerGroup } from '../lib/farm-readiness';
import type { FarmEconomy } from '../lib/farm-economy';
import './FarmDashboard.css';
const GROUPS:Record<TimerGroup,string>={crops:'Урожай',fruit:'Фрукты',greenhouse:'Теплица',mining:'Ресурсы',animals:'Животные',flowers:'Цветы',production:'Производство',deliveries:'Доставки'};
const number=(v:number|null,digits=2)=>v==null?'—':v.toLocaleString('ru-RU',{maximumFractionDigits:digits});
function remaining(at:number,now:number) {
 const min=Math.max(0,Math.ceil((at-now)/60000));if(!min)return 'Готово';
 const h=Math.floor(min/60),d=Math.floor(h/24);
 return [d?d+' д':'',h%24?(h%24)+' ч':'',min%60?min%60+' мин':''].filter(Boolean).join(' ');
}
function Timer({row,now}:{row:FarmTimer;now:number}){
 return <div className="fd-timer">
  {row.icon?<img src={row.icon} alt="" loading="lazy"/>:<span className="fd-icon" aria-hidden="true">{({'crops':'🌱','animals':'🐾','flowers':'🌸','production':'⚙','deliveries':'📦'} as Partial<Record<TimerGroup,string>>)[row.group]??'•'}</span>}
  <div><strong>{row.label}</strong><small>{GROUPS[row.group]}{row.action?' · '+row.action:''}</small></div>
  <b className="fd-count">{row.count} <small>шт.</small></b><span className={row.at!==null&&row.at<=now?'fd-done':'fd-time'}>{row.at===null?'Нет таймера':row.at<=now?(row.approx?'≈ готово':'Готово'):(row.approx?'≈ ':'')+remaining(row.at,now)}</span>
 </div>;
}
export function FarmDashboard({data,capturedAt,onReload,busy,refreshInfo}:{data:FarmReadiness;capturedAt:string|null;onReload:()=>void;busy:boolean;refreshInfo:string}){
 const [now,setNow]=useState(Date.now()),[filter,setFilter]=useState<'all'|TimerGroup>('all'),[showAll,setShowAll]=useState(false);
 useEffect(()=>{setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t)},[]);
 const rows=data.timers.filter(t=>filter==='all'||filter===t.group);
 const pack=(timers:FarmTimer[])=>{const map=new Map<string,FarmTimer>();for(const t of timers){const key=JSON.stringify([t.group,t.name,t.action]);const old=map.get(key);if(old)old.count+=t.count;else map.set(key,{...t});}return [...map.values()];};
 const ready=pack(rows.filter(t=>t.at!==null&&t.at<=now));
 const future=new Map<string,FarmTimer>();
 for(const t of rows.filter(t=>t.at!==null&&t.at>now)){
  const bucket=Math.ceil(t.at!/60000)*60000,key=JSON.stringify([t.group,t.name,t.action,bucket,t.approx]);
  const old=future.get(key);if(old)old.count+=t.count;else future.set(key,{...t,at:bucket});
 }
 const upcoming=[...future.values()].sort((a,b)=>a.at!-b.at!);
 const unknown=pack(rows.filter(t=>t.at===null));
 const total=(a:FarmTimer[])=>a.reduce((s,t)=>s+t.count,0);
 const inHour=data.timers.filter(t=>t.at!==null&&t.at>now&&t.at<=now+3600000);
 const age=capturedAt?now-Date.parse(capturedAt):NaN;
 const stale=Number.isFinite(age)&&age>30*60000;
 const snapshotAge=Number.isFinite(age)?remaining(now+Math.max(1,age),now):'неизвестно';
 return <section className="farm-panel fi-panel fd-dashboard">
  <div className="farm-table-head"><div><p className="farm-kicker">Оперативная сводка</p><h2>Что готово на ферме</h2><p>Возраст снимка: {snapshotAge}{stale?' · данные могли измениться':''}</p></div><button className="farm-secondary" type="button" disabled={busy} onClick={onReload}>{busy?'Обновляем…':'Обновить снимок'}</button></div>
  {refreshInfo&&<p className="farm-caption" role="status">{refreshInfo}</p>}
  <div className="fd-metrics">
   <div><small>Доступно по снимку</small><strong className="fd-done">{total(data.timers.filter(t=>t.at!==null&&t.at<=now))}</strong><span>объектов и заказов</span></div>
   <div><small>В ближайший час</small><strong>{total(inHour)}</strong><span>объектов</span></div>
   <div><small>Свободные грядки</small><strong>{data.emptyPlots}</strong><span>Фрукты: {data.emptyFruit} · Теплица: {data.emptyPots}</span></div>
   <div><small>Нет точного таймера</small><strong>{data.unavailable}</strong><span>требуют проверки в игре</span></div>
  </div>
  <div className="farm-filter-bar fd-filters"><button type="button" className={filter==='all'?'is-active':''} onClick={()=>{setFilter('all');setShowAll(false)}}>Все</button>{Object.entries(GROUPS).filter(([g])=>data.timers.some(t=>t.group===g)).map(([g,label])=><button type="button" className={filter===g?'is-active':''} key={g} onClick={()=>{setFilter(g as TimerGroup);setShowAll(false)}}>{label}</button>)}</div>
  <div className="fd-columns">
   <article><h3>Готово <small>{total(ready)}</small></h3>{ready.length?ready.map((r,i)=><Timer key={i} row={r} now={now}/>):<p className="farm-caption">Нет готовых объектов по выбранному фильтру.</p>}</article>
   <article><h3>Скоро будет готово <small>{total(upcoming)}</small></h3>{upcoming.length?upcoming.slice(0,showAll?undefined:12).map((r,i)=><Timer key={i} row={r} now={now}/>):<p className="farm-caption">Нет известных будущих таймеров.</p>}{upcoming.length>12&&<button className="farm-secondary fd-show" type="button" onClick={()=>setShowAll(v=>!v)}>{showAll?'Свернуть':'Все ближайшие таймеры ('+upcoming.length+')'}</button>}</article>
  </div>
  {unknown.length>0&&<details className="fd-unknown"><summary>Без точного времени · {total(unknown)}</summary>{unknown.map((r,i)=><Timer key={i} row={r} now={now}/>)}</details>}
  <p className="farm-note">Таймеры идут от сохранённого состояния даже без новых запросов к игре. ≈ — расчёт по длительности цикла, известным временным усилениям и удобрениям; погода и некоторые динамические события не моделируются. Готовность означает истечение таймера, а не подтверждение нового сбора. После действий игрока потребуется новый снимок Collector.</p>
 </section>;
}
export function FarmNumericBonuses({economy}:{economy:FarmEconomy}){
 return <section className="farm-panel fi-panel fd-bonus-summary"><div className="farm-section-head"><div><p className="farm-kicker">Результат бонусов</p><h2>Сколько даёт ферма</h2></div><span className="farm-caption">Модель постоянных усилений · средние значения</span></div>
 <div className="farm-table-scroll"><table className="farm-table fd-bonus-table"><thead><tr><th>Ресурс</th><th>Нод</th><th>Базовый сбор</th><th>С бонусами</th><th>Средний цикл</th><th>Всего / сутки</th></tr></thead><tbody>{economy.production.map(r=><tr key={r.name}><td><b>{r.label}</b></td><td>{r.nodes}</td><td>{number(r.baseQuantity!=null&&r.cycles?r.baseQuantity/r.cycles:null)}</td><td><strong className="fd-done">{number(r.quantity!=null&&r.cycles?r.quantity/r.cycles:null)}</strong>{r.baseQuantity&&r.quantity!=null?<small className="fi-cell-note">{r.quantity>=r.baseQuantity?'+':''}{number(100*(r.quantity/r.baseQuantity-1),1)}%</small>:null}</td><td>{r.cycles&&r.covered?number(24*r.covered/r.cycles,1)+' ч':'—'}</td><td><strong className="fd-done">{number(r.quantity)}</strong></td></tr>)}</tbody></table></div><p className="farm-note">По имеющимся нодам и их сохранённой длительности восстановления; среднее на один сбор взвешено по частоте нод, учитывает уровни и средние шансы критов; базовый сбор включает уровень ноды и стандартный пятый сбор кримстоуна. Это не сумма всех процентных эффектов. Временные усиления, погода и соседние предметы не включены.</p></section>
}
