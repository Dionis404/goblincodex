import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {useFarmCalculator,useFarmSetting} from '../FarmCalculatorContext';
import SetupEditor,{AppliedMechanicEffects} from './MechanicBoostEditor';
import FarmNeedsSummary from '../FarmNeedsSummary';
import {FlowerAmount} from '../ResourceIcon';
import {FarmNumericBonuses} from '../FarmDashboard';
import {FarmOperationsPanel} from '../FarmOperations';
import {PRODUCE,type ProduceFamily,type ProduceDef} from '../../lib/sfl-produce-data';
import {SELLABLES} from '../../lib/coinRate';
import {useCoinRate} from '../../lib/useCoinRate';
import {useItemPrices} from '../../lib/useItemPrices';
import {useOilPrice} from '../../lib/useOilPrice';
import {EMPTY_SETUP,EMPTY_SCENARIO,setupFromFarm,growModel,growPlan,mechanicRank,mechanicSkill,CROP_ITEMS,CROP_SKILLS,FRUIT_ITEMS,FRUIT_SKILLS,GREENHOUSE_ITEMS,GREENHOUSE_SKILLS,type MechanicSetup,type GrowScenario} from '../../lib/sfl-growing';
import {SALT_FARM_COSTS,SALT_SCULPTURE_COSTS,SALT_NODES,saltModel,storedSalt,honeyModel,machineModel,MACHINE_CROPS} from '../../lib/sfl-production';
import {miningBreakdown,miningTier,type MiningName} from '../../lib/farm-mining-boosts';
import {BUD_BOOST_CATEGORIES,computeBudCategoryValue} from '../../lib/budBoosts';
import { TOOLS,toolUnitPrice,NO_TOOL_BOOSTS,type SkillRank } from '../../lib/toolCosts';
import '../FarmExplorer.css';
import '../FarmInsights.css';
import './FarmMechanicSections.css';
const num=(n:number|null|undefined,d=2)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:d});
const hours=(h:number)=>{const total=Math.max(0,Math.round(h*3600));const d=Math.floor(total/86400),hr=Math.floor(total/3600)%24,m=Math.floor(total/60)%60,s=total%60;return [d?d+' д':'',hr?hr+' ч':'',m?m+' мин':'',!d&&!hr&&!m?s+' с':''].filter(Boolean).join(' ');};
const lang=new Map(SELLABLES.map(x=>[x.name,x]));
const name=(n:string)=>lang.get(n)?.labelRu??({'Saltwort':'Солерос','Crystal Leaf':'Кристальный лист'} as Record<string,string>)[n]??n;
const seasonLabels:Record<string,string>={spring:'Весна',summer:'Лето',autumn:'Осень',winter:'Зима'};
const icon=(n:string)=>lang.get(n)?.icon??(n==='Saltwort'?'/sprites/crops/saltwort/crop.png':undefined);
function useSelectedSnapshot(){const f=useFarmCalculator();return f?.selection.mode==='farm'?f.snapshot:null;}
function useNow(){const [now,setNow]=useState(Date.now());useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(t)},[]);return now;}
function useSetup(){return useFarmSetting('mechanics-global',EMPTY_SETUP,setupFromFarm);}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:min));
function Metric({label,value,detail}:{label:string;value:ReactNode;detail?:ReactNode}){return <div className="gcm-metric"><small>{label}</small><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>;}
function Flower({value}:{value:number|null|undefined}){return value==null?<>—</>:<FlowerAmount value={value}/>;}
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
function hasEffect(d:ProduceDef,setup:MechanicSetup,scenario:GrowScenario,n:string,kind:'item'|'skill'|'badge'){
 // Probe the same formula with and without the candidate; important conditional
 // effects are tested in the actual selected environment, not guessed from text.
 const source=kind==='item'?{items:[...new Set([...setup.items.filter(x=>x!==n),n])]}:kind==='skill'?{skills:{...setup.skills,[n]:1}}:{badges:[...new Set([...setup.badges,n])]};
 const neutral=kind==='item'?{items:setup.items.filter(x=>x!==n)}:kind==='skill'?{skills:{...setup.skills,[n]:0}}:{badges:setup.badges.filter(x=>x!==n)};
 const a=growModel(d,{...setup,...source},scenario),b=growModel(d,{...setup,...neutral},scenario);
 return ['normal','expected','hours','seedPrice','seedsPerPlant','oil','harvestMean'].some(k=>a[k as keyof typeof a]!==b[k as keyof typeof b]);
}
export function GrowReference({family}:{family:ProduceFamily}){
 const defs=useMemo(()=>PRODUCE.filter(d=>d.family===family),[family]);
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup();
 const [chosen,setChosen]=useFarmSetting('grow-choice-'+family,defs[0].name,d=>{const groups=family==='crop'?d.mechanics.crops:family==='fruit'?d.mechanics.fruits:d.mechanics.greenhouse;return groups.find(g=>defs.some(x=>x.name===g.name))?.name??defs[0].name;});
 const def=defs.find(x=>x.name===chosen)??defs[0];
 const [count,setCount]=useFarmSetting('grow-count-'+family+'-'+def.name,1,d=>{const m=d.mechanics,groups=family==='crop'?m.crops:family==='fruit'?m.fruits:m.greenhouse;return groups.find(g=>g.name===def.name)?.count??(family==='crop'?m.plotCount:family==='fruit'?m.fruitCount:m.potCount);});
 const [period,setPeriod]=useState(24),[scenario,setScenario]=useFarmSetting('grow-scenario-'+family,EMPTY_SCENARIO,()=>EMPTY_SCENARIO);
 const [tax,setTax]=useFarmSetting('grow-tax',0,d=>d.resourceFee==null?0:d.resourceFee*100);
 const [tab,setTab]=useState<'calc'|'catalog'>('calc'),[query,setQuery]=useState(''),[onlySeason,setOnlySeason]=useState(false),[sortBy,setSortBy]=useState<'default'|'profit'|'time'>('default');
 const prices=useItemPrices(defs.map(x=>x.name)),{rate}=useCoinRate(),oilPrice=useOilPrice();
 const effectiveOil=rate&&rate>0?(oilPrice??null):null;
 const model=growModel(def,setup,scenario),plan=growPlan(def,model,count,period,tax/100,prices?.[def.name]??null,rate??null,effectiveOil,scenario.extraCostFlower);
 const base=growModel(def,EMPTY_SETUP);
 const sourceItems=family==='crop'?CROP_ITEMS:family==='fruit'?FRUIT_ITEMS:GREENHOUSE_ITEMS,sourceSkills=family==='crop'?CROP_SKILLS:family==='fruit'?FRUIT_SKILLS:GREENHOUSE_SKILLS;
 const badgeNames=['Artist','Coder','Seed Specialist'];
 const relevant=useMemo(()=>new Set([...sourceItems.filter(n=>hasEffect(def,setup,scenario,n,'item')),...sourceSkills.filter(n=>hasEffect(def,setup,scenario,n,'skill')),...badgeNames.filter(n=>hasEffect(def,setup,scenario,n,'badge'))]),[def,setup,scenario,sourceItems,sourceSkills]);
 const rows=defs.filter(d=>(!onlySeason||isAvailable(d,setup.season))&&(!query||name(d.name).toLowerCase().includes(query.toLowerCase())||d.name.toLowerCase().includes(query.toLowerCase()))).map(d=>{const m=growModel(d,setup,scenario);return {d,m,price:prices?.[d.name],profit:growPlan(d,m,1,24,tax/100,prices?.[d.name]??null,rate??null,effectiveOil,scenario.extraCostFlower).margin};});
 if(sortBy==='profit')rows.sort((a,b)=>(b.profit??-Infinity)-(a.profit??-Infinity));else if(sortBy==='time')rows.sort((a,b)=>a.m.hours-b.m.hours);
 const condition=def.limited==='chapter'?'Семена доступны только во время события главы.':def.limited==='moon'?'Семена доступны во время полнолуния.':!isAvailable(def,setup.season)&&family!=='greenhouse'?'В выбранный сезон семена нельзя купить обычным способом.':'';
 function setScenarioField<K extends keyof GrowScenario>(key:K,value:GrowScenario[K]){setScenario(v=>({...v,[key]:value}));}
 const choose=(n:string)=>{if(defs.some(d=>d.name===n)){setChosen(n);setTab('calc');}};
 const units=family==='greenhouse'?'горшков':'участков';
 const title=family==='crop'?'Урожай':family==='fruit'?'Фрукты':'Теплица';
 return <div className="gcm-root">
  <CurrentGroups family={family} choose={choose}/>
  <div className="gcm-tabs" role="group" aria-label="Вид справочника"><button type="button" aria-pressed={tab==='calc'} onClick={()=>setTab('calc')}>Калькулятор</button><button type="button" aria-pressed={tab==='catalog'} onClick={()=>setTab('catalog')}>Все культуры ({defs.length})</button></div>
  {tab==='calc'?<>
  <section className="gcm-panel gcm-grow-main">
   <div className="gcm-head"><div><p className="farm-kicker">01 · Выбор культуры</p><h3>{title}</h3></div><span>Один урожай и доход за период</span></div>
   <div className="gcm-grow-select"><div className="gcm-grow-culture">{icon(def.name)&&<img src={icon(def.name)} alt=""/>}<label className="gcm-field"><span>Что выращиваем?</span><select value={def.name} onChange={e=>choose(e.target.value)}>{defs.map(d=><option value={d.name} key={d.name}>{name(d.name)}</option>)}</select></label></div><Field label={'Количество '+units} value={count} set={v=>setCount(Math.floor(v))} min={1} max={family==='greenhouse'?4:500}/><label className="gcm-field"><span>Период расчёта</span><select value={period} onChange={e=>setPeriod(Number(e.target.value))}>{[[1,'1 час'],[8,'8 часов'],[12,'12 часов'],[24,'24 часа'],[48,'2 дня'],[168,'7 дней']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
   <div className="gcm-culture-meta"><span>Уровень {def.level}</span><span>{seasonText(def)}</span><span>Базовое время: {hours(def.hours)}</span><span>Базовая цена: {num(def.seedPrice)} монет</span></div>
   {condition&&<p className="gcm-warning">{condition}</p>}{s?.level!=null&&s.level<def.level&&!s.ascension&&<p className="gcm-warning">Требуется уровень {def.level}; текущий уровень {s.level}.</p>}
   <div className="gcm-grow-settings"><SetupEditor setup={setup} set={setSetup} items={sourceItems} skills={sourceSkills} badges={badgeNames} relevant={relevant} subject={name(def.name)}/><label className="gcm-field"><span>Удобрение</span><select value={scenario.fertiliser} onChange={e=>setScenarioField('fertiliser',e.target.value)}>{FERTILISERS[family].map(v=><option key={v} value={v}>{v==='none'?'Без удобрения':v}</option>)}</select></label></div>
   <details className="gcm-adjust"><summary>Дополнительные условия расчёта</summary><div className="gcm-controls"><label className="gcm-field"><span>Сезон</span><select value={setup.season} onChange={e=>setSetup(x=>({...x,season:e.target.value}))}>{Object.entries(seasonLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label className="gcm-field"><span>Фракция</span><select value={setup.faction} onChange={e=>setSetup(x=>({...x,faction:e.target.value}))}><option value="">Не выбрана</option>{['goblins','bumpkins','sunflorians','nightshades'].map(x=><option key={x} value={x}>{x}</option>)}</select></label><Field label="Комиссия рынка (%)" value={tax} set={setTax} max={100} step={.1}/><Field label="Доп. затраты на посадку FLOWER" value={scenario.extraCostFlower} set={v=>setScenarioField('extraCostFlower',v)} max={1000} step={.01}/><Field label="Доп. урожай с участка (+ед.)" value={scenario.localYield} set={v=>setScenarioField('localYield',v)} min={-10} max={100} step={.1}/><Field label="Множитель времени" value={scenario.localTimeFactor} set={v=>setScenarioField('localTimeFactor',v)} min={.01} max={3} step={.05}/><label className="gcm-field"><span>Bud — прибавка вручную</span><input type="number" min={0} step={.05} placeholder="Автоматически" value={scenario.manualBudYield??''} onChange={e=>setScenarioField('manualBudYield',e.target.value===''?null:clamp(Number(e.target.value),0,100))}/></label><label className="gcm-field"><span>Bud — множитель времени</span><input type="number" min={.1} max={1} step={.05} placeholder="Автоматически" value={scenario.manualBudSpeed??''} onChange={e=>setScenarioField('manualBudSpeed',e.target.value===''?null:clamp(Number(e.target.value),.1,1))}/></label></div><p className="gcm-muted">Локальные бонусы, рой, погода и временные эффекты вводятся вручную. Эти значения не изменяют ферму в игре.</p></details>
  </section>
  <section className="gcm-panel gcm-grow-results"><div className="gcm-head"><div><p className="farm-kicker">02 · Один сбор</p><h3>Что получится с бонусами</h3></div><span>Постоянные бонусы</span></div>
   <div className="gcm-harvest-grid"><Metric label="Время роста" value={hours(model.hours)} detail={'Без бонусов: '+hours(base.hours)}/><Metric label="С одного участка" value={num(model.normal,4)+' шт.'} detail={'Среднее с шансами: '+num(model.expected,4)}/><Metric label={'Со всех '+count+' '+units} value={num(model.normal*count,4)+' шт.'} detail={'Среднее с шансами: '+num(model.expected*count,4)}/></div>
   <div className="gcm-harvest-detail"><span>Семена на одну посадку: <b>{num(model.seedPrice*model.seedsPerPlant,4)} монет</b></span>{family==='fruit'&&<span>Сборов с растения: <b>{model.harvestMin}–{model.harvestMax}</b></span>}{family==='greenhouse'&&<span>Нефть на посадку: <b>{num(model.oil)} ед.</b></span>}<span>Рыночная цена: <b><Flower value={prices?.[def.name]}/></b></span></div>
   <div className="gcm-active-effects"><h4>Учитываемые бонусы ({model.effects.length})</h4><AppliedMechanicEffects effects={model.effects} preview={4}/></div>
  </section>
  <section className="gcm-panel gcm-grow-profit"><div className="gcm-head"><div><p className="farm-kicker">03 · Доход и расходы</p><h3>Прогноз за {period} ч</h3></div><span>Среднее при непрерывной работе</span></div>
   <div className="gcm-profit-layout"><div className="gcm-profit-main"><small>Ориентировочная прибыль</small><strong><Flower value={plan.margin}/></strong><span>{plan.margin===null?'Нужны рыночные цены и курс монет':'После комиссии и затрат'}</span></div><div className="gcm-profit-lines"><div><span>Средний урожай</span><b>{num(plan.output)} шт.</b></div><div><span>Семена / расходы</span><b>{num(plan.seedCount)} шт. · {num(plan.coins)} монет{plan.oil?' · '+num(plan.oil)+' нефти':''}</b></div><div><span>Выручка до комиссии</span><b><Flower value={plan.gross}/></b></div><div><span>Выручка после комиссии ({num(tax)}%)</span><b><Flower value={plan.afterFee}/></b></div></div></div>
   <p className="gcm-muted">Дробные сборы — долгосрочное среднее, а не количество готовых грядок к указанному часу. Для фруктов цена семян распределена по средней серии сборов; нефть оценена по себестоимости. Прибыль не гарантирована.</p>
  </section>
  </>:<section className="gcm-panel"><div className="gcm-head"><h3>Сравнение культур</h3><span>На одном участке за сутки</span></div><div className="gcm-catalog-tools"><input className="gcm-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Найти культуру"/><label className="gcm-checkbox"><input type="checkbox" checked={onlySeason} onChange={e=>setOnlySeason(e.target.checked)}/> Только {seasonLabels[setup.season]??'сезон'}</label><label className="gcm-field"><span>Сортировка</span><select value={sortBy} onChange={e=>setSortBy(e.target.value as typeof sortBy)}><option value="default">По культуре</option><option value="profit">По прибыли</option><option value="time">По времени</option></select></label></div><p className="gcm-muted">Выбери культуру, чтобы открыть калькулятор. Время и урожай учитывают текущие настройки; цена — рыночный floor. Прибыль рассчитана за 24 ч с одного участка.</p><div className="farm-table-scroll"><table className="farm-table gcm-table gcm-culture-table"><thead><tr><th>Культура / сезон</th><th>Семена</th><th>Время роста</th><th>Средний сбор</th><th>Цена</th><th>Прибыль/сутки</th></tr></thead><tbody>{rows.map(({d,m,price,profit})=><tr key={d.name} className={def.name===d.name?'gcm-selected':''}><td><button className="gcm-crop-select" type="button" onClick={()=>choose(d.name)}>{icon(d.name)&&<img src={icon(d.name)} alt=""/>}<span>{name(d.name)}<small>{seasonText(d)} · ур. {d.level}</small></span></button></td><td>{num(m.seedPrice*m.seedsPerPlant,4)} монет</td><td><b>{hours(m.hours)}</b>{d.hours!==m.hours&&<small>База: {hours(d.hours)}</small>}</td><td>{num(m.expected,4)} шт.</td><td><Flower value={price}/></td><td><Flower value={profit}/></td></tr>)}</tbody></table>{!rows.length&&<p className="gcm-muted">Культуры не найдены.</p>}</div></section>}
 </div>;
}
export const CropsReference=()=> <GrowReference family="crop"/>;
export const FruitsReference=()=> <GrowReference family="fruit"/>;
export const GreenhouseReference=()=> <GrowReference family="greenhouse"/>;
const MINING:MiningName[]=['Wood','Stone','Iron','Gold','Crimstone'];
const MINING_LABEL:Record<MiningName,string>={Wood:'Древесина',Stone:'Камень',Iron:'Железо',Gold:'Золото',Crimstone:'Кримстоун'};
const M_ITEMS=['Foreman Beaver','Apprentice Beaver','Woody the Beaver','Wood Nymph Wendy','Tiki Totem','Squirrel','Rock Golem','Tunnel Mole','Stone Beetle','Rocky the Mole','Radiant Ray','Iron Idol','Iron Beetle','Nugget','Gilded Swordfish','Gold Beetle','Pickaxe Shark','Crimson Carp','Crim Peckster','Crimstone Armor','Crimstone Hammer','Mushroom Chicken','Crimstone Clam','Crimstone Amulet','Bumpkin Shield','Goblin Shield','Nightshade Shield','Sunflorian Shield'];
const M_SKILLS=["Lumberjack's Extra",'Tough Tree','Tree Charge','Tree Turnaround',"Rock'N'Roll",'Rocky Favor','Ferrous Favor','Iron Bumpkin','Golden Touch','Speed Miner','Iron Hustle','Midas Sprint','Midas Rush','Fire Kissed','Fireside Alchemist'];
export function MiningReference(){
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup();
 const [resource,setResource]=useState<MiningName>('Wood'),[tier,setTier]=useState(1),[count,setCount]=useFarmSetting('mining-count-'+resource,1,d=>d.economy?.production.find(r=>r.name===resource)?.nodes??1),[area,setArea]=useState(0),[islandBonus,setIslandBonus]=useFarmSetting('mining-volcano',false,d=>['volcano','swamp','spooky','crystal','galaxy','marble'].includes(d.island));
 const [manualBud,setManualBud]=useState<number|null>(null);
 const bcat=BUD_BOOST_CATEGORIES.find(c=>c.key===resource.toLowerCase()&&c.kind==='yield');
 const shield=({bumpkins:'Bumpkin Shield',goblins:'Goblin Shield',nightshades:'Nightshade Shield',sunflorians:'Sunflorian Shield'} as Record<string,string>)[setup.faction];
 const correct=miningBreakdown(resource,{has:n=>setup.items.includes(n),worn:n=>setup.items.includes(n),owns:n=>setup.badges.includes(n),skill:(n,f)=>mechanicSkill(setup,n,f),bud:()=>manualBud??(bcat?Math.max(0,...setup.buds.map(b=>computeBudCategoryValue(b,bcat))):0),shieldName:shield&&setup.items.includes(shield)?shield:null,volcano:islandBonus});
 const t=miningTier(correct,resource,resource==='Crimstone'?1:tier,resource==='Crimstone'?1:[1,4,16][tier-1],resource==='Wood'||resource==='Crimstone'?0:area);
 const perDay=24/correct.meanHours*t.expected*count;
 return <div className="gcm-root">{s?.economy&&<FarmNumericBonuses economy={s.economy}/>}
 <section className="gcm-panel"><div className="gcm-head"><h3>Сценарий добычи</h3><span>Те же формулы, что в обзоре. Настраивается вручную.</span></div>
 <div className="gcm-controls"><label className="gcm-field"><span>Ресурс</span><select value={resource} onChange={e=>setResource(e.target.value as MiningName)}>{MINING.map(n=><option key={n} value={n}>{MINING_LABEL[n]}</option>)}</select></label><label className="gcm-field"><span>Уровень ноды</span><select value={resource==='Crimstone'?1:tier} disabled={resource==='Crimstone'} onChange={e=>setTier(Number(e.target.value))}>{[1,2,3].map(n=><option key={n} value={n}>{n}</option>)}</select></label><Field label="Количество нод" value={count} set={setCount} max={1000}/><label className="gcm-field"><span>Фракция</span><select value={setup.faction} onChange={e=>setSetup(x=>({...x,faction:e.target.value}))}><option value="">Не выбрана</option>{['goblins','bumpkins','sunflorians','nightshades'].map(x=><option key={x} value={x}>{x}</option>)}</select></label></div>
 <label className="gcm-checkbox"><input type="checkbox" checked={islandBonus} onChange={e=>setIslandBonus(e.target.checked)}/> Вулкан или более поздний остров</label>
 <SetupEditor setup={setup} set={setSetup} items={M_ITEMS} skills={M_SKILLS} badges={['Discord Mod','Lumberjack','Prospector','Gold Rush']}/>
 <div className="gcm-controls"><Field label="AoE черепах перед множителем" value={area} set={setArea} max={.6} step={.1}/><label className="gcm-field"><span>Bud — прибавка вручную</span><input type="number" min={0} step={.05} placeholder="Автоматически" value={manualBud??''} onChange={e=>setManualBud(e.target.value===''?null:clamp(Number(e.target.value),0,100))}/></label></div>
 <div className="gcm-metrics"><Metric label="Без случайных эффектов" value={num(t.normal,4)}/><Metric label="Средний сбор" value={num(t.expected,4)} detail={'Базовое среднее '+num(t.expectedBase,4)}/><Metric label="Восстановление" value={hours(correct.normalHours)} detail={correct.instantChance?correct.instantChance+'% мгновенно':''}/><Metric label="Среднее за сутки" value={num(perDay)} detail="Сбор без простоев"/></div><details className="gcm-adjust"><summary>Учтённые эффекты</summary><AppliedMechanicEffects effects={correct.effects}/></details></section></div>;
}
const SALT_ITEMS=['Salt Worker Gnome','Deep Sea Salt Cave Background'];
export function SaltReference(){
 const s=useSelectedSnapshot(),now=useNow(),[setup,setSetup]=useSetup(),[level,setLevel]=useFarmSetting('salt-level',4,d=>d.mechanics.saltLevel);
 const model=saltModel(setup,level);
 const rakeCoin=toolUnitPrice(TOOLS.find(t=>t.name==='Salt Rake')!,{...NO_TOOL_BOOSTS,cheapRakes:mechanicRank(setup,'Cheap Rakes') as SkillRank,saltSculpture:setup.sculpture>=4,artist:setup.badges.includes('Artist')});
 return <div className="gcm-root"><section className="gcm-panel"><div className="gcm-head"><h3>Соль и заряды</h3><span>Восстановление и стоимость развития</span></div><div className="gcm-controls"><label className="gcm-field"><span>Уровень соляной фермы</span><select value={level} onChange={e=>setLevel(Number(e.target.value))}>{[0,1,2,3,4].map(v=><option key={v} value={v}>{v} · {SALT_NODES[v]} нод</option>)}</select></label><Field label="Salt Sculpture" value={setup.sculpture} set={v=>setSetup(x=>({...x,sculpture:Math.round(v)}))} max={6}/></div>
 <SetupEditor setup={setup} set={setSetup} items={SALT_ITEMS} skills={['Salty Seas','Wide Rakes','Sea Blessed','Cheap Rakes']} badges={['Artist']}/>
 <div className="gcm-metrics"><Metric label="Соль за заряд" value={num(model.perRake)} detail={'Грабли: '+num(rakeCoin)+' монет + 3 Wood'}/><Metric label="Один заряд" value={hours(model.hours)}/><Metric label="Макс. запас" value={num(model.maxStored)} detail={'Полный сбор '+num(model.fullYield)+' соли'}/><Metric label="Соль / 24 ч" value={num(model.perDay)} detail={'Sea Blessed '+num(model.seaBlessedChance)+'% (4 ноды)'}/></div>
 {s&&s.mechanics.salts.length>0&&<div className="gcm-chips">{s.mechanics.salts.map((x,i)=><span key={i}>Нода {i+1}: <b>{num(storedSalt(x.stored,x.nextAt,now,model.hours,model.maxCharges),0)} / {model.maxCharges}</b></span>)}</div>}
 <p className="gcm-muted">Заряды по текущему сценарию; Sea Blessed — отдельный случайный эффект, не прибавлен к суточному среднему. Не учтены изменения бустов после снимка. VIP главы Salt Awakening сейчас не применяется.</p></section>
 <section className="gcm-panel"><h3>Расширение соляной фермы</h3><div className="farm-table-scroll"><table className="farm-table gcm-table"><thead><tr><th>Уровень</th><th>Нод</th><th>Монеты</th><th>Ресурсы</th></tr></thead><tbody>{SALT_FARM_COSTS.map(x=><tr key={x.level}><td>{x.level}</td><td>{SALT_NODES[x.level]}</td><td>{num(x.coins)}</td><td>{Object.entries(x.items).map(([n,v])=>n+' ×'+v).join(' · ')}</td></tr>)}</tbody></table></div><h3>Salt Sculpture</h3><div className="farm-table-scroll"><table className="farm-table gcm-table"><thead><tr><th>Уровень</th><th>Монеты</th><th>Ингредиенты</th></tr></thead><tbody>{SALT_SCULPTURE_COSTS.map(x=><tr key={x.level}><td>{x.level}</td><td>{num(x.coins)}</td><td>{Object.entries(x.items).map(([n,v])=>n+' ×'+v).join(' · ')}</td></tr>)}</tbody></table></div></section></div>;
}
export function HoneyReference(){
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup(),[count,setCount]=useFarmSetting('hive-count',1,d=>d.mechanics.hives.length),[duty,setDuty]=useState(100);
 const model=honeyModel(setup,count,duty/100);
 return <div className="gcm-root"><section className="gcm-panel"><div className="gcm-head"><h3>Мёд и опыление</h3><span>Продуктивность при наличии растущих цветов</span></div><div className="gcm-controls"><Field label="Ульев" value={count} set={setCount} max={100}/><Field label="Доля времени с цветами (%)" value={duty} set={setDuty} max={100}/></div>
 <SetupEditor setup={setup} set={setSetup} items={['Queen Bee','Beekeeper Hat','Bee Suit','Honeycomb Shield','King of Bears','Ruins Flower']} skills={['Hyper Bees','Flowery Abode','Sweet Bonus']}/>
 <div className="gcm-metrics"><Metric label="Скорость производства" value={'×'+num(model.rate)}/><Metric label="Заполнение улья" value={hours(model.hours)} detail="При непрерывном опылении"/><Metric label="Мёд за полный улей" value={num(model.yieldPerHive,4)}/><Metric label="Потенциал за сутки" value={num(model.daily,4)}/></div>
 {s&&<div className="gcm-chips">{s.mechanics.hives.map((h,i)=><span key={i}>Улей {i+1}: <b>{num(h.produced===null?null:100*h.produced,1)}%</b> · цветы {h.attached}{h.swarm?' · рой':''}</span>)}</div>}
 <p className="gcm-muted">Заполнение ульев из сохранённого состояния. Расчёт не прогнозирует автоматическое перераспределение цветов, миграцию и погоду. <a href="/codex/flowers-and-honey-guide">Гайд по цветам и мёду</a>.</p></section></div>;
}
export function MachineReference(){
 const s=useSelectedSnapshot(),[setup,setSetup]=useSetup(),[crop,setCrop]=useState(MACHINE_CROPS[0].name),[seeds,setSeeds]=useState(100);
 const d=MACHINE_CROPS.find(r=>r.name===crop)??MACHINE_CROPS[0],m=machineModel(setup,d,seeds);
 return <div className="gcm-root"><section className="gcm-panel"><div className="gcm-head"><h3>Crop Machine · машина урожая</h3><span>Партия, расход топлива и выход</span></div><div className="gcm-controls"><label className="gcm-field"><span>Культура</span><select value={crop} onChange={e=>setCrop(e.target.value)}>{MACHINE_CROPS.map(r=><option key={r.name} value={r.name}>{name(r.name)}</option>)}</select></label><Field label="Семян в партии" value={seeds} set={setSeeds} min={1} max={10000}/></div><SetupEditor setup={setup} set={setSetup} items={['Groovy Gramophone',...CROP_ITEMS]} skills={['Field Expansion Module','Field Extension Module','Crop Processor Unit','Rapid Rig','Oil Gadget','Efficiency Extension Module','Leak-Proof Tank','Crop Extension Module I','Crop Extension Module II','Crop Extension Module III',...CROP_SKILLS]} badges={['Artist','Coder']}/>
 {!m.allowed&&<p className="gcm-warning">Для этой культуры требуется навык {m.rule??'расширения машины'}.</p>}
 <div className="gcm-metrics"><Metric label="Грядок машины" value={m.plotCount} detail={m.queueSize+' партий в очереди'}/><Metric label="Время партии" value={hours(m.hours)}/><Metric label="Топливо" value={num(m.totalOil,3)+' Oil'} detail={num(m.oilPerHour,3)+' Oil/ч · бак '+num(m.tankOil,2)}/><Metric label="Средний урожай" value={num(m.output,4)} detail={num(m.seedCoins)+' монет за семена'}/></div>
 <FarmNeedsSummary resources={{[d.seed]:seeds,Oil:m.totalOil}} coins={0}/>
 {s&&<div className="farm-table-scroll"><table className="farm-table gcm-table"><thead><tr><th>Партия из снимка</th><th>Семян</th><th>Сохранённая готовность</th></tr></thead><tbody>{s.mechanics.machine.queue.map((q,i)=><tr key={i}><td>{name(q.crop)}</td><td>{num(q.seedCount,0)}</td><td>{q.readyAt?new Date(q.readyAt).toLocaleString('ru-RU',{timeZone:'UTC'})+' UTC':q.stalledAt?'Остановится без нефти':'Нет точного времени'}</td></tr>)}{!s.mechanics.machine.queue.length&&<tr><td colSpan={3}>Очередь пуста или машина не установлена.</td></tr>}</tbody></table></div>}
 <p className="gcm-muted">Партия рассчитывается по правилам машины, а не обычных грядок. Весь срок требует топлива; длинная партия может потребовать дозаправки. Не учтены временные ускорения, лимит семян зависит от фермы, проверяется в игре.</p></section></div>;
}
export function OperationsReference(){
 const s=useSelectedSnapshot(),now=useNow();
 return <div className="gcm-root"><section className="gcm-panel"><h3>Задания, доставки и запасы</h3><p className="ref-section-desc">В режиме «По ферме» показано фактическое состояние из того же снимка, что в обзоре. Распределение ресурсов между несколькими заказами проверяется отдельно.</p><div className="gcm-chips">{[['delivery','Доставки'],['daily-boxes','Ежедневные коробки'],['chore','Задания'],['bounty-board','Баунти'],['factions-guide','Фракции']].map(([slug,label])=><a className="gc-btn-secondary" key={slug} href={'/codex/'+slug}>{label}</a>)}</div>{!s&&<p className="gcm-muted">Для просмотра персональных задач и остатков выберите Farm ID в настройках выше.</p>}</section>{s?.operations&&s.readiness&&<FarmOperationsPanel data={s.operations} readiness={s.readiness} now={now}/>}</div>;
}
