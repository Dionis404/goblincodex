import {plannedCycles} from '../../lib/farm-optimizer';
import {productionEconomics} from '../../lib/production-economics';
import {ResourceMoney,type ResourceEconomicsState} from './ResourceEconomics';
import './FarmMechanicSections.css';
export type ProductionRun={name:string;hours:number;outputs:Record<string,number>;cost:number|null;count?:number;manualCycles?:number;instantPct?:number};
const num=(n:number,d=3)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d});
export default function ProductionPeriodSummary({state,runs,note,children}:{state:ResourceEconomicsState;runs:ProductionRun[];note:string;children?:React.ReactNode}){
 const planned=runs.map(r=>{
  const cycles=(r.manualCycles??plannedCycles(r.hours,state.options,r.instantPct))*(r.count??1)*state.period/24;
  const outputs=Object.fromEntries(Object.entries(r.outputs).map(([name,value])=>[name,value*cycles]));
  return {...r,cycles,outputs,cost:cycles===0?0:r.cost===null?null:cycles*r.cost};
 });
 const allOutput:Record<string,number>={};for(const r of planned)for(const [n,q] of Object.entries(r.outputs))allOutput[n]=(allOutput[n]??0)+q;
 return <section className="gcm-panel gcm-production-period">
 <div className="gcm-head"><h3>Производство за {state.period} ч</h3><span>График и цены калькулятора фермы</span></div>
 {children}
 <div className="gcm-production-grid">{planned.map((r,i)=>{
  const calc=productionEconomics(r.outputs,r.cost,state.market,state.options.saleMode,state.options.fee,state.period,allOutput);
  return <article className="gcm-production-card" key={r.name+i}><strong>{r.name}</strong><small>{num(r.cycles)} запусков за период</small>
   <div className="gcm-production-items">{calc.outcomes.map(x=><span key={x.name}>{x.name} <b>{num(x.amount)}</b>{!x.tradeable?<small>Для своей фермы</small>:x.sellable<x.amount-1e-8?<small>Продажа: {num(x.sellable)} шт. за период (среднее)</small>:null}</span>)}</div>
   <div><small>Расходы</small><b><ResourceMoney value={r.cost}/></b></div>
   {calc.own.unitCost!==null&&<div><small>Себестоимость единицы</small><b><ResourceMoney value={calc.own.unitCost}/></b></div>}
   {r.cycles===0?<small>Нет запланированных запусков.</small>:calc.market?<><div><small>{calc.internal?'Результат продажи рыночной части':'Прибыль после комиссии'}</small><b><ResourceMoney value={calc.net}/></b></div>{calc.internal&&<small>Внутренняя продукция не оценена; из выручки вычтены все расходы.</small>}{calc.own.buyTotal!==null&&<div><small>Купить весь объём</small><b><ResourceMoney value={calc.own.buyTotal}/></b></div>}{calc.own.savings!==null&&<div><small>Экономия для себя (не доход)</small><b><ResourceMoney value={calc.own.savings}/></b></div>}</>:<small>Внутреннее производство: расход сырья, а не доход от продажи.</small>}
   {calc.missing.length>0&&<small>Нет цены продажи: {calc.missing.join(', ')}</small>}{r.cost===null&&<small>Не хватает цены ингредиентов</small>}
  </article>;
 })}</div>
 {state.error&&<p className="gcm-warning">Рынок недоступен. <button className="gc-btn-secondary" onClick={state.reload}>Повторить запрос</button></p>}
 <p className="gcm-muted">{note}</p>
 </section>;
}
