import {useEffect,useMemo,useRef,useState} from 'react';
import {useFarmSetting} from '../FarmCalculatorContext';
import {useResourceEconomics} from './ResourceEconomics';
import {openCalculationConditions} from './useCalculationConditions';
import {optimizerBuyPrice,optimizerSalePrice,optimizerOilCost,plannedCycles} from '../../lib/farm-optimizer';
import {EMPTY_SETUP,setupFromFarm} from '../../lib/sfl-growing';
import {currentMarketFx} from '../../lib/market-fx';
import type {FarmFx} from '../../lib/farm-fx';
import {CAVE_RECIPES,CAVE_MUD_CROPS,CAVE_BEETLES,type CaveRecipe} from '../../lib/sfl-cave';
import {CAVE_SKILLS,NO_CAVE_BOOSTS,caveBoostsFromFarm,caveRecipeEconomy,vipCaveWindow,type CaveBoosts,type CaveEconomicSkill,type CaveCollect,type CaveToolMode,type CaveEconomyPrices} from '../../lib/cave-economics';
import {SKILL_ICONS} from '../../lib/skills';
import {sflItemIcon} from '../../lib/item-icons';
import {FlowerAmount} from '../ResourceIcon';
import './CaveRecipesEconomics.css';

const labels:Record<string,string>={Mushroom:'Грибы',Beetle:'Жуки',Mud:'Грязь','Wild Mushroom':'Дикий гриб','Magic Mushroom':'Волшебный гриб','Green Beetle':'Зелёный жук','Blue Beetle':'Синий жук','Pink Beetle':'Розовый жук','Amber Beetle':'Янтарный жук','Sand Shovel':'Лопата','Sand Drill':'Бур',Wood:'Древесина',Egg:'Яйца',Coin:'Монеты',Coins:'Монеты',Oil:'Нефть',Stone:'Камень',Leather:'Кожа',Crimstone:'Кримстоун'};
const label=(s:string)=>labels[s]??s;
const recipeIcons:Record<CaveRecipe,string>={Mushroom:'Wild Mushroom',Beetle:'Green Beetle',Mud:'Mud'};
const fmt=(n:number|null|undefined,d=3)=>n===null||n===undefined||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:d});
function Icon({name,skill=false}:{name:string;skill?:boolean}){const src=skill?SKILL_ICONS[name]:sflItemIcon(name);return src?<img className="gc-ce-icon" src={src} alt=""/>:null;}
function Item({name,amount}:{name:string;amount?:number}){return <span className="gc-ce-item"><Icon name={name}/>{amount!==undefined&&<b>{fmt(amount)}</b>}<span>{label(name)}</span></span>;}
function Money({value}:{value:number|null|undefined}){return value===null||value===undefined?<>—</>:<FlowerAmount value={value} digits={4} compact/>;}
const skillDescriptions:Record<CaveEconomicSkill,(r:number)=>string>={
 'Lean Compost':r=>'Сырьё ×'+fmt(1-r*.05,2),
 'Rapid Mycelium':r=>'Время ×'+fmt(1-r*.05,2),
 'Mushroom Bloom':r=>'Клеток грибов +'+r,
 'Beetle Nest':r=>'Клеток жуков +'+r+' только в замесе жуков',
 'Muddy Bounty':r=>'Грязь ×'+fmt(1+r*.1,2),
 'Fungal Harvest':r=>'Грибов с клетки +'+fmt([0,.2,.3,.4][r],1),
 'Rare Breeds':r=>['40/30/20/10%','35/35/15/15%','30/30/20/20%','25/25/25/25%'][r],
 'Twin Beetles':r=>'Шанс +1 жук '+r*5+'%',
 'Sturdy Shovel':r=>'Сохранение лопаты '+r*10+'%',
 'Sturdy Drill':r=>'Сохранение бура '+(r?10+r*10:0)+'%',
};
function BoostDialog({boosts,setBoosts,now,farm,reset}:{boosts:CaveBoosts;setBoosts:(b:CaveBoosts)=>void;now:number;farm:boolean;reset:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[draft,setDraft]=useState(boosts);
 const setRank=(name:CaveEconomicSkill,r:number)=>setDraft(b=>({...b,ranks:{...b.ranks,[name]:r}}));
 const bools=[['mushroomHouse','Mushroom House','+0,2 дикого гриба'],['fairyCircle','Fairy Circle','+0,2 дикого гриба'],['mushroomHat','Mushroom Hat','+0,1 дикого гриба'],['artist','Artist','−10% монет на инструменты'],['vip','VIP Access','10% на +1 жука до 01.02.2027']] as const;
 const count=CAVE_SKILLS.filter(n=>!!boosts.ranks[n]).length+bools.filter(([k])=>boosts[k]).length+Number(boosts.wildBud>0)+Number(boosts.magicBud>0);
 return <><button type="button" className="gc-btn-secondary gc-ce-boost-button" onClick={()=>{setDraft(boosts);ref.current?.showModal()}}>Настроить бонусы <small>{count} активно</small></button>
 <dialog ref={ref} className="gc-ce-dialog" onClick={e=>{if(e.target===ref.current)ref.current.close()}}><div className="gc-ce-dialog-content"><div className="gc-ce-dialog-head"><div><h2>Бонусы пещеры</h2><p>{farm?'Подставлены навыки и активные предметы фермы. Изменения для расчёта, а не для игры.':'Настройте навыки и предметы для сравнения.'}</p></div><button type="button" className="gc-btn-secondary" onClick={()=>ref.current?.close()}>Закрыть</button></div><div className="gc-ce-dialog-scroll"><h3>Навыки</h3><div className="gc-ce-boosts">{CAVE_SKILLS.map(n=><label key={n}><Icon name={n} skill/><span><b>{n}</b><small>{skillDescriptions[n](draft.ranks[n]??0)}</small></span><select aria-label={n} value={draft.ranks[n]??0} onChange={e=>setRank(n,+e.target.value)}>{[0,1,2,3].map(r=><option key={r} value={r}>{r?'Ранг '+r:'Выкл.'}</option>)}</select></label>)}</div><h3>Предметы и VIP</h3><div className="gc-ce-boosts">{bools.map(([k,n,desc])=><label key={k}><Icon name={n}/><span><b>{n}</b><small>{desc}</small></span><input aria-label={n} type="checkbox" checked={draft[k]&&(k!=='vip'||vipCaveWindow(now))} disabled={k==='vip'&&!vipCaveWindow(now)} onChange={e=>setDraft(b=>({...b,[k]:e.target.checked}))}/></label>)}</div><h3>Bud · лучшая аура для каждого вида</h3><p className="gc-ce-muted">Активируется только самый сильный размещённый Bud на ресурс, не сумма бонусов.</p><div className="gc-ce-boosts">{([['wildBud','Wild Mushroom',.3],['magicBud','Magic Mushroom',.2]] as const).map(([k,n,base])=><label key={k}><Icon name={n}/><span>{label(n)}<small>Текущий бонус +{fmt(draft[k],4)}</small></span><select aria-label={'Bud '+n} value={draft[k]} onChange={e=>setDraft(b=>({...b,[k]:+e.target.value}))}><option value={0}>Выкл.</option>{[1,1.05,1.2,2,5].map((a,i)=>{const v=+(a*base).toFixed(4);return <option value={v} key={a}>{['Без ауры','Basic','Green','Rare','Mythical'][i]} +{fmt(v,4)}</option>})}</select></label>)}</div></div><div className="gc-ce-dialog-footer"><button type="button" className="gc-btn-secondary" onClick={()=>{reset();ref.current?.close()}}>Сбросить</button><button type="button" className="gc-btn-secondary gc-ce-save" onClick={()=>{setBoosts(draft);ref.current?.close()}}>Готово</button></div></div></dialog></>;
}
type Row=ReturnType<typeof caveRecipeEconomy>;
function RecipeCard({row,cycles,bins,fx,best,collect}:{row:Row;cycles:number;bins:number;fx:FarmFx|null;best:boolean;collect:CaveCollect}){
 const daily=row.net!==null?row.net*cycles*bins:null,usd=(value:number|null)=>value===null||!fx?null:value*fx.usdPerFlower;
 return <article className={'gc-ce-card'+(best?' best':'')}>
 <header><span><Icon name={recipeIcons[row.recipe]}/><h3>{label(row.recipe)}</h3></span>{best&&<small>{row.net!==null&&row.net<0?'Наименьший денежный убыток':'Лучший денежный результат'}</small>}</header>
 <small>Рост: <b>{fmt(Math.floor(row.hours))} ч {Math.round((row.hours%1)*60)} мин</b> · {fmt(cycles,2)} замеса / сутки на 1 Myco Bin</small>
 <div className={'gc-ce-profit '+(row.net===null?'unknown':row.net<0?'negative':'positive')}><small>Прибыль с продажи жуков за замес</small><strong><Money value={row.net}/></strong>{usd(row.net)!==null&&<small>≈ ${fmt(usd(row.net),4)}</small>}<span>{row.net===null?'Неполная рыночная оценка':'За вычетом сырья, инструментов и комиссии'}</span></div>
 <div className="gc-ce-day"><span>{bins===1?'За сутки':'За сутки · '+bins+' Myco Bin'}</span><b className={daily!==null&&daily<0?'negative':''}><Money value={daily}/>{usd(daily)!==null&&<small>≈ ${fmt(usd(daily),4)}</small>}</b></div>
 <div className="gc-ce-facts gc-ce-facts-brief"><div><span>Выручка после комиссии</span><b><Money value={row.revenue}/></b></div><div><span>Всего расходов</span><b><Money value={row.expenses}/></b></div></div>
 <details className="gc-ce-detail"><summary>Рецепт и себестоимость</summary><div className="gc-ce-facts"><div><span>Выручка до комиссии</span><b><Money value={row.gross}/></b></div>{row.gross===null&&row.knownGross>0&&<div><span>Известная часть выручки</span><b><Money value={row.knownGross}/></b></div>}<div><span>Сырьё</span><b><Money value={row.rawCost}/></b></div><div><span>Инструменты</span><b><Money value={row.plan.cost}/></b></div></div><div className="gc-ce-items">{Object.entries(row.ingredients).map(([n,q])=><Item name={n} amount={q} key={n}/>)}</div></details>
 <details className="gc-ce-detail"><summary>Инструменты и расход</summary><p>{collect==='all'?'Полностью 25 клеток':'До последнего жука, случайный порядок'} · {fmt(row.plan.shovels)} действий лопатой, {fmt(row.plan.drills)} буром. Средний расход:</p><div className="gc-ce-items"><Item name="Sand Shovel" amount={row.plan.spentShovels}/><Item name="Sand Drill" amount={row.plan.spentDrills}/></div><div className="gc-ce-facts"><div><span>Цена 1 лопаты</span><b><Money value={row.shovel.flower}/></b></div><div><span>Цена 1 бура</span><b><Money value={row.drill.flower}/></b></div></div>{row.plan.mode==='shovel'&&collect==='all'&&(row.shovel.flower===null||row.drill.flower===null)&&<small>Минимум стоимости не определить без цен обоих инструментов.</small>}</details>
 <details className="gc-ce-detail"><summary>Виды жуков · {fmt(CAVE_BEETLES.reduce((n,k)=>n+row.yields[k],0))} шт.</summary><div className="gc-ce-facts">{CAVE_BEETLES.map((name,i)=><div key={name}><Item name={name} amount={row.yields[name]}/><small>{fmt(row.weights[i]*100,1)}%</small></div>)}</div><small>Редкость определяет вид жука, Twin Beetles и VIP увеличивают количество после выпадения.</small></details>
 <div className="gc-ce-internal"><strong>Остаётся для фермы</strong><small>Без доступной рыночной цены</small><div className="gc-ce-items">{row.internal.map(({name,amount})=><Item key={name} name={name} amount={amount}/>)}</div></div>
 {(row.missingSales.length>0||row.missingInputs.length>0||row.plan.cost===null||row.fee===null)&&<div className="gc-ce-warning">Нет оценки: {[...new Set([...row.missingSales,...row.missingInputs,...(row.plan.cost===null?[...(row.plan.spentShovels>0?row.shovel.missing:[]),...(row.plan.spentDrills>0?row.drill.missing:[])]:[]),...(row.fee===null?['Комиссия']:[])])].map(label).join(', ')||'цены'}. Полный денежный итог не рассчитан.</div>}
 </article>;
}
export default function CaveRecipesEconomics({now}:{now:number}){
 const e=useResourceEconomics(),s=e.snapshot;
 const [boosts,setBoosts]=useFarmSetting<CaveBoosts>('cave-economics-boosts',NO_CAVE_BOOSTS,caveBoostsFromFarm);
 const [bins,setBins]=useFarmSetting<number>('cave-economics-bins',1,f=>f.cave?.tier??1);
 const [crop,setCrop]=useState('Carrot'),[mode,setMode]=useState<CaveToolMode>('cheapest'),[collect,setCollect]=useState<CaveCollect>('all');
 const [externalFx,setExternalFx]=useState<FarmFx|null>(null);
 useEffect(()=>{const c=new AbortController();const load=()=>fetch('/api/prices/market-rate.json',{signal:c.signal}).then(r=>r.ok?r.json():null).then(d=>setExternalFx(currentMarketFx(d?.rate))).catch(()=>{});if(!currentMarketFx(s?.flowerRate)){void load();const i=setInterval(load,5*60_000);return()=>{c.abort();clearInterval(i)}}return()=>c.abort();},[s?.flowerRate?.capturedAt]);
 const fx=currentMarketFx(s?.flowerRate,now)??currentMarketFx(externalFx,now);
 const prices=useMemo<CaveEconomyPrices>(()=>{
  const base=s?setupFromFarm(s):EMPTY_SETUP;
  const setup={...base,badges:[...base.badges.filter(n=>n!=='Artist'),...(boosts.artist?['Artist']:[])]};
  return {coinRate:e.options.coinRate,fee:e.options.fee,buy:n=>optimizerBuyPrice(e.market,n,e.options.saleMode),sale:n=>optimizerSalePrice(e.market,n,e.options.saleMode),oil:optimizerOilCost(setup,e.market,e.options)};
 },[s,boosts.artist,e.market,e.options]);
 const rows=(Object.keys(CAVE_RECIPES) as CaveRecipe[]).map(recipe=>caveRecipeEconomy(recipe,crop,collect,mode,boosts,prices,now));
 const rate=plannedCycles(rows[0].hours,e.options),best=rows.every(r=>r.net!==null)?rows.reduce((a,b)=>a.net!>=b.net!?a:b).recipe:null;
 const pricing={average:'Медианы рынка за 7 дней',floor:'Текущая минимальная цена',sale:'Последняя продажа',offer:'Лучший офер'}[e.options.saleMode];
 return <section className="gc-ce" aria-label="Экономика замесов Myco Bin">
 <div className="gc-ce-heading"><div><h2>Замесы Myco Bin</h2><p>Средняя денежная прибыль и материалы по выбранным навыкам и усилениям.</p></div><BoostDialog boosts={boosts} setBoosts={setBoosts} now={now} farm={!!s} reset={()=>setBoosts(s?caveBoostsFromFarm(s):NO_CAVE_BOOSTS)}/></div>
 {s?.cave?.firstBatch&&<div className="gc-ce-warning">Первый замес этой фермы: только грибы, 10 минут. Здесь обычные повторяемые замесы.</div>}
 <div className="gc-ce-settings"><label>Рецепт грязи<select value={crop} onChange={e=>setCrop(e.target.value)}>{Object.entries(CAVE_MUD_CROPS).map(([n,q])=><option key={n} value={n}>{label(n)} · {fmt(q)}</option>)}</select></label><label>Сбор<select value={collect} onChange={e=>setCollect(e.target.value as CaveCollect)}><option value="all">Все 25 клеток</option><option value="beetles">До последнего жука</option></select></label><label>Инструменты<select disabled={collect==='beetles'} value={collect==='beetles'?'shovel':mode} onChange={e=>setMode(e.target.value as CaveToolMode)}><option value="cheapest">Минимум расходов</option><option value="shovel">25 лопат</option><option value="mixed">4 бура и 9 лопат</option><option value="drill">9 буров</option></select></label><label>Myco Bin<select value={bins} onChange={e=>setBins(+e.target.value)}>{Array.from({length:8},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></label></div>
 <div className="gc-ce-meta"><span>{pricing} · комиссия {fmt(e.options.fee===null?null:e.options.fee*100,2)}%</span><span>{e.options.visits===0?'Без простоев (теория)':'По выбранному графику'} · {fmt(rate,2)} цикл./сутки</span><button type="button" className="gc-btn-secondary" onClick={openCalculationConditions}>Условия расчёта</button></div>
 {e.error&&<div className="gc-ce-warning">Рынок недоступен. <button type="button" className="gc-btn-secondary" onClick={e.reload}>Повторить запрос</button></div>}{e.loading&&<p className="gc-ce-muted">Загружаем цены рынка…</p>}
 {collect==='beetles'&&<div className="gc-ce-warning">Модель случайной последовательности клеток лопатой без подсказок. Когда все жуки найдены, оставшиеся грибы и грязь теряются. Реальные действия по карте могут сократить число раскопок.</div>}
 <div className="gc-ce-cards">{rows.map(row=><RecipeCard key={row.recipe} row={row} cycles={rate} bins={bins} fx={fx} best={best===row.recipe} collect={collect}/>)}</div>
 <details className="gc-ce-method"><summary>Что входит в прибыль</summary><p>Учитываем полную стоимость сырья и средний расход инструментов с навыками Sturdy Shovel / Sturdy Drill; цена нефти — себестоимость её добычи, монеты переведены в FLOWER по общему курсу. Ancient Shovel действует на пляжных раскопках, не делает лопату бесплатной в пещере. Показанная денежная прибыль — только продажи жуков; грибы и грязь остаются полезными ресурсами фермы, но их рыночная ценность неизвестна. Стоимость продажи не гарантирована.</p><p>Грибы: 90% дикие, 10% волшебные. Mushroom Bloom увеличивает число грибных клеток, Beetle Nest работает только на замесе жуков; бонусы заменяют клетки грязи. Fungal Harvest, Mushroom House, Fairy Circle, Mushroom Hat и подходящий размещённый Bud влияют на выход грибов. Muddy Bounty увеличивает количество грязи. Twin Beetles и действующий VIP Cave Dwellers дают независимые шансы +1 жук. Стоимость и время меняют Lean Compost и Rapid Mycelium.</p><p>Дневной прогноз использует график доступности и среднее время обычного замеса; время ручного прокликивания, запас инструментов, ограничения продажи и строительство не учтены. При автоматическом минимуме расходов проверены все покрытия поля квадратами 2 × 2, оставшиеся клетки открываются лопатой. Реальный PRNG может давать другой расход и добычу.</p></details>
 </section>;
}
