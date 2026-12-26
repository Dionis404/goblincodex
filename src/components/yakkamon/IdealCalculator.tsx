import {useMemo,useRef,useState} from 'react';
import type {YkSpecies,YkSkillOverride} from '../../lib/yakkamon';
import type {YkStatProgression} from '../../lib/yakkamon-stats';
import type {DuelRules} from '../../lib/yakkamon-duel';
import {fighterStats,fighterSkills,fighterTiming,type IdealTask,type IdealSkill,type Roll,type Objective} from '../../lib/yakkamon-ideal';
import {Sprite,TypeIcon,RarityChip} from './ui';
import {YkIcon} from './icons';
import FarmerComparison from './FarmerComparison';
import IdealSkillDialog from './IdealSkillDialog';
import type {DuelSkillPosition} from './SkillPosition';
type Labels=Record<string,{ru:string|null;en:string}>;
interface Props{species:YkSpecies; skills:Record<string,IdealSkill>;roles:Record<'farmer'|'fighter',Record<string,Roll[]>>;tasks:IdealTask[];progression:YkStatProgression;matrix:Record<string,Record<string,number>>;rules:DuelRules;types:Labels;archetypes:Labels;samples:number;farmerSamples:number;rarities:Labels;resources:Labels;skillPositions:Record<string,DuelSkillPosition>;skillOverrides:Partial<Record<string,YkSkillOverride>>;}
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:1});
export default function IdealCalculator({species,skills,roles,tasks,progression,matrix,rules,types,archetypes,samples,farmerSamples,rarities,resources,skillPositions,skillOverrides}:Props){
 const [skillId,setSkillId]=useState<string|null>(null);
 const triggerRef=useRef<HTMLElement|null>(null);
 const openSkill=(id:string,trigger:HTMLElement)=>{if(skills[id]){triggerRef.current=trigger;setSkillId(id)}};
 const rawSkill=skillId?skills[skillId]:undefined;
 const override=skillId?skillOverrides[skillId]:undefined;
 const selectedSkill=rawSkill&&override?{...rawSkill,...override,workSummary:null,battleSummary:null}:rawSkill;
 const closeSkill=()=>{setSkillId(null);triggerRef.current?.focus({preventScroll:true});triggerRef.current=null};
 const [role,setRole]=useState<'farmer'|'fighter'>('farmer');
 const [fighterLevel,setFighterLevel]=useState(30),[objective,setObjective]=useState<Objective>('damage'),[row,setRow]=useState('front'),[targetType,setTargetType]=useState('normal'),[targetDef,setTargetDef]=useState(100);
 const fighterRolls=roles.fighter.S??[];
 const archetypeRank=fighterStats(species,progression,fighterLevel,'S',objective); const bestStats=archetypeRank[0];
 const combat=useMemo(()=>bestStats?fighterSkills(fighterRolls,skills,bestStats.stats,fighterLevel,objective,row,targetType,targetDef,species.type,matrix,rules):[],[fighterRolls,skills,bestStats?.arch,friendKey(bestStats?.stats),fighterLevel,objective,row,targetType,targetDef,species.type,matrix,rules]);
 const skillLabel=(id:string)=>skills[id]?.nameRu||skills[id]?.name||id;
 const listSkills=(ids:string[])=>ids.length?ids.map(id=><button type="button" key={id} className="yk-ideal-skill" aria-haspopup="dialog" onClick={e=>openSkill(id,e.currentTarget)}>{skillLabel(id)}</button>):<span className="yk-muted">Нет открытых навыков</span>;
 const roleTabs=<div className="yk-ideal-tabs" role="group" aria-label="Роль"><button type="button" aria-pressed={role==='farmer'} onClick={()=>setRole('farmer')}><YkIcon name="farm" size={18}/> Фермер</button><button type="button" aria-pressed={role==='fighter'} onClick={()=>setRole('fighter')}><YkIcon name="battle" size={18}/> Боец</button></div>;
 return <div className="yk-ideal"><header className="yk-ideal-mon"><Sprite id={species.id} has name={species.name||species.id} size={82}/><div><h2>{species.name||species.id}</h2><p><TypeIcon type={species.type}/> {types[species.type]?.ru||species.type} <RarityChip rarity={species.rarity} label={species.rarityRu||species.rarity}/></p></div>{roleTabs}</header>
 <div className="yk-farmer-tab" hidden={role!=='farmer'}><FarmerComparison species={species} skills={skills} rolls={roles.farmer} tasks={tasks} samples={farmerSamples} onOpenSkill={openSkill}/></div>
 {role==='fighter'&&<>
 <div className="yk-tool-section-title"><h2>Параметры боя</h2><span>Выбранная роль и противник</span></div>
 <div className="yk-ideal-fields"><label>Цель<select className="yk-select" value={objective} onChange={e=>setObjective(e.target.value as Objective)}><option value="damage">Прямой урон</option><option value="tank">Выживаемость</option><option value="support">Поддержка</option></select></label><label>Уровень<input className="yk-select" type="number" min="1" max="30" value={fighterLevel} onChange={e=>setFighterLevel(Math.max(1,Math.min(30,+e.target.value||1)))}/></label><label>Ряд<select className="yk-select" value={row} onChange={e=>setRow(e.target.value)}><option value="front">Передний</option><option value="middle">Средний</option><option value="back">Задний</option></select></label><label>Тип цели<select className="yk-select" value={targetType} onChange={e=>setTargetType(e.target.value)}>{Object.keys(matrix).map(t=><option key={t} value={t}>{types[t]?.ru||t}</option>)}</select></label><label>Защита цели<input className="yk-select" type="number" min="0" max="9999" value={targetDef} onChange={e=>setTargetDef(Math.max(0,Math.min(9999,+e.target.value||0)))}/></label></div>
 {bestStats&&<section className="yk-ideal-card yk-best-card"><small className="yk-tool-kicker"><YkIcon name="star" size={16}/> Профиль S · максимум тира, совместимый генетический профиль</small><h3 className="yk-result-value">{archetypes[bestStats.arch]?.ru||bestStats.arch}</h3><div className="yk-ideal-stats">{Object.entries(bestStats.stats).map(([k,v])=><div key={k}><small>{k.toUpperCase()}</small><b>{v}</b></div>)}</div><p>Интервал автоатаки: {fmt(fighterTiming(bestStats.stats,rules).autoInterval)} с · темп заряда ×{fmt(fighterTiming(bestStats.stats,rules).charge)}</p></section>}
 <div className="yk-tool-section-title"><h2>Наборы навыков под задачу</h2><span>Лучший и альтернативные варианты</span></div><div className="yk-ideal-alternatives">{combat.slice(0,4).map((r,i)=><div key={i} className={i===0?'yk-best-card':undefined}><b>{i===0?'Лучший найденный':'Альтернатива'} · {objective==='damage'?`${fmt(r.damage)} урона лучшим прямым навыком`:`${r.utility} подходящих эффектов`}</b><div className="yk-ideal-skills">{listSkills(r.ids)}</div></div>)}</div>
 <div className="yk-tool-section-title"><h2>Характеристики по архетипам</h2></div><div className="yk-tablewrap"><table className="yk-table"><thead><tr><th>Архетип</th><th>HP</th><th>ATK</th><th>DEF</th><th>SPD</th></tr></thead><tbody>{archetypeRank.map((a,i)=><tr key={a.arch} className={i===0?"is-best":undefined}><th>{archetypes[a.arch]?.ru||a.arch}</th><td>{a.stats.hp}</td><td>{a.stats.atk}</td><td>{a.stats.def}</td><td>{a.stats.spd}</td></tr>)}</tbody></table></div><p className="yk-ideal-note">Основано на {samples} синтетических примерах для выбранного тира и роли. Только базовые расцветки. Это сравнение по выбранной цели, а не симулятор побед: для танка сравнивается HP × (DEF + 10), для поддержки скорость и количество подходящих эффектов, для урона — простой прямой удар. Не моделируются сложные условные эффекты, команды и ротации. Гены не могут максимизировать все характеристики одновременно.</p></>}
 {selectedSkill&&skillId&&<IdealSkillDialog skill={selectedSkill} position={skillPositions[skillId]} types={types} rarities={rarities} resources={resources} onClose={closeSkill}/>}
 </div>;
}
function friendKey(s:Record<string,number>|undefined){return s?Object.values(s).join(','):'';}
