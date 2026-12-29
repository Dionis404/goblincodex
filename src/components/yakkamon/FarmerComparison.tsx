import {useMemo,useState} from 'react';
import {farmEstimate,farmEstimateForPace,rankFarmer,farmerProfiles,farmerProfilesForPace,farmerSlotOptions,completeFarmerProfile,type IdealSkill,type IdealTask,type Roll} from '../../lib/yakkamon-ideal';
import type {YkSpecies} from '../../lib/yakkamon';
import {formatFarmTime,formatFarmRange} from './farm-work';
import {FarmerPaceOptions} from './FarmerGrowthFields';
import type {YkFarmerPace} from '../../lib/yakkamon-stats';
import {YkIcon} from './icons';

interface Props{
 species:YkSpecies; skills:Record<string,IdealSkill>; rolls:Record<string,Roll[]>; tasks:IdealTask[]; samples:number; onOpenSkill:(id:string,trigger:HTMLElement)=>void;
}
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const time=(ms:number)=>formatFarmTime(ms,'ru');
const unlocks=[1,4,8];
const signed=(n:number)=>`${n>0?'+':n<0?'−':''}${fmt(Math.abs(n))}`;
type Estimate=ReturnType<typeof farmEstimate>;

const numRange=(min:number,max:number)=>formatFarmRange(min,max,fmt);
const timeRange=(min:number,max:number)=>formatFarmRange(min,max,time);
function Metrics({result,fast=result}:{result:Estimate;fast?:Estimate}){
 return <div className="yk-farmer-metrics">
   <div><small>Время цикла</small><b>{timeRange(fast.cycleMs,result.cycleMs)}</b></div>
   <div><small>Выход за цикл</small><b>{numRange(result.yieldPerCycle,fast.yieldPerCycle)} ед.</b></div>
   <div><small>Выносливость</small><b>{numRange(result.staminaPerHour/25,fast.staminaPerHour/25)} зар./ч</b></div>
 </div>;
}

export default function FarmerComparison({species,skills,rolls,tasks,samples,onOpenSkill}:Props){
 const available=tasks.filter(t=>!t.requiresType||t.requiresType===species.type);
 const [taskId,setTaskId]=useState(available[0]?.id??'');
 const task=available.find(t=>t.id===taskId)??available[0];
 const [level,setLevel]=useState(10),[phase,setPhase]=useState<'day'|'night'>('day'),[fed,setFed]=useState(0);
 const [pace,setPace]=useState<YkFarmerPace>('steady'),[own,setOwn]=useState<string[]>([]);
 const slotLevels=unlocks.filter(n=>n<=level);
 const reference=useMemo(()=>task?rankFarmer(rolls.S??[],species,'S',level,skills,task,phase,fed):[],[rolls.S,species,level,skills,task,phase,fed]);
 const profiles=useMemo(()=>farmerProfilesForPace(rolls,pace,level,species.ability),[rolls,pace,level,species.ability]);
 const speedyProfiles=useMemo(()=>farmerProfilesForPace(rolls,'speedy',level,species.ability),[rolls,level,species.ability]);
 const sProfiles=useMemo(()=>farmerProfiles(rolls.S??[],level,species.ability),[rolls.S,level,species.ability]);
 const chosen=slotLevels.map((_,i)=>own[i]??'');
 const selected=completeFarmerProfile(profiles,chosen);
 const result=selected&&task?farmEstimateForPace(species,pace,level,selected.ids,skills,task,phase,fed):undefined;
 const best=reference[0];
 const bestProfile=best?sProfiles.find(p=>p.ids.length===best.ids.length&&best.ids.every(id=>p.ids.includes(id))):undefined;
 const skillName=(id:string)=>skills[id]?.nameRu||skills[id]?.name||id;
 const referenceSkills=(ids:string[])=>ids.map(id=><button type="button" key={id} className="yk-ideal-skill" aria-haspopup="dialog" onClick={e=>onOpenSkill(id,e.currentTarget)}>{skillName(id)}</button>);
 const slow=result?.slow,fast=result?.fast;
 const diffLow=slow&&best?slow.perHour-best.perHour:0,diffHigh=fast&&best?fast.perHour-best.perHour:0;
 const ratioLow=slow&&best&&best.perHour>0?100*slow.perHour/best.perHour:0,ratioHigh=fast&&best&&best.perHour>0?100*fast.perHour/best.perHour:0;
 const same=Math.abs(diffLow)<0.00001&&Math.abs(diffHigh)<0.00001;
 const maxRate=Math.max(fast?.perHour??0,best?.perHour??0,0.00001);
 const example=bestProfile&&completeFarmerProfile(speedyProfiles,bestProfile.slots.map(([id])=>id));
 const applyExample=()=>{
  if(!bestProfile||!example)return;
  setPace('speedy');setOwn(bestProfile.slots.map(([id])=>id));
 };
 const innate=profiles[0]?.innate??[];
 return <>
  <section className="yk-farmer-workbench">
   <div className="yk-tool-form-title"><span className="yk-tool-step">02</span><div><b>Задача и условия</b><small>Эти параметры одинаковы для обеих особей</small></div></div>
   <div className="yk-farmer-tasks" role="group" aria-label="Ресурс для добычи">
    {available.map(t=><button type="button" key={t.id} className="yk-farmer-task" aria-pressed={t.id===task?.id} onClick={()=>setTaskId(t.id)}>
      <img src={`/sprites/yakkamon/resources/${t.resource}.webp`} alt="" width={32} height={32}/>
      <span><b>{t.name}</b><small>{t.job==='farm'?'Выращивание':'Добыча'}</small></span>
    </button>)}
   </div>
   <div className="yk-ideal-fields">
    <label>Уровень обеих особей<input className="yk-select" type="number" min="1" max="10" value={level} onChange={e=>{const n=Math.max(1,Math.min(10,Math.floor(+e.target.value||1)));setLevel(n);setOwn(v=>v.slice(0,unlocks.filter(l=>l<=n).length))}}/></label>
    <label>Время суток<select className="yk-select" value={phase} onChange={e=>setPhase(e.target.value as 'day'|'night')}><option value="day">День</option><option value="night">Ночь</option></select></label>
    <label>Сытость обеих особей<select className="yk-select" value={fed} onChange={e=>setFed(+e.target.value)}><option value={0}>Без бонуса</option><option value={1}>1 заряд (+5%)</option></select></label>
   </div>
   <div className="yk-farmer-context"><span>Обычная расцветка · одна нода или грядка</span><a className="yk-dex-hunt-link" href="/yakkamon/ferma">Командные расчёты на ферме</a></div>
  </section>
  <div className="yk-tool-form-title"><span className="yk-tool-step">03</span><div><b>Сравни с твоим Яккамоном</b><small>Эталон подбирается автоматически. Укажи темп и навыки своей особи.</small></div></div>
  <div className="yk-ideal-result-grid yk-farmer-panels">
   <section className="yk-ideal-card yk-best-card yk-farmer-reference">
    <small className="yk-tool-kicker"><YkIcon name="star" size={16}/> Эталон · Шустрый (верхняя граница) · уровень {level}</small>
    <h3 className="yk-result-value">{best?`${fmt(best.perHour)} ед./ч`:'Нет расчёта'}</h3>
    <p className="yk-ideal-note">Лучший найденный набор для задачи «{task?.name??'—'}».</p>
    {best&&<><Metrics result={best}/>
      <div className="yk-farmer-skill-heading">Рекомендуемые навыки</div>
      <div className="yk-farmer-reference-skills">{bestProfile?[...bestProfile.innate,...bestProfile.slots].map(([id,lv])=><button type="button" className="yk-ideal-skill" aria-haspopup="dialog" onClick={e=>onOpenSkill(id,e.currentTarget)} key={id}><span>{skillName(id)}</span><small>{bestProfile.innate.some(([a])=>a===id)?'Врождённый':`Ур. ${lv}`}</small></button>):referenceSkills(best.ids)}</div>
      <p className="yk-ideal-note">Уровень: +{fmt(best.growth)}% · навыки: {signed(best.percent)}% к скорости.</p>
      <button type="button" className="yk-picker-page-btn yk-farmer-copy" disabled={!example} onClick={applyExample}>Подставить эталон в сравнение</button>{!example&&<small className="yk-ideal-note">Этот набор не подтверждён для выбранного темпа.</small>}
    </>}
   </section>
   <section className="yk-ideal-card yk-farmer-own">
    <small className="yk-tool-kicker"><YkIcon name="dex" size={16}/> Твоя особь · уровень {level}</small>
    {slow&&fast?<><h3 className="yk-result-value">{numRange(slow.perHour,fast.perHour)} ед./ч</h3><Metrics result={slow} fast={fast}/></>:<div className="yk-farmer-awaiting"><b>Заполни характеристики</b><span>После выбора всех открытых навыков появится результат.</span></div>}
    <div className="yk-farmer-own-form">
     <label>Темп работы<select className="yk-select" value={pace} onChange={e=>{setPace(e.target.value as YkFarmerPace);setOwn([])}}><FarmerPaceOptions lang="ru"/></select></label>
     {innate.length>0&&<div className="yk-farmer-innate"><small>Врождённый навык (учтён автоматически)</small><div className="yk-ideal-skills">{referenceSkills(innate.map(([id])=>id))}</div></div>}
     {slotLevels.map((lv,i)=><div key={lv} className="yk-farmer-own-skill"><label>Навык на {lv} уровне
       <select className="yk-select" value={chosen[i]??''} disabled={i>0&&!chosen[i-1]} onChange={e=>setOwn(prev=>[...prev.slice(0,i),e.target.value])}>
        <option value="">Выбери навык</option>
        {farmerSlotOptions(profiles,chosen,i).sort((a,b)=>skillName(a).localeCompare(skillName(b),'ru')).map(id=><option key={id} value={id}>{skillName(id)}</option>)}
       </select>
     </label>{chosen[i]&&<button type="button" className="yk-ideal-skill yk-own-skill-description" aria-haspopup="dialog" onClick={e=>onOpenSkill(chosen[i],e.currentTarget)}>Описание навыка</button>}</div>)}
     <div className="yk-farmer-own-actions"><small>{chosen.filter(Boolean).length} из {slotLevels.length} навыков</small><button type="button" className="yk-picker-page-btn" onClick={()=>setOwn([])} disabled={!own.some(Boolean)}>Очистить</button></div>
    </div>
    <p className="yk-ideal-note">Показаны только навыки в подтверждённых сочетаниях для этого темпа и уровня. Диапазон учитывает неизвестную скорость особи; не каждый набор подтверждён на обеих границах. Список по выборке может не включать редкие варианты.</p>
   </section>
  {slow&&fast&&best&&<section className="yk-farmer-comparison-result" aria-live="polite">
    <header><div><small>Итог сравнения</small><h3>{same?'Одинаковая добыча':diffHigh<-0.00001?'Эталон добывает больше':diffLow>0.00001?'Твоя особь добывает больше':'Диапазон достигает эталона'}</h3></div><b className="yk-farmer-delta">{formatFarmRange(diffLow,diffHigh,signed)} ед./ч <small>твоя особь относительно эталона</small></b></header>
    <div className="yk-farmer-compare-bars"><div><span>Эталон</span><div className="yk-farmer-bar"><i style={{width:`${100*best.perHour/maxRate}%`}}/></div><b>{fmt(best.perHour)}</b></div><div><span>Твоя особь</span><div className="yk-farmer-bar own"><i style={{width:`${100*fast.perHour/maxRate}%`,background:`linear-gradient(to right,#a2c580 ${fast.perHour?100*slow.perHour/fast.perHour:0}%,#a2c58066 0)`}}/></div><b>{numRange(slow.perHour,fast.perHour)}</b></div></div>
    <p className="yk-farmer-ratio"><b>{numRange(ratioLow,ratioHigh)}%</b> от выработки найденного эталона за час.</p>
    <div className="yk-farmer-diff-grid">
      <div><span>Время полного цикла</span><b>{time(best.cycleMs)} / {timeRange(fast.cycleMs,slow.cycleMs)}</b><small>Эталон / твоя особь</small></div>
      <div><span>Средний выход за цикл</span><b>{fmt(best.yieldPerCycle)} / {numRange(slow.yieldPerCycle,fast.yieldPerCycle)} ед.</b><small>Эталон / твоя особь</small></div>
      <div><span>Скорость работы</span><b>{fmt(best.speedFactor*100)}% / {numRange(slow.speedFactor*100,fast.speedFactor*100)}%</b><small>Эталон / твоя особь</small></div>
    </div>
  </section>}
  </div>
  <details className="yk-farmer-explain">
    <summary>Как считается сравнение?</summary>
    <p>Обе особи работают на одном ресурсе, в одинаковых условиях и на указанном уровне. Слева — лучший найденный результат на верхней границе темпа «Шустрый», справа — диапазон для выбранного темпа и набора навыков. Добыча в час = 3600 секунд ÷ время полного цикла × средний выход за цикл. Для ресурсов с восстановлением ожидание входит в цикл.</p>
    <p>Расчёт по {samples} синтетическим примерам на вид и внутреннюю группу роста для обычной расцветки. Это не абсолютный максимум, реальные перерывы, дорога, кормление, внешние ауры и временные эффекты не моделируются.</p>
  </details>
  {reference.length>1&&<details className="yk-farmer-explain"><summary>Другие сильные сочетания ({Math.min(3,reference.length-1)})</summary><div className="yk-ideal-alternatives">{reference.slice(1,4).map((r,i)=><div key={i}><b>{fmt(r.perHour)} ед./ч</b><div className="yk-ideal-skills">{referenceSkills(r.ids)}</div></div>)}</div></details>}
 </>;
}
