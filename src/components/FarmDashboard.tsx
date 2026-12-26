import { useEffect,useState } from 'react';
import type { FarmReadiness,FarmTimer,TimerGroup } from '../lib/farm-readiness';
import { farmRefLink,saveFarmSelection } from '../lib/farm-calculator-data';
import { FarmOperationsSummary } from './FarmOperations';
import type { FarmOperations } from '../lib/farm-operations';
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
export function FarmDashboard({data,operations,farmId,capturedAt,onReload,busy,refreshInfo}:{data:FarmReadiness;farmId:string;operations?:FarmOperations;capturedAt:string|null;onReload:()=>void;busy:boolean;refreshInfo:string}){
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
 return <><section className="farm-panel fi-panel fd-dashboard">
  <div className="farm-table-head"><div><p className="farm-kicker">Оперативная сводка</p><h2>Что готово на ферме</h2><p>Возраст снимка: {snapshotAge}{stale?' · данные могли измениться':''}</p></div><button className="farm-secondary" type="button" disabled={busy} onClick={onReload}>{busy?'Обновляем…':'Обновить снимок'}</button></div>
  {refreshInfo&&<p className="farm-caption" role="status">{refreshInfo}</p>}
  <div className="fd-metrics">
   <div><small>Доступно по снимку</small><strong className="fd-done">{total(data.timers.filter(t=>t.at!==null&&t.at<=now))}</strong><span>объектов и заказов</span></div>
   <div><small>В ближайший час</small><strong>{total(inHour)}</strong><span>объектов</span></div>
   <div><small>Свободные грядки</small><strong>{data.emptyPlots}</strong><span>Фрукты: {data.emptyFruit} · Теплица: {data.emptyPots}</span></div>
   <div><small>Нет точного таймера</small><strong>{data.unavailable}</strong><span>требуют проверки в игре</span></div>
  </div>
  <div className="farm-filter-bar fd-filters"><button type="button" className={filter==='all'?'is-active':''} onClick={()=>{setFilter('all');setShowAll(false)}}>Все</button>{Object.entries(GROUPS).filter(([g])=>data.timers.some(t=>t.group===g)).map(([g,label])=><button type="button" className={filter===g?'is-active':''} key={g} onClick={()=>{setFilter(g as TimerGroup);setShowAll(false)}}>{label}</button>)}</div>
  {({crops:'crops',fruit:'fruits',greenhouse:'greenhouse',animals:'animals',mining:'mining',flowers:'flowers',production:'cropmachine',deliveries:'operations'} as Record<string,string>)[filter]&&<a className="farm-secondary fd-ref-link" href={farmRefLink(farmId,({crops:'crops',fruit:'fruits',greenhouse:'greenhouse',animals:'animals',mining:'mining',flowers:'flowers',production:'cropmachine',deliveries:'operations'} as Record<string,string>)[filter])} onClick={()=>saveFarmSelection({id:farmId,mode:'farm'})}>Открыть расчёты по этой ферме</a>}
  <div className="fd-columns">
   <article><h3>Готово <small>{total(ready)}</small></h3>{ready.length?ready.map((r,i)=><Timer key={i} row={r} now={now}/>):<p className="farm-caption">Нет готовых объектов по выбранному фильтру.</p>}</article>
   <article><h3>Скоро будет готово <small>{total(upcoming)}</small></h3>{upcoming.length?upcoming.slice(0,showAll?undefined:12).map((r,i)=><Timer key={i} row={r} now={now}/>):<p className="farm-caption">Нет известных будущих таймеров.</p>}{upcoming.length>12&&<button className="farm-secondary fd-show" type="button" onClick={()=>setShowAll(v=>!v)}>{showAll?'Свернуть':'Все ближайшие таймеры ('+upcoming.length+')'}</button>}</article>
  </div>
  {unknown.length>0&&<details className="fd-unknown"><summary>Без точного времени · {total(unknown)}</summary>{unknown.map((r,i)=><Timer key={i} row={r} now={now}/>)}</details>}
  <p className="farm-note">Таймеры идут от сохранённого состояния даже без новых запросов к игре. ≈ — расчёт по длительности цикла, известным временным усилениям и удобрениям; погода и некоторые динамические события не моделируются. Готовность означает истечение таймера, а не подтверждение нового сбора. После действий игрока потребуется новый снимок Collector.</p>
 </section>{operations&&<><FarmOperationsSummary data={operations} now={now}/><a className="farm-secondary fd-ref-link" href={farmRefLink(farmId,'operations')}>Все задания, доставки и запасы</a></>}</>;
}
const effectLabels:Record<string,string>={yield:'Добыча',chance:'Шанс',speed:'Время',streak:'Серия',area:'Зона'};
function hours(value:number){const minutes=Math.round(value*60);return minutes>=60?Math.floor(minutes/60)+' ч'+(minutes%60?' '+minutes%60+' мин':''):minutes+' мин'}
export function FarmNumericBonuses({economy}:{economy:FarmEconomy}){
 return <section className="farm-panel fi-panel fd-bonus-summary"><div className="farm-section-head"><div><p className="farm-kicker">Постоянные усиления</p><h2>Бонусы добычи</h2></div><span className="farm-caption">Без временных эффектов и погоды · по текущим навыкам и экипировке</span></div>
 <div className="fd-mining-grid">{economy.production.map(r=>{
  const b=r.boosts;if(!b)return null;
  const gain=(b.expected/b.baselineExpected-1)*100;
  return <article className="fd-mining-card" key={r.name}>
   <header><h3>{r.label}</h3><span>{r.nodes} нод</span></header>
   <div className="fd-mining-metrics"><div><small>Обычная нода · без случайных</small><strong>{number(b.regular,4)}</strong><small>Базовое значение: 1</small></div><div><small>{b.fifth!==null?'Среднее за серию':'Среднее с учётом шансов'}</small><strong>{number(b.expected,4)}</strong><small>{gain>=0?'+':''}{number(gain,1)}% к обычному среднему {number(b.baselineExpected)}</small></div></div>
   <div className="fd-mining-time"><span>Обычное восстановление <b>{hours(b.normalHours)}</b></span>{b.instantChance>0&&<span>Мгновенно <b>{number(b.instantChance)}%</b></span>}{b.fifth!==null&&<span>5-й сбор <b>{number(b.fifth,4)}</b></span>}</div>
   <details className="fd-mining-source"><summary>Из чего складывается ({b.effects.length})</summary><div>{b.effects.map((e,i)=><div className="fd-effect-line" key={i}><span>{e.name}<small>{effectLabels[e.kind]}</small></span><b>{e.value}</b></div>)}</div></details>
   {b.tiers.length>0&&<details className="fd-mining-source"><summary>Реальные ноды на ферме ({r.nodes}) · средний полный сбор {number(b.tiers.reduce((sum,t)=>sum+t.count*t.expected,0),4)}</summary><div className="farm-table-scroll"><table className="farm-table fd-tier-table"><thead><tr><th>Тир / нод</th><th>Без крита</th><th>Среднее</th><th>Баз. среднее</th></tr></thead><tbody>{b.tiers.map((t,i)=><tr key={i}><td>{t.tier} · {t.count} шт.<small className="fi-cell-note">×{t.multiplier}{t.areaBonus>0?' · AoE +'+number(t.areaBonus):''}</small></td><td>{number(t.normal,4)}</td><td><strong>{number(t.expected,4)}</strong></td><td>{number(t.expectedBase,4)}</td></tr>)}</tbody></table></div></details>}
  </article>
 })}</div>
 <p className="farm-note">Native (+1 с шансом 20%) и стандартный пятый сбор кримстоуна есть у всех игроков, поэтому включены и в базовое среднее. Множитель улучшенной ноды применяется после бонусов; доплата уровня — после множителя. AoE действует только на соседние ноды при доступном эффекте. Значения со случайными шансами — математическое ожидание, не результат следующего сбора.</p></section>
}
