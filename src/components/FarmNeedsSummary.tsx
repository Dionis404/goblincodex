import {useFarmCalculator} from './FarmCalculatorContext';
/** Resource requirements use the original calculator's totals. This just
 * compares the selected snapshot, not another cost formula. */
export default function FarmNeedsSummary({resources,coins}:{resources:Record<string,number|undefined>;coins:number}){
 const ctx=useFarmCalculator(),s=ctx?.selection.mode==='farm'?ctx.snapshot:null;
 if(!s)return null;
 const needed=Object.entries(resources).filter(([_,v])=>(v??0)>0).map(([name,v])=>({name,required:v!,have:s.stocks[name]??null}));
 if(coins>0)needed.unshift({name:'Монеты',required:coins,have:s.coins});
 if(!needed.length)return null;
 const num=(n:number|null)=>n===null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:4});
 return <details className="gcf-needs" open><summary>Наличие ресурсов на ферме #{s.id}</summary><div className="gcf-needs-scroll"><table><thead><tr><th>Ресурс</th><th>Есть</th><th>Нужно</th><th>Не хватает</th></tr></thead><tbody>{needed.map(r=><tr key={r.name}><td>{r.name}</td><td>{num(r.have)}</td><td>{num(r.required)}</td><td className={r.have===null?'':r.have>=r.required?'gcf-enough':'gcf-missing'}>{r.have===null?'Нет данных':num(Math.max(0,r.required-r.have))}</td></tr>)}</tbody></table></div><p>Запасы из снимка. Учитывается весь выбранный план, но другие траты ресурсов не вычитаются.</p></details>;
}
