import {localSchedule,normalizeSchedule,type FarmSchedule} from '../../lib/farm-schedule';
import type {OptimizerOptions} from '../../lib/farm-optimizer';
import './FarmMechanicSections.css';
const time=(h:number)=>{const minutes=((Math.round(h*60)%1440)+1440)%1440;return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');};
const hour=(s:string)=>{const [h,m]=s.split(':').map(Number);return h+m/60;};
export default function FarmScheduleFields({options,update,visual=false}:{options:OptimizerOptions;update:(key:'schedule',value:FarmSchedule)=>void;visual?:boolean}){
 const s=normalizeSchedule(options.schedule??localSchedule()),patch=<K extends keyof FarmSchedule>(key:K,value:FarmSchedule[K])=>update('schedule',{...s,[key]:value});
 if(visual){
  const theoretical=options.visits===0,available=theoretical?24:24-s.sleepHours,wake=theoretical?0:s.wakeHour;
  const first=Math.min(available,24-wake),remainder=available-first,ends=wake+available;
  const range=available===24?'Круглосуточно':time(wake)+'–'+time(ends);
  const localOffset=s.utcOffsetMinutes/60,offset='UTC'+(localOffset>=0?'+':'')+String(localOffset).replace('.',',');
  return <section className="fo-schedule-card" aria-label="График сбора">
   <div className="fo-setting-section-head"><div className="fo-setting-heading"><img src="/sprites/icons/ancient_clock.png" alt=""/><div><h4>График сбора</h4></div></div><span className="fo-schedule-timezone">{offset}</span></div>
   <div className="fo-schedule-visual">
    <div className="fo-schedule-overview"><div><small>Сборы доступны</small><strong>{range}</strong></div><div className="fo-schedule-badges"><span className="fo-hours-active"><i/>{available} ч доступно</span><span className="fo-hours-inactive"><i/>{24-available} ч без сбора</span></div></div>
    <div className="fo-time-ruler" role="img" aria-label={`Сборы: ${range}, доступно ${available} часов, недоступно ${24-available} часов`}><div className="fo-time-track"><span className="fo-time-active" style={{left:(wake/24*100)+'%',width:(first/24*100)+'%'}}/>{remainder>0&&<span className="fo-time-active" style={{left:0,width:(remainder/24*100)+'%'}}/>}<div className="fo-time-ticks" aria-hidden="true">{Array.from({length:5},(_,i)=><i key={i}/>)}</div></div><div className="fo-time-labels" aria-hidden="true"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div></div>
   </div>
   {theoretical?<p className="fo-schedule-note">Сбор без задержки, сна и простоев. Указанные ранее часы сохраняются для обычного режима.</p>:<>
    <div className="fo-schedule-fields">
     <label><span>Начало доступности</span><input aria-label="Начало доступности" type="time" value={time(s.wakeHour)} onChange={e=>{if(e.target.value)patch('wakeHour',hour(e.target.value))}}/></label>
     <label><span>Доступность, ч/сут.</span><input aria-label="Доступен для сборов, ч/сутки" type="number" min={1} max={24} step={.5} value={24-s.sleepHours} onChange={e=>patch('sleepHours',24-Math.max(1,Math.min(24,Number(e.target.value))))}/></label>
     <label><span>Задержка, мин</span><input aria-label="Минимальная задержка сбора, мин" type="number" min={0} max={1440} step={5} value={s.delayMinutes} onChange={e=>patch('delayMinutes',Math.min(1440,Math.max(0,Number(e.target.value))))}/></label>
     <label><span>Часовой пояс UTC</span><input aria-label="Часовой пояс UTC" type="number" min={-12} max={14} step={.5} value={s.utcOffsetMinutes/60} onChange={e=>patch('utcOffsetMinutes',Math.max(-720,Math.min(840,Number(e.target.value)*60)))}/></label>
    </div>
    <label className="fo-check-row"><input type="checkbox" checked={s.repeatInstant} onChange={e=>patch('repeatInstant',e.target.checked)}/><span><b>Повторять мгновенный сбор</b><small>Собирать снова сразу после мгновенного восстановления.</small></span></label>
    <p className="fo-schedule-note">Во время отдыха ресурсы растут, но сбор ждёт следующего доступного времени.</p>
   </>}
  </section>;
 }
 if(options.visits===0)return <p className="gcm-muted">Теоретический максимум: сбор сразу после готовности, круглосуточно, без задержки и сна.</p>;
 return <details className="gcm-adjust gcm-schedule" open><summary>График: {24-s.sleepHours} ч доступности · {s.sleepHours} ч без сборов · задержка {s.delayMinutes} мин</summary>
 <div className="gcm-controls"><label className="gcm-field"><span>Начало доступности</span><input type="time" value={time(s.wakeHour)} onChange={e=>{if(e.target.value)patch('wakeHour',hour(e.target.value))}}/></label><label className="gcm-field"><span>Доступен для сборов, ч/сутки</span><input type="number" min={1} max={24} step={.5} value={24-s.sleepHours} onChange={e=>patch('sleepHours',24-Math.max(1,Math.min(24,Number(e.target.value))))}/></label><label className="gcm-field"><span>Минимальная задержка сбора, мин</span><input type="number" min={0} max={1440} step={5} value={s.delayMinutes} onChange={e=>patch('delayMinutes',Math.min(1440,Math.max(0,Number(e.target.value))))}/></label><label className="gcm-field"><span>Часовой пояс UTC</span><input type="number" min={-12} max={14} step={.5} value={s.utcOffsetMinutes/60} onChange={e=>patch('utcOffsetMinutes',Math.max(-720,Math.min(840,Number(e.target.value)*60)))}/></label></div>
 <label className="gcm-checkbox"><input type="checkbox" checked={s.repeatInstant} onChange={e=>patch('repeatInstant',e.target.checked)}/> При мгновенном восстановлении собирать повторно сразу</label>
 <div className="gcm-chips"><span>Сборы доступны {time(s.wakeHour)}–{time(s.wakeHour+24-s.sleepHours)}{s.sleepHours===0?' (круглосуточно)':''}</span><span>Недоступность {s.sleepHours} ч</span></div>
 <p className="gcm-muted">Во время сна ресурсы продолжают расти, но не собираются. Каждый ресурс собирается по своему таймеру после задержки. Если он готов в часы недоступности, сбор переносится на начало следующего периода доступности; соль накапливает заряды, машина заправляется после исчерпания топлива. При «без простоев» сон и задержка отключаются.</p></details>;
}
