import {localSchedule,normalizeSchedule,type FarmSchedule} from '../../lib/farm-schedule';
import type {OptimizerOptions} from '../../lib/farm-optimizer';
import './FarmMechanicSections.css';
const time=(h:number)=>{const minutes=((Math.round(h*60)%1440)+1440)%1440;return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');};
const hour=(s:string)=>{const [h,m]=s.split(':').map(Number);return h+m/60;};
export default function FarmScheduleFields({options,update}:{options:OptimizerOptions;update:(key:'schedule',value:FarmSchedule)=>void}){
 const s=normalizeSchedule(options.schedule??localSchedule()),patch=<K extends keyof FarmSchedule>(key:K,value:FarmSchedule[K])=>update('schedule',{...s,[key]:value});
 if(options.visits===0)return <p className="gcm-muted">Теоретический максимум: сбор сразу после готовности, круглосуточно, без задержки и сна.</p>;
 return <details className="gcm-adjust gcm-schedule" open><summary>График: {24-s.sleepHours} ч доступности · {s.sleepHours} ч без сборов · задержка {s.delayMinutes} мин</summary>
 <div className="gcm-controls"><label className="gcm-field"><span>Начало доступности</span><input type="time" value={time(s.wakeHour)} onChange={e=>{if(e.target.value)patch('wakeHour',hour(e.target.value))}}/></label><label className="gcm-field"><span>Доступен для сборов, ч/сутки</span><input type="number" min={1} max={24} step={.5} value={24-s.sleepHours} onChange={e=>patch('sleepHours',24-Math.max(1,Math.min(24,Number(e.target.value))))}/></label><label className="gcm-field"><span>Минимальная задержка сбора, мин</span><input type="number" min={0} max={1440} step={5} value={s.delayMinutes} onChange={e=>patch('delayMinutes',Math.min(1440,Math.max(0,Number(e.target.value))))}/></label><label className="gcm-field"><span>Часовой пояс UTC</span><input type="number" min={-12} max={14} step={.5} value={s.utcOffsetMinutes/60} onChange={e=>patch('utcOffsetMinutes',Math.max(-720,Math.min(840,Number(e.target.value)*60)))}/></label></div>
 <label className="gcm-checkbox"><input type="checkbox" checked={s.repeatInstant} onChange={e=>patch('repeatInstant',e.target.checked)}/> При мгновенном восстановлении собирать повторно сразу</label>
 <div className="gcm-chips"><span>Сборы доступны {time(s.wakeHour)}–{time(s.wakeHour+24-s.sleepHours)}{s.sleepHours===0?' (круглосуточно)':''}</span><span>Недоступность {s.sleepHours} ч</span></div>
 <p className="gcm-muted">Во время сна ресурсы продолжают расти, но не собираются. Каждый ресурс собирается по своему таймеру после задержки. Если он готов в часы недоступности, сбор переносится на начало следующего периода доступности; соль накапливает заряды, машина заправляется после исчерпания топлива. При «без простоев» сон и задержка отключаются.</p></details>;
}
