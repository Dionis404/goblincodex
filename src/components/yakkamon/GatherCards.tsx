import { useState } from 'react';
import FarmIdeal from './FarmIdeal';
import {witnessedPlan,type FarmRollIndex,type FarmOptimal} from '../../lib/yakkamon-farm-optimal';
import { ykRoleLevelCap } from '../../lib/yakkamon-stats';
import type { ResourceNode } from './FarmTables';
import { canSelectFarmSkill, farmerWorkSkillLevels, formatFarmTime, formatFarmRange, type FarmWorkSkill } from './farm-work';
import ClayExcavation from './ClayExcavation';
import FarmerGrowthFields, { farmerGrowthRange, defaultFarmerGrowth, type FarmerGrowth, type FarmerRarityLabels } from './FarmerGrowthFields';
import { TypeChip } from './ui';
import { yk, type YkLang } from './useYkLang';
import './farm-cards.css';
import { workSpeed, workInterval, refillInterval } from '../../lib/yakkamon-work';

const gatherGroups = [
  { id: 'renewable', ru: 'Дерево и ягоды', en: 'Wood and berries', nodes: ['tree', 'bush'] },
  { id: 'bottomless', ru: 'Камень и вода', en: 'Stone and water', nodes: ['stone', 'water'] },
  { id: 'clay', ru: 'Глина и открытие карьера', en: 'Clay and reopening the pit', nodes: ['clay'] },
];
const nodeNames: Record<string, string> = {
  tree: 'Дуб', bush: 'Ягодный куст', stone: 'Валун', clay: 'Глиняный карьер', water: 'Источник воды',
};
export const gatherSkillIds = [
  'enthusiast', 'expert-gatherer', 'proficient-gatherer', 'consecutive-gatherer', 'shredder', 'strong-sniffer',
  'wood-chopper', 'bird-berries', 'storage-pouch',
  'rock-dweller', 'geologist', 'clay-collector', 'photosynthesis', 'night-crawler', 'iridescent', 'dexterous', 'naturally-handy', 'motivational-leader', 'light-seeker', 'proud-minded', 'solitary',
  'sea-swimmer', 'natural-fisherman', 'tidecaller', 'absorbent',
];
export const regenerationSkillIds = ['photosynthesis', 'enthusiast', 'motivational-leader','dexterous','naturally-handy','night-crawler','iridescent','light-seeker','proud-minded','solitary'];

interface Props {
  rolls:FarmRollIndex; optimal:Record<string,FarmOptimal>; idealLabels:Record<string,{name:string;nameRu?:string|null}>;
  nodes: Record<string, ResourceNode>;
  skills: FarmWorkSkill[];
  regenerationSkills: FarmWorkSkill[];
  excavationSkills: FarmWorkSkill[];
  diggerSpecies: {id:string;name:string;type:string;rarity:string}[];
  farmSpecies: {id:string;name:string;type:string;rarity:string}[];
  rarityLabels: FarmerRarityLabels;
  labels: Record<string, { en: string; ru: string | null }>;
  typeLabels: Props['labels'];
  lang: YkLang;
}

interface GatherSettings extends FarmerGrowth { level:number; fedStacks:number; hungry:boolean; phase:'day'|'night'; }
const defaultGather:GatherSettings={...defaultFarmerGrowth,level:1,fedStacks:0,hungry:false,phase:'day'};
interface RegenerationSettings extends FarmerGrowth {
  active: boolean;
  level: number;
  skillIds: string[];
  fedStacks: number;
  hungry: boolean;
}

const activeRegenerationMs = 20_000;
const activeRegenerationStamina = 25;
const minimumRegenerationLevel = 3;
const regeneratorLevels = Array.from(
  { length: ykRoleLevelCap.farmer - minimumRegenerationLevel + 1 },
  (_, index) => minimumRegenerationLevel + index,
);
const defaultRegeneration: RegenerationSettings = {
  ...defaultFarmerGrowth, active: false, level: minimumRegenerationLevel, skillIds: [], fedStacks: 0, hungry:false,
};

export default function GatherCards({ nodes, skills, regenerationSkills, excavationSkills, diggerSpecies, farmSpecies, rarityLabels, labels, typeLabels, lang, rolls, optimal, idealLabels }: Props) {
  const ru = lang === 'ru';
  const [gatherSettings,setGatherSettings]=useState<Record<string,GatherSettings>>({});
  const setGather=(id:string,patch:Partial<GatherSettings>)=>setGatherSettings(prev=>({...prev,[id]:{...(prev[id]??defaultGather),...patch}}));
  const [skillIds, setSkillIds] = useState<Record<string, string[]>>({});
  const toggleSkill = (nodeId: string, skillId: string, checked: boolean) => {
    setSkillIds((previous) => {
      const selected = previous[nodeId] ?? [];
      return { ...previous, [nodeId]: checked
        ? [...selected, skillId]
        : selected.filter((id) => id !== skillId) };
    });
  };
  const [regenerationByNode, setRegenerationByNode] = useState<Record<string, RegenerationSettings>>({});
  const setRegeneration = (id: string, patch: Partial<RegenerationSettings>) => {
    setRegenerationByNode((previous) => ({
      ...previous,
      [id]: { ...(previous[id] ?? defaultRegeneration), ...patch },
    }));
  };
  const gatherBonuses = skills.flatMap((item) => {
    const rule = item.work?.rules.find(({ effect, when, reach }) =>
      !reach && (when?.job === 'gather' || (when?.job === 'work' && effect.kind === 'speed')) && (effect.kind==='speed'||effect.kind==='node_recharge'||effect.kind==='bonus_per'||effect.kind==='bonus_chance'));
    if (!rule) return [];
    const { effect } = rule;
    const effects: Record<string, string> = {
      speed: ru ? `сбор +${effect.percent}%` : `gather speed +${effect.percent}%`,
      node_recharge: ru ? `восстановление ×${effect.times}` : `refill speed ×${effect.times}`,
      bonus_per: ru ? `+1 каждый ${effect.every}-й сбор` : `+1 every ${effect.every} gathers`,
      bonus_chance: ru ? `+${effect.amount} с шансом ${effect.percent}%` : `+${effect.amount} at ${effect.percent}% chance`,
    };
    return [{
      id: item.id,
      label: `${yk(lang, item.nameRu, item.name)} · ${effects[effect.kind]}`,
      type: item.type,
      compatibleSpecies: item.compatibleSpecies,
      generic: item.pool === 'generic',
      resource: rule.when?.resource,
      time: rule.when?.time, condition:rule.when?.while?.kind,
      effect,
    }];
  });
  const resourceName = (id: string) => yk(lang, labels[id]?.ru, labels[id]?.en ?? id);
  const typeName = (id: string) => yk(lang, typeLabels[id]?.ru, typeLabels[id]?.en ?? id);
  const time = (ms: number) => formatFarmTime(ms, lang);
  const regenerationBonuses = regenerationSkills.flatMap((item) => {
    const rule = item.work?.rules.find(({ effect, when, reach }) =>
      effect.kind === 'speed' && effect.percent && when?.job === 'work' && !reach);
    return rule ? [{
      id: item.id,
      name: yk(lang, item.nameRu, item.name),
      percent: rule.effect.percent ?? 0,
      time:rule.when?.time,
      compatibleSpecies:item.compatibleSpecies,
    }] : [];
  });

  return (
    <section id="wood-and-berries" className="yk-production-section" aria-labelledby="yk-gather-heading">
      <h2 className="yk-h3" id="yk-gather-heading">{ru ? 'Добыча ресурсов' : 'Gathering resources'}</h2>
      {gatherGroups.map((group) => (
        <div key={group.id} className="yk-resource-group">
          <h3 className="yk-h4">{yk(lang, group.ru, group.en)}</h3>
          <div className="yk-production-grid">
            {group.nodes.map((id) => {
              const node = nodes[id];
              const settings=gatherSettings[id]??defaultGather;
              const canRegenerate = Boolean(node.regen);
              const regeneration = regenerationByNode[id] ?? defaultRegeneration;
              const regenerate = canRegenerate && regeneration.active;
              const candidatesRegen=new Set(farmSpecies.filter(m=>m.rarity===regeneration.rarity&&m.type==='grass').map(m=>m.id));
              const regenOptions=regenerationBonuses.map(b=>({...b,compatibleSpecies:b.compatibleSpecies?.filter(id=>candidatesRegen.has(id))})).filter(b=>!b.compatibleSpecies||b.compatibleSpecies.length>0);
              const regenSelected=regenOptions.filter(b=>regeneration.skillIds.includes(b.id));
              const regenLimit=farmerWorkSkillLevels.filter(l=>l<=regeneration.level).length;
              const regenWitness=(ids:string[],fed=regeneration.fedStacks)=>witnessedPlan(rolls,candidatesRegen,ids,regeneration.level,regeneration.pace,regeneration.variant,regeneration.tier,fed);
              const skillBonus=regenSelected.slice(0,regenLimit).filter(b=>!b.time||settings.phase===b.time).reduce((n,b)=>n+b.percent,0);
              const [minBonus, maxBonus] = farmerGrowthRange(regeneration,regeneration.level);
              const fastestRegeneration=workInterval(activeRegenerationMs,workSpeed(maxBonus,skillBonus+(regeneration.variant===2?10:regeneration.variant?5:0),regeneration.fedStacks,1,regeneration.hungry));
              const slowestRegeneration=workInterval(activeRegenerationMs,workSpeed(minBonus,skillBonus+(regeneration.variant===2?10:regeneration.variant?5:0),regeneration.fedStacks,1,regeneration.hungry));
              const isClayPit = id === 'clay';
              const resource = resourceName(node.resource);
              const candidates=new Set(farmSpecies.filter(m=>m.rarity===settings.rarity&&(!node.requiresType||m.type===node.requiresType)).map(m=>m.id));
              const eligible = gatherBonuses.filter(b=>!b.resource||b.resource===node.resource).map(b=>({...b,compatibleSpecies:b.compatibleSpecies?.filter(id=>candidates.has(id))})).filter(b=>!b.compatibleSpecies||b.compatibleSpecies.length>0);
              const selected = eligible.filter((bonus) => skillIds[id]?.includes(bonus.id));
              const gatherWitness=(ids:string[],fed=settings.fedStacks)=>witnessedPlan(rolls,candidates,ids,settings.level,settings.pace,settings.variant,settings.tier,fed);
              const active=selected.filter(b=>(!b.time||b.time===settings.phase)&&b.condition!=='site_shared').slice(0,farmerWorkSkillLevels.filter(l=>l<=settings.level).length);
              const [minGatherBonus,maxGatherBonus]=farmerGrowthRange(settings,settings.level);
              const speedPercent = active.reduce((total, { effect }) =>
                total + (effect.kind === 'speed' ? effect.percent ?? 0 : 0), (settings.variant===2?10:settings.variant?5:0));
              const fastestGather=workInterval(node.tickMs,workSpeed(maxGatherBonus,speedPercent,settings.fedStacks,1,id==='bush'?false:settings.hungry));
              const slowestGather=workInterval(node.tickMs,workSpeed(minGatherBonus,speedPercent,settings.fedStacks,1,id==='bush'?false:settings.hungry));
              const baseRefill = node.bottomless ? null : node.regenMs;
              const recharge = active.reduce((fastest, { effect }) =>
                effect.kind === 'node_recharge' ? Math.max(fastest, effect.times ?? 1) : fastest, 1);
              const refillTime = baseRefill !== null
                ? refillInterval(baseRefill,recharge) : null;
              const nextRefill = (regenerationMs: number) => node.bottomless ? 0
                : (regenerate ? Math.min(refillTime ?? Infinity, regenerationMs) : refillTime);
              const fastestRefill = nextRefill(fastestRegeneration);
              const slowestRefill = nextRefill(slowestRegeneration);
              const yieldBonuses = active.filter(({ effect }) =>
                effect.kind === 'bonus_per' || effect.kind === 'bonus_chance');
              const expectedYield=node.yield+yieldBonuses.reduce((n,{effect})=>n+(effect.kind==='bonus_chance'?(effect.amount??0)*(effect.percent??0)/100:(effect.count==='units'?node.yield:1)/(effect.every??1)),0);
              const gatherFields = (<div className="yk-production-controls">
                    <label className="yk-field"><span>{ru?'Уровень':'Level'}</span><select className="yk-select" value={settings.level} onChange={e=>{const level=+e.target.value;setGather(id,{level,fedStacks:Math.min(1,settings.fedStacks)});setSkillIds(prev=>({...prev,[id]:[]}))}}>{Array.from({length:10},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
                    <FarmerGrowthFields growth={settings} rarityLabels={Object.fromEntries(Object.entries(rarityLabels).filter(([rarity])=>farmSpecies.some(m=>m.rarity===rarity&&(!node.requiresType||m.type===node.requiresType))))} lang={lang} onChange={patch=>{setGather(id,{...patch,fedStacks:Math.min(1,settings.fedStacks)});setSkillIds(prev=>({...prev,[id]:[]}))}}/>
                    {!isClayPit&&<label className="yk-field"><span>{ru?'Фаза':'Phase'}</span><select className="yk-select" value={settings.phase} onChange={e=>setGather(id,{phase:e.target.value as GatherSettings['phase']})}><option value="day">{ru?'День':'Day'}</option><option value="night">{ru?'Ночь':'Night'}</option></select></label>}
                    <label className="yk-field"><span>{ru?'Заряды сытости':'Well Fed stacks'}</span><select className="yk-select" value={settings.fedStacks} onChange={e=>setGather(id,{fedStacks:+e.target.value})}>{[0,1,2,3].map(n=><option key={n} disabled={n>1&&!gatherWitness(selected.map(s=>s.id),n)}>{n}</option>)}</select></label>
                    {id!=='bush'&&<label className="yk-check"><input type="checkbox" checked={settings.hungry} onChange={e=>setGather(id,{hungry:e.target.checked})}/>{ru?'Голодный (×0,25 скорости)':'Hungry (×0.25 speed)'}</label>}
                    </div>);
              const gatherSkillFields = (<>
<p className="yk-production-effect">{ru ? 'Навыки одного Яккамона. Открываются на 1, 4 и 8 ур. Несовместимые сочетания недоступны.' : 'Skills of one Yakkamon. Unlock at levels 1, 4 and 8.'}</p>
                      <div className="yk-work-skill-options" role="group"
                        aria-label={`${resource} — ${ru ? 'навыки сборщика' : 'gatherer skills'}`}>
                        {eligible.map((bonus) => (
                          <label className="yk-check" key={bonus.id}>
                            <input type="checkbox" checked={skillIds[id]?.includes(bonus.id) ?? false}
                              disabled={!selected.includes(bonus)&&(!canSelectFarmSkill(bonus, selected, farmerWorkSkillLevels.filter(l=>l<=settings.level).length)||!gatherWitness([...selected.map(s=>s.id),bonus.id]))}
                              onChange={(event) => toggleSkill(id, bonus.id, event.target.checked)} />
                            <span>{bonus.label}{bonus.time?' · '+(bonus.time==='day'?(ru?'днём':'day'):(ru?'ночью':'night')):''}</span>
                          </label>
                        ))}
                      </div>
              </>);
              if(isClayPit) return (
                <article key={id} id="gather-clay" className="yk-production-card yk-clay-card">
                  <header>
                    <span className="yk-production-art"><img src="/sprites/yakkamon/resources/clay.webp" alt="" width={40} height={40} decoding="async" /></span>
                    <div><h4>{ru?'Глиняный карьер':'Clay pit'}</h4>
                    <span>{ru?'Раскопай карьер, затем собери глину.':'Dig open the pit, then gather clay.'}</span></div>
                  </header>
                  <ClayExcavation skills={excavationSkills} rarityLabels={rarityLabels} typeLabels={typeLabels} lang={lang}
                    collectMs={slowestGather} collectFastMs={fastestGather} expectedYield={expectedYield} diggerSpecies={diggerSpecies} rolls={rolls}
                    phase={settings.phase} onPhaseChange={phase=>setGather(id,{phase})}
                    collectorControls={<>{gatherFields}{eligible.length>0&&<div className="yk-clay-skill-group">
                      <h5>{ru?'Навыки сборщика':'Gatherer skills'} · {selected.length}/{farmerWorkSkillLevels.filter(l=>l<=settings.level).length}</h5>
                      {gatherSkillFields}
                    </div>}</>}/>
                  <FarmIdeal result={optimal['gather-'+id]} labels={idealLabels} lang={lang}/>
                </article>
              );
              return (
                <article key={id} id={`gather-${id}`} className="yk-production-card">
                  <header>
                    <span className="yk-production-art">
                      <img src={`/sprites/yakkamon/resources/${node.resource}.webp`} alt="" width={40} height={40} decoding="async" />
                    </span>
                    <div>
                      <h4>{ru ? nodeNames[id] : node.name}</h4>
                      <span>{resource} ×{node.yield} · {node.staminaCost === 0
                        ? (ru ? 'без расхода выносливости' : 'no stamina cost')
                        : `${node.staminaCost/25} ${ru ? 'заряд выносливости' : 'stamina chunk'}`}</span>
                    </div>
                  </header>
                  <FarmIdeal result={optimal['gather-'+id]} labels={idealLabels} lang={lang}/>
                  <details className="yk-work-skills">
                    <summary>{ru?'Параметры сборщика':'Gatherer parameters'}</summary>
                    {gatherFields}
                  </details>
                  {eligible.length>0&&<details className="yk-work-skills">
                    <summary>{ru?'Навыки сборщика':'Gatherer skills'} <span className="yk-work-skill-count">{selected.length}/{farmerWorkSkillLevels.filter(l=>l<=settings.level).length}</span></summary>
                    {gatherSkillFields}
                  </details>}
                  {canRegenerate && <div className="yk-card-regeneration">
                    <label className="yk-check">
                      <input type="checkbox" checked={regeneration.active} onChange={(event) => setRegeneration(id, { active: event.target.checked })} />
                      <span>{ru ? 'Активное восстановление' : 'Active regeneration'}</span>
                    </label>
                  </div>}
                  {regenerate && (
                    <fieldset className="yk-regeneration-settings">
                      <legend>{ru ? 'Бонусы к восстановлению' : 'Regeneration bonuses'}</legend>
                      <div className="yk-production-controls">
                        <label>
                          <span>{ru ? 'Уровень фермера' : 'Farmer level'}</span>
                          <select className="yk-select" value={regeneration.level} onChange={e=>{const level=+e.target.value;setRegeneration(id,{level,skillIds:[],fedStacks:Math.min(1,regeneration.fedStacks)})}}>
                            {regeneratorLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                          </select>
                        </label>
                        <FarmerGrowthFields growth={regeneration} rarityLabels={Object.fromEntries(Object.entries(rarityLabels).filter(([rarity])=>farmSpecies.some(m=>m.rarity===rarity&&m.type==='grass')))} lang={lang}
                          onChange={patch=>setRegeneration(id,{...patch,skillIds:[],fedStacks:Math.min(1,regeneration.fedStacks)})} />
                        <label className="yk-field"><span>{ru?'Сытость (заряды)':'Well Fed stacks'}</span><select className="yk-select" value={regeneration.fedStacks} onChange={e=>setRegeneration(id,{fedStacks:+e.target.value})}>{[0,1,2,3].map(n=><option key={n} disabled={n>1&&!regenWitness(regenSelected.map(s=>s.id),n)}>{n}</option>)}</select></label>
                        <label className="yk-check"><input type="checkbox" checked={regeneration.hungry} onChange={e=>setRegeneration(id,{hungry:e.target.checked})}/>{ru?'Голодный ×0,25':'Hungry ×0.25'}</label>
                        <div className="yk-regen-skills"><p className="yk-production-effect">{ru?'Навыки травяного Яккамона':'Grass Yakkamon skills'} · {regenSelected.length}/{regenLimit}</p>{regenOptions.map(b=><label key={b.id} className="yk-check"><input type="checkbox" checked={regeneration.skillIds.includes(b.id)} disabled={!regenSelected.includes(b)&&(!canSelectFarmSkill(b,regenSelected,regenLimit)||!regenWitness([...regenSelected.map(s=>s.id),b.id]))} onChange={e=>setRegeneration(id,{skillIds:e.target.checked?[...regeneration.skillIds,b.id]:regeneration.skillIds.filter(x=>x!==b.id)})}/>{b.name} · +{b.percent}%{b.time?(b.time==='day'?(ru?' днём':' day'):(ru?' ночью':' night')):''}</label>)}</div>
                      </div>
                    </fieldset>
                  )}
                  <dl className="yk-production-time">
                    <div>
                      <dt>{ru ? 'Сбор' : 'Gathering'}</dt>
                      <dd>{time(node.tickMs)}{(fastestGather!==node.tickMs||slowestGather!==node.tickMs)&&<><br/>{formatFarmRange(fastestGather,slowestGather,time)}</>}</dd>
                    </div>
                    {baseRefill !== null && refillTime !== null && <div>
                      <dt>{ru ? 'Самовосстановление' : 'Passive refill'}</dt>
                      <dd>{time(baseRefill)}{refillTime !== baseRefill && ` → ${time(refillTime)}`}</dd>
                    </div>}
                    {regenerate && <div>
                      <dt>{ru ? 'С активным восстановлением' : 'With active regeneration'}</dt>
                      <dd>{time(activeRegenerationMs)}{(fastestRegeneration !== activeRegenerationMs || slowestRegeneration !== activeRegenerationMs)
                        && ` → ${formatFarmRange(fastestRegeneration, slowestRegeneration, time)}`}</dd>
                    </div>}
                    {fastestRefill !== null && slowestRefill !== null && <div>
                      <dt>{ru ? 'Сбор + ожидание' : 'Gathering + wait'}</dt>
                      <dd>{formatFarmRange(fastestGather + fastestRefill, slowestGather + slowestRefill, time)}</dd>
                    </div>}
                    {fastestRefill!==null && slowestRefill!==null && <div><dt>{ru?'Средняя добыча в час':'Average yield per hour'}</dt><dd>{formatFarmRange(3600000*expectedYield/(slowestGather+slowestRefill),3600000*expectedYield/(fastestGather+fastestRefill),v=>v.toLocaleString(lang,{maximumFractionDigits:2}))}</dd></div>}
                  </dl>
                  {yieldBonuses.map(({ id, effect }) => (
                    <p className="yk-production-effect" key={id}>
                      {effect.kind === 'bonus_chance'
                        ? (ru ? `+${effect.amount} к добыче с шансом ${effect.percent}%` : `+${effect.amount} to yield with a ${effect.percent}% chance`)
                        : effect.count === 'harvests'
                          ? (ru ? `+1 ресурс за каждые ${effect.every} сбора` : `+1 resource every ${effect.every} harvests`)
                          : (ru ? `+1 ресурс за каждые ${effect.every} единицы обычной добычи` : `+1 resource every ${effect.every} base units gathered`)}
                    </p>
                  ))}
                  {node.bottomless && <p className="yk-production-effect">
                    {ru ? 'Бездонная нода. Новый сбор можно начать сразу.' : 'Bottomless node. Gathering can start again immediately.'}
                  </p>}
                  {node.requiresType && <dl className="yk-crop-workers">
                    <div>
                      <dt>{ru ? 'Стихия сборщика' : 'Gatherer type'}</dt>
                      <dd><TypeChip type={node.requiresType} label={typeName(node.requiresType)} small /></dd>
                    </div>
                  </dl>}
                  {canRegenerate && <dl className="yk-crop-workers">
                    <div>
                      <dt>{ru ? 'Работа «Восстановление»' : 'Regenerate job'}</dt>
                      <dd>
                        <TypeChip type="grass" label={yk(lang, typeLabels.grass?.ru, typeLabels.grass?.en ?? 'Grass')} small />
                        {' '}{ru ? `с ${minimumRegenerationLevel} ур.` : `Lv ${minimumRegenerationLevel}+`} · {activeRegenerationStamina/25} {ru ? 'заряд выносливости' : 'stamina chunk'}
                      </dd>
                    </div>
                  </dl>}

                </article>
              );
            })}
          </div>
        </div>
      ))}
      <p className="yk-production-effect">
        {ru
          ? 'Расчёт для одной ноды, одиночного сборщика и постоянных бонусов. Активное восстановление начинается сразу после сбора; переходы, кормление, отдых и заполненность склада не учитываются.'
          : 'One node, one collector and constant bonuses. Active regeneration begins immediately after collection; travel, feeding, rest and full storage are excluded.'}
      </p>
    </section>
  );
}
