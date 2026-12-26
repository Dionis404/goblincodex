import { useState } from 'react';
import {witnessedPlan,type FarmRollIndex} from '../../lib/yakkamon-farm-optimal';
import { ykRoleLevelCap } from '../../lib/yakkamon-stats';
import FarmerGrowthFields, { farmerGrowthRange, defaultFarmerGrowth, type FarmerGrowth, type FarmerRarityLabels } from './FarmerGrowthFields';
import { farmerWorkSkillLevels, formatFarmTime, formatFarmRange, type FarmWorkSkill } from './farm-work';
import { TypeChip } from './ui';
import { CLAY_STEP_MS, STAMINA_CHUNK, clayTimer, clayCompletionTime, workSpeed, workInterval } from '../../lib/yakkamon-work';
import { yk, type YkLang } from './useYkLang';

export const excavationSkillIds = [
  'enthusiast', 'motivational-leader', 'friendly', 'naturally-handy', 'dexterous', 'proud-minded', 'solitary', 'night-crawler', 'light-seeker', 'iridescent', 'photosynthesis', 'mine-master', 'earthy-friend', 'starlight',
];

interface Props {
  rolls:FarmRollIndex;
  skills: FarmWorkSkill[];
  rarityLabels: FarmerRarityLabels;
  typeLabels: Record<string, { en: string; ru: string | null }>;
  lang: YkLang;
  collectMs: number;
  collectFastMs: number;
  expectedYield: number;
  diggerSpecies: { id: string; name: string; type: string; rarity: string }[];
}

interface Digger extends FarmerGrowth {
  level: number;
  skillIds: string[];
  fedStacks: number;
  hungry: boolean;
  species: string;
  tier: string;
  type: 'rock' | 'bug';
}

const minimumLevel = 3;

const workerCounts = [1, 2, 3, 4];
const levels = Array.from({ length: ykRoleLevelCap.farmer - minimumLevel + 1 }, (_, index) => index + minimumLevel);
const defaultDigger: Digger = { ...defaultFarmerGrowth, level: minimumLevel, skillIds: [], fedStacks: 0, hungry: false, species: '', tier: '', type: 'rock' };

export default function ClayExcavation({ skills, rarityLabels, typeLabels, lang, collectMs, collectFastMs, expectedYield, diggerSpecies, rolls }: Props) {
  const ru = lang === 'ru';
  const [workerCount, setWorkerCount] = useState(1);
  const [diggers, setDiggers] = useState<Digger[]>(() => workerCounts.map(() => defaultDigger));
  const [miningAura, setMiningAura] = useState(false);
  const [earthyAura, setEarthyAura] = useState(false);
  const [leaderAround, setLeaderAround] = useState(false);
  const [shinyAura, setShinyAura] = useState(false);
  const [patternAura, setPatternAura] = useState(false);
  const [stormAura, setStormAura] = useState(false);
  const [phase,setPhase] = useState<'day'|'night'>('day');
  const [progress,setProgress] = useState(0);
  const typeName = (id: string) => yk(lang, typeLabels[id]?.ru, typeLabels[id]?.en ?? id);
  const activeDiggers = diggers.slice(0, workerCount);
  const mineMaster = skills.find((skill) => skill.id === 'mine-master');
  const auraPercent = mineMaster?.work?.rules.find(({ effect, reach }) =>
    effect.kind === 'speed' && reach?.doing === 'mine')?.effect.percent ?? 0;
  const allOptions = skills.flatMap(skill => {
    const rules = skill.work?.rules.filter(({effect,when,reach}) =>
      effect.kind==='speed' && (when?.job===undefined||when.job==='work'||when.job==='idle') &&
      (reach?.doing===undefined||reach.doing==='work'||reach.doing==='mine')) ?? [];
    return rules.length ? [{id:skill.id,name:yk(lang,skill.nameRu,skill.name),compatibleSpecies:skill.compatibleSpecies,rules}] : [];
  });
  const eligible = (digger:Digger) => allOptions.filter(o=>
    !o.compatibleSpecies || (digger.species ? o.compatibleSpecies.includes(digger.species)
      : diggerSpecies.some(m=>m.type===digger.type && m.rarity===digger.rarity && o.compatibleSpecies!.includes(m.id))));
  const canChoose = (o: typeof allOptions[number], digger:Digger, selected:typeof allOptions,limit:number) => {
    if(digger.skillIds.includes(o.id))return true;
    if(digger.skillIds.length>=limit)return false;
    const possible=diggerSpecies.filter(m=>digger.species?m.id===digger.species:m.type===digger.type&&m.rarity===digger.rarity);
    return possible.some(m=>[...selected,o].every(x=>!x.compatibleSpecies||x.compatibleSpecies.includes(m.id)))&&witnessedPlan(rolls,possible.map(m=>m.id),[...selected.map(s=>s.id),o.id],digger.level,digger.pace,digger.variant,digger.tier,digger.fedStacks);
  };
  const speeds = activeDiggers.map((digger,index)=>{
    const seen=new Set<string>();
    let bonus=0;
    for(const [j,source] of activeDiggers.entries()) for(const o of eligible(source).filter(o=>source.skillIds.includes(o.id))) for(const [k,r] of o.rules.entries()){
      const who=r.reach?.who??'self';
      if(who==='self'&&j!==index||who==='others'&&j===index)continue;
      if(r.when?.job==='idle'||r.when?.time&&r.when.time!==phase||r.when?.while?.kind==='site_shared'&&workerCount<2||['alone_at_site','alone_on_job_kind'].includes(r.when?.while?.kind??'')&&workerCount>1)continue;
      if(o.id==='earthy-friend'&&digger.type!=='rock')continue;
      if(who!=='self'){const key=o.id+':'+k;if(seen.has(key))continue;seen.add(key)}
      bonus+=r.effect.percent??0;
    }
    const add=(id:string,amount:number)=>{if(![...seen].some(x=>x.startsWith(id+':')))bonus+=amount};
    if(miningAura)add('mine-master',auraPercent);
    if(earthyAura&&digger.type==='rock')add('earthy-friend',10);
    if(leaderAround)add('motivational-leader',5);
    if(patternAura||activeDiggers.some(d=>d.variant===2))bonus+=10;
    if(shinyAura||activeDiggers.some(d=>d.variant&&d.variant!==2))bonus+=5;
    const [min,max]=farmerGrowthRange(digger,digger.level);
    return {min:workSpeed(min,bonus,digger.fedStacks,stormAura?2:1,digger.hungry),max:workSpeed(max,bonus,digger.fedStacks,stormAura?2:1,digger.hungry)};
  });
  const fastIntervals=speeds.map(s=>workInterval(CLAY_STEP_MS,s.max));
  const slowIntervals=speeds.map(s=>workInterval(CLAY_STEP_MS,s.min));
  const baseTime=clayTimer(activeDiggers.map(()=>CLAY_STEP_MS));
  const fastest=clayTimer(fastIntervals,progress),slowest=clayTimer(slowIntervals,progress);
  const fullFast=clayCompletionTime(fastIntervals)+collectFastMs,fullSlow=clayCompletionTime(slowIntervals)+collectMs;
  const completeFast=clayCompletionTime(fastIntervals,progress),completeSlow=clayCompletionTime(slowIntervals,progress);
  const fmt=(n:number)=>n.toLocaleString(lang,{maximumFractionDigits:2});
  const updateDigger = (index: number, update: (digger: Digger) => Partial<Digger>) => setDiggers((previous) =>
    previous.map((digger, diggerIndex) => diggerIndex === index ? { ...digger, ...update(digger) } : digger));
  const skillLimit = (level: number) => farmerWorkSkillLevels.filter((unlock) => unlock <= level).length;

  return (
    <div className="yk-clay-dig">
      <h5>{ru ? 'Повторное открытие карьера' : 'Reopen the clay pit'}</h5>
      <p className="yk-production-effect">{ru?'Глина добывается за 3 с базового сбора, но после добычи карьер требует повторной раскопки. Самовосстановления нет.':'Clay takes 3 s to gather at base speed, then the pit must be dug open again. No passive refill.'}</p>
      <div className="yk-production-controls"><label className="yk-field"><span>{ru?'Готовность карьера, %':'Pit completion, %'}</span><input type="number" className="yk-select" min={0} max={100} step="any" value={progress} onChange={e=>setProgress(Math.max(0,Math.min(100,+e.target.value||0)))}/></label>
      <label className="yk-field"><span>{ru?'Активная фаза':'Active phase'}</span><select className="yk-select" value={phase} onChange={e=>setPhase(e.target.value as 'day'|'night')}><option value="day">{ru?'День':'Day'}</option><option value="night">{ru?'Ночь':'Night'}</option></select></label></div>
      <dl className="yk-production-time">
        <div><dt>{ru ? 'База (пустой карьер, без бонусов)' : 'Base (empty pit, no bonuses)'}</dt><dd>{formatFarmTime(baseTime,lang)}</dd></div>
        <div><dt>{ru?'Таймер игры (осталось)':'Game timer (remaining)'}</dt><dd>{formatFarmRange(fastest,slowest,ms=>formatFarmTime(ms,lang))}</dd></div>
        <div><dt>{ru?'По завершённым шагам':'By completed steps'}</dt><dd>{formatFarmRange(completeFast,completeSlow,ms=>formatFarmTime(ms,lang))}</dd></div>
        <div><dt>{ru?'Полный цикл (раскопка + сбор)':'Full cycle (dig + gather)'}</dt><dd>{formatFarmRange(fullFast,fullSlow,ms=>formatFarmTime(ms,lang))}</dd></div>
        <div><dt>{ru?'Средняя глина в час с карьера':'Average clay per hour per pit'}</dt><dd>{formatFarmRange(3600000*expectedYield/fullSlow,3600000*expectedYield/fullFast,fmt)}</dd></div>
        <div><dt>{ru?'Выносливость за открытие':'Stamina per reopening'}</dt><dd>{activeDiggers.filter(d=>!d.hungry).length} {ru?'заряд(а) на команду':'team chunks'}</dd></div>
      </dl>
      <p className="yk-production-effect">{ru?'В клиенте 720 шагов по 20 с; каждый завершённый шаг даёт одинаковый прогресс. Расход:'+STAMINA_CHUNK+' единиц (1 заряд) с каждого неголодного копателя только при полном открытии, не за каждый шаг. Указана базовая стоимость без особых навыков выносливости.':'720 steps of 20 s each. Every completed step gives the same progress. Each non-hungry digger pays '+STAMINA_CHUNK+' internal units (1 chunk) only on reopening, before stamina-specific skills.'}</p>
      <p className="yk-production-effect">
        <TypeChip type="rock" label={typeName('rock')} small />{' '}
        <TypeChip type="bug" label={typeName('bug')} small />{' '}
        {ru ? `с ${minimumLevel} ур.` : `Lv ${minimumLevel}+`}
      </p>
      <label className="yk-field yk-dig-count">
        <span>{ru ? 'Яккамонов на раскопке' : 'Yakkamon excavating'}</span>
        <select className="yk-select" value={workerCount} onChange={(event) => setWorkerCount(Number(event.target.value))}>
          {workerCounts.map((count) => <option key={count} value={count}>{count}</option>)}
        </select>
      </label>
      {activeDiggers.map((digger, index) => {
        const options=eligible(digger);
        const selected = options.filter(({ id }) => digger.skillIds.includes(id));
        const limit = skillLimit(digger.level);
        const validFed=(n:number)=>witnessedPlan(rolls,diggerSpecies.filter(m=>digger.species?m.id===digger.species:m.type===digger.type&&m.rarity===digger.rarity).map(m=>m.id),digger.skillIds,digger.level,digger.pace,digger.variant,digger.tier,n);
        return (
          <details key={index} className="yk-dig-worker" open={workerCount === 1}>
            <summary>
              {ru ? 'Яккамон' : 'Yakkamon'} {index + 1} · {digger.level} {ru ? 'ур.' : 'Lv'}{' '}
              <span>· {formatFarmRange(speeds[index].min, speeds[index].max,
                (speed) => `${(speed * 100).toLocaleString(lang, { maximumFractionDigits: 1 })}%`)}</span>
            </summary>
            <div className="yk-dig-controls">
              <label className="yk-field">
                <span>{ru ? 'Уровень фермера' : 'Farmer level'}</span>
                <select className="yk-select" value={digger.level} onChange={(event) => {
                  const level = Number(event.target.value);
                  updateDigger(index, () => ({ level, skillIds: [],fedStacks:Math.min(1,digger.fedStacks) }));
                }}>
                  {levels.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <label className="yk-field"><span>{ru?'Вид (необязательно)':'Species (optional)'}</span><select className="yk-select" value={digger.species} onChange={e=>{const mon=diggerSpecies.find(m=>m.id===e.target.value);updateDigger(index,()=>({species:mon?.id||'',rarity:mon?.rarity||digger.rarity,type:(mon?.type||digger.type) as Digger['type'],skillIds:[],fedStacks:Math.min(1,digger.fedStacks)}))}}><option value="">{ru?'По стихии и редкости':'By type and rarity'}</option>{diggerSpecies.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
              <label className="yk-field"><span>{ru?'Стихия':'Type'}</span><select className="yk-select" disabled={!!digger.species} value={digger.type} onChange={e=>updateDigger(index,()=>({type:e.target.value as Digger['type'],rarity:diggerSpecies.some(m=>m.type===e.target.value&&m.rarity===digger.rarity)?digger.rarity:'common',skillIds:[],fedStacks:Math.min(1,digger.fedStacks)}))}><option value="rock">{typeName('rock')}</option><option value="bug">{typeName('bug')}</option></select></label>
              <FarmerGrowthFields growth={digger} rarityLabels={Object.fromEntries(Object.entries(rarityLabels).filter(([rarity])=>diggerSpecies.some(m=>m.rarity===rarity&&m.type===digger.type)))} lang={lang}
                onChange={(patch) => updateDigger(index, () => ({...patch,skillIds:[],fedStacks:Math.min(1,digger.fedStacks),...(patch.rarity && patch.rarity!==digger.rarity ? {species:''} : {})}))} />

              <label className="yk-field"><span>{ru?'Заряды сытости (+5% каждый; 2–3 с Connoisseur)':'Well Fed stacks (+5% each)'}</span><select className="yk-select" value={digger.fedStacks} onChange={e=>updateDigger(index,()=>({fedStacks:+e.target.value}))}>{[0,1,2,3].map(n=><option key={n} disabled={n>1&&!validFed(n)}>{n}</option>)}</select></label>
              <label className="yk-check"><input type="checkbox" checked={digger.hungry} onChange={e=>updateDigger(index,()=>({hungry:e.target.checked}))}/>{ru?'Голодный (×0,25 скорости)':'Hungry (×0.25 speed)'}</label>
              <fieldset className="yk-dig-skills">
                <legend>{ru ? 'Навыки на раскопке' : 'Excavation skills'}{' '}
                  <span className="yk-work-skill-count">{digger.skillIds.length}/{limit}</span>
                </legend>
                <div className="yk-work-skill-options">
                  {options.map((option) => (
                    <label className="yk-check" key={option.id}>
                      <input type="checkbox" checked={digger.skillIds.includes(option.id)}
                        disabled={!digger.skillIds.includes(option.id)
                          && (digger.skillIds.length >= limit || !canChoose(option, digger, selected, limit))}
                        onChange={(event) => {
                        const checked = event.target.checked;
                        updateDigger(index, ({ skillIds }) => ({ skillIds: checked
                          ? [...skillIds, option.id] : skillIds.filter((id) => id !== option.id) }));
                      }} />
                      <span>{option.name}{option.rules.map(r=>` · +${r.effect.percent}%`+(r.reach?.who==='others'?' ('+(ru?'другим':'others')+')':'')+(r.when?.time==='night'?' ('+(ru?'ночью':'night')+')':'')+(r.when?.while?.kind==='site_shared'?' ('+(ru?'вместе':'shared site')+')':'')).join('')}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </details>
        );
      })}
      <fieldset className="yk-regeneration-settings"><legend>{ru?'Внешние активные ауры (не дублируются)':'External active auras (non-stacking)'}</legend>
      {([{value:miningAura,set:setMiningAura,label:mineMaster?yk(lang,mineMaster.nameRu,mineMaster.name):'Mine Master',bonus:'+10%'},
      {value:earthyAura,set:setEarthyAura,label:'Earthy Friend',bonus:ru?'+10% каменным':'+10% rock'},
      {value:leaderAround,set:setLeaderAround,label:'Motivational Leader',bonus:'+5%'},
      {value:patternAura,set:setPatternAura,label:'Unique Pattern',bonus:'+10%'},
      {value:shinyAura,set:setShinyAura,label:'Shiny Aura',bonus:'+5%'},
      {value:stormAura,set:setStormAura,label:'Storm Charged',bonus:'×2'}]).map(o=><label key={o.label} className="yk-check"><input type="checkbox" checked={o.value} onChange={e=>o.set(e.target.checked)}/>{o.label} · {o.bonus}</label>)}
      </fieldset>
      <p className="yk-production-effect">
        {ru
          ? 'Расчёт предполагает постоянную выбранную фазу и бонусы, непрерывную работу и свободное хранилище. Голод, смена дня и ночи, перерывы, дорога и кормление могут изменить фактическое время. Silk Show не влияет на раскопку.'
          : 'The projection assumes constant selected phase and buffs, uninterrupted work and free storage. Travel, feeding and day/night transitions can change the real time. Silk Show does not affect digging.'}
      </p>
    </div>
  );
}
