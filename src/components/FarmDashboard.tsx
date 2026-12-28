import {AppliedMechanicEffects} from './tools/MechanicBoostEditor';
import { useEffect,useState,type ReactNode } from 'react';
import type { TimerGroup } from '../lib/farm-readiness';
import { farmRefLink,saveFarmSelection } from '../lib/farm-calculator-data';
import { FarmOperationsSummary } from './FarmOperations';
import type { FarmOperations } from '../lib/farm-operations';
import type { FarmEconomy } from '../lib/farm-economy';
import {dashboardSections,dashboardQuantity,dashboardHarvestValue,dashboardValueTotal,DASHBOARD_GROUP_LABEL as GROUPS,type DashboardReadiness,type DashboardTimer,type DashboardIdle} from '../lib/farm-dashboard-model';
import type {OptimizerMarket} from '../lib/farm-optimizer-market';
import {useOptimizerMarket} from '../lib/useOptimizerMarket';
import {farmUsdValue,type FarmFx} from '../lib/farm-fx';
import SflItemIcon from './SflItemIcon';
import {topicSprites} from '../lib/sfl-reference-topics';
import './FarmDashboard.css';
const number=(v:number|null,digits=2)=>v==null?'—':v.toLocaleString('ru-RU',{maximumFractionDigits:digits});
function remaining(at:number,now:number) {
 const min=Math.max(0,Math.ceil((at-now)/60000));if(!min)return 'Готово';
 const h=Math.floor(min/60),d=Math.floor(h/24);
 return [d?d+' д':'',h%24?(h%24)+' ч':'',min%60?min%60+' мин':''].filter(Boolean).join(' ');
}
const timeText=(at:number)=>new Date(at).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const topicsByGroup:Partial<Record<TimerGroup,string>>={crops:'crops',fruit:'fruits',greenhouse:'greenhouse',animals:'animals',mining:'mining',flowers:'flowers',deliveries:'operations'};
function ownTopic(row:Pick<DashboardTimer,'group'|'name'|'facility'|'action'>){
 if(row.name==='Salt')return 'salt';if(row.name==='Honey')return 'honey';if(['Obsidian','Lava Pit'].includes(row.name))return 'obsidian';
 const facility=(row.facility??row.action??'').toLowerCase();
 if(/pet house|питомц/.test(facility))return 'pet-calculator';if(/power skills|способност|кулдаун/.test(facility))return 'skills';if(/beehive|улей/.test(facility))return 'honey';if(/crafting box|крафт/.test(facility))return 'tools';
 if(/trap|ловуш/.test(facility))return 'crustaceans';if(/myco|cave|пещер/.test(facility))return 'cave';if(/crop machine|машин/.test(facility))return 'cropmachine';if(/compost|компост/.test(facility))return 'compost';if(/aging|ferment|spice|фермент|выдерж/.test(facility))return 'fermentation';if(/kitchen|bakery|fire pit|deli|smoothie|готовк/.test(facility))return 'food';
 return topicsByGroup[row.group]??null;
}
const facilityLabels:Record<string,string>={'Cave':'Пещера','Crab Traps':'Ловушки','Pet House':'Дом питомцев','Power Skills':'Силовые навыки','Crafting Box':'Крафт','Aging Rack':'Выдержка','Fermentation Rack':'Ферментация','Spice Rack':'Специи','Beehive':'Улей','Kitchen':'Кухня','Fire Pit':'Костёр','Bakery':'Пекарня','Deli':'Закусочная','Smoothie Shack':'Смузи','Fish Market':'Рыбный рынок','Compost Bin':'Компостер','barn':'Хлев','henHouse':'Курятник','pigpen':'Свинарник'};
function facilityName(facility:string|undefined,group:TimerGroup){return facility?(facilityLabels[facility]??facility):GROUPS[group];}
function fallbackIcon(row:Pick<DashboardTimer,'group'|'name'|'facility'|'action'|'icon'>){const topic=ownTopic(row);return row.icon??(topic&&topicSprites[topic]?'/sprites/'+topicSprites[topic]:'/sprites/icons/scroll.webp');}
function Valuation({value,rate}:{value:number|null;rate?:FarmFx|null}){if(value===null)return null;const usd=farmUsdValue(value,rate);return <span className="fd-market-value"><b>{number(value,6)} <img src="/sprites/icons/flower_token.webp" alt="FLOWER"/></b>{usd!==null&&<small>≈ ${number(usd,4)}</small>}</span>;}
function Timer({row,now,market,rate,farmId}:{row:DashboardTimer;now:number;market:OptimizerMarket|null;rate?:FarmFx|null;farmId:string}){
 const ready=row.at!==null&&row.at<=now,q=dashboardQuantity(row),v=dashboardHarvestValue(row,market),topic=ownTopic(row);const title=topic?'Открыть расчёт по ферме':undefined;
 return <div className="fd-live-row">
  <span className="fd-live-icon"><SflItemIcon name={row.name} src={fallbackIcon(row)} size={29}/></span>
  <div className="fd-live-label">{topic?<a href={farmRefLink(farmId,topic)} title={title} onClick={()=>saveFarmSelection({id:farmId,mode:'farm'})}>{row.label}</a>:<strong>{row.label}</strong>}<small>{[facilityName(row.facility,row.group),row.action].filter(Boolean).join(' · ')}</small></div>
  <div className="fd-live-amount">{q!==null?<><strong>{row.quantityType==='expected'?'≈ ':row.quantityType==='base'?'база ':''}{number(q,4)}{row.quantityType==='charges'?' заряд.':row.quantityType==='tiles'?' кл.':''}</strong><small>{row.count} {row.count===1?'объект':'об.'}</small></>:<><strong>{number(row.count)}</strong><small>объектов</small></>}</div>
  <div className={ready?'fd-live-clock fd-done':'fd-live-clock'}><b>{row.at===null?'Неизвестно':ready?(row.approx?'≈ готово':'Готово'):(row.approx?'≈ ':'')+remaining(row.at,now)}</b>{!ready&&row.at!==null&&<small>{timeText(row.at)}</small>}</div>
  {v!==null&&<div className="fd-live-quote"><Valuation value={v} rate={rate}/></div>}
 </div>;
}
function Idle({row,farmId}:{row:DashboardIdle;farmId:string}){const target=ownTopic(row);return <div className="fd-idle-row"><span className="fd-live-icon"><SflItemIcon name={row.name} src={fallbackIcon(row)} size={28}/></span><div>{target?<a href={farmRefLink(farmId,target)} onClick={()=>saveFarmSelection({id:farmId,mode:'farm'})}>{row.label}</a>:<strong>{row.label}</strong>}<small>{facilityName(row.facility,row.group)}</small></div><b>{number(row.count)}</b></div>;}
function LiveList<T>({title,subtitle,rows,render,empty,style=''}:{title:string;subtitle?:string;rows:T[];render:(row:T,index:number)=>ReactNode;empty:string;style?:string}){
 const [open,setOpen]=useState(false),limit=6;
 return <article className={'fd-live-list '+style}><header><div><h3>{title}</h3>{subtitle&&<small>{subtitle}</small>}</div><b className="fd-live-badge">{rows.length}</b></header>{rows.length?rows.slice(0,open?undefined:limit).map(render):<p className="fd-live-empty">{empty}</p>}{rows.length>limit&&<button type="button" className="farm-secondary fd-show" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Свернуть':'Все позиции ('+rows.length+')'}</button>}</article>;
}
export function FarmDashboard({data,operations,farmId,capturedAt,onReload,busy,refreshInfo,rate}:{data:DashboardReadiness;farmId:string;operations?:FarmOperations;capturedAt:string|null;onReload:()=>void;busy:boolean;refreshInfo:string;rate?:FarmFx|null}){
 const [now,setNow]=useState(Date.now()),[filter,setFilter]=useState<'all'|TimerGroup>('all'),[horizon,setHorizon]=useState(4),[view,setView]=useState<'now'|'production'>('now');
 const {market,error:marketError}=useOptimizerMarket();
 useEffect(()=>{const tick=()=>{if(document.visibilityState!=='hidden')setNow(Date.now());};tick();const t=setInterval(tick,10_000);document.addEventListener('visibilitychange',tick);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',tick);}},[]);
 const summary=dashboardSections(data,now,horizon,'all'),sections=dashboardSections(data,now,horizon,filter);
 const readyValue=dashboardValueTotal(summary.ready,market),soonValue=dashboardValueTotal(summary.soon,market);
 const age=capturedAt?now-Date.parse(capturedAt):NaN;
 const stale=Number.isFinite(age)&&age>15*60000,snapshotAge=Number.isFinite(age)?remaining(now+Math.max(1,age),now):'неизвестно';
 const timer=(row:DashboardTimer,i:number)=><Timer key={i} row={row} now={now} market={market} rate={rate} farmId={farmId}/>;
 const allGroups=Object.entries(GROUPS).filter(([g])=>data.timers.some(t=>t.group===g)||(data.idle??[]).some(t=>t.group===g));
 const valueLabel=(v:ReturnType<typeof dashboardValueTotal>)=>v.priced?`${v.priced} оценено${v.unknown?' · '+v.unknown+' без оценки':''}`:'Нет подтверждённой оценки';
 return <><section className="farm-panel fd-dashboard fd-live-dashboard">
 <header className="fd-live-head"><div><p className="farm-kicker">Оперативная сводка</p><h2>Пульс фермы</h2><p>Сборы, активное производство и простои на одном экране.</p></div><div className="fd-live-refresh"><span className={'fd-fresh-state '+(stale?'is-stale':'')}><i/>Снимок {snapshotAge} назад</span><button className="farm-secondary" type="button" disabled={busy} onClick={onReload}>{busy?'Обновляем…':'Обновить'}</button></div></header>
 {stale&&<p className="fd-stale-note">Снимок старше 15 минут. Таймеры продолжают идти, но новые действия будут видны после обновления данных.</p>}
 {refreshInfo&&<p className="farm-caption" role="status">{refreshInfo}</p>}
 <div className="fd-live-stats"><button type="button" onClick={()=>{setFilter('all');setView('now')}}><small>Готово сейчас</small><strong className="fd-done">{summary.ready.length}</strong><span>позиций по снимку</span><Valuation value={readyValue.value} rate={rate}/><em>{valueLabel(readyValue)}</em></button><button type="button" onClick={()=>{setFilter('all');setView('now')}}><small>В ближайшие {horizon} ч</small><strong>{summary.soon.length}</strong><span>позиций производства</span><Valuation value={soonValue.value} rate={rate}/><em>{valueLabel(soonValue)}</em></button><button type="button" onClick={()=>{setFilter('all');setView('now')}}><small>Простаивает</small><strong>{summary.idle.reduce((s,t)=>s+t.count,0)}</strong><span>свободных объектов / слотов</span><em>{summary.idle.length} механик</em></button><button type="button" onClick={()=>{setFilter('all');setView('production')}}><small>В производстве</small><strong>{summary.future.length}</strong><span>позиций с таймерами</span><em>Вся карта производства</em></button></div>
 <div className="fd-live-toolbar"><div className="fd-live-switch" role="group" aria-label="Режим сводки"><button type="button" aria-pressed={view==='now'} onClick={()=>setView('now')}>Сейчас</button><button type="button" aria-pressed={view==='production'} onClick={()=>setView('production')}>Все производство</button></div>{view==='now'&&<div className="fd-live-horizons" role="group" aria-label="Окно ближайших сборов">{[1,2,4,8].map(h=><button type="button" key={h} aria-pressed={horizon===h} onClick={()=>setHorizon(h)}>{h} ч</button>)}</div>}</div>
 <div className="farm-filter-bar fd-filters"><button type="button" className={filter==='all'?'is-active':''} aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>Все механики</button>{allGroups.map(([g,label])=><button type="button" className={filter===g?'is-active':''} aria-pressed={filter===g} key={g} onClick={()=>setFilter(g as TimerGroup)}>{label}</button>)}</div>
 {view==='now'?<div className="fd-live-columns"><LiveList key={'ready-'+filter} title="Готово к сбору" subtitle="По последнему снимку" rows={sections.ready} render={timer} empty="Пока нет готовых объектов." style="is-ready"/><LiveList key={'soon-'+filter+'-'+horizon} title="Скоро будет готово" subtitle={'Ближайшие '+horizon+' ч'} rows={sections.soon} render={timer} empty="В этом интервале нет известных таймеров."/><LiveList key={'idle-'+filter} title="Простаивает" subtitle="Свободные слоты и объекты" rows={sections.idle} render={(r,i)=><Idle row={r} farmId={farmId} key={i}/>} empty="Нет подтверждённых свободных слотов." style="is-idle"/></div>:<div className="fd-production-groups">{allGroups.filter(([g])=>filter==='all'||filter===g).map(([g,label])=>{const group=dashboardSections(data,now,horizon,g as TimerGroup);return <details key={g} open={filter!=='all'||['crops','mining'].includes(g)} className="fd-production-group"><summary><strong>{label}</strong><span>{group.ready.length} готово · {group.future.length} в работе · {group.idle.reduce((a,r)=>a+r.count,0)} свободно</span></summary>{[...group.ready,...group.future,...group.unknown].map(timer)}{group.idle.map((r,i)=><Idle key={'idle-'+i} row={r} farmId={farmId}/>)}{!group.ready.length&&!group.future.length&&!group.unknown.length&&!group.idle.length&&<p className="fd-live-empty">Нет данных по этой механике.</p>}</details>})}</div>}
 {view==='now'&&sections.unknown.length>0&&<details className="fd-unknown"><summary>Без точного времени · {sections.unknown.length} позиций</summary>{sections.unknown.map(timer)}</details>}
 <p className="farm-note">{marketError?'Рынок сейчас недоступен. ':''}Оценка собранного — по медиане продаж за 7 дней, до расходов и комиссии. ≈ — прогноз, «база» — базовый выход; число объектов не считается объёмом урожая. Таймеры рассчитываются из Collector и могут измениться после действий в игре.</p>
 </section>{operations&&<><FarmOperationsSummary data={operations} now={now}/><a className="farm-secondary fd-ref-link" href={farmRefLink(farmId,'operations')}>Все задания, доставки и запасы</a></>}</>;
}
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
   <details className="fd-mining-source"><summary>Из чего складывается ({b.effects.length})</summary><AppliedMechanicEffects effects={b.effects}/></details>
   {b.tiers.length>0&&<details className="fd-mining-source"><summary>Реальные ноды на ферме ({r.nodes}) · средний полный сбор {number(b.tiers.reduce((sum,t)=>sum+t.count*t.expected,0),4)}</summary><div className="farm-table-scroll"><table className="farm-table fd-tier-table"><thead><tr><th>Тир / нод</th><th>Без крита</th><th>Среднее</th><th>Баз. среднее</th></tr></thead><tbody>{b.tiers.map((t,i)=><tr key={i}><td>{t.tier} · {t.count} шт.<small className="fi-cell-note">×{t.multiplier}{t.areaBonus>0?' · AoE +'+number(t.areaBonus):''}</small></td><td>{number(t.normal,4)}</td><td><strong>{number(t.expected,4)}</strong></td><td>{number(t.expectedBase,4)}</td></tr>)}</tbody></table></div></details>}
  </article>
 })}</div>
 <p className="farm-note">Native (+1 с шансом 20%) и стандартный пятый сбор кримстоуна есть у всех игроков, поэтому включены и в базовое среднее. Множитель улучшенной ноды применяется после бонусов; доплата уровня — после множителя. AoE действует только на соседние ноды при доступном эффекте. Значения со случайными шансами — математическое ожидание, не результат следующего сбора.</p></section>
}
