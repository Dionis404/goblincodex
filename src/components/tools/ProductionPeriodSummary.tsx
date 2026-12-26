import {plannedCycles,optimizerSalePrice} from '../../lib/farm-optimizer';
import {EconomicsFields,ResourceMoney,type ResourceEconomicsState} from './ResourceEconomics';
import './FarmMechanicSections.css';
export type ProductionRun={name:string;hours:number;outputs:Record<string,number>;cost:number|null;count?:number;manualCycles?:number;instantPct?:number};
const num=(n:number,d=3)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d});
export default function ProductionPeriodSummary({state,runs,note,children}:{state:ResourceEconomicsState;runs:ProductionRun[];note:string;children?:React.ReactNode}){
 return <section className="gcm-panel gcm-production-period">
 <div className="gcm-head"><h3>Производство за {state.period} ч</h3><span>График и цены калькулятора фермы</span></div>
 <EconomicsFields state={state}/>{children}
 <div className="gcm-production-grid">{runs.map((r,i)=>{
  const cycles=(r.manualCycles??plannedCycles(r.hours,state.options,r.instantPct))*(r.count??1)*state.period/24;
  const outcomes=Object.entries(r.outputs).map(([name,value])=>({name,amount:value*cycles,price:optimizerSalePrice(state.market,name,state.options.saleMode)}));
  const cost=r.cost===null?null:cycles*r.cost;
  const gross=outcomes.some(x=>x.price===null&&x.amount>0)?null:outcomes.reduce((sum,x)=>sum+x.amount*(x.price??0),0);
  const net=gross===null||cost===null||state.options.fee===null?null:gross*(1-state.options.fee)-cost;
  return <article className="gcm-production-card" key={r.name+i}><strong>{r.name}</strong><small>{num(cycles)} запусков за период</small><div className="gcm-production-items">{outcomes.map(x=><span key={x.name}>{x.name} <b>{num(x.amount)}</b></span>)}</div><div><small>Расходы</small><b><ResourceMoney value={cost}/></b></div><div><small>Прибыль после комиссии</small><b><ResourceMoney value={net}/></b></div>{gross===null&&<small>Нет рыночной оценки всей продукции</small>}{cost===null&&<small>Не хватает цены ингредиентов</small>}</article>;
 })}</div>
 {state.error&&<p className="gcm-warning">Рынок недоступен. <button className="gc-btn-secondary" onClick={state.reload}>Повторить запрос</button></p>}
 <p className="gcm-muted">{note}</p>
 </section>;
}
