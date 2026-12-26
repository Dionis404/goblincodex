import { useState } from 'react';
import { duelAutoGap, duelChargeSpeed, duelSkillDamage, duelTypeMultiplier, type DuelRules } from '../../lib/yakkamon-duel';
import {projectYkStats,type YkStatProgression} from '../../lib/yakkamon-stats';
import type {YkSpecies} from '../../lib/yakkamon';
import TypePicker from './TypePicker';
import { useYkLang, yk } from './useYkLang';

interface Props {
  types: string[];
  matrix: Record<string, Record<string, number>>;
  labels: Record<string, { en: string; ru: string | null }>;
  rules: DuelRules;
  species: YkSpecies[];
  progression: YkStatProgression;
}

export default function DuelCalculator({ types, matrix, labels, rules, species, progression }: Props) {
  const lang = useYkLang();
  const ru = lang === 'ru';
  const format = (value: number) => value.toLocaleString(lang, { maximumFractionDigits: 2 });
  const [values, setValues] = useState({ power: '30', attack: '100', defence: '100', speed: '60' });
  const [hitType, setHitType] = useState('fire');
  const [defender, setDefender] = useState('normal');
  const [secondary, setSecondary] = useState('');
  const [a,setA]=useState(''),[b,setB]=useState(''),[level,setLevel]=useState(20);
  function useMon(id:string,side:'attack'|'defence',lv=level){const mon=species.find(m=>m.id===id);if(!mon)return;const arch=progression.archetypes[mon.archetypes.includes('balanced')?'balanced':mon.archetypes[0]];if(!arch)return;const s=projectYkStats(mon,progression,arch,lv,'B',80);if(side==='attack'){setValues(old=>({...old,attack:String(s.atk),speed:String(s.spd)}));setHitType(mon.type)}else{setValues(old=>({...old,defence:String(s.def)}));setDefender(mon.type);setSecondary('')}}
  const label = (id: string) => yk(lang, labels[id]?.ru, labels[id]?.en ?? id);
  const numberOf = (key: keyof typeof values) => Math.max(0, Math.min(9999, Number(values[key]) || 0));
  const primaryMatch = duelTypeMultiplier(matrix[hitType][defender], rules);
  const multiplier = primaryMatch * (secondary && secondary !== defender
    ? duelTypeMultiplier(matrix[hitType][secondary], rules)
    : 1);
  const damage = duelSkillDamage(numberOf('power'), numberOf('attack'), numberOf('defence'), multiplier, hitType === 'spirit', rules);
  const speed = numberOf('speed');
  const chargeMultiplier = duelChargeSpeed(speed, rules);
  const chargeTime = Math.ceil(rules.chargeCap / Math.round(rules.chargeGains[0] * chargeMultiplier)) * rules.tickMs / 1000;

  const numberInput = (key: keyof typeof values, title: string) => (
    <label key={key}>
      {title}
      <input className="yk-select" type="number" inputMode="numeric" min="0" max="9999" step="1"
        value={values[key]} onChange={(event) => {
          const value = event.target.value;
          setValues((current) => ({ ...current, [key]: value }));
        }} />
    </label>
  );
  const typeInput = (title: string, value: string, setValue: (id: string) => void, optional = false) => (
    <TypePicker
      label={title}
      value={value}
      onChange={setValue}
      options={[
        ...(optional ? [{ id: '', label: ru ? 'Одна стихия' : 'Single type' }] : []),
        ...types.filter((id) => !optional || id !== defender).map((id) => ({ id, label: label(id) })),
      ]}
    />
  );

  return (
    <div className="yk-duel-examples">
      <section className="yk-duel-example" aria-labelledby="yk-damage-example">
        <h3 id="yk-damage-example">{ru ? 'Пример удара навыком' : 'Skill hit example'}</h3>
        <div className="yk-duel-inputs"><label>{ru?'Атакующий вид':'Attacker species'}<select className="yk-select" value={a} onChange={e=>{setA(e.target.value);useMon(e.target.value,'attack')}}><option value="">{ru?'Ввести вручную':'Manual'}</option>{species.map(m=><option key={m.id} value={m.id}>{m.name||m.id}</option>)}</select></label><label>{ru?'Цель':'Target species'}<select className="yk-select" value={b} onChange={e=>{setB(e.target.value);useMon(e.target.value,'defence')}}><option value="">{ru?'Ввести вручную':'Manual'}</option>{species.map(m=><option key={m.id} value={m.id}>{m.name||m.id}</option>)}</select></label><label>{ru?'Уровень обеих особей':'Both levels'}<input className="yk-select" type="number" min="1" max="30" value={level} onChange={e=>{const lv=Math.min(30,Math.max(1,+e.target.value||1));setLevel(lv);useMon(a,'attack',lv);useMon(b,'defence',lv)}}/></label></div>
        <p>{ru?'Выбор вида подставляет оценку для тира B, нейтральных генов и базовой расцветки; значения ниже можно изменить вручную. Стихия навыка может отличаться от стихии вида.':'Species selection fills estimated B-tier neutral stats. The hit type may differ from species type.'}</p>
        <div className="yk-duel-inputs">
          {numberInput('power', ru ? 'Сила навыка' : 'Skill power')}
          {numberInput('attack', ru ? 'Атака бойца' : 'Attacker ATK')}
          {numberInput('defence', ru ? 'Защита цели' : 'Target DEF')}
          {typeInput(ru ? 'Стихия удара' : 'Hit type', hitType, setHitType)}
          {typeInput(ru ? 'Стихия цели' : 'Target type', defender, (id) => {
            setDefender(id);
            if (id === secondary) setSecondary('');
          })}
          {typeInput(ru ? 'Вторая стихия цели' : 'Secondary target type', secondary, setSecondary, true)}
        </div>
        <output className="yk-duel-result" aria-live="polite">
          <strong>{format(damage)} HP</strong> {ru ? 'за попадание' : 'per hit'} · ×{format(multiplier)} {ru ? 'за стихии' : 'type multiplier'}
        </output>
        <p>{hitType === 'spirit'
          ? (ru ? 'Удар Духом игнорирует DEF цели. Эффективность стихии применяется.'
            : 'A Spirit hit bypasses target DEF. Type effectiveness still applies.')
          : (ru ? 'Расчёт до щитов и особых эффектов.'
            : 'Calculated before shields and special effects.')}</p>
      </section>
      <section className="yk-duel-example" aria-labelledby="yk-speed-example">
        <h3 id="yk-speed-example">{ru ? 'Пример скорости' : 'Speed example'}</h3>
        <div className="yk-duel-inputs">{numberInput('speed', ru ? 'Скорость бойца · SPD' : 'Fighter SPD')}</div>
        <dl className="yk-duel-speed" aria-live="polite">
          <div><dt>{ru ? 'Интервал автоатак' : 'Autoattack interval'}</dt><dd>{format(duelAutoGap(speed, rules) / 1000)} {ru ? 'с' : 's'}</dd></div>
          <div><dt>{ru ? 'Темп набора заряда' : 'Charge gain rate'}</dt><dd>×{format(chargeMultiplier)}</dd></div>
          <div><dt>{ru ? 'Полный заряд с нуля' : 'Time to full charge'}</dt><dd>{format(chargeTime)} {ru ? 'с' : 's'}</dd></div>
        </dl>
        <p>{ru ? 'Темп сравнивается с бойцом со SPD 0. Статусы и паузы боя учитываются отдельно.'
          : 'Compared with a fighter with 0 SPD. Status effects and combat pauses apply separately.'}</p>
      </section>
    </div>
  );
}
