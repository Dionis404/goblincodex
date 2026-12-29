import { useState, type ReactNode } from 'react';
import './clay-calculator.css';
import {witnessedPlan,type FarmRollIndex} from '../../lib/yakkamon-farm-optimal';
import { ykRoleLevelCap, ykFarmerPaces, ykFarmerGrowthTiers, type YkVariant } from '../../lib/yakkamon-stats';
import { farmerGrowthRange, defaultFarmerGrowth, FarmerVariantOptions, type FarmerGrowth, type FarmerRarityLabels } from './FarmerGrowthFields';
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
  phase: 'day'|'night';
  onPhaseChange: (phase: 'day'|'night') => void;
  collectorControls: ReactNode;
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

export default function ClayExcavation({ skills, rarityLabels, typeLabels, lang, collectMs, collectFastMs, expectedYield, diggerSpecies, rolls, phase, onPhaseChange, collectorControls }: Props) {
  const ru = lang === 'ru';
  const [workerCount, setWorkerCount] = useState(1);
  const [diggers, setDiggers] = useState<Digger[]>(() => workerCounts.map(() => defaultDigger));
  const [miningAura, setMiningAura] = useState(false);
  const [earthyAura, setEarthyAura] = useState(false);
  const [leaderAround, setLeaderAround] = useState(false);
  const [shinyAura, setShinyAura] = useState(false);
  const [patternAura, setPatternAura] = useState(false);
  const [stormAura, setStormAura] = useState(false);
  const [progress,setProgress] = useState(0);
  const typeName = (id: string) => yk(lang, typeLabels[id]?.ru, typeLabels[id]?.en ?? id);
  const rarityName = (id: string) => yk(lang, rarityLabels[id]?.ru, rarityLabels[id]?.en ?? id);
  const familyOptions = (['rock','bug'] as const).flatMap(type =>
    Object.keys(rarityLabels).filter(rarity => diggerSpecies.some(m => m.type === type && m.rarity === rarity))
      .map(rarity => ({ type, rarity, value: 'family:' + type + ':' + rarity })));
  const selectionPatch = (value:string):Partial<Digger> => {
    const mon = diggerSpecies.find(m => 'species:' + m.id === value);
    const family = familyOptions.find(f => f.value === value);
    const choice = mon ?? family;
    if (!choice) return {};
    return { type: choice.type as Digger['type'], rarity: choice.rarity, species: mon?.id ?? '' };
  };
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

  const rangeTime=(fast:number,slow:number)=>formatFarmRange(fast,slow,ms=>formatFarmTime(ms,lang));
  const shortRange=(fast:number,slow:number)=>{
    const step=slow>=600000?60000:slow>=60000?1000:100;
    return formatFarmRange(Math.round(fast/step)*step,Math.round(slow/step)*step,ms=>formatFarmTime(ms,lang));
  };
  const staminaChunks=activeDiggers.filter(d=>!d.hungry).length;
  const hourly=formatFarmRange(3600000*expectedYield/fullSlow,3600000*expectedYield/fullFast,fmt);
  const externalAuraCount=[miningAura,earthyAura,leaderAround,shinyAura,patternAura,stormAura].filter(Boolean).length;
  return (
    <div className="yk-clay-dig yk-clay-dashboard">
      <div className="yk-clay-head">
        <div><h5>{ru?'Твой карьер':'Your pit'}</h5><small>{ru?'Расчёт одной раскопки и сбора':'Estimate for one excavation and collection'}</small></div>
        <span className="yk-clay-types"><TypeChip type="rock" label={typeName('rock')} small/><TypeChip type="bug" label={typeName('bug')} small/><small>{ru?'копатели с 3 ур.':'diggers Lv 3+'}</small></span>
      </div>
      <div className="yk-clay-quick">
        <fieldset className="yk-clay-count"><legend>{ru?'Копатели':'Diggers'}</legend><div className="yk-clay-count-buttons">{workerCounts.map(count=><button type="button" key={count} aria-pressed={count===workerCount} onClick={()=>setWorkerCount(count)}>{count}</button>)}</div></fieldset>
        <label className="yk-field"><span>{ru?'Готовность карьера, %':'Pit completion, %'}</span><input type="number" className="yk-select" min={0} max={100} step="any" value={progress} onChange={e=>setProgress(Math.max(0,Math.min(100,+e.target.value||0)))}/></label>
        <label className="yk-field"><span>{ru?'Время суток':'Time of day'}</span><select className="yk-select" value={phase} onChange={e=>onPhaseChange(e.target.value as 'day'|'night')}><option value="day">{ru?'День':'Day'}</option><option value="night">{ru?'Ночь':'Night'}</option></select></label>
      </div>
      <div className="yk-clay-progress" aria-label={ru?'Готовность карьера':'Pit completion'}><div><span style={{width:progress+'%'}}/></div><b>{fmt(progress)}%</b></div>
      <dl className="yk-clay-results" aria-live="polite">
        <div className="yk-clay-primary"><dt>{ru?'До открытия':'Until open'}</dt><dd>{progress===100?(ru?'Готов':'Ready'):shortRange(fastest,slowest)}</dd><small>{ru?'Оценка таймера игры':'Approximate game timer'}</small></div>
        <div><dt>{ru?'Полный цикл':'Full cycle'}</dt><dd>{shortRange(fullFast,fullSlow)}</dd><small>{ru?'Раскопка и забор с нуля':'From empty, dig + gather'}</small></div>
        <div><dt>{ru?'Глина в час':'Clay per hour'}</dt><dd>{hourly}</dd><small>{ru?'Среднее при непрерывной работе':'Average continuous work'}</small></div>
      </dl>
      <div className="yk-clay-breakdown"><span><img src="/sprites/yakkamon/resources/clay.webp" width="21" height="21" alt=""/>{ru?'Сбор':'Gather'}: <b>{rangeTime(collectFastMs,collectMs)}</b> · <b>{fmt(expectedYield)}</b> {ru?'ед. за цикл':'units per cycle'}</span><span>{ru?'На раскопку':'Excavation'}: <b>{staminaChunks}</b> {ru?(`${staminaChunks===1?'заряд':staminaChunks>=2&&staminaChunks<=4?'заряда':'зарядов'} на команду`):'team chunks'}</span></div>
      <details className="yk-clay-fold" open>
        <summary><span><b>{ru?'Настроить копателей':'Configure diggers'}</b><small>{workerCount} {ru?'в команде · выбери мона и настрой скорость':'on team · choose a mon and set its speed'}</small></span></summary>
        <div className="yk-clay-fold-body">
      {activeDiggers.map((digger, index) => {
        const options=eligible(digger);
        const selected = options.filter(({ id }) => digger.skillIds.includes(id));
        const limit = skillLimit(digger.level);
        const validFed=(n:number)=>witnessedPlan(rolls,diggerSpecies.filter(m=>digger.species?m.id===digger.species:m.type===digger.type&&m.rarity===digger.rarity).map(m=>m.id),digger.skillIds,digger.level,digger.pace,digger.variant,digger.tier,n);
        return (
          <details key={index} className="yk-dig-worker" open={index===0||undefined}>
            <summary>
              <span className="yk-clay-worker-label"><span className="yk-clay-worker-number">{index+1}</span>{digger.species&&<img src={`/sprites/yakkamon/species/${digger.species}.webp`} alt="" width={32} height={32}/>}<span><b>{diggerSpecies.find(m=>m.id===digger.species)?.name||(ru?'Копатель':'Digger')+' '+(index+1)}</b><small>{typeName(digger.type)} · {rarityName(digger.rarity)} · {digger.level} {ru?'ур.':'Lv'}{digger.tier?' · '+digger.tier:''} · {digger.skillIds.length} {ru?'нав.':'skills'}</small></span></span>
              <strong>{formatFarmRange(speeds[index].min, speeds[index].max,
                (speed) => `${(speed * 100).toLocaleString(lang, { maximumFractionDigits: 1 })}%`)}</strong>
            </summary>
            <div className="yk-dig-controls">
              <label className="yk-field yk-digger-species">
                <span>{ru?'Яккамон':'Yakkamon'}</span>
                <select className="yk-select" value={digger.species ? 'species:'+digger.species : 'family:'+digger.type+':'+digger.rarity}
                  onChange={e=>updateDigger(index,()=>({...selectionPatch(e.target.value),skillIds:[],fedStacks:Math.min(1,digger.fedStacks)}))}>
                  <optgroup label={ru?'По стихии и редкости':'By type and rarity'}>
                    {familyOptions.map(f=><option key={f.value} value={f.value}>{typeName(f.type)} · {rarityName(f.rarity)}</option>)}
                  </optgroup>
                  {(['rock','bug'] as const).map(type=><optgroup key={type} label={typeName(type)}>
                    {diggerSpecies.filter(m=>m.type===type).map(m=><option key={m.id} value={'species:'+m.id}>{m.name} · {rarityName(m.rarity)}</option>)}
                  </optgroup>)}
                </select>
              </label>
              <label className="yk-field">
                <span>{ru?'Уровень фермера':'Farmer level'}</span>
                <select className="yk-select" value={digger.level} onChange={(event) => {
                  const level = Number(event.target.value);
                  updateDigger(index, () => ({ level, skillIds: [],fedStacks:Math.min(1,digger.fedStacks) }));
                }}>
                  {levels.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <label className="yk-field">
                <span>{ru?'Темп или тир':'Pace or tier'}</span>
                <select className="yk-select" value={digger.tier ? 'tier:'+digger.tier : 'pace:'+digger.pace}
                  onChange={e=>{
                    const value=e.target.value;
                    const tier=value.startsWith('tier:')?value.slice(5):'';
                    const pace=ykFarmerPaces.find(p=>value==='pace:'+p.id || p.ranks.some(rank=>rank===tier))?.id ?? digger.pace;
                    updateDigger(index,()=>({pace,tier,skillIds:[],fedStacks:Math.min(1,digger.fedStacks)}));
                  }}>
                  <optgroup label={ru?'Темп работы (диапазон)':'Work pace (range)'}>
                    {ykFarmerPaces.map(p=><option key={p.id} value={'pace:'+p.id}>{yk(lang,p.ru,p.en)} ({p.ranks.join('–')})</option>)}
                  </optgroup>
                  <optgroup label={ru?'Точный тир':'Exact tier'}>
                    {[...ykFarmerGrowthTiers].reverse().map(t=><option key={t} value={'tier:'+t}>{t}</option>)}
                  </optgroup>
                </select>
              </label>
              <details className="yk-dig-skills yk-clay-inner-detail">
                <summary>{ru ? 'Навыки на раскопке' : 'Excavation skills'}{' '}
                  <span className="yk-work-skill-count">{digger.skillIds.length}/{limit}</span>
                </summary>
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
                      <span>{option.name}{option.rules.map(r=>` · +${r.effect.percent}%`+(r.reach?.who==='others'?' ('+(ru?'другим':'others')+')':'')+(r.when?.time==='night'?' ('+(ru?'ночью':'night')+')':'')+(r.when?.while?.kind==='site_shared'?' ('+(ru?'от 2 копателей':'2+ diggers')+')':'')).join('')}{option.id==='friendly'&&workerCount===1&&<small className="yk-digger-inactive">{ru?'Не действует в одиночку':'Inactive when working alone'}</small>}</span>
                    </label>
                  ))}
                </div>
              </details>
              <details className="yk-clay-inner-detail yk-digger-extra">
                <summary><span>{ru?'Дополнительные условия':'Additional conditions'} <small>{[digger.variant?(ru?'Особая расцветка':'Colour variant'):'',digger.fedStacks?(ru?'Сытость: ':'Well fed: ')+digger.fedStacks:'',digger.hungry?(ru?'Голодный':'Hungry'):''].filter(Boolean).join(' · ') || (ru?'без бонусов':'no modifiers')}</small></span></summary>
                <div className="yk-digger-extra-fields">
                  <label className="yk-field"><span>{ru?'Расцветка':'Colour variant'}</span><select className="yk-select" value={digger.variant??''} onChange={e=>updateDigger(index,()=>({variant:e.target.value?Number(e.target.value) as YkVariant:undefined,skillIds:[],fedStacks:Math.min(1,digger.fedStacks)}))}><FarmerVariantOptions lang={lang}/></select></label>
                  <label className="yk-field"><span>{ru?'Сытость (+5% за заряд)':'Well fed (+5% per stack)'}</span><select className="yk-select" value={digger.fedStacks} onChange={e=>updateDigger(index,()=>({fedStacks:+e.target.value}))}>{[0,1,2,3].map(n=><option key={n} disabled={n>1&&!validFed(n)}>{n}</option>)}</select></label>
                  <label className="yk-check"><input type="checkbox" checked={digger.hungry} onChange={e=>updateDigger(index,()=>({hungry:e.target.checked}))}/>{ru?'Голодный (×0,25 скорости)':'Hungry (×0.25 speed)'}</label>
                </div>
                <small className="yk-digger-explanation">{ru?'2–3 заряда сытости доступны с Connoisseur.':'2–3 well fed stacks require Connoisseur.'}</small>
              </details>
            </div>
          </details>
        );
      })}

        </div>
      </details>
      <details className="yk-clay-fold">
        <summary><span><b>{ru?'Настроить сборщика':'Configure gatherer'}</b><small>{ru?'Бонусы к сбору и дополнительная глина':'Gather speed and extra clay'}</small></span></summary>
        <div className="yk-clay-fold-body">{collectorControls}</div>
      </details>
      <details className="yk-clay-fold">
        <summary><span><b>{ru?'Внешние ауры':'External auras'}</b><small>{ru?'Дополнительные бонусы от других монов':'Additional bonuses from other Yakkamon'}</small></span><strong>{externalAuraCount}</strong></summary>
        <div className="yk-clay-fold-body">      <div className="yk-clay-aura-options">
      {([{value:miningAura,set:setMiningAura,label:mineMaster?yk(lang,mineMaster.nameRu,mineMaster.name):'Mine Master',bonus:'+10%'},
      {value:earthyAura,set:setEarthyAura,label:ru?'Друг земли':'Earthy Friend',bonus:ru?'+10% каменным':'+10% rock'},
      {value:leaderAround,set:setLeaderAround,label:ru?'Мотивационный лидер':'Motivational Leader',bonus:'+5%'},
      {value:patternAura,set:setPatternAura,label:ru?'Уникальный узор':'Unique Pattern',bonus:'+10%'},
      {value:shinyAura,set:setShinyAura,label:ru?'Сияющая аура':'Shiny Aura',bonus:'+5%'},
      {value:stormAura,set:setStormAura,label:ru?'Заряженный бурей':'Storm Charged',bonus:'×2'}]).map(o=><label key={o.label} className="yk-check"><input type="checkbox" checked={o.value} onChange={e=>o.set(e.target.checked)}/>{o.label} · {o.bonus}</label>)}
      </div></div>
      </details>
      <details className="yk-clay-fold yk-clay-explanation">
        <summary><span><b>{ru?'Как работает карьер':'How the pit works'}</b><small>{ru?'Расчёт и ограничения':'Calculation and limitations'}</small></span></summary>
        <div className="yk-clay-fold-body">
          <dl className="yk-clay-extra-results"><div><dt>{ru?'База (пустой, без бонусов)':'Base (empty, no bonuses)'}</dt><dd>{formatFarmTime(baseTime,lang)}</dd></div><div><dt>{ru?'Осталось по завершённым шагам':'Remaining by completed steps'}</dt><dd>{rangeTime(completeFast,completeSlow)}</dd></div><div><dt>{ru?'Точный таймер игры':'Exact game timer'}</dt><dd>{rangeTime(fastest,slowest)}</dd></div><div><dt>{ru?'Точный полный цикл':'Exact full cycle'}</dt><dd>{rangeTime(fullFast,fullSlow)}</dd></div></dl>
          <p>{ru?'Глина собирается за 3 с базового сбора. После этого карьер нужно снова раскопать — самовосстановления нет.':'Clay takes 3 s to gather at base speed. Reopen the pit after collection; it does not refill passively.'}</p>
          <p>{ru?'720 шагов по 20 с. По завершении раскопки каждый неголодный копатель тратит '+STAMINA_CHUNK+' единиц (1 заряд) выносливости; особые бонусы к расходу не учтены.':'720 steps of 20 s each. Each non-hungry digger pays '+STAMINA_CHUNK+' internal units (1 chunk) on completion, before stamina-specific skills.'}</p>
          <p>{ru?'Автоприоритет сборщика: если забор глины выше выращивания, основной садовод проверяет доступность после рабочего шага. Если сборщик — напарник на мутированной культуре, его собственная проверка может не сработать. Лучше назначать сборщику самостоятельное выращивание или выделить отдельного мона.':'Auto-priority: a primary grower checks for available clay after work steps. A mutation partner may not recheck its own priorities, so use a solo crop grower or a dedicated collector.'}</p>
          <p>{ru?'Предполагаются постоянные бонусы и фаза, свободный склад и непрерывная работа. Голод, смена дня и ночи, перерывы, дорога и кормление меняют реальное время. Silk Show не влияет на раскопку.':'Constant phase and bonuses, free storage and uninterrupted work are assumed. Hunger, phase transitions, travel, feeding and breaks affect real time. Silk Show does not affect excavation.'}</p>
        </div>
      </details>
    </div>
  );
}
