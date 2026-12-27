import SflItemIcon from '../SflItemIcon';
import {CompactPager,useCompactPage} from './CompactPager';
import {DEFAULT_RESTOCK,RESTOCK_GEMS,type RestockOptions,type RestockReport} from '../../lib/farm-restock';
import type {OptimizerOptions} from '../../lib/farm-optimizer';
import type {FarmCalculatorSnapshot} from '../../lib/farm-calculator-data';
import {FlowerAmount} from '../ResourceIcon';
import {GEM_PACKS,gemUsd} from '../../lib/gemPacks';
import './FarmMechanicSections.css';
const n=(v:number)=>v.toLocaleString('ru-RU',{maximumFractionDigits:2});
const money=(v:number|null)=><>{v===null?'—':<FlowerAmount value={v} compact digits={4}/>}</>;
export function RestockFields({options,update,snapshot,visual=false}:{options:OptimizerOptions;update:(key:'restock',value:RestockOptions)=>void;snapshot?:FarmCalculatorSnapshot|null;visual?:boolean}){
 const r=options.restock??DEFAULT_RESTOCK;
 const patch=<K extends keyof RestockOptions>(k:K,v:RestockOptions[K])=>update('restock',{...r,[k]:v});
 const setPack=(gems:number,payFlower:boolean)=>{const fx=snapshot?.flowerRate?.usdPerFlower;update('restock',{...r,gemPack:gems,payFlower,priceFlower:fx&&fx>0?RESTOCK_GEMS*gemUsd(gems,payFlower)/fx:r.priceFlower});};
 return <details className={visual?"gcm-adjust fo-setting-expander":"gcm-adjust"}><summary>{visual?<><img src="/sprites/buildings/bettys_market.png" alt=""/><span><b>Магазин и рестоки</b><small>{r.extra===-1?'Автоматический расчёт':r.extra===0?'Бесплатное ежедневное пополнение':'До '+r.extra+' платных / сутки'}</small></span></>:<>Магазин и рестоки: {r.extra===-1?'автоматический расчёт':r.extra===0?'только ежедневное пополнение':'до '+r.extra+' платных / сутки'}</>}</summary>
 <div className="gcm-controls"><label className="gcm-field"><span>Пополнять магазин</span><select value={r.extra===-1?'-1':r.extra===0?'0':'custom'} onChange={e=>patch('extra',e.target.value==='custom'?Math.max(1,r.extra):Number(e.target.value))}><option value="0">Только бесплатное ежедневное</option><option value="-1">Сколько требуется для плана</option><option value="custom">Ограничить платные рестоки</option></select></label>
 {r.extra>0&&<label className="gcm-field"><span>Максимум платных рестоков в день</span><input type="number" min={1} max={1000} value={r.extra} onChange={e=>patch('extra',Math.max(1,Math.min(1000,Math.floor(Number(e.target.value)))))}/></label>}
 {r.extra!==0&&<><label className="gcm-field"><span>Цена 20 Gems в FLOWER</span><input type="number" min={0} step="any" value={r.priceFlower??''} placeholder="Неизвестна" onChange={e=>patch('priceFlower',e.target.value===''?null:Math.max(0,Number(e.target.value)))}/></label>
 {snapshot?.flowerRate&&<label className="gcm-field"><span>Оценка по паку Gems</span><select value={r.gemPack??15500} onChange={e=>setPack(Number(e.target.value),r.payFlower??true)}>{GEM_PACKS.map(p=><option key={p.gems} value={p.gems}>{n(p.gems)} Gems · ${p.usd}</option>)}</select></label>}</>}
 </div><div className="gcm-chips"><label className="gcm-checkbox"><input type="checkbox" checked={r.warehouse} onChange={e=>patch('warehouse',e.target.checked)}/> Warehouse (+20% семян)</label><label className="gcm-checkbox"><input type="checkbox" checked={r.toolshed} onChange={e=>patch('toolshed',e.target.checked)}/> Toolshed (+50% инструментов)</label>{r.extra!==0&&snapshot?.flowerRate&&<label className="gcm-checkbox"><input type="checkbox" checked={r.payFlower??true} onChange={e=>setPack(r.gemPack??15500,e.target.checked)}/> Покупка Gems за FLOWER</label>}</div>
 <p className="gcm-muted">{visual?<>Один платный ресток стоит {RESTOCK_GEMS} Gems и пополняет общий запас магазина сразу.</>:<>Один платный ресток стоит {RESTOCK_GEMS} Gems и пополняет все обычные позиции магазина сразу. Учитываем общий запас на сутки, а не отдельный ресток каждой культуры. Выращивание по этому плану допускает покупку семян по мере необходимости; это средний устойчивый расчёт, не остаток склада сегодня.</>}</p></details>;
}
export function RestockSummary({report,snapshot,compact=false}:{report:RestockReport;snapshot?:FarmCalculatorSnapshot|null;compact?:boolean}){
 const pager=useCompactPage(report.lines);
 const current=new Map(snapshot?.operations?.stock.map(x=>[x.name,x.count])??[]);
 return <section className="gcm-panel"><div className="gcm-head"><h3>Запас магазина и рестоки</h3><span>Общий бюджет всех механик за сутки</span></div>
 <div className="gcm-production-grid"><article className="gcm-production-card"><small>Платных рестоков для полной загрузки</small><strong>{report.needed}</strong><small>Платных в выбранном плане: {report.paid}</small></article><article className="gcm-production-card"><small>Расход Gems / сутки</small><strong>{report.gems}</strong><small>Стоимость: {money(report.cost)} FLOWER</small></article></div>
 {report.limited&&<p className="gcm-warning">План ограничен текущим бюджетом пополнений. Добыча и расходы пропорционально уменьшены при дефиците общей позиции.</p>}{report.special&&<p className="gcm-muted">Особые семена и учебные инструменты не восстанавливаются обычным рестоком: их урожай условен и не включён в повторяемую прибыль.</p>}{report.cost===null&&<p className="gcm-warning">Нет цены платного рестока: прибыль затронутых механик не оценена.</p>}
 <details className="gcm-adjust"><summary>Лимиты семян и инструментов ({report.lines.length})</summary><div className="farm-table-scroll"><table className="farm-table gcm-table"><thead><tr><th>Позиция</th><th>За пополнение</th><th>Нужно / сут.</th><th>Использовано</th><th>Доступно / сут.</th>{snapshot&&<th>В магазине сейчас</th>}<th>Лимит хранения</th></tr></thead><tbody>{(compact?pager.items:report.lines).map(l=><tr key={l.name}><td><span className="gc-item-label"><SflItemIcon name={l.name} kind="inventory"/>{l.name}</span>{l.special&&<small> · особый запас</small>}</td><td>{l.special?'—':n(l.daily)}</td><td>{n(l.wanted)}</td><td>{n(l.used)}</td><td>{l.special?'—':n(l.available)}</td>{snapshot&&<td>{current.has(l.name)?n(current.get(l.name)!):'—'}</td>}<td>{l.inventoryLimit===null?'—':n(l.inventoryLimit)}</td></tr>)}</tbody></table></div>{compact&&<CompactPager {...pager}/>}</details>
 </section>;
}
