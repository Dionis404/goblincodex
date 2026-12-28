import type {CycleRow} from '../../lib/animals';
import {animalCycleBasket} from '../../lib/animal-economics';
import {sflItemIcon} from '../../lib/item-icons';
import {ResourceMoney,type ResourceEconomicsState} from './ResourceEconomics';
import SelfUseComparison from './SelfUseComparison';

const num=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
export default function AnimalFeedEconomics({state,selected,favorite,cheapest,herd,treat,treatCost,treatPerCycle,mudPerCycle}:{state:ResourceEconomicsState;selected:CycleRow;favorite:CycleRow;cheapest:CycleRow;herd:{row:CycleRow;count:number}[];treat:string;treatCost:number|null;treatPerCycle:number;mudPerCycle:number}){
 const single=animalCycleBasket([{row:selected,count:1}],treat,treatCost,treatPerCycle,mudPerCycle);
 const all=animalCycleBasket(herd,treat,treatCost,treatPerCycle,mudPerCycle);
 const savings=favorite.feedCost!==null&&cheapest.feedCost!==null?favorite.feedCost-cheapest.feedCost:null;
 const chips=(items:Record<string,number>)=><div className="gcm-own-basket">{Object.entries(items).map(([n,q])=><span key={n}>{sflItemIcon(n)&&<img className="gcm-mini-icon" src={sflItemIcon(n)} alt=""/>} {n} ×{num(q)}</span>)}</div>;
 return <section className="gcm-panel gcm-grow-profit"><div className="gcm-head"><h3>Корм и продукция</h3><span>Один следующий цикл</span></div>
 <div className="gcm-metrics"><div className="gcm-metric"><small>Любимый корм · {favorite.food}</small><strong><ResourceMoney value={favorite.feedCost}/></strong><span>{num(favorite.foodUnits)} ед.</span></div><div className="gcm-metric"><small>Дешевле из оценённых · {cheapest.food}</small><strong><ResourceMoney value={cheapest.feedCost}/></strong><span>{num(cheapest.foodUnits)} ед.</span></div><div className="gcm-metric"><small>Разница расходов на корм</small><strong><ResourceMoney value={savings}/></strong><span>Одинаковый цикл опыта</span></div></div>
 <h4>Сырьё для выбранного корма{treat!=='none'||mudPerCycle>0?' и усилений':''}</h4>
 {chips(single.ingredients)}{single.missing.length>0&&<p className="gcm-muted">Учтённая часть затрат: <ResourceMoney value={single.knownCost}/> · неизвестно: {single.missing.join(', ')}.</p>}
 <SelfUseComparison input={{output:single.output,cost:single.cost}} market={state.market} mode={state.options.saleMode} label="Продукция: вырастить или купить" usdRate={state.fx?.usdPerFlower}/>
 {all.count>0&&<details className="gcm-adjust"><summary>Всё стадо на ферме · {all.count} шт.</summary><p className="gcm-muted">Следующий полный цикл каждого животного на его текущем уровне. Это не число животных, которые точно успеют проснуться за выбранный период.</p><h4>Корма</h4>{chips(all.foods)}<h4>Ингредиенты и усиления</h4>{chips(all.ingredients)}<h4>Продукция</h4>{chips(all.output)}<SelfUseComparison input={{output:all.output,cost:all.cost}} market={state.market} mode={state.options.saleMode} label="Стоимость продукции стада для своей фермы" usdRate={state.fx?.usdPerFlower}/>{all.missing.length>0&&<p className="gcm-muted">Нет полной себестоимости: {all.missing.join(', ')}.</p>}</details>}
 <p className="gcm-muted">Корм оценивается по цене ингредиентов, а не по продаже готового корма. Бесплатное кормление и поглаживания учтены. Щетина свиньи при сдаче не включена в повторяемую продукцию. Покупка животных и зданий не включена.</p>
 </section>;
}
