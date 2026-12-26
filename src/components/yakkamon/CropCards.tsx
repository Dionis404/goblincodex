import { useState } from 'react';
import FarmIdeal from './FarmIdeal';
import {witnessedPlan,type FarmRollIndex,type FarmOptimal} from '../../lib/yakkamon-farm-optimal';
import type { Crop } from './FarmTables';
import { TypeChip } from './ui';
import { yk, type YkLang } from './useYkLang';
import { canSelectFarmSkill, farmerWorkSkillLevels, formatFarmTime, formatFarmRange, type FarmWorkSkill } from './farm-work';
import './farm-cards.css';
import FarmerGrowthFields,{farmerGrowthRange,defaultFarmerGrowth,type FarmerGrowth,type FarmerRarityLabels} from './FarmerGrowthFields';
import {workSpeed,cropCombinedSpeed,cropTime} from '../../lib/yakkamon-work';

type LabelMap = Record<string, { en: string; ru: string | null }>;

export const cropSpeedSkillIds = [
  'green-thumb', 'photosynthesis', 'verdant-touch',
  'rock-fruit-enthusiast', 'fruity-friend', 'enthusiast', 'motivational-leader',
  'friendly', 'helpful-farmer', 'night-crawler', 'iridescent', 'dexterous', 'naturally-handy', 'light-seeker', 'proud-minded', 'solitary',
];

type CropRole = 'grower' | 'partner';

interface Props {
  rolls:FarmRollIndex; optimal:Record<string,FarmOptimal>; idealLabels:Record<string,{name:string;nameRu?:string|null}>;
  crops: Record<string, Crop>;
  mutations: Record<string, Record<string, string>>;
  typeLabels: LabelMap;
  skills: FarmWorkSkill[];
  lang: YkLang;
  rarityLabels: FarmerRarityLabels;
  farmSpecies: {id:string;name:string;type:string;rarity:string}[];
}

const growerTypes: Record<string, string> = { rockfruit: 'rock', grass: 'grass', psycrop: 'psychic' };
interface GrowSettings extends FarmerGrowth {level:number;fedStacks:number;hungry:boolean;}
const defaultGrower:GrowSettings={...defaultFarmerGrowth,level:1,fedStacks:0,hungry:false};
export default function CropCards({ crops, mutations, typeLabels, skills, lang, rarityLabels, farmSpecies,rolls,optimal,idealLabels }: Props) {
  const ru = lang === 'ru';
  const bonuses = skills.map((skill) => ({
    id: skill.id,
    name: yk(lang, skill.nameRu, skill.name),
    type: skill.type,
    generic: skill.pool === 'generic',
    compatibleSpecies: skill.compatibleSpecies,
    rules: skill.work?.rules
      .map((rule, index) => ({
        ...rule,
        auraKey: rule.reach?.who === 'others' ? `${skill.id}:${index}` : undefined,
      }))
      .filter(({ effect, when, reach }) =>
        effect.kind === 'speed' && (effect.percent ?? 0) > 0
        && (when?.job === 'work' || when?.job === 'farm')
        && (!reach || reach.who === 'self' || reach.who === 'others')) ?? [],
  }));
  const [skillIds, setSkillIds] = useState<Record<string, Partial<Record<CropRole, string[]>>>>({});
  const toggleSkill = (cropId: string, role: CropRole, skillId: string, checked: boolean) => {
    setSkillIds((previous) => {
      const byRole = previous[cropId] ?? {};
      const selected = byRole[role] ?? [];
      return { ...previous, [cropId]: { ...byRole, [role]: checked
        ? [...selected, skillId] : selected.filter((id) => id !== skillId) } };
    });
  };
  const [watered, setWatered] = useState(false);
  const [waterSpeed,setWaterSpeed]=useState(100);
  const [phase,setPhase]=useState<'day'|'night'>('day');
  const [workSettings,setWorkSettings]=useState<Record<string,GrowSettings>>({});
  const changeWorker=(id:string,role:CropRole,patch:Partial<GrowSettings>)=>setWorkSettings(prev=>({...prev,[id+':'+role]:{...(prev[id+':'+role]??defaultGrower),...patch}}));
  const cropName = (id: string) => yk(lang, crops[id]?.nameRu, crops[id]?.name?.split('|')[0] ?? id);
  const typeName = (id: string) => yk(lang, typeLabels[id]?.ru, typeLabels[id]?.en ?? id);

  return (
    <section id="crops" className="yk-crops" aria-labelledby="yk-crops-heading">
      <h2 className="yk-h3" id="yk-crops-heading">{ru ? 'Культуры' : 'Crops'}</h2>
      <div className="yk-production-controls">
        <label className="yk-check">
          <input type="checkbox" checked={watered} onChange={(event) => setWatered(event.target.checked)} />
          <span>{ru ? 'С поливом' : 'With watering'}</span>
        </label>
        {watered&&<label className="yk-field"><span>{ru?'Скорость полива, %':'Watering speed, %'}</span><input type="number" min={10} max={1000} className="yk-select" value={waterSpeed} onChange={e=>setWaterSpeed(Math.max(10,Math.min(1000,+e.target.value||100)))}/></label>}
        <label className="yk-field"><span>{ru?'Фаза':'Phase'}</span><select className="yk-select" value={phase} onChange={e=>setPhase(e.target.value as 'day'|'night')}><option value="day">{ru?'День':'Day'}</option><option value="night">{ru?'Ночь':'Night'}</option></select></label>
        <p className="yk-muted-p">
          {ru
            ? 'Например, +30% к скорости делит время шага роста на 1,3. В расчёте работники начинают одновременно и до урожая работают без перерыва.'
            : 'For example, +30% speed divides the growth step time by 1.3. Workers start together and work continuously until harvest.'}
        </p>
      </div>
      <p className="yk-crop-water-note">
        <TypeChip type="water" label={typeName('water')} small />
        {ru
          ? 'Полив тратит 1 воду каждые 20 с и продвигает растущие культуры в зоне действия на 4,5 обычного шага роста. Урожай собирает садовод на своём следующем шаге.'
          : 'Watering uses 1 water every 20 s and advances growing crops within range by 4.5 growth steps. The grower harvests on their next step.'}
      </p>
      {[
        { id: 'base', label: ru ? 'Базовые культуры' : 'Base crops', crops: Object.entries(crops).filter(([, crop]) => !crop.base) },
        { id: 'mutations', label: ru ? 'Мутации' : 'Mutations', crops: Object.entries(crops).filter(([, crop]) => crop.base) },
      ].map((group) => (
        <div key={group.id} className="yk-resource-group">
          <h3 className="yk-h4">{group.label}</h3>
          <div className="yk-production-grid">
            {group.crops.map(([id, crop]) => {
              const base = crop.base ?? id;
              const grower = growerTypes[base];
              const partner = Object.entries(mutations[base] ?? {}).find(([, result]) => result === id)?.[0];
              const baseMs = cropTime(crop.cycleMs, 1);
              const workers = ([
                { role: 'grower', type: grower, label: ru ? 'Садовод' : 'Grower' },
                ...(partner ? [{ role: 'partner' as const, type: partner, label: ru ? 'Напарник' : 'Partner' }] : []),
              ] satisfies { role: CropRole; type: string; label: string }[]).map((worker) => {
                const settings=workSettings[id+':'+worker.role]??defaultGrower;
                const candidates=new Set(farmSpecies.filter(m=>m.type===worker.type&&m.rarity===settings.rarity).map(m=>m.id));
                const eligible = bonuses.map(b=>({...b,compatibleSpecies:b.compatibleSpecies?.filter(id=>candidates.has(id))}))
                  .filter(b=>!b.compatibleSpecies||b.compatibleSpecies.length>0)
                  .flatMap((bonus) => {
                    const rules = bonus.rules.filter(({ when, reach }) =>
                      (!when?.resource || when.resource === crop.resource)
                      && (partner || (when?.while?.kind !== 'site_shared' && reach?.who !== 'others')));
                    return rules.length ? [{ ...bonus, rules }] : [];
                  });
                const selected = eligible.filter((bonus) => skillIds[id]?.[worker.role]?.includes(bonus.id));
                return { ...worker, eligible, selected, settings, witness:(ids:string[],fed=settings.fedStacks)=>witnessedPlan(rolls,candidates,ids,settings.level,settings.pace,settings.variant,settings.tier,fed) };
              });
              const speedRanges = workers.map((worker,idx)=>{
                const appliedAuras=new Set<string>();let percent=0;
                if(workers.some(w=>w.settings.variant===2))percent+=10;
                if(workers.some(w=>w.settings.variant&&w.settings.variant!==2))percent+=5;
                for(const [j,source] of workers.entries())for(const skill of source.selected.slice(0,farmerWorkSkillLevels.filter(l=>l<=source.settings.level).length))for(const r of skill.rules){
                  const who=r.reach?.who??'self';
                  if(who==='self'&&idx!==j||who==='others'&&idx===j||r.when?.time&&r.when.time!==phase)continue;
                  if(r.when?.while?.kind==='site_shared'&&workers.length<2||r.when?.while?.kind==='alone_at_site'&&workers.length>1||r.when?.while?.kind==='alone_on_job_kind'&&workers.length>1)continue;
                  if(r.auraKey){if(appliedAuras.has(r.auraKey))continue;appliedAuras.add(r.auraKey)}
                  percent+=r.effect.percent??0;
                }
                const g=worker.settings,[min,max]=farmerGrowthRange(g,g.level);
                return {min:workSpeed(min,percent,g.fedStacks,1,g.hungry),max:workSpeed(max,percent,g.fedStacks,1,g.hungry)};
              });
              const slow=cropCombinedSpeed(speedRanges[0].min,speedRanges[1]?.min),fast=cropCombinedSpeed(speedRanges[0].max,speedRanges[1]?.max);
              const dryFast=cropTime(crop.cycleMs,fast),drySlow=cropTime(crop.cycleMs,slow);
              const adjustedFast=cropTime(crop.cycleMs,fast,watered?waterSpeed/100:undefined),adjustedSlow=cropTime(crop.cycleMs,slow,watered?waterSpeed/100:undefined);
              const hasBonuses=dryFast!==baseMs||drySlow!==baseMs;
              return (
                <article key={id} id={`crop-${id}`} className="yk-production-card">
                  <header>
                    <span className="yk-production-art">
                      <img src={`/sprites/yakkamon/resources/${crop.resource}.webp`} alt="" width={40} height={40} decoding="async" />
                    </span>
                    <div>
                      <h4>{cropName(id)}</h4>
                      <span>{ru ? 'Урожай' : 'Yield'} ×{crop.yield}</span>
                    </div>
                  </header>
                  <FarmIdeal result={optimal['crop-'+id]} labels={idealLabels} lang={lang}/>
                  {workers.map(({ role, type, label, eligible, selected, settings, witness }) => (
                    <details className="yk-work-skills" key={role} data-crop-role={role}>
                      <summary>
                        {label}{' '}{type && <TypeChip type={type} label={typeName(type)} small />}
                        <span className="yk-work-skill-count">{selected.length}/{farmerWorkSkillLevels.filter(l=>l<=settings.level).length}</span>
                      </summary>
                      <div className="yk-production-controls"><label className="yk-field"><span>{ru?'Уровень':'Level'}</span><select className="yk-select" value={settings.level} onChange={e=>{const level=+e.target.value;changeWorker(id,role,{level,fedStacks:Math.min(1,settings.fedStacks)});setSkillIds(prev=>({...prev,[id]:{...(prev[id]??{}),[role]:[]}}))}}>{Array.from({length:10},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
                      <FarmerGrowthFields growth={settings} rarityLabels={Object.fromEntries(Object.entries(rarityLabels).filter(([rarity])=>farmSpecies.some(m=>m.rarity===rarity&&m.type===type)))} lang={lang} onChange={patch=>{changeWorker(id,role,{...patch,fedStacks:Math.min(1,settings.fedStacks)});setSkillIds(prev=>({...prev,[id]:{...(prev[id]??{}),[role]:[]}}))}}/>
                      <label className="yk-field"><span>{ru?'Сытость (заряды)':'Well Fed stacks'}</span><select className="yk-select" value={settings.fedStacks} onChange={e=>changeWorker(id,role,{fedStacks:+e.target.value})}>{[0,1,2,3].map(n=><option key={n} disabled={n>1&&!witness(selected.map(s=>s.id),n)}>{n}</option>)}</select></label>
                      <label className="yk-check"><input type="checkbox" checked={settings.hungry} onChange={e=>changeWorker(id,role,{hungry:e.target.checked})}/>{ru?'Голодный ×0,25':'Hungry ×0.25'}</label></div>
                      <p className="yk-production-effect">{ru ? 'Навыки открываются на 1, 4 и 8 ур.' : 'Skills unlock at levels 1, 4 and 8.'}</p>
                      <div className="yk-work-skill-options" role="group" aria-label={`${cropName(id)} — ${label}`}>
                        {eligible.map((bonus) => (
                          <label className="yk-check" key={bonus.id}>
                            <input type="checkbox" checked={selected.includes(bonus)}
                              disabled={!selected.includes(bonus)&&(!canSelectFarmSkill(bonus, selected, farmerWorkSkillLevels.filter(l=>l<=settings.level).length)||!witness([...selected.map(s=>s.id),bonus.id]))}
                              onChange={(event) => toggleSkill(id, role, bonus.id, event.target.checked)} />
                            <span>{bonus.name}{bonus.rules.map(({ effect, when, reach }) =>
                              ` · +${effect.percent}%`
                              + (reach?.who === 'others' ? (ru ? ' другому работнику' : ' to the other worker') : '')
                              + (when?.time === 'day' ? (ru ? ' днём' : ' by day') : '')
                              + (when?.while?.kind === 'site_shared' ? (ru ? ' вдвоём' : ' on a shared site') : '')).join('')}</span>
                          </label>
                        ))}
                      </div>
                    </details>
                  ))}
                  <dl className="yk-production-time">
                    <div><dt>{ru ? 'Базовое время' : 'Base time'}</dt><dd>{formatFarmTime(baseMs, lang)}</dd></div>
                    {hasBonuses && <div><dt>{ru ? 'С параметрами работников' : 'With worker parameters'}</dt><dd>{formatFarmRange(dryFast,drySlow,v=>formatFarmTime(v,lang))}</dd></div>}
                    {watered&&<div><dt>{ru?'С поливом':'With watering'}</dt><dd>{formatFarmRange(adjustedFast,adjustedSlow,v=>formatFarmTime(v,lang))}</dd></div>}
                    <div><dt>{ru?'Базовый урожай в час':'Base yield per hour'}</dt><dd>{formatFarmRange(3600000*crop.yield/adjustedSlow,3600000*crop.yield/adjustedFast,v=>v.toLocaleString(lang,{maximumFractionDigits:2}))}</dd></div>
                  </dl>
                  <p className="yk-production-effect">{ru?'Учитывается базовый урожай, постоянная фаза, сытость и скорость. Не включены дополнительные бонусы к урожаю, перерывы, дорога и нехватка воды.':'Base yield only; constant phase, food buffs and speed. Additional yield bonuses, breaks, travel and limited water are not included.'}</p>

                  {crop.base ? (
                    <p className="yk-crop-mutations">{ru ? 'Мутация культуры' : 'Mutation of'} <a href={`#crop-${crop.base}`}>{cropName(crop.base)}</a></p>
                  ) : (
                    <ul className="yk-crop-mutations">
                      {Object.entries(mutations[id] ?? {}).map(([type, result]) => (
                        <li key={type}>
                          <TypeChip type={type} label={typeName(type)} small />
                          <span aria-hidden="true">·</span>
                          <a href={`#crop-${result}`}>{cropName(result)}</a>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
