import {useMemo,useState} from 'react';
import {useResourceEconomics} from './ResourceEconomics';
import {optimizerBuyPrice,optimizerSalePrice,optimizerOilCost} from '../../lib/farm-optimizer';
import {EMPTY_SETUP,setupFromFarm} from '../../lib/sfl-growing';
import {FlowerAmount} from '../ResourceIcon';
import {sflItemIcon} from '../../lib/item-icons';
import {TREASURE_COINS,NO_DIG_BOOSTS,treasureCoins,digToolCost,collectDigLoot,remainingFormationLoot,digLootValue,estimateDigNet,type DigEconomicBoosts,type DigLoot,type DigPriceInputs} from '../../lib/digging-economics';
import type {DigSnapshot,DigHole,DigCell} from '../../lib/sfl-digging';

const fmt=(n:number|null|undefined,d=2)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:d});
function Icon({name}:{name:string}){const src=sflItemIcon(name);return src?<img className="gc-dig-sprite" src={src} alt=""/>:null;}
function Coin({value}:{value:number|null|undefined}){return <span className="gc-dig-coin">{fmt(value)} <Icon name="Coins"/></span>;}
function Flower({value}:{value:number|null|undefined}){return value==null?<>—</>:<FlowerAmount value={value} digits={4} compact/>;}
export function useDiggingEconomics(){
 const e=useResourceEconomics(),s=e.snapshot;
 const [manual,setManual]=useState<DigEconomicBoosts>(NO_DIG_BOOSTS);
 const farm=s?{camel:s.placed.includes('Camel'),treasureMap:s.placed.includes('Treasure Map'),ancientShovel:s.equipped.includes('Ancient Shovel'),artist:s.badges.includes('Artist'),potOfLuck:s.placed.includes('Pot of Luck')}:null;
 const boosts=farm??manual;
 const p=useMemo<DigPriceInputs>(()=>({rate:e.options.coinRate,buy:n=>optimizerBuyPrice(e.market,n,e.options.saleMode),sale:n=>optimizerSalePrice(e.market,n,e.options.saleMode),oil:optimizerOilCost(s?setupFromFarm(s):EMPTY_SETUP,e.market,e.options),fee:e.options.fee}),[s,e.market,e.options]);
 const shovel=digToolCost('Sand Shovel',boosts,p),drill=digToolCost('Sand Drill',boosts,p);
 return {e,p,boosts,manual:!s,setManual,shovel,drill};
}
export type DigEconomy=ReturnType<typeof useDiggingEconomics>;
function Profit({value,rate,usd}:{value:number|null;rate:number|null;usd:number|null|undefined}){return <strong className={value!=null&&value<0?'gc-dig-loss':'gc-dig-profit'}><Flower value={value}/>{value!==null&&rate!==null&&<small>≈ <Coin value={value*rate}/></small>}{value!==null&&usd!=null&&<small>≈ ${fmt(value*usd,3)}</small>}</strong>;}
export function DigEconomyStrip({economy,holes,data,artifact,disabled}:{economy:DigEconomy;holes:DigHole[];data:DigSnapshot|null|undefined;artifact:string|null;disabled:boolean}){
 const {boosts,p,shovel,drill}=economy;
 const found=digLootValue(collectDigLoot(holes),boosts,p);
 const rest=!disabled?remainingFormationLoot(data?.patterns??null,artifact,holes):null;
 const restValue=rest?digLootValue(rest,boosts,p):null;
 return <div className="gc-dig-stats gc-dig-econ-strip">
 <div><Icon name="Sand Shovel"/><span>Лопата<strong><Coin value={shovel.coinEquivalent}/></strong><small><Flower value={shovel.flower}/> · полная себестоимость</small></span></div>
 <div><Icon name="Sand Drill"/><span>Бур (до 4 клеток)<strong><Coin value={drill.coinEquivalent}/></strong><small><Flower value={drill.flower}/> · полная себестоимость</small></span></div>
 <div><Icon name="Coins"/><span>Монеты из находок<strong><Coin value={found.coins}/></strong><small>Если продать NPC</small></span></div>
 <div><Icon name={artifact??'Pirate Bounty'}/><span>Осталось в формациях<strong><Coin value={restValue?.coins}/></strong><small>Базовая выручка при полном сборе</small></span></div></div>;
}
export function DigCellEconomics({economy,cells,selected,disabled}:{economy:DigEconomy;cells:DigCell[];selected:number;disabled:boolean}){
 if(disabled)return null;
 const {p,boosts,shovel,drill}=economy,c=cells[selected];
 const get=(c:DigCell)=>c.item?null:c.prediction??null;
 const name=c.item??c.prediction;
 const result=name?digLootValue([{name,amount:name==='Sand'&&boosts.camel&&!c.item?2:1}],boosts,p):null;
 // In game drill covers the 2×2 square, with top-left limited to A1..I9.
 const x=Math.min(c.x,8),y=Math.min(c.y,8),area=[y*10+x,y*10+x+1,(y+1)*10+x,(y+1)*10+x+1].map(i=>cells[i]).filter(c=>!c.item);
 const known=area.flatMap(c=>{const name=get(c);return name?[{name,amount:name==='Sand'&&boosts.camel?2:1}]:[]});
 const drillLoot=digLootValue(known,boosts,p);
 const sn=!c.item&&result?estimateDigNet(result,1,0,shovel,drill).net:null;
 const dn=known.length?estimateDigNet(drillLoot,0,1,shovel,drill).net:null;
 return <div className="gc-dig-cell-economy">
 {result&&<div><span>{c.item?'Цена NPC за 1 шт.':'Выручка за базовую находку'}</span><b><Coin value={Object.hasOwn(TREASURE_COINS,name!)?result.coins:null}/>{result.marketFlower>0&&<Flower value={result.marketFlower}/>}</b></div>}
 {!c.item&&<><div><span>Прибыль лопатой</span><Profit value={sn} rate={p.rate} usd={economy.e.fx?.usdPerFlower}/></div><div><span>Бур {String.fromCharCode(65+x)}{y+1}–{String.fromCharCode(66+x)}{y+2} ({known.length}/{area.length} известных)</span><Profit value={dn} rate={p.rate} usd={economy.e.fx?.usdPerFlower}/></div>{known.length<area.length&&<small>Бур: показана разница только по известным находкам. Неизвестные награды не оценены.</small>}</>}
 </div>;
}
function DigLootRows({items,economy,label}:{items:DigLoot[];economy:DigEconomy;label:(s:string)=>string}){
 const {boosts,p}=economy;
 return <div className="gc-dig-loot-list">{items.map(row=>{const value=digLootValue([row],boosts,p),coins=treasureCoins(row.name,boosts,row.amount);return <div key={row.name}><Icon name={row.name}/><span>{label(row.name)} <small>×{fmt(row.amount)}</small></span><b>{coins!==null?<Coin value={coins}/>:value.missing.length?'—':<Flower value={value.marketFlower}/>}</b></div>})}</div>;
}
export function DigFoundSummary({economy,holes,data,label,compact=false,outdated=false,unavailable=false}:{economy:DigEconomy;holes:DigHole[];data:DigSnapshot|null|undefined;label:(s:string)=>string;compact?:boolean;outdated?:boolean;unavailable?:boolean}){
 const {e,p,boosts,shovel,drill}=economy;
 const loot=collectDigLoot(holes),found=digLootValue(loot,boosts,p);
 const counts=data?.toolUses,spent=counts&&counts.unknown===0&&!data?.invalid?estimateDigNet(found,counts.shovel,counts.drill,shovel,drill):null;
 const sorted=loot.slice().sort((a,b)=>(treasureCoins(b.name,boosts,b.amount)??0)-(treasureCoins(a.name,boosts,a.amount)??0));
 return <section className={compact?'gc-dig-found-summary gc-dig-found-compact':'gc-dig-card gc-dig-found-summary'} aria-label="Итоги уже открытых клеток">
 <div className="gc-dig-card-head"><h3>{outdated?'Итоги сохранённого поля':compact?'Итоги раскопок':'Уже найдено'}</h3><small>{holes.length} открытых клеток{counts?' · '+counts.shovel+' лопат · '+counts.drill+' буров':''}</small></div>
 {unavailable?<small>Снимок раскопок пока не получен.</small>:<>
 <div className="gc-dig-econ-grid">
 <div><small>Монеты у NPC</small><strong><Coin value={found.coins}/></strong></div>
 <div><small>Общая оценка</small><strong><Flower value={found.flower}/></strong></div>
 <div><small>Расход инструментов*</small><strong><Flower value={spent?.expense}/></strong></div>
 <div><small>Чистая оценка*</small><Profit value={spent?.net??null} rate={p.rate} usd={e.fx?.usdPerFlower}/></div>
 </div>{sorted.length?<DigLootRows items={sorted} economy={economy} label={label}/>:<small>Пока нет открытых находок.</small>}
 <small>{data?.invalid?'Часть находок не распознана, итог неполный. ':''}{!counts?'Расходы неизвестны без числа использованных инструментов.':'* По текущей стоимости инструментов и бонусам. Не включены дополнительные попытки и награды серии.'}</small></>}
 </section>;
}
export function DiggingEconomics({economy,holes,data,artifact,disabled,tab,label}:{economy:DigEconomy;holes:DigHole[];data:DigSnapshot|null|undefined;artifact:string|null;disabled:boolean;tab:'economy'|'prices';label:(s:string)=>string}){
 const {e,p,boosts,manual,setManual,shovel,drill}=economy, [all,setAll]=useState(false),[shovels,setShovels]=useState<number|null>(null),[drills,setDrills]=useState(0);
 const future=!disabled?remainingFormationLoot(data?.patterns??null,artifact,holes):null;
 const futureValue=future?digLootValue(future,boosts,p):null;
 const futureCells=future?.reduce((s,c)=>s+c.amount,0)??0;
 const planShovels=shovels??Math.max(0,Math.min(futureCells-drills*4,data?.remaining??100));
 const estimate=futureValue?estimateDigNet(futureValue,planShovels,drills,shovel,drill):null;
 const nominalCoverage=planShovels+drills*4,actions=planShovels+drills;

 const showNames=Object.keys(TREASURE_COINS).filter(n=>all||!['Scarab','Cow Skull','Ancient Clock','Broken Pillar','Coprolite','Moon Crystal','Ammonite Shell','Salt Dino Egg','Otter Pebble','Clover Coin'].includes(n)||n===artifact).sort((a,b)=>TREASURE_COINS[b]-TREASURE_COINS[a]);
 return <div className="gc-dig-economics">
 <div className="gc-dig-card gc-dig-econ-settings"><h3>Условия оценки</h3><span>{e.options.saleMode==='average'?'Ресурсы: медиана за 7 дней':'Ресурсы: текущая цена рынка'} · 1 FLOWER ≈ <Coin value={p.rate}/></span>{e.loading&&<small>Загружаем цены рынка…</small>}{e.error&&<button className="gc-btn-secondary" onClick={e.reload}>Повторить запрос цен</button>}
 <div className="gc-dig-econ-boosts">{([{key:'treasureMap',name:'Treasure Map',desc:'+20% монет'},{key:'camel',name:'Camel',desc:'+30% монет, +1 Sand'},{key:'ancientShovel',name:'Ancient Shovel',desc:'Лопата не расходуется'},{key:'artist',name:'Artist',desc:'−10% цены инструмента'},{key:'potOfLuck',name:'Pot of Luck',desc:'Шанс ⅓ на +1 сокровище'}] as const).map(x=><label key={x.key} className={boosts[x.key]?'on':''}><Icon name={x.name}/>{manual&&<input type="checkbox" checked={boosts[x.key]} onChange={ev=>setManual(v=>({...v,[x.key]:ev.target.checked}))}/>}<span>{x.name}<small>{x.desc}</small></span></label>)}</div>
 <small>NPC не удерживает комиссию. Ресурсы с рынка оценены после выбранной комиссии. Pot of Luck не включён в гарантированные награды; шанс доп. добычи не обещает конкретный результат.</small></div>
 {tab==='prices'?<div className="gc-dig-card"><div className="gc-dig-card-head"><h3>Цена сокровища у NPC</h3><label className="gc-dig-switch"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Все артефакты глав</label></div><div className="gc-dig-price-table"><div className="gc-dig-price-row gc-dig-price-header"><span>Сокровище</span><span>Базово</span><span>С бонусами</span><span>Прибыль лопатой*</span></div>{showNames.map(n=>{const c=treasureCoins(n,boosts,n==='Sand'&&boosts.camel?2:1)!;const net=shovel.coinEquivalent===null?null:c-shovel.coinEquivalent;return <div className="gc-dig-price-row" key={n}><span><Icon name={n}/>{label(n)}</span><Coin value={TREASURE_COINS[n]}/><Coin value={treasureCoins(n,boosts)}/><b className={net!=null&&net<0?'gc-dig-loss':'gc-dig-profit'}><Coin value={net}/></b></div>})}</div><small>* С одной клетки по базовой награде, включая +1 Sand у Camel. Ресурсы инструмента пересчитаны в монеты; не учитывает случайные дополнительные находки.</small></div>:<>
 <div className="gc-dig-tool-grid">{[shovel,drill].map(t=><div className="gc-dig-card" key={t.name}><h3><Icon name={t.name}/> {label(t.name)}</h3><div className="gc-dig-tool-total"><Profit value={t.flower} rate={p.rate} usd={e.fx?.usdPerFlower}/></div><div className="gc-dig-materials"><Coin value={t.coins}/>{Object.entries(t.ingredients).map(([name,q])=><span key={name}><Icon name={name}/>{fmt(q)} {label(name)}</span>)}</div><small>{t.name==='Sand Drill'?'Открывает до четырёх клеток за действие. Нефть по себестоимости добычи.':boosts.ancientShovel?'Действует Ancient Shovel — инструменты не тратятся.':'Открывает одну клетку за действие.'}{t.missing.length?' Нет цены: '+t.missing.join(', ')+'.':''}</small>{t.name==='Sand Drill'&&<small>При 4 новых клетках: <Coin value={t.coinEquivalent===null?null:t.coinEquivalent/4}/> за клетку.</small>}</div>)}</div>
 {shovel.flower!==null&&drill.flower!==null&&drill.flower>shovel.flower*4&&<div className="gc-dig-notice">{shovel.flower>0?'Один бур обходится в '+fmt(drill.flower/(shovel.flower*4),2)+' раза дороже четырёх лопат.':'Лопата не расходуется благодаря Ancient Shovel.'} Бур экономит попытки, но не стоимость инструментов. Используйте его, когда в квадрате несколько ценных находок или важен лимит действий.</div>}
 <DigFoundSummary economy={economy} holes={holes} data={data} label={label} unavailable={disabled&&!data}/>
 <div className="gc-dig-card"><h3>Оставшиеся формации дня</h3>{future&&futureValue?<><div className="gc-dig-econ-grid"><div><small>Сокровища NPC</small><strong><Coin value={futureValue.coins}/></strong></div><div><small>Ресурсы + сокровища</small><strong><Flower value={futureValue.flower}/></strong></div><div><small>Клеток с кладом</small><strong>{futureCells}</strong></div><div><small>Доступно действий</small><strong>{data?.remaining??'—'}</strong></div></div>{<DigLootRows items={future} economy={economy} label={label}/>}<details className="gc-dig-plan"><summary>Оценить сценарий полного сбора</summary><div className="gc-dig-plan-inputs"><label>Лопат<input type="number" min={0} max={100} value={planShovels} onChange={ev=>setShovels(Math.min(100,Math.max(0,Math.floor(+ev.target.value||0))))}/></label><label>Буров<input type="number" min={0} max={100} value={drills} onChange={ev=>setDrills(Math.min(100,Math.max(0,Math.floor(+ev.target.value||0))))}/></label></div><div className="gc-dig-econ-grid"><div><small>Расход инструментов</small><strong><Flower value={estimate?.expense}/></strong></div><div><small>Потенциал чистой прибыли</small><Profit value={nominalCoverage>=futureCells?estimate?.net??null:null} rate={p.rate} usd={e.fx?.usdPerFlower}/></div></div>{nominalCoverage<futureCells&&<div className="gc-dig-notice">Недостаточно клеток для полного сбора всех формаций.</div>}{data&&actions>data.remaining&&<div className="gc-dig-notice">Не хватает {actions-data.remaining} действий. Дополнительные попытки: 10 Gems за 5, в расчёт не включены.</div>}<small>Это условный сценарий, если указанным количеством инструментов удалось собрать все оставшиеся формации. Дополнительные поисковые раскопки и Gems в сумме не учтены, как и доход от песка, крабов и случайных бонусов. Бур может захватить уже открытые клетки.</small></details></>:<small>Выберите ферму с актуальными формациями, чтобы оценить их выручку.</small>}</div>
 </>}
 </div>;
}
