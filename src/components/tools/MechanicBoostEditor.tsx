import {sflItemIcon} from '../../lib/item-icons';
import {useEffect,useMemo,useState,type Dispatch,type SetStateAction} from 'react';
import BoostPanel from '../BoostPanel';
import {SKILLS,describeSkillRank,SKILL_ICONS} from '../../lib/skills';
import {mechanicRank,type MechanicSetup} from '../../lib/sfl-growing';
import {MECHANIC_BOOST_FALLBACK,LEGACY_BOOST_TEXT,type MechanicBoostEntry} from '../../lib/mechanic-boost-catalog';
import './FarmMechanicSections.css';
import {pickBoostText,useBoostLang} from '../../lib/useBoostLang';

const base=new Map(MECHANIC_BOOST_FALLBACK.map(x=>[x.name,x]));
let catalogRequest:Promise<Map<string,MechanicBoostEntry>>|undefined;
let current=base;
function useCatalog(){
 const [catalog,setCatalog]=useState(current);
 useEffect(()=>{
  let active=true;
  catalogRequest??=fetch('/api/mechanic-boosts.json').then(r=>{if(!r.ok)throw Error('catalog');return r.json();}).then((data:{items:MechanicBoostEntry[]})=>{
   current=new Map(base);for(const x of data.items??[])current.set(x.name,x);return current;
  }).catch(()=>{catalogRequest=undefined;return base;});
  catalogRequest.then(x=>{if(active)setCatalog(x);});return()=>{active=false;};
 },[]);
 return catalog;
}
const skillMap=new Map(SKILLS.map(s=>[s.name,s]));
const sourceName=(n:string)=>n.split(' / ')[0];
function spriteFor(n:string,items:Map<string,MechanicBoostEntry>){const label=sourceName(n).split(' · ')[0],sprite=items.get(label)?.sprite;return (label==='Соляная ферма'?sflItemIcon('Salt'):undefined)??SKILL_ICONS[label]??sflItemIcon(label,items.get(label)?.type==='wearable'?'wearable':'any')??(sprite?'/sprites/'+sprite:undefined);}
export function MechanicBoostIcon({name,catalog=base}:{name:string;catalog?:Map<string,MechanicBoostEntry>}){
 const src=spriteFor(name,catalog);
 return src?<img className="gcm-boost-icon" src={src} alt="" loading="lazy"/>:<span className="gcm-boost-placeholder" aria-hidden="true">+</span>;
}
export type DisplayEffect={name:string;value:string;kind:string};
const effectKinds:Record<string,string>={yield:'Урожай / добыча',chance:'Шанс',time:'Время роста',speed:'Время восстановления',cost:'Стоимость',oil:'Нефть',harvests:'Сборы',streak:'Серия',area:'Зона'};
export function AppliedMechanicEffects({effects,preview=0}:{effects:DisplayEffect[];preview?:number}){
 const catalog=useCatalog();
 const groups=useMemo(()=>{const m=new Map<string,DisplayEffect[]>();for(const e of effects)m.set(e.name,[...(m.get(e.name)??[]),e]);return [...m];},[effects]);
 if(!groups.length)return <p className="gcm-no-effects">Нет активных бонусов для выбранного расчёта.</p>;
 const cards=(entries:typeof groups)=><div className="gcm-applied-grid">{entries.map(([name,es])=><div className="gcm-applied" key={name}><MechanicBoostIcon name={name} catalog={catalog}/><div><strong>{name}</strong>{es.map((e,i)=><div className="gcm-applied-row" key={i}><small>{effectKinds[e.kind]??e.kind}</small><b>{e.value}</b></div>)}</div></div>)}</div>;
 return <>{cards(preview?groups.slice(0,preview):groups)}{preview>0&&groups.length>preview&&<details className="gcm-adjust"><summary>Ещё бонусы ({groups.length-preview})</summary>{cards(groups.slice(preview))}</details>}</>;

}

export default function MechanicBoostEditor({setup,set,items,skills,badges=[],relevant,subject,scopeLabel='Для этой культуры'}:{setup:MechanicSetup;set:Dispatch<SetStateAction<MechanicSetup>>;items:string[];skills:string[];badges?:string[];relevant?:ReadonlySet<string>;subject?:string;scopeLabel?:string}){
 const catalog=useCatalog(),lang=useBoostLang();
 const [query,setQuery]=useState(''),[scope,setScope]=useState<'relevant'|'all'|'selected'>('relevant');
 const q=query.toLowerCase().trim();
 const itemNames=[...new Set(items)],skillNames=[...new Set(skills)],badgeNames=[...new Set(badges)];
 const selectedCount=itemNames.filter(x=>setup.items.includes(x)).length+skillNames.filter(x=>mechanicRank(setup,x)>0).length+badgeNames.filter(x=>setup.badges.includes(x)).length;
 const appliedCount=relevant?[...itemNames,...skillNames,...badgeNames].filter(x=>relevant.has(x)&&(setup.items.includes(x)||setup.badges.includes(x)||mechanicRank(setup,x)>0)).length:null;
 const itemDescriptions=(n:string)=>{const entry=catalog.get(n);return LEGACY_BOOST_TEXT[n]?[{text:LEGACY_BOOST_TEXT[n],debuff:false}]:(entry?.boosts??[]).map(b=>({text:pickBoostText(lang,b.ru,b.en),debuff:b.isDebuff})).filter(b=>b.text);};
 const isSelected=(n:string)=>setup.items.includes(n)||setup.badges.includes(n)||mechanicRank(setup,n)>0;
 const matches=(n:string)=>{if(scope==='selected'&&!isSelected(n))return false;if(scope==='relevant'&&relevant&&!relevant.has(n))return false;const sk=skillMap.get(n);return !q||[n,sk?.description,sk?.debuffDescription,...itemDescriptions(n).map(x=>x.text)].some(x=>x?.toLowerCase().includes(q));};
 const toggle=(key:'items'|'badges',value:string,on:boolean)=>set(s=>({...s,[key]:on?[...new Set([...s[key],value])]:s[key].filter(x=>x!==value)}));
 const itemCard=(n:string,key:'items'|'badges')=>{
  const checked=setup[key].includes(n);
  return <label className="gcm-boost-card ref-marvel-boost-check" data-selected={checked} key={n}><input type="checkbox" checked={checked} onChange={e=>toggle(key,n,e.target.checked)}/><MechanicBoostIcon name={n} catalog={catalog}/><span className="gcm-boost-content"><strong>{n}</strong>{itemDescriptions(n).map((b,i)=><small className={b.debuff?'gcm-boost-debuff':'gcm-boost-positive'} key={i}>{b.text}</small>)}{!itemDescriptions(n).length&&<small>Описание отсутствует в каталоге</small>}</span></label>;
 };
 const filteredItems=itemNames.filter(matches),filteredSkills=skillNames.filter(matches),filteredBadges=badgeNames.filter(matches);
 const group=(title:string,names:string[],key:'items'|'badges')=>names.length>0&&<section className="gcm-boost-group"><h3>{title} <small>{names.length}</small></h3><div className="gcm-boost-grid">{names.map(n=>itemCard(n,key))}</div></section>;
 function reset(){set(s=>({...s,items:s.items.filter(x=>!itemNames.includes(x)),badges:s.badges.filter(x=>!badgeNames.includes(x)),skills:Object.fromEntries(Object.entries(s.skills).filter(([n])=>!skillNames.includes(n)))}));}
 return <BoostPanel title="Бонусы" subtitle={subject} triggerLabel="Настроить бонусы" count={selectedCount} status={appliedCount!==null?'В расчёте: '+appliedCount:undefined} controls={<div className="gcm-boost-toolbar"><input className="gcm-search" type="search" placeholder="Поиск по названию или бонусу" value={query} onChange={e=>setQuery(e.target.value)}/><div className="gcm-segments" role="group" aria-label="Фильтр бонусов">{relevant&&<button type="button" aria-pressed={scope==='relevant'} onClick={()=>setScope('relevant')}>{scopeLabel}</button>}<button type="button" aria-pressed={scope==='all'||(!relevant&&scope==='relevant')} onClick={()=>setScope('all')}>Все</button><button type="button" aria-pressed={scope==='selected'} onClick={()=>setScope('selected')}>Выбранные</button></div></div>} footer={<button className="gc-btn-secondary" type="button" disabled={!selectedCount} onClick={reset}>Снять бонусы раздела</button>}>
  <p className="gcm-muted">Оформление и описания из каталога NFT и дерева навыков. Активные предметы импортируются с выбранной фермы; изменения влияют только на расчёт. {relevant?' «'+scopeLabel+'» показывает только эффекты, которые меняют выбранный расчёт при текущих условиях. «Выбранные» включает и активные бонусы для других расчётов.':''}</p>
  {group('Коллекционные предметы',filteredItems.filter(x=>catalog.get(x)?.type!=='wearable'),'items')}
  {group('Одежда и инструменты',filteredItems.filter(x=>catalog.get(x)?.type==='wearable'),'items')}
  {filteredSkills.length>0&&<section className="gcm-boost-group"><h3>Навыки <small>{filteredSkills.length}</small></h3><div className="gcm-boost-grid">{filteredSkills.map(n=>{const sk=skillMap.get(n),rank=mechanicRank(setup,n),max=sk?.upgrade?.maxLevel??1;return <label className="gcm-boost-card gcm-boost-skill" data-selected={rank>0} key={n}><MechanicBoostIcon name={n} catalog={catalog}/><span className="gcm-boost-content"><strong>{n}</strong><small className="gcm-boost-positive">{sk?.description}</small>{sk?.debuffDescription&&<small className="gcm-boost-debuff">{sk.debuffDescription}</small>}<select aria-label={'Ранг '+n} value={rank} onChange={e=>set(s=>({...s,skills:{...s.skills,[n]:Number(e.target.value)}}))}><option value={0}>Выкл.</option>{Array.from({length:max},(_,i)=>{const d=sk?.upgrade?describeSkillRank(sk.upgrade.effect,i as 0|1|2):null;return <option value={i+1} key={i}>{max===1?'Изучен':'Ранг '+(i+1)}{d?' · '+d.text+(d.debuffText?' / '+d.debuffText:''):''}</option>})}</select></span></label>})}</div></section>}
  {group('Старые достижения',filteredBadges,'badges')}
  {!filteredItems.length&&!filteredSkills.length&&!filteredBadges.length&&<p className="gcm-no-effects">Ничего не найдено. Измените фильтр или поисковый запрос.</p>}
 </BoostPanel>;
}
