import {useFarmCalculator} from './FarmCalculatorContext';
import SflItemIcon from './SflItemIcon';
import {RESOURCE_LABELS,type ExpansionResource} from '../lib/expansions';

type Need={name:string;required:number;have:number|null};
const label=(name:string)=>name==='Coins'?'Монеты':Object.hasOwn(RESOURCE_LABELS,name)?RESOURCE_LABELS[name as ExpansionResource]:name;
const num=(n:number|null)=>n===null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:4});
/** Shared table for expansions, tool costs and Crop Machine. Keep English game
 * keys for inventory matching; only localize visible labels. */
export function FarmNeedsTable({needed}:{needed:Need[]}){
 return <div className="gcf-needs-scroll"><table><thead><tr><th>Ресурс</th><th>Есть</th><th>Нужно</th><th>Не хватает</th></tr></thead><tbody>{needed.map(r=><tr key={r.name}><td><span className="gc-item-label"><SflItemIcon name={r.name} kind="inventory" size={20}/>{label(r.name)}</span></td><td>{num(r.have)}</td><td>{num(r.required)}</td><td className={r.have===null?'':r.have>=r.required?'gcf-enough':'gcf-missing'}>{r.have===null?'Нет данных':num(Math.max(0,r.required-r.have))}</td></tr>)}</tbody></table></div>;
}
/** Resource requirements use the original calculator's totals. This just
 * compares the selected snapshot, not another cost formula. */
export default function FarmNeedsSummary({resources,coins}:{resources:Record<string,number|undefined>;coins:number}){
 const ctx=useFarmCalculator(),s=ctx?.selection.mode==='farm'?ctx.snapshot:null;
 if(!s)return null;
 const needed=Object.entries(resources).filter(([_,v])=>(v??0)>0).map(([name,v])=>({name,required:v!,have:s.stocks[name]??null}));
 if(coins>0)needed.unshift({name:'Coins',required:coins,have:s.coins});
 if(!needed.length)return null;
 return <details className="gcf-needs" open><summary>Наличие ресурсов на ферме #{s.id}</summary><FarmNeedsTable needed={needed}/><p>Запасы из снимка. Учитывается весь выбранный план, но другие траты ресурсов не вычитаются.</p></details>;
}
