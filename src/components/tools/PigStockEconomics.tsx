import type {PigStockPlan} from '../../lib/pig-feed-stock';
import {sflItemIcon} from '../../lib/item-icons';
import {ResourceMoney} from './ResourceEconomics';
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const chips=(items:Record<string,number>)=><div className="gcm-own-basket">{Object.entries(items).map(([name,q])=><span key={name}>{sflItemIcon(name)&&<img className="gcm-mini-icon" src={sflItemIcon(name)} alt=""/>}{name} ×{fmt(q)}</span>)}</div>;
export default function PigStockEconomics({plan,compact=false}:{plan:PigStockPlan|null;compact?:boolean}){
 if(!plan)return null;
 const saving=plan.cost!==null&&plan.marketCost!==null?plan.marketCost-plan.cost:null;
 const fishFoods=Object.entries(plan.foods).filter(([,q])=>q>0);
 const runway=fishFoods.length&&fishFoods.every(([name])=>name==='Rich Slop'||name==='Gourmet Slop')
   ?Math.floor(Math.min(...fishFoods.map(([name,q])=>plan.fishAvailable[name as keyof typeof plan.fishAvailable]/q))+1e-8):null;
 return <section className="gcm-panel gcm-grow-profit"><div className="gcm-head"><h3>Корм свинок из запасов рыбы</h3><span>{plan.count} свиней · один средний цикл</span></div>
 <div className="gcm-metrics"><div className="gcm-metric"><small>Из инвентаря · Rich Slop</small><strong>{fmt(plan.fishAvailable['Rich Slop'])} шт.</strong><span>Обычная рыба</span></div><div className="gcm-metric"><small>Из инвентаря · Gourmet Slop</small><strong>{fmt(plan.fishAvailable['Gourmet Slop'])} шт.</strong><span>Продвинутая и экспертная</span></div><div className="gcm-metric"><small>Остальные ингредиенты по рынку</small><strong><ResourceMoney value={plan.cost}/></strong><span>{saving===null?'Без полной оценки':<>Меньше на <ResourceMoney value={saving}/></>}</span></div></div>
 {runway!==null&&runway>0&&<p className="gcm-muted"><strong>Запасов хватит примерно на {runway} {runway%10===1&&runway%100!==11?'полный цикл':runway%10>=2&&runway%10<=4&&!(runway%100>=12&&runway%100<=14)?'полных цикла':'полных циклов'}</strong> всей группы при том же рационе.</p>}
 <p className="gcm-muted">На этот цикл предлагается использовать {fmt(plan.fishUsed)} рыбы. Остаток: {fmt(plan.fishRemaining['Rich Slop'])} обычной · {fmt(plan.fishRemaining['Gourmet Slop'])} для Gourmet Slop.</p>
 {plan.unpriced>0&&<p className="gcm-warning">Не хватает полной оценки {fmt(plan.unpriced)} ед. корма.</p>}
 <details className="gcm-adjust" open={!compact?undefined:false}><summary>Состав корма и используемые запасы</summary><h4>Корма</h4>{chips(plan.foods)}{plan.fishUsed>0&&<><h4>Рыба из инвентаря</h4>{chips(plan.used)}</>}{Object.keys(plan.buy).length>0&&<><h4>Остальное сырьё по рыночной цене</h4>{chips(plan.buy)}</>}</details>
 <p className="gcm-muted">Это отдельный одноразовый сценарий, а не бесплатный ежедневный корм. Рыба уже в запасах не требует дополнительной покупки; её альтернативная ценность, бронь под доставки и будущий улов не оценены. Ничего в игре не расходуется автоматически.</p></section>;
}
