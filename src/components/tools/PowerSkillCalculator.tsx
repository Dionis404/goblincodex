import {useState} from 'react';
import {SKILL_ICONS} from '../../lib/skills';
import {POWER_SKILLS,powerCooldownHours,powerNextUseAt,powerSteadyState,saltMaxCharges,type PowerSkillName} from '../../lib/sfl-power-skills';
import type {OptRow} from '../../lib/farm-optimizer';
import type {MechanicSetup} from '../../lib/sfl-growing';

const names=Object.keys(POWER_SKILLS) as PowerSkillName[];
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
const matches=(skill:PowerSkillName,row:OptRow)=>
  skill==='Instant Growth'?row.group==='crop':
  skill==='Tree Blitz'?row.group==='mining'&&row.name==='Wood':
  skill==='Greenhouse Guru'?row.group==='greenhouse':
  skill==='Salt Surge'?row.group==='salt':false;
const finite=(n:number)=>Number.isFinite(n)&&n>=0;

export default function PowerSkillCalculator({setup,rows}:{setup:MechanicSetup;rows:OptRow[]}) {
  const [skill,setSkill]=useState<PowerSkillName>(()=>names.find(n=>setup.skills[n]>0)??'Instant Growth');
  const [rankOverride,setRankOverride]=useState<number|null>(null);
  const [lunaOverride,setLunaOverride]=useState<boolean|null>(null);
  const [staffOverride,setStaffOverride]=useState<boolean|null>(null);
  const [sourceId,setSourceId]=useState<string|null>(null);
  const [countOverride,setCountOverride]=useState<number|null>(null);
  const [cycleOverride,setCycleOverride]=useState<number|null>(null);
  const [yieldOverride,setYieldOverride]=useState<number|null>(null);
  const [net,setNet]=useState('');
  const [lastUse,setLastUse]=useState('');
  const [sculptureOverride,setSculptureOverride]=useState<number|null>(null);
  const rank=rankOverride??(setup.skills[skill]||0);
  const luna=lunaOverride??setup.items.includes("Luna's Crescent");
  const staff=staffOverride??setup.items.includes('Ascension Staff');
  const equipped=[...(luna?["Luna's Crescent"]:[]),...(staff?['Ascension Staff']:[])];
  const hours=powerCooldownHours(skill,rank,equipped);
  const nextAt=powerNextUseAt(skill,rank,equipped,lastUse?new Date(lastUse).getTime():null);
  const sources=rows.filter(r=>matches(skill,r)&&r.hours>0&&r.perUnit!==null);
  const source=sourceId==='manual'?undefined:sources.find(r=>r.id===sourceId)??sources[0];
  const count=countOverride??source?.count??1;
  const cycle=cycleOverride??source?.hours??24;
  const amount=yieldOverride??source?.perUnit??1;
  const sculpture=sculptureOverride??setup.sculpture;
  const forced=skill==='Salt Surge'?saltMaxCharges(sculpture):1;
  const scenario=hours===null?null:powerSteadyState({
    cooldownHours:hours,cycleHours:cycle,count,yieldPerAction:amount,
    actionsPerActivation:forced,netPerAction:net.trim()===''?null:Number(net),
  });
  const resetInputs=()=>{setCountOverride(null);setCycleOverride(null);setYieldOverride(null);setNet('');};
  const choose=(n:PowerSkillName)=>{setSkill(n);setRankOverride(null);setSourceId(null);setLastUse('');resetInputs();};
  return <section className="fo-panel">
    <div className="fo-head"><h3>Силовые навыки</h3><span>Отдельный сценарий</span></div>
    <p className="fo-note">Ускоряют восстановление или завершение процесса, но не собирают и не создают ресурсы автоматически. В обычный итог фермы не включены.</p>
    <div className="fo-controls">
      <label>Навык<select value={skill} onChange={e=>choose(e.target.value as PowerSkillName)}>{names.map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Ранг<select value={rank} onChange={e=>setRankOverride(Number(e.target.value))}><option value={0}>Не изучен</option>{[1,2,3].map(n=><option key={n} value={n}>{n} · {POWER_SKILLS[skill].hours[n-1]} ч</option>)}</select></label>
    </div>
    <div className="fo-item">{SKILL_ICONS[skill]&&<img src={SKILL_ICONS[skill]} alt="" />}<span><strong>{POWER_SKILLS[skill].label}</strong><small>{POWER_SKILLS[skill].scope}</small></span></div>
    <div className="fo-controls">
      <label><span><input style={{width:'auto',marginRight:6}} type="checkbox" checked={luna} onChange={e=>setLunaOverride(e.target.checked)}/> Luna's Crescent · −50% времени</span></label>
      <label><span><input style={{width:'auto',marginRight:6}} type="checkbox" checked={staff} onChange={e=>setStaffOverride(e.target.checked)}/> Ascension Staff · −10% времени</span></label>
    </div>
    <div className="fo-detail-figures">
      <div><small>Перезарядка</small><b>{hours===null?'Не изучен':fmt(hours)+' ч'}</b></div>
      <div><small>Среднее применений в сутки</small><b>{hours===null?'—':fmt(24/hours)}</b></div>
    </div>
    <details className="fo-help">
      <summary>Проверить время следующего применения</summary>
      <div className="fo-controls"><label>Последнее применение (местное время)<input type="datetime-local" value={lastUse} onChange={e=>setLastUse(e.target.value)}/></label>
      <div><small>Перезарядка закончится</small><p>{nextAt===null?'Укажите время вручную':new Date(nextAt).toLocaleString('ru-RU')}</p></div></div>
      <p className="fo-note">Только окончание перезарядки при выбранном ранге и одежде. Для активации также нужны подходящие объекты. Текущий игровой таймер автоматически не подтверждается.</p>
    </details>
    <details className="fo-help">
      <summary>Теоретический расчёт дополнительной добычи</summary>
      <p className="fo-note">Модель без простоев: одинаковые циклы, полное использование навыка сразу после перезарядки, немедленный сбор и начало нового цикла. Не учитываются сон игрока, случайные мгновенные восстановления, запасы магазина, лимит продаж и текущие таймеры. Это не прогноз на сегодня.</p>
      {sources.length>0&&<div className="fo-controls"><label>Ресурс из плана<select value={source?.id??'manual'} onChange={e=>{setSourceId(e.target.value);resetInputs();}}>{sources.map(r=><option key={r.id} value={r.id}>{r.name} · {r.count} шт.</option>)}<option value="manual">Ввести вручную</option></select></label></div>}
      <div className="fo-controls">
        <label>Количество объектов<input type="number" min={0} step={1} value={count} onChange={e=>setCountOverride(Math.max(0,Math.floor(Number(e.target.value))))}/></label>
        <label>Обычный цикл, ч<input type="number" min={0.001} step="any" value={cycle} onChange={e=>setCycleOverride(Number(e.target.value))}/></label>
        <label>Продукция за сбор<input type="number" min={0} step="any" value={amount} onChange={e=>setYieldOverride(Number(e.target.value))}/></label>
        {skill==='Salt Surge'&&<label>Скульптура соли<select value={sculpture} onChange={e=>setSculptureOverride(Number(e.target.value))}>{Array.from({length:7},(_,i)=><option value={i} key={i}>{i} · {saltMaxCharges(i)} зарядов</option>)}</select></label>}
        <label>Чистая прибыль за сбор (FLOWER, необязательно)<input type="number" step="any" placeholder="После всех расходов" value={net} onChange={e=>setNet(e.target.value)}/></label>
      </div>
      {scenario&&finite(cycle)&&finite(amount)?<div className="fo-detail-figures">
        <div><small>Без силового навыка / сутки</small><b>{fmt(scenario.baselineYield)} шт.</b></div>
        <div><small>С силовым навыком / сутки</small><b>{fmt(scenario.poweredYield)} шт.</b></div>
        <div><small>Доп. продукция / сутки</small><b>{fmt(scenario.extraYield)} шт.</b><small>{fmt(scenario.extraActions)} доп. сборов</small></div>
        {scenario.extraNet!==null&&<div><small>Доп. прибыль / сутки (сценарий)</small><b>{fmt(scenario.extraNet)} FLOWER</b></div>}
      </div>:<p className="fo-note">Укажите изученный ранг и положительную длительность цикла.</p>}
    </details>
    <p className="fo-note">Sprout Surge, Root Rocket и Blend-tastic наносят удобрения массово, расходуя обычные материалы на каждый подходящий объект; дополнительная бесплатная добыча от применения не начисляется.</p>
  </section>;
}
