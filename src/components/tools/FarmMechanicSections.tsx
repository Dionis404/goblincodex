import {useCalculationConditions} from './useCalculationConditions';
import {sflItemIcon} from '../../lib/item-icons';
import {scheduledCrimstoneRate} from '../../lib/farm-schedule';
import PrngForecastPanel from './PrngForecastPanel';
import {useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react';
import {useFarmCalculator,useFarmSetting} from '../FarmCalculatorContext';
import SetupEditor,{AppliedMechanicEffects} from './MechanicBoostEditor';
import FarmNeedsSummary from '../FarmNeedsSummary';
import {FlowerAmount} from '../ResourceIcon';
import {FarmOperationsPanel} from '../FarmOperations';
import {growProfitability,profitabilityScore} from '../../lib/grow-comparison';
import {PRODUCE,type ProduceFamily,type ProduceDef} from '../../lib/sfl-produce-data';
import {SELLABLES} from '../../lib/coinRate';
import {EMPTY_SETUP,EMPTY_SCENARIO,setupFromFarm,growModel,growEffectApplies,mechanicRank,mechanicSkill,CROP_ITEMS,CROP_SKILLS,FRUIT_ITEMS,FRUIT_SKILLS,GREENHOUSE_ITEMS,GREENHOUSE_SKILLS,type MechanicSetup,type GrowScenario} from '../../lib/sfl-growing';
import {SALT_FARM_COSTS,SALT_SCULPTURE_COSTS,SALT_NODES,saltModel,storedSalt,honeyModel,machineModel,MACHINE_CROPS} from '../../lib/sfl-production';
import {miningTier,type MiningName,type MiningTier} from '../../lib/farm-mining-boosts';
import {MINING_ITEMS,MINING_SKILLS,MINING_BADGES,SALT_ITEMS,SALT_SKILLS,HONEY_ITEMS,HONEY_SKILLS,MACHINE_SKILLS,miningScenario,relevantMining,relevantSalt,relevantHoney,relevantMachine,saltRakeCoins,MINING_TOOLS,miningToolSignature,mechanicToolBoosts} from '../../lib/mechanic-relevance';
import {DailyEconomics,ResourceMoney,MarketPrice,useResourceEconomics} from './ResourceEconomics';
import SelfUseComparison from './SelfUseComparison';
import {compareOwnUse,growOwnUseCost,periodOwnUseInput} from '../../lib/farm-own-use';
import {budgetedGrowPlan,evaluatePortfolio,optimizerToolCost,optimizerSalePrice,optimizerOilCost,type PlanEntry} from '../../lib/farm-optimizer';
import {TOOLS,TOOL_RESOURCE_ICONS,toolUnitPrice,toolIngredients} from '../../lib/toolCosts';
import type {FarmCalculatorSnapshot} from '../../lib/farm-calculator-data';
import '../FarmExplorer.css';
import '../FarmInsights.css';
import './FarmMechanicSections.css';
const num=(n:number|null|undefined,d=2)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:d});
const hours=(h:number)=>{const total=Math.max(0,Math.round(h*3600));const d=Math.floor(total/86400),hr=Math.floor(total/3600)%24,m=Math.floor(total/60)%60,s=total%60;return [d?d+' д':'',hr?hr+' ч':'',m?m+' мин':'',!d&&!hr&&!m?s+' с':''].filter(Boolean).join(' ');};
const lang=new Map(SELLABLES.map(x=>[x.name,x]));
const name=(n:string)=>lang.get(n)?.labelRu??({'Saltwort':'Солерос','Crystal Leaf':'Кристальный лист'} as Record<string,string>)[n]??n;
const seasonLabels:Record<string,string>={spring:'Весна',summer:'Лето',autumn:'Осень',winter:'Зима'};
const icon=(n:string)=>sflItemIcon(n,'inventory');
function useSelectedSnapshot(){const f=useFarmCalculator();return f?.selection.mode==='farm'?f.snapshot:null;}
function useNow(){const [now,setNow]=useState(Date.now());useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(t)},[]);return now;}
function useSetup(){
 const [raw,set]=useFarmSetting('mechanics-global',EMPTY_SETUP,setupFromFarm),c=useCalculationConditions();
 const setup=useMemo(()=>({...raw,season:c.options.season,faction:c.faction}),[raw,c.options.season,c.faction]);
 return [setup,set] as const;
}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:min));
function Metric({label,value,detail}:{label:string;value:ReactNode;detail?:ReactNode}){return <div className="gcm-metric"><small>{label}</small><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>;}
function Flower({value}:{value:number|null|undefined}){return value==null?<>—</>:<FlowerAmount value={value} compact digits={4}/>;}
function Field({label,value,set,min=0,max=100000,step=1}:{label:string;value:number;set:(v:number)=>void;min?:number;max?:number;step?:number}){return <label className="gcm-field"><span>{label}</span><input type="number" min={min} max={max} step={step} value={value} onChange={e=>set(clamp(Number(e.target.value),min,max))}/></label>;}
function CurrentGroups({family,choose}:{family:ProduceFamily;choose:(name:string)=>void}){
 const s=useSelectedSnapshot(),now=useNow(),m=s?.mechanics;if(!m)return null;
 const groups=family==='crop'?m.crops:family==='fruit'?m.fruits:m.greenhouse;
 const cap=family==='crop'?m.plotCount:family==='fruit'?m.fruitCount:m.potCount;
 const timerGroup=family==='crop'?'crops':family==='fruit'?'fruit':'greenhouse';
 return <section className="gcm-panel gcm-existing"><div className="gcm-head"><h3>Сейчас на ферме</h3><span>{groups.reduce((x,r)=>x+r.count,0)} из {cap} занято{family==='greenhouse'?' · нефть '+num(m.oil):''}</span></div>
 {groups.length?<div className="gcm-current-grid">{groups.map(g=>{const ready=(s.readiness?.timers??[]).filter(t=>t.group===timerGroup&&t.name===g.name&&t.at!==null&&t.at<=now).reduce((n,t)=>n+t.count,0);const next=(s.readiness?.timers??[]).filter(t=>t.group===timerGroup&&t.name===g.name&&t.at!==null&&t.at>now).map(t=>t.at!);return <button key={g.name} type="button" className="gcm-current-card" onClick={()=>choose(g.name)}>{icon(g.name)&&<img src={icon(g.name)} alt=""/>}<span><strong>{name(g.name)} ×{g.count}</strong><small>{ready>0?ready+' готово к сбору':next.length?'Ближайший сбор: '+hours((Math.min(...next)-now)/3600000):'Нет точного таймера'}</small><small>{g.meanHours!==null?'Цикл при посадке: '+hours(g.meanHours):''}{family==='fruit'&&g.harvestsLeft!==null?' · сборов осталось '+g.harvestsLeft:''}</small></span></button>})}</div>:<p className="gcm-muted">Нет посадок в текущем снимке. Выбери культуру для расчёта.</p>}
 </section>;
}
const FERTILISERS:Record<ProduceFamily,string[]>={crop:['none','Sprout Mix','Rapid Root','Sproutroot Surprise'],fruit:['none','Fruitful Blend','Turbofruit Mix'],greenhouse:['none','Greenhouse Goodie','Greenhouse Glow']};
function isAvailable(d:ProduceDef,season:string){return !d.limited&&d.season.includes(season);}
function seasonText(d:ProduceDef){return d.limited==='chapter'?'Событие':d.limited==='moon'?'Полнолуние':d.season.length===4?'Любой сезон':d.season.map(v=>seasonLabels[v]).join(', ');}
export function GrowReference({family}:{family:ProduceFamily}){
 const defs=useMemo(()=>PRODUCE.filter(d=>d.family===family),[family]);
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup(),econ=useResourceEconomics();
 const [chosen,setChosen]=useFarmSetting('grow-choice-'+family,defs[0].name,d=>{const groups=family==='crop'?d.mechanics.crops:family==='fruit'?d.mechanics.fruits:d.mechanics.greenhouse;return groups.find(g=>defs.some(x=>x.name===g.name))?.name??defs[0].name;});
 const def=defs.find(x=>x.name===chosen)??defs[0];
 const [count,setCount]=useFarmSetting('grow-count-'+family+'-'+def.name,1,d=>{const m=d.mechanics,groups=family==='crop'?m.crops:family==='fruit'?m.fruits:m.greenhouse;return groups.find(g=>g.name===def.name)?.count??(family==='crop'?m.plotCount:family==='fruit'?m.fruitCount:m.potCount);});
 const fieldFertilisers=(snapshot:FarmCalculatorSnapshot)=>[...new Set((snapshot.readiness?.prngNodes??[]).filter(n=>n.group===family&&n.name===def.name).map(n=>n.fertiliser??'none'))];
 const installed=s?fieldFertilisers(s):[];
 const period=econ.period,[scenario,setScenario]=useFarmSetting('grow-scenario-'+family+'-'+def.name,EMPTY_SCENARIO,d=>{const values=fieldFertilisers(d);return {...EMPTY_SCENARIO,fertiliser:values.length===1&&FERTILISERS[family].includes(values[0])?values[0]:'none'};});
 const tax=econ.options.fee;
 type GrowTab='calc'|'harvest'|'prng'|'catalog';
 type GrowSort='default'|'profit'|'roi'|'time';
 type GrowFilter='available'|'all'|'planted';
 const [tab,setTab]=useState<GrowTab>('calc'),[query,setQuery]=useState(''),[onlySeason,setOnlySeason]=useState(false),[sortBy,setSortBy]=useState<GrowSort>('default');
 const [pickerQuery,setPickerQuery]=useState(''),[pickerFilter,setPickerFilter]=useState<GrowFilter>('available'),[pickerSort,setPickerSort]=useState<GrowSort>('profit');
 const picker=useRef<HTMLDialogElement>(null),pickerSearch=useRef<HTMLInputElement>(null),profitRef=useRef<HTMLElement>(null),pickerTitle=useId();
 const openPicker=()=>{setPickerQuery('');setPickerFilter('available');setPickerSort('profit');picker.current?.showModal();if(!window.matchMedia('(pointer: coarse)').matches)requestAnimationFrame(()=>pickerSearch.current?.focus());};
 const goProfit=()=>{changeView('calc');requestAnimationFrame(()=>profitRef.current?.scrollIntoView({block:'start',behavior:'smooth'}));};
 const navAnchor=useRef<HTMLDivElement>(null);
 function changeView(next:GrowTab){
  if(next===tab)return;
  setTab(next);
  requestAnimationFrame(()=>{
    const anchor=navAnchor.current;
    if(!anchor)return;
    const offset=parseFloat(getComputedStyle(anchor).scrollMarginTop)||0;
    if(anchor.getBoundingClientRect().top<offset)anchor.scrollIntoView({block:'start',behavior:'smooth'});
  });
 }
 const prices=Object.fromEntries(defs.map(d=>[d.name,optimizerSalePrice(econ.market,d.name,econ.options.saleMode)]));
 const model=growModel(def,setup,scenario),plan=budgetedGrowPlan(def,model,count,period,setup,econ.market,econ.options,scenario.extraCostFlower);
 const base=growModel(def,EMPTY_SETUP);
 const sourceItems=family==='crop'?CROP_ITEMS:family==='fruit'?FRUIT_ITEMS:GREENHOUSE_ITEMS,sourceSkills=family==='crop'?CROP_SKILLS:family==='fruit'?FRUIT_SKILLS:GREENHOUSE_SKILLS;
 const badgeNames=['Artist','Coder','Seed Specialist'];
 const relevant=useMemo(()=>new Set([...sourceItems.filter(n=>growEffectApplies(def,setup,scenario,n,'item')),...sourceSkills.filter(n=>growEffectApplies(def,setup,scenario,n,'skill')),...badgeNames.filter(n=>growEffectApplies(def,setup,scenario,n,'badge'))]),[def,setup,scenario,sourceItems,sourceSkills]);
 const planted=family==='crop'?s?.mechanics.crops:family==='fruit'?s?.mechanics.fruits:s?.mechanics.greenhouse;
 const plantedCounts=new Map(planted?.map(g=>[g.name,g.count])??[]);
 const available=(d:ProduceDef)=>isAvailable(d,setup.season)&&(econ.options.ascended||econ.options.level===null||d.level<=econ.options.level);
 const allRows=useMemo(()=>defs.map(d=>{const m=growModel(d,setup,scenario),p=budgetedGrowPlan(d,m,1,24,setup,econ.market,econ.options,scenario.extraCostFlower);return {d,m,price:optimizerSalePrice(econ.market,d.name,econ.options.saleMode),profit:p.margin,roi:growProfitability(p.margin,p.afterFee)};}),[defs,setup,scenario,econ.market,econ.options]);
 const searchMatch=(d:ProduceDef,q:string)=>{const normalize=(v:string)=>v.trim().toLocaleLowerCase('ru').replace(/ё/g,'е');return [name(d.name),d.name].some(v=>normalize(v).includes(normalize(q)));};
 const sortRows=(r:typeof allRows,v:GrowSort)=>{
  const score=(x:typeof allRows[number])=>v==='roi'?profitabilityScore(x.roi):v==='profit'?x.profit??-Infinity:-x.m.hours;
  return v==='default'?r:r.sort((a,b)=>{const x=score(a),y=score(b);return x===y?0:x>y?-1:1;});
 };
 const rows=sortRows(allRows.filter(({d})=>(!onlySeason||isAvailable(d,setup.season))&&searchMatch(d,query)),sortBy);
 const pickerRows=sortRows(allRows.filter(({d})=>(pickerFilter==='all'||(pickerFilter==='available'?available(d):plantedCounts.has(d.name)))&&searchMatch(d,pickerQuery)),pickerSort);
 const roiText=(r:ReturnType<typeof growProfitability>)=>r.free?'Без затрат':r.percent===null?'—':(r.percent>0?'+':'')+num(r.percent,1)+'%';
 const chosenRoi=growProfitability(plan.margin,plan.afterFee);
 const ownCost=growOwnUseCost(plan,econ.options.coinRate,plan.oil>0?optimizerOilCost(setup,econ.market,econ.options):0,scenario.extraCostFlower,model.harvestMean);
 const condition=def.limited==='chapter'?'Семена доступны только во время события главы.':def.limited==='moon'?'Семена доступны во время полнолуния.':!isAvailable(def,setup.season)&&family!=='greenhouse'?'В выбранный сезон семена нельзя купить обычным способом.':'';
 function setScenarioField<K extends keyof GrowScenario>(key:K,value:GrowScenario[K]){setScenario(v=>({...v,[key]:value}));}
 const choose=(n:string)=>{if(defs.some(d=>d.name===n)){setChosen(n);changeView('calc');}};
 const units=family==='greenhouse'?'горшков':'участков';
 const title=family==='crop'?'Урожай':family==='fruit'?'Фрукты':'Теплица';
 const tabs:{id:GrowTab;label:string;short:string}[]=[
  {id:'calc',label:'Калькулятор',short:'Расчёт'},
  {id:'harvest',label:'Один сбор',short:'Сбор'},
  {id:'prng',label:'Прогноз PRNG',short:'PRNG'},
  {id:'catalog',label:`Все культуры (${defs.length})`,short:'Культуры'},
 ];
 return <div className="gcm-root gcm-grow-workspace">
  <div ref={navAnchor} className="gcm-grow-nav-anchor" aria-hidden="true"/>
  <nav className="gcm-grow-nav" aria-label="Навигация калькулятора культуры">
    {tabs.map(t=><button type="button" key={t.id} aria-pressed={tab===t.id} onClick={()=>changeView(t.id)} aria-label={t.label}><span className="gcm-tab-wide">{t.label}</span><span className="gcm-tab-narrow">{t.short}</span></button>)}
  </nav>
  <div className="gcm-grow-overview">
    <button type="button" className="gcm-overview-culture" onClick={openPicker} aria-haspopup="dialog" aria-label={'Выбрать культуру: '+name(def.name)}>{icon(def.name)&&<img src={icon(def.name)} alt=""/>}<span><b>{name(def.name)}</b><small>{count} {units} · {period} ч</small></span><small className="gcm-overview-pick">Выбрать</small></button>
    <button type="button" className="gcm-overview-metric" onClick={()=>changeView('harvest')}><small>Время роста</small><strong>{hours(model.hours)}</strong></button>
    <button type="button" className="gcm-overview-metric" onClick={()=>changeView('harvest')}><small>С 1 {family==='crop'?'грядки':family==='fruit'?'участка':'горшка'} за сбор</small><strong>{num(model.normal,4)} шт.</strong><small>Среднее с шансами: {num(model.expected,4)}</small></button>
    <button type="button" className={'gcm-overview-metric gcm-overview-income'+(plan.margin!==null&&plan.margin<0?' negative':'')} onClick={goProfit}><small>Прибыль за {period} ч</small><strong><Flower value={plan.margin}/></strong></button>
  </div>
  {tab==='calc'&&<><div className="gcm-grow-calculator-grid"><section className="gcm-panel gcm-grow-main">
   <div className="gcm-head"><div><p className="farm-kicker">01 · Выбор культуры</p><h3>{title}</h3></div><span>Один урожай и доход за период</span></div>
   <div className="gcm-grow-select"><div className="gcm-grow-culture">{icon(def.name)&&<img src={icon(def.name)} alt=""/>}<div className="gcm-field gcm-picker-field"><span>Что выращиваем?</span><button type="button" className="gcm-picker-trigger" onClick={openPicker} aria-haspopup="dialog"><b>{name(def.name)}</b><small>Выбрать</small></button></div></div><Field label={'Количество '+units} value={count} set={v=>setCount(Math.floor(v))} min={1} max={family==='greenhouse'?4:500}/></div>
   <div className="gcm-culture-meta"><span>Уровень {def.level}</span><span>{seasonText(def)}</span><span>Базовое время: {hours(def.hours)}</span><span>Базовая цена: {num(def.seedPrice)} монет</span></div>
   {condition&&<p className="gcm-warning">{condition}</p>}{econ.options.level!=null&&econ.options.level<def.level&&!econ.options.ascended&&<p className="gcm-warning">Требуется уровень {def.level}; выбранный уровень {econ.options.level}.</p>}
   <div className="gcm-grow-settings"><SetupEditor setup={setup} set={setSetup} items={sourceItems} skills={sourceSkills} badges={badgeNames} relevant={relevant} subject={name(def.name)}/><label className="gcm-field"><span>Удобрение</span><select value={scenario.fertiliser} onChange={e=>setScenarioField('fertiliser',e.target.value)}>{FERTILISERS[family].map(v=><option key={v} value={v}>{v==='none'?'Без удобрения':v}</option>)}</select></label>{installed.length>1&&<small className="gcm-muted">На ферме разные удобрения ({installed.map(x=>x==='none'?'без удобрения':x).join(', ')}). Выберите единый вариант для прогноза; PRNG учитывает реальные клетки.</small>}</div>
   <details className="gcm-adjust"><summary>Дополнительные условия расчёта</summary><div className="gcm-controls"><Field label="Доп. затраты на посадку FLOWER" value={scenario.extraCostFlower} set={v=>setScenarioField('extraCostFlower',v)} max={1000} step={.01}/><Field label="Доп. урожай с участка (+ед.)" value={scenario.localYield} set={v=>setScenarioField('localYield',v)} min={-10} max={100} step={.1}/><Field label="Множитель времени" value={scenario.localTimeFactor} set={v=>setScenarioField('localTimeFactor',v)} min={.01} max={3} step={.05}/><label className="gcm-field"><span>Bud — прибавка вручную</span><input type="number" min={0} step={.05} placeholder="Автоматически" value={scenario.manualBudYield??''} onChange={e=>setScenarioField('manualBudYield',e.target.value===''?null:clamp(Number(e.target.value),0,100))}/></label><label className="gcm-field"><span>Bud — множитель времени</span><input type="number" min={.1} max={1} step={.05} placeholder="Автоматически" value={scenario.manualBudSpeed??''} onChange={e=>setScenarioField('manualBudSpeed',e.target.value===''?null:clamp(Number(e.target.value),.1,1))}/></label></div><p className="gcm-muted">Локальные бонусы, рой, погода и временные эффекты вводятся вручную. Эти значения не изменяют ферму в игре.</p></details>
  </section>
  <section className="gcm-panel gcm-grow-profit" ref={profitRef}><div className="gcm-head"><div><p className="farm-kicker">02 · Доход и расходы</p><h3>Прогноз за {period} ч</h3></div><span>По текущим условиям</span></div>
   <div className="gcm-profit-layout"><div className={'gcm-profit-main '+(plan.margin!==null&&plan.margin<0?'gcm-profit-negative':'')}><small>Ориентировочная прибыль</small><strong><Flower value={plan.margin}/></strong><div className="gcm-profit-subvalues">{econ.fx&&plan.margin!==null&&<span>≈ ${num(plan.margin*econ.fx.usdPerFlower,4)}</span>}<span>Рентабельность: <b>{roiText(chosenRoi)}</b></span></div><span>{plan.margin===null?'Нужны цены, комиссия или курс монет':'После комиссии и затрат'}</span>{plan.margin!==null&&count>0&&<span>С 1 {family==='crop'?'грядки':family==='fruit'?'растения':'горшка'}: <Flower value={plan.margin/count}/></span>}</div><div className="gcm-profit-lines"><div><span>Средний урожай</span><b>{num(plan.output)} шт.</b></div><div><span>Покупка семян / расходы</span><b>{num(plan.seedCount)} шт. · {num(plan.coins)} монет{plan.oil?' · '+num(plan.oil)+' нефти':''}</b></div>{plan.bonusGold>0&&<div><span>Средняя награда золотом</span><b>{num(plan.bonusGold,4)} шт.</b></div>}{plan.seedRefund>0&&<div><span>Средний возврат семян (PRNG)</span><b>{num(plan.seedRefund)} шт.</b></div>}{(plan.restockCost===null||plan.restockCost>0)&&<div><span>Платные рестоки</span><b><Flower value={plan.restockCost}/></b></div>}<div><span>Всего расходов</span><b><Flower value={ownCost}/></b></div><div><span>Выручка до комиссии</span><b><Flower value={plan.gross}/></b></div><div><span>Выручка после комиссии ({tax!==null?num(tax*100)+'%':'неизвестна'})</span><b><Flower value={plan.afterFee}/></b></div></div></div>
   <SelfUseComparison input={{output:{[def.name]:plan.output,...(plan.bonusGold>0?{Gold:plan.bonusGold}:{})},cost:ownCost}} market={econ.market} mode={econ.options.saleMode} period={period} label="Вырастить или купить" conditional={plan.stockSpecial} usdRate={econ.fx?.usdPerFlower}/>
   {plan.stockFactor<.99999&&<p className="gcm-warning">Запас магазина ограничивает производство: {num(plan.stockFactor*100)}% от полного графика.</p>}{plan.stockSpecial&&<p className="gcm-muted">Особые семена не пополняются обычным рестоком: результат зависит от текущего запаса.</p>}<p className="gcm-muted">Дробные сборы — долгосрочное среднее при выбранном графике; точное число сборов для периода смотри в PRNG. Для фруктов цена семян распределена по средней серии сборов; нефть оценена по персональной себестоимости. Прибыль не гарантирована.</p>
  </section><CurrentGroups family={family} choose={choose}/></div></>}
  {tab==='harvest'&&<section className="gcm-panel gcm-grow-results"><div className="gcm-head"><div><p className="farm-kicker">02 · Один сбор</p><h3>Что получится с бонусами</h3></div><span>Постоянные бонусы</span></div>
   <div className="gcm-harvest-grid"><Metric label="Время роста" value={hours(model.hours)} detail={'Без бонусов: '+hours(base.hours)}/><Metric label={family==='crop'?'С 1 грядки за сбор':family==='fruit'?'С 1 плодового участка':'С 1 горшка'} value={num(model.normal,4)+' шт.'} detail={'Среднее с шансами: '+num(model.expected,4)}/><Metric label={'Со всех '+count+' '+units} value={num(model.normal*count,4)+' шт.'} detail={'Среднее с шансами: '+num(model.expected*count,4)}/></div>
   <div className="gcm-harvest-detail"><span>Семена на одну посадку: <b>{num(model.seedPrice*model.seedsPerPlant,4)} монет</b></span>{family==='fruit'&&<span>Сборов с растения: <b>{model.harvestMin}–{model.harvestMax}</b></span>}{family==='greenhouse'&&<span>Нефть на посадку: <b>{num(model.oil)} ед.</b></span>}<span>{econ.options.saleMode==='average'?'Медиана за 7 дней: ':'Рыночная цена: '}<b><Flower value={prices?.[def.name]}/></b></span>{econ.options.saleMode==='average'&&<span>Последняя продажа сейчас: <b><Flower value={optimizerSalePrice(econ.market,def.name,'sale')}/></b></span>}</div>
   <div className="gcm-active-effects"><h4>Учитываемые бонусы ({model.effects.length})</h4><AppliedMechanicEffects effects={model.effects} preview={4}/></div>
  </section>}
  <div className="gcm-grow-prng-view" hidden={tab!=='prng'}><PrngForecastPanel entry={{id:family+':'+def.name,group:family,name:def.name,count}} setup={setup} market={econ.market} options={econ.options} snapshot={s} period={period} scenario={scenario}/></div>
  {tab==='catalog'&&<section className="gcm-panel"><div className="gcm-head"><h3>Сравнение культур</h3><span>На одном участке за сутки</span></div><div className="gcm-catalog-tools"><input className="gcm-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Найти культуру"/><label className="gcm-checkbox"><input type="checkbox" checked={onlySeason} onChange={e=>setOnlySeason(e.target.checked)}/> Только {seasonLabels[setup.season]??'сезон'}</label><label className="gcm-field"><span>Сортировка</span><select aria-label="Сортировка культур" value={sortBy} onChange={e=>setSortBy(e.target.value as typeof sortBy)}><option value="default">По культуре</option><option value="profit">По прибыли</option><option value="roi">По рентабельности</option><option value="time">По времени</option></select></label></div><p className="gcm-muted">Выбери культуру, чтобы открыть калькулятор. Время и урожай учитывают текущие настройки; цена реализации, график и рестоки общие с калькулятором фермы. Прибыль рассчитана за 24 ч с одного участка. Рентабельность = чистая прибыль / затраты × 100%. При нулевых затратах процент не определён.</p><div className="farm-table-scroll"><table className="farm-table gcm-table gcm-culture-table"><thead><tr><th>Культура / сезон</th><th>Семена</th><th>Время роста</th><th>{family==='crop'?'С 1 грядки / сбор':family==='fruit'?'С 1 растения / сбор':'С 1 горшка / сбор'}</th><th>Среднее с шансами</th><th>Цена</th><th>Прибыль/сутки</th><th>Рентабельность</th></tr></thead><tbody>{rows.map(({d,m,price,profit,roi})=><tr key={d.name} className={def.name===d.name?'gcm-selected':''}><td><button className="gcm-crop-select" type="button" onClick={()=>choose(d.name)}>{icon(d.name)&&<img src={icon(d.name)} alt=""/>}<span>{name(d.name)}<small>{seasonText(d)} · ур. {d.level}</small></span></button></td><td>{num(m.seedPrice*m.seedsPerPlant,4)} монет</td><td><b>{hours(m.hours)}</b>{d.hours!==m.hours&&<small>База: {hours(d.hours)}</small>}</td><td><strong>{num(m.normal,4)} шт.</strong></td><td>{num(m.expected,4)} шт.</td><td><Flower value={price}/>{econ.options.saleMode==='average'&&<small>Сейчас: <Flower value={optimizerSalePrice(econ.market,d.name,'sale')}/></small>}</td><td><Flower value={profit}/></td><td className={roi.free||(roi.percent??0)>0?'gcm-roi-positive':(roi.percent??0)<0?'gcm-roi-negative':''}><b>{roiText(roi)}</b></td></tr>)}</tbody></table>{!rows.length&&<p className="gcm-muted">Культуры не найдены.</p>}</div></section>}
  <dialog ref={picker} className="gcm-picker-dialog" aria-labelledby={pickerTitle} onClick={e=>{if(e.target===picker.current)picker.current?.close();}}>
   <div className="gcm-picker-shell"><header className="gcm-picker-header"><div><h3 id={pickerTitle}>Выбрать культуру</h3><p>Доход с {family==='crop'?'одной грядки':family==='fruit'?'одного растения':'одного горшка'} за сутки · текущие бонусы и цены</p></div><button type="button" className="gc-btn-secondary gcm-picker-close" aria-label="Закрыть выбор культуры" onClick={()=>picker.current?.close()}>×</button></header>
   <div className="gcm-picker-controls"><input ref={pickerSearch} className="gcm-search" type="search" aria-label="Найти культуру" placeholder="Поиск по названию" value={pickerQuery} onChange={e=>setPickerQuery(e.target.value)}/><label className="gcm-field"><span>Сортировка</span><select value={pickerSort} onChange={e=>setPickerSort(e.target.value as GrowSort)}><option value="profit">По прибыли</option><option value="roi">По рентабельности</option><option value="time">По времени роста</option><option value="default">По культуре</option></select></label></div>
   <nav className="gcm-picker-filters" aria-label="Доступность культур"><button type="button" aria-pressed={pickerFilter==='available'} onClick={()=>setPickerFilter('available')}>Доступно · {seasonLabels[setup.season]} <small>{allRows.filter(r=>available(r.d)).length}</small></button><button type="button" aria-pressed={pickerFilter==='all'} onClick={()=>setPickerFilter('all')}>Все <small>{defs.length}</small></button>{plantedCounts.size>0&&<button type="button" aria-pressed={pickerFilter==='planted'} onClick={()=>setPickerFilter('planted')}>На ферме <small>{plantedCounts.size}</small></button>}</nav>
   <div className="gcm-picker-scroll"><div className="gcm-picker-grid">{pickerRows.map(({d,m,profit,roi})=>{
    const active=d.name===def.name,plantedCount=plantedCounts.get(d.name),unavailable=!available(d);
    const info=d.limited?seasonText(d):!d.season.includes(setup.season)?'Не сезон':!econ.options.ascended&&econ.options.level!==null&&d.level>econ.options.level?'Нужен уровень '+d.level:seasonText(d);
    return <button type="button" key={d.name} className="gcm-picker-card" data-selected={active} data-unavailable={unavailable} aria-pressed={active} onClick={()=>{choose(d.name);picker.current?.close();}}><span className="gcm-picker-card-head">{icon(d.name)&&<img src={icon(d.name)} alt=""/>}<span><b>{name(d.name)}</b><small>{info}</small></span>{active&&<i aria-label="Выбрано">✓</i>}</span><span className="gcm-picker-card-meta"><small>{hours(m.hours)} · {num(m.expected,3)} шт./сбор</small>{plantedCount!=null&&<small className="gcm-picker-planted">На ферме ×{plantedCount}</small>}</span><span className="gcm-picker-card-profit"><span><small>Прибыль / сут.</small><b className={profit!==null&&profit<0?'gcm-roi-negative':profit!==null&&profit>0?'gcm-roi-positive':''}><Flower value={profit}/></b></span><span className="gcm-picker-roi"><small>Рентаб.</small><b className={roi.free||(roi.percent??0)>0?'gcm-roi-positive':(roi.percent??0)<0?'gcm-roi-negative':''}>{roiText(roi)}</b></span></span></button>;
   })}</div>{!pickerRows.length&&<p className="gcm-picker-empty">Культуры не найдены. Проверьте поисковый запрос или выберите «Все».</p>}</div>
   <footer className="gcm-picker-footer"><small>{pickerRows.length} из {defs.length} · «Все» включает культуры для гипотетического расчёта</small><button type="button" className="gc-btn-secondary" onClick={()=>picker.current?.close()}>Готово</button></footer></div>
  </dialog>
 </div>;
}
export const CropsReference=()=> <GrowReference family="crop"/>;
export const FruitsReference=()=> <GrowReference family="fruit"/>;
export const GreenhouseReference=()=> <GrowReference family="greenhouse"/>;
const MINING:MiningName[]=['Wood','Stone','Iron','Gold','Crimstone'];
const MINING_LABEL:Record<MiningName,string>={Wood:'Древесина',Stone:'Камень',Iron:'Железо',Gold:'Золото',Crimstone:'Кримстоун'};
const MINING_ICON:Record<MiningName,string>={Wood:TOOL_RESOURCE_ICONS.Wood,Stone:TOOL_RESOURCE_ICONS.Stone,Iron:TOOL_RESOURCE_ICONS.Iron,Gold:TOOL_RESOURCE_ICONS.Gold,Crimstone:TOOL_RESOURCE_ICONS.Crimstone};
type MineConfig={real:boolean;count:number;tier:number;area:number;bud:number|null};
function miningConfig(s?:FarmCalculatorSnapshot):Record<MiningName,MineConfig>{
 return Object.fromEntries(MINING.map(n=>{const r=s?.economy?.production.find(x=>x.name===n),tiers=r?.boosts.tiers??[];return [n,{real:!!r&&r.nodes>0&&tiers.reduce((a,t)=>a+t.count,0)===r.nodes,count:r?.nodes??1,tier:1,area:0,bud:null}];})) as Record<MiningName,MineConfig>;
}
function miningPlan(n:MiningName,c:MineConfig,s:FarmCalculatorSnapshot|null):PlanEntry{
 const r=s?.economy?.production.find(x=>x.name===n),valid=c.real&&r&&r.nodes>0&&r.boosts.tiers.reduce((a,t)=>a+t.count,0)===r.nodes;
 const tier=n==='Crimstone'?1:c.tier,count=valid?r.nodes:c.count,area=n==='Wood'||n==='Crimstone'?0:c.area;
 return {id:'mine:'+n,group:'mining',name:n,count,budOverride:c.bud,tiers:valid?r.boosts.tiers.map(t=>({tier:t.tier,multiplier:t.multiplier,count:t.count,areaBonus:t.areaBonus})):[{tier,multiplier:[1,4,16][tier-1],count,areaBonus:area}]};
}
export function MiningReference(){
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup(),econ=useResourceEconomics(),now=useNow();
 const [resource,setResource]=useState<MiningName>('Wood'),[config,setConfig]=useFarmSetting('mining-income-settings',miningConfig(),miningConfig);
 const islandBonus=econ.options.volcano;
 const [tab,setTab]=useState<'calc'|'catalog'>('calc');
 const c=config[resource],entry=miningPlan(resource,c,s),count=entry.count,opts={...econ.options,volcano:islandBonus};
 const correct=miningScenario(setup,resource,islandBonus,c.bud);
 const relevant=relevantMining(setup,resource,islandBonus,c.bud);
 const row=evaluatePortfolio([entry],setup,econ.market,opts).rows[0];
 const streak=resource==='Crimstone'&&opts.schedule?scheduledCrimstoneRate(correct.normalHours,opts.visits,opts.schedule,correct.instantChance):null;
 const tiers=(entry.tiers??[]).map(t=>{const x=miningTier(correct,resource,t.tier,t.multiplier,t.areaBonus);return {...x,count:t.count,expected:streak&&x.fifth!==null?x.normal+(x.fifth-x.normal)*streak.fifthFraction:x.expected};});
 const real=s?.economy?.production.find(x=>x.name===resource),canReal=!!real&&real.nodes>0&&real.boosts.tiers.reduce((a,t)=>a+t.count,0)===real.nodes;
 const tool=TOOLS.find(t=>t.name===MINING_TOOLS[resource])!,rawToolBoosts=mechanicToolBoosts(setup),toolCost=optimizerToolCost(tool.name,setup,econ.market,opts);
 const totalPerHarvest=tiers.reduce((n,t)=>n+t.normal*t.count,0),expectedHarvest=tiers.reduce((n,t)=>n+t.expected*t.count,0);
 const compare=MINING.map(n=>{const e=miningPlan(n,config[n],s),row=evaluatePortfolio([e],setup,econ.market,opts).rows[0],own=row?compareOwnUse(periodOwnUseInput(row,econ.period,opts.coinRate),econ.market,opts.saleMode):null;return {n,e,row,own};}).sort((a,b)=>(b.row?.net??-Infinity)-(a.row?.net??-Infinity));
 const patch=(p:Partial<MineConfig>)=>setConfig(x=>({...x,[resource]:{...x[resource],...p}}));
 const choose=(n:MiningName)=>{setResource(n);setTab('calc');};
 const costEffects=['Foreman Beaver','Quarry','Crimstone Spikes Hair','Logger','Artist',"Feller's Discount",'Frugal Miner'].flatMap(n=>{
  const active=setup.items.includes(n)||setup.badges.includes(n)||mechanicRank(setup,n)>0;if(!active||!relevant.has(n))return [];
  const without={...setup,items:setup.items.filter(x=>x!==n),badges:setup.badges.filter(x=>x!==n),skills:{...setup.skills,[n]:0}};
  const a=miningToolSignature(setup,resource),b=miningToolSignature(without,resource);
  if(a.uses===b.uses&&a.coins===b.coins)return [];
  return [{name:n,kind:'cost',value:a.uses<b.uses?'−'+num(b.uses-a.uses,4)+' инстр. (баз. нода)':'−'+num(b.coins-a.coins,4)+' монет (баз. нода)'}];
 });
 return <div className="gcm-root">
 {s?.economy&&<section className="gcm-panel gcm-existing"><div className="gcm-head"><h3>Сейчас на ферме</h3><span>Выберите ресурс</span></div><div className="gcm-current-grid">{MINING.map(n=>{const r=s.economy?.production.find(x=>x.name===n);const timers=s.readiness?.timers.filter(t=>t.name===n&&t.group==='mining')??[],ready=timers.filter(t=>t.at!==null&&t.at<=now).reduce((a,t)=>a+t.count,0);return <button key={n} type="button" className={'gcm-current-card '+(n===resource?'gcm-current-selected':'')} onClick={()=>choose(n)}><img src={MINING_ICON[n]} alt=""/><span><strong>{MINING_LABEL[n]} ×{r?.nodes??0}</strong><small>{ready} готово · {r?.boosts.tiers.map(t=>'ур. '+t.tier+' ×'+t.count).join(', ')||'нет нод'}</small></span></button>;})}</div></section>}
 <div className="gcm-tabs" role="group" aria-label="Вид справочника"><button type="button" aria-pressed={tab==='calc'} onClick={()=>setTab('calc')}>Калькулятор</button><button type="button" aria-pressed={tab==='catalog'} onClick={()=>setTab('catalog')}>Все ресурсы (5)</button></div>
 {tab==='calc'?<>
 <section className="gcm-panel gcm-grow-main"><div className="gcm-head"><div><p className="farm-kicker">01 · Выбор ресурса</p><h3>Добыча ресурсов</h3></div><span>Один сбор и доход за период</span></div>
 <div className="gcm-grow-select"><div className="gcm-grow-culture"><img src={MINING_ICON[resource]} alt=""/><label className="gcm-field"><span>Что добываем?</span><select value={resource} onChange={e=>choose(e.target.value as MiningName)}>{MINING.map(n=><option key={n} value={n}>{MINING_LABEL[n]}</option>)}</select></label></div><label className="gcm-field"><span>Уровни нод</span><select value={c.real&&canReal?'real':'manual'} onChange={e=>patch({real:e.target.value==='real'})}>{canReal&&<option value="real">Как на ферме</option>}<option value="manual">Один выбранный уровень</option></select></label>{c.real&&canReal?<div className="gcm-field"><span>Количество нод</span><strong>{count} на ферме</strong></div>:<Field label="Количество нод" value={c.count} set={v=>patch({count:Math.floor(v)})} max={1000}/>}</div>
 {!(c.real&&canReal)&&<div className="gcm-controls"><label className="gcm-field"><span>Уровень ноды</span><select value={resource==='Crimstone'?1:c.tier} disabled={resource==='Crimstone'} onChange={e=>patch({tier:Number(e.target.value)})}>{[1,2,3].map(n=><option key={n} value={n}>{n}</option>)}</select></label>{resource!=='Wood'&&resource!=='Crimstone'&&<Field label="Доп. AoE черепах" value={c.area} set={v=>patch({area:v})} max={.6} step={.1}/>}</div>}

 <SetupEditor setup={setup} set={setSetup} items={MINING_ITEMS} skills={MINING_SKILLS} badges={MINING_BADGES} relevant={relevant} subject={MINING_LABEL[resource]} scopeLabel="Для этого ресурса"/>
 <details className="gcm-adjust"><summary>Дополнительные условия расчёта</summary><div className="gcm-controls"><label className="gcm-field"><span>Bud — прибавка вручную</span><input type="number" min={0} step={.05} placeholder="Автоматически" value={c.bud??''} onChange={e=>patch({bud:e.target.value===''?null:clamp(Number(e.target.value),0,100)})}/></label></div><p className="gcm-muted">На ферме учитываются известные зоны черепах, в ручном режиме можно задать их самостоятельно. Временные усиления и погода не учитываются.</p></details>
 </section>
 <section className="gcm-panel gcm-grow-results"><div className="gcm-head"><div><p className="farm-kicker">02 · Один сбор</p><h3>Добыча с бонусами</h3></div><span>{c.real&&canReal?'Реальные уровни и AoE':'Выбранный уровень нод'}</span></div>
 <div className="gcm-harvest-grid"><Metric label="Восстановление ноды" value={hours(correct.normalHours)} detail={correct.instantChance?num(correct.instantChance)+'% шанс мгновенного восстановления':'Без временных усилений'}/><Metric label={tiers.length>1?'С 1 ноды (по уровням)':'С 1 ноды за сбор'} value={count>0?num(totalPerHarvest/count,4)+' шт.':'—'} detail={count>0?'Среднее с шансами: '+num(expectedHarvest/count,4):'Нет нод'}/><Metric label={count===1?'С одной ноды':'Со всех '+num(count,0)+' нод'} value={num(totalPerHarvest,4)+' шт.'} detail={'Среднее с шансами: '+num(expectedHarvest,4)}/></div>
 <div className="gcm-harvest-detail"><span>Инструмент: <b><img className="gcm-mini-icon" src={tool.icon} alt=""/> {tool.labelRu}</b></span><span>Цена 1 инструмента: <b><ResourceMoney value={toolCost}/></b></span><span>Покупка: <b>{num(toolUnitPrice(tool,rawToolBoosts),4)} монет</b>{Object.entries(toolIngredients(tool,rawToolBoosts)).map(([n,q])=><span key={n}> · {n} ×{q}</span>)}</span><span>Рыночная цена: <b><MarketPrice market={econ.market} resource={resource} mode={econ.options.saleMode}/></b></span></div>
 <div className="gcm-tier-grid">{tiers.map((t,i)=><div className="gcm-tier-card" key={i}><strong>Уровень {t.tier} · {t.count} шт.</strong><small>Без шансов: <b>{num(t.normal,4)} шт.</b> / ноду</small><small>Среднее: <b>{num(t.expected,4)} шт.</b> / ноду</small>{t.fifth!==null&&<small>Пятый сбор: {num(t.fifth,4)} шт.{streak?' · доля пятых: '+num(streak.fifthFraction*100,1)+'%':''}</small>}<small>Инструменты: {num(miningToolSignature(setup,resource,t.multiplier).uses,4)} / сбор ноды{t.areaBonus>0?' · AoE +'+num(t.areaBonus):''}</small></div>)}</div>
 <div className="gcm-active-effects"><h4>Учитываемые бонусы и базовые эффекты</h4><AppliedMechanicEffects effects={[...correct.effects,...costEffects]} preview={4}/></div></section>
 <DailyEconomics state={econ} row={row} resource={resource} note="Доход рассчитан по фактическим уровням или указанному сценарию. Все списываемые инструменты учитываются по себестоимости. Мгновенное восстановление и случайные бонусы включены как средние; фактический результат смотри в прогнозе PRNG ниже."/>
 <PrngForecastPanel entry={entry} setup={setup} market={econ.market} options={opts} snapshot={s} period={econ.period}/>
 </>:<section className="gcm-panel"><div className="gcm-head"><h3>Сравнение добычи</h3><span>Одинаковые цены, комиссия, заходы</span></div><p className="gcm-muted">С 1 ноды — среднее по уровням текущего плана. Прибыль включает инструменты. Выберите ресурс для подробного расчёта.</p><div className="farm-table-scroll"><table className="farm-table gcm-table gcm-income-table"><thead><tr><th>Ресурс / нод</th><th>С 1 ноды</th><th>Средний полный сбор</th><th>Добыча за период</th><th>Расходы</th><th>Прибыль от продажи</th><th>Экономия для себя</th></tr></thead><tbody>{compare.map(({n,e,row:r,own})=><tr key={n}><td><button className="gcm-crop-select" type="button" onClick={()=>choose(n)}><img src={MINING_ICON[n]} alt=""/><span>{MINING_LABEL[n]}<small> ×{e.count}</small></span></button></td><td>{num(r?.perUnit,4)}<small>Среднее {num(r?.expectedPerUnit,4)}</small></td><td>{num(r?.expectedPerUnit!=null?r.expectedPerUnit*e.count:null,4)}</td><td>{num(r?.perDay!=null?r.perDay*econ.period/24:null,4)}</td><td><ResourceMoney value={r?.cost!=null?r.cost*econ.period/24:null}/></td><td><ResourceMoney value={r?.net!=null?r.net*econ.period/24:null}/>{r?.net!=null&&e.count>0&&<small>С 1: <ResourceMoney value={r.net*econ.period/24/e.count}/></small>}</td><td><ResourceMoney value={own?.savings}/>{own?.savings!=null&&<small>{own.savings>=0?'Добыть выгоднее':'Купить выгоднее'}</small>}</td></tr>)}</tbody></table></div></section>}
 </div>;
}
export function SaltReference(){
 const s=useSelectedSnapshot(),now=useNow(),[setup,setSetup]=useSetup(),econ=useResourceEconomics(),[level,setLevel]=useFarmSetting('salt-level',4,d=>d.mechanics.saltLevel);
 const model=saltModel(setup,level);
 const rakeCoin=saltRakeCoins(setup),relevant=relevantSalt(setup,level);
 const saltRow=evaluatePortfolio([{id:'salt',group:'salt',name:'Salt',count:model.nodes}],setup,econ.market,{...econ.options,saltLevel:level}).rows[0];
 return <div className="gcm-root"><section className="gcm-panel"><div className="gcm-head"><h3>Соль и заряды</h3><span>Восстановление и стоимость развития</span></div><div className="gcm-controls"><label className="gcm-field"><span>Уровень соляной фермы</span><select value={level} onChange={e=>setLevel(Number(e.target.value))}>{[0,1,2,3,4].map(v=><option key={v} value={v}>{v} · {SALT_NODES[v]} нод</option>)}</select></label><Field label="Salt Sculpture" value={setup.sculpture} set={v=>setSetup(x=>({...x,sculpture:Math.round(v)}))} max={6}/></div>
 <SetupEditor setup={setup} set={setSetup} items={SALT_ITEMS} skills={SALT_SKILLS} badges={['Artist']} relevant={relevant} subject="Соляная ферма" scopeLabel="Для соли"/>
 <div className="gcm-metrics"><Metric label="Соль за заряд" value={num(model.perRake)} detail={'Грабли: '+num(rakeCoin)+' монет + 3 Wood'}/><Metric label="Один заряд" value={hours(model.hours)}/><Metric label="Макс. запас" value={num(model.maxStored)} detail={'Полный сбор '+num(model.fullYield)+' соли'}/><Metric label="Соль / 24 ч без простоев" value={num(model.perDay)} detail={'Sea Blessed '+num(model.seaBlessedChance)+'% (4 ноды)'}/></div>
 {s&&s.mechanics.salts.length>0&&<div className="gcm-chips">{s.mechanics.salts.map((x,i)=><span key={i}>Нода {i+1}: <b>{num(storedSalt(x.stored,x.nextAt,now,model.hours,model.maxCharges),0)} / {model.maxCharges}</b></span>)}</div>}
 <p className="gcm-muted">Заряды по текущему сценарию; Sea Blessed — отдельный случайный эффект, не прибавлен к суточному среднему. Не учтены изменения бустов после снимка. VIP главы Salt Awakening сейчас не применяется.</p></section>
 <DailyEconomics state={econ} row={saltRow} resource="Salt" note="Учитываются восстановление зарядов, ёмкость, частота заходов и себестоимость граблей. Случайное восстановление Sea Blessed не прибавлено к среднему: ниже есть прогноз по счётчику."/>
 <PrngForecastPanel entry={{id:'salt',group:'salt',name:'Salt',count:model.nodes}} setup={setup} market={econ.market} options={{...econ.options,saltLevel:level}} snapshot={s} period={econ.period}/>
 <section className="gcm-panel"><h3>Расширение соляной фермы</h3><div className="farm-table-scroll"><table className="farm-table gcm-table"><thead><tr><th>Уровень</th><th>Нод</th><th>Монеты</th><th>Ресурсы</th></tr></thead><tbody>{SALT_FARM_COSTS.map(x=><tr key={x.level}><td>{x.level}</td><td>{SALT_NODES[x.level]}</td><td>{num(x.coins)}</td><td>{Object.entries(x.items).map(([n,v])=>n+' ×'+v).join(' · ')}</td></tr>)}</tbody></table></div><h3>Salt Sculpture</h3><div className="farm-table-scroll"><table className="farm-table gcm-table"><thead><tr><th>Уровень</th><th>Монеты</th><th>Ингредиенты</th></tr></thead><tbody>{SALT_SCULPTURE_COSTS.map(x=><tr key={x.level}><td>{x.level}</td><td>{num(x.coins)}</td><td>{Object.entries(x.items).map(([n,v])=>n+' ×'+v).join(' · ')}</td></tr>)}</tbody></table></div></section></div>;
}
export function HoneyReference(){
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup(),econ=useResourceEconomics(),[count,setCount]=useFarmSetting('hive-count',1,d=>d.mechanics.hives.length);
 const duty=econ.options.honeyDuty*100;
 const model=honeyModel(setup,count,duty/100),relevant=relevantHoney(setup,count,duty/100);
 const honeyRow=evaluatePortfolio([{id:'honey',group:'honey',name:'Honey',count}],setup,econ.market,econ.options).rows[0];
 return <div className="gcm-root"><section className="gcm-panel"><div className="gcm-head"><h3>Мёд и опыление</h3><span>Продуктивность при наличии растущих цветов</span></div><div className="gcm-controls"><Field label="Ульев" value={count} set={setCount} max={100}/><div className="gcm-field"><span>Опыление</span><strong>{num(duty)}%</strong></div></div>
 <SetupEditor setup={setup} set={setSetup} items={HONEY_ITEMS} skills={HONEY_SKILLS} relevant={relevant} subject="Мёд и опыление" scopeLabel="Для мёда"/>
 <div className="gcm-metrics"><Metric label="Скорость производства" value={'×'+num(model.rate)}/><Metric label="Заполнение улья" value={hours(model.hours)} detail="При непрерывном опылении"/><Metric label="Мёд за полный улей" value={num(model.yieldPerHive,4)}/><Metric label="Потенциал без простоев / сутки" value={num(model.daily,4)}/></div>
 {s&&<div className="gcm-chips">{s.mechanics.hives.map((h,i)=><span key={i}>Улей {i+1}: <b>{num(h.produced===null?null:100*h.produced,1)}%</b> · цветы {h.attached}{h.swarm?' · рой':''}</span>)}</div>}
 <p className="gcm-muted">Заполнение ульев из сохранённого состояния. Расчёт не прогнозирует автоматическое перераспределение цветов, миграцию и погоду. <a href="/codex/flowers-and-honey-guide">Гайд по цветам и мёду</a>.</p></section><DailyEconomics state={econ} row={honeyRow} resource="Honey" note="Мёд считается при заданной доле времени с цветами. Если стоимость цветов равна нулю, расходы на их выращивание не вычитаются; при необходимости укажите их в общих условиях расчёта. Не прогнозируем перераспределение опыления."/></div>;
}
export function MachineReference(){
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup(),econ=useResourceEconomics(),[crop,setCrop]=useFarmSetting('machine-crop',MACHINE_CROPS[0].name,d=>MACHINE_CROPS.some(c=>c.name===d.mechanics.machine.queue[0]?.crop)?d.mechanics.machine.queue[0].crop:MACHINE_CROPS[0].name),[seeds,setSeeds]=useFarmSetting('machine-batch',100,d=>d.mechanics.machine.queue[0]?.seedCount??100),[machines,setMachines]=useFarmSetting('machine-number',1,d=>d.mechanics.machine.placed);
 const d=MACHINE_CROPS.find(r=>r.name===crop)??MACHINE_CROPS[0],m=machineModel(setup,d,seeds);
 const machineRow=evaluatePortfolio([{id:'machine',group:'machine',name:d.name,count:machines,batchSize:seeds}],setup,econ.market,econ.options).rows[0];
 const items=['Groovy Gramophone',...CROP_ITEMS],skills=[...MACHINE_SKILLS,...CROP_SKILLS],badges=['Artist','Coder'],relevant=relevantMachine(setup,d,seeds,items,skills,badges);
 return <div className="gcm-root"><section className="gcm-panel"><div className="gcm-head"><h3>Crop Machine · машина урожая</h3><span>Партия, расход топлива и выход</span></div><div className="gcm-controls"><label className="gcm-field"><span>Культура</span><select value={crop} onChange={e=>setCrop(e.target.value)}>{MACHINE_CROPS.map(r=><option key={r.name} value={r.name}>{name(r.name)}</option>)}</select></label><Field label="Семян в партии" value={seeds} set={v=>setSeeds(Math.floor(v))} min={1} max={10000}/><Field label="Количество машин" value={machines} set={v=>setMachines(Math.floor(v))} min={0} max={100}/></div><SetupEditor setup={setup} set={setSetup} items={items} skills={skills} badges={badges} relevant={relevant} subject={'Crop Machine · '+name(d.name)} scopeLabel="Для этой партии"/>
 {!m.allowed&&<p className="gcm-warning">Для этой культуры требуется навык {m.rule??'расширения машины'}.</p>}
 <div className="gcm-metrics"><Metric label="Грядок машины" value={m.plotCount} detail={m.queueSize+' партий в очереди'}/><Metric label="Время партии" value={hours(m.hours)}/><Metric label="Топливо" value={num(m.totalOil,3)+' Oil'} detail={num(m.oilPerHour,3)+' Oil/ч · бак '+num(m.tankOil,2)}/><Metric label="Средний урожай" value={num(m.output,4)} detail={num(m.seedCoins)+' монет за семена'}/></div>
 <FarmNeedsSummary resources={{[d.seed]:seeds,Oil:m.totalOil}} coins={0}/>
 {s&&<div className="farm-table-scroll"><table className="farm-table gcm-table"><thead><tr><th>Партия из снимка</th><th>Семян</th><th>Сохранённая готовность</th></tr></thead><tbody>{s.mechanics.machine.queue.map((q,i)=><tr key={i}><td>{name(q.crop)}</td><td>{num(q.seedCount,0)}</td><td>{q.readyAt?new Date(q.readyAt).toLocaleString('ru-RU',{timeZone:'UTC'})+' UTC':q.stalledAt?'Остановится без нефти':'Нет точного времени'}</td></tr>)}{!s.mechanics.machine.queue.length&&<tr><td colSpan={3}>Очередь пуста или машина не установлена.</td></tr>}</tbody></table></div>}
 <p className="gcm-muted">Партия рассчитывается по правилам машины, а не обычных грядок. Весь срок требует топлива; длинная партия может потребовать дозаправки. Не учтены временные ускорения, лимит семян зависит от фермы, проверяется в игре.</p></section><DailyEconomics state={econ} row={machineRow} resource={d.name} extra={<div><span>Стоимость одной партии ({seeds} семян)</span><b><ResourceMoney value={machineRow?.batchCost}/></b></div>} note="Себестоимость включает семена и нефть с учётом бонусов бурения. Средняя прибыль предполагает достаточную очередь партий и заправку по выбранному графику; простой машины снизит её."/><PrngForecastPanel entry={{id:'machine',group:'machine',name:d.name,count:machines,batchSize:seeds}} setup={setup} market={econ.market} options={econ.options} snapshot={s} period={econ.period}/> </div>;
}
export function OperationsReference(){
 const s=useSelectedSnapshot(),now=useNow();
 return <div className="gcm-root">{s?.operations&&s.readiness?<FarmOperationsPanel data={s.operations} readiness={s.readiness} now={now}/>:<section className="gcm-panel"><h3>Выберите ферму</h3><p className="gcm-muted">Введите Farm ID в настройках выше, чтобы увидеть персональные задания и остатки.</p></section>}<details className="gcm-panel gcm-adjust"><summary>Справочные материалы по заданиям</summary><div className="gcm-chips">{[['delivery','Доставки'],['daily-boxes','Ежедневные коробки'],['chore','Задания'],['bounty-board','Баунти'],['factions-guide','Фракции']].map(([slug,label])=><a className="gc-btn-secondary" key={slug} href={'/codex/'+slug}>{label}</a>)}</div></details></div>;
}
