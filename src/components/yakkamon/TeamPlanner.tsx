import {useEffect,useMemo,useRef,useState} from 'react';
import type {YkSpecies} from '../../lib/yakkamon';
import type {YkStatProgression,YkStats} from '../../lib/yakkamon-stats';
import {duelAutoattackForSpecies,type DuelAutoattackData,type DuelRules} from '../../lib/yakkamon-duel';
import {TEAM_ROWS,emptyTeamSlot,teamSkillCap,normalizeTeamSlot,actualTeamStats,getTeamStats,skillConflicts,enemyAttackTypes,analyzeLineup,optimizeRoster,suggestCatalogLineup,replacementOptions,teamInsights,type TeamData,type TeamSlot,type TeamBattle,type TeamEnemy,type TeamSkill,type TeamProfile} from '../../lib/yakkamon-team';
import {Sprite,TypeIcon,TypeChip,RarityChip} from './ui';
import {YkIcon} from './icons';
type Labels=Record<string,{ru:string|null;en:string}>;
type Location={zone:string;farm:boolean;time:string};
interface Props{
 species:YkSpecies[];skills:Record<string,TeamSkill>;pools:Record<string,string[]>;progression:YkStatProgression;
 matrix:Record<string,Record<string,number>>;types:Labels;archetypes:Labels;autoattacks:DuelAutoattackData&{rules:DuelRules};conflicts:Record<string,string[]>;
 battles:TeamBattle[];initialBattle:string;locations:Record<string,Location>;zoneLabels:Record<string,string>;
}
const tierOptions=['S','A','B','C','D','E','F'];
const statKeys=['hp','atk','def','spd'] as const;
const fmt=(n:number,digits=1)=>n.toLocaleString('ru-RU',{maximumFractionDigits:digits});
const clampLevel=(n:number)=>Math.max(1,Math.min(30,Math.floor(n)||1));
const knownZones=['clover','bramble','mistmere'];
const blank=()=>Array.from({length:6},emptyTeamSlot);
const storageKey='yk-team-v1';
export default function TeamPlanner({species,skills,pools,progression,matrix,types,archetypes,autoattacks,conflicts,battles,initialBattle,locations,zoneLabels}:Props){
 const d=useMemo<TeamData>(()=>({species:Object.fromEntries(species.map(m=>[m.id,m])),skills,progression,matrix,autoattacks,conflicts}),[species,skills,progression,matrix,autoattacks,conflicts]);
 const [slots,setSlots]=useState<TeamSlot[]>(blank);
 const [ready,setReady]=useState(false),[battleId,setBattleId]=useState(initialBattle),[target,setTarget]=useState('normal');
 const [region,setRegion]=useState('clover'),[catalogLevel,setCatalogLevel]=useState(()=>clampLevel(Math.max(10,...(battles.find(b=>b.id===initialBattle)?.enemies.map(e=>e.level??1)??[])))),[catalogTier,setCatalogTier]=useState('B'),[showCatalog,setShowCatalog]=useState(false);
 const [picker,setPicker]=useState<number|null>(null),[query,setQuery]=useState(''),[page,setPage]=useState(0),[pageSize,setPageSize]=useState(12);
 const dialog=useRef<HTMLDialogElement>(null),pickerSearch=useRef<HTMLInputElement>(null);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(Array.isArray(saved)){setSlots(Array.from({length:6},(_,i)=>normalizeTeamSlot(saved[i],d)))}}catch{}setReady(true)},[d]);
 useEffect(()=>{if(ready)try{localStorage.setItem(storageKey,JSON.stringify(slots))}catch{}},[slots,ready]);
 useEffect(()=>{const q=window.matchMedia('(max-width:640px)');const sync=()=>{setPageSize(q.matches?6:12);setPage(0)};sync();q.addEventListener('change',sync);return()=>q.removeEventListener('change',sync)},[]);
 useEffect(()=>{const el=dialog.current;if(picker!==null){if(el&&!el.open)el.showModal();pickerSearch.current?.focus()}else if(el?.open)el.close()},[picker]);
 const typeName=(id:string)=>types[id]?.ru||types[id]?.en||id;
 const monName=(id:string)=>d.species[id]?.name||id;
 const skillName=(id:string)=>skills[id]?.nameRu||skills[id]?.name||id;
 const locationName=(id:string)=>{const l=locations[id];if(!l)return 'Место встречи не подтверждено';const area=zoneLabels[l.zone]??(l.zone==='farm'?'Ферма':l.zone);return area+(l.farm&&l.zone!=='farm'?' · также ферма':'')+(l.time==='day'?' · день':l.time==='night'?' · ночь':'')};
 const update=(i:number,patch:Partial<TeamSlot>)=>setSlots(prev=>prev.map((s,j)=>i===j?{...s,...patch}:s));
 const battle=battles.find(b=>b.id===battleId);
 const enemies=useMemo<TeamEnemy[]>(()=>battle?.enemies??[{name:typeName(target),type:target,skills:[]}],[battle,target,types]);
 const incoming=useMemo(()=>enemyAttackTypes(enemies,d),[enemies,d]);
 const enemyMax=Math.max(0,...enemies.map(e=>e.level??0));
 const analysis=useMemo(()=>analyzeLineup(slots,enemies,d),[slots,enemies,d]);
 const optimized=useMemo(()=>optimizeRoster(slots,enemies,d),[slots,enemies,d]);
 const insights=useMemo(()=>teamInsights(analysis.profiles,d),[analysis,d]);
 const available=useMemo(()=>species.filter(m=>{
   const l=locations[m.id];if(!l)return false;if(region==='all')return true;
   return l.farm||knownZones.indexOf(l.zone)>=0&&knownZones.indexOf(l.zone)<=knownZones.indexOf(region);
 }),[species,locations,region]);
 const catalog=useMemo(()=>showCatalog?suggestCatalogLineup(available,catalogLevel,catalogTier,enemies,d):undefined,[showCatalog,available,catalogLevel,catalogTier,enemies,d]);
 const replacements=useMemo(()=>replacementOptions(slots,available,enemies,d),[slots,available,enemies,d]);
 const count=analysis.profiles.length,owned=slots.filter(s=>s.id).length;
 const covered=analysis.coverage.filter(n=>n>1).length;
 const activeAttackTypes=[...new Set(analysis.profiles.flatMap(p=>p.attackTypes))];
 const battleGroups=[...new Set(battles.map(b=>b.group))];
 const queryLower=query.trim().toLocaleLowerCase('ru-RU');
 const filtered=species.filter(m=>!queryLower||[m.name,m.id,m.dexId,typeName(m.type),m.rarityRu].some(v=>v?.toLocaleLowerCase('ru-RU').includes(queryLower)));
 const maxPage=Math.max(1,Math.ceil(filtered.length/pageSize));const currentPage=Math.min(page,maxPage-1);
 const scoreGain=optimized.score-analysis.score;
 const improved=scoreGain>1e-6||optimized.profiles.length>analysis.profiles.length;
 const chooseBattle=(id:string)=>{setBattleId(id);const b=battles.find(x=>x.id===id);if(b)setCatalogLevel(clampLevel(Math.max(...b.enemies.map(e=>e.level??1))));setShowCatalog(false)};
 const openPicker=(i:number)=>{setQuery('');setPage(0);setPicker(i)};
 const selectMon=(m:YkSpecies)=>{if(picker!==null)update(picker,{id:m.id,arch:m.archetypes[0],skills:[],stats:{}});setPicker(null)};
 const renderTypeList=(list:string[])=>list.length?<span className="yk-team-type-list">{list.map(t=><TypeChip type={t} label={typeName(t)} small key={t}/>)}</span>:<span className="yk-muted">Нет</span>;
 const profileNotes=(p:TeamProfile)=>{const adv=p.coverage.filter(v=>v>1).length;return <div className="yk-team-match-badges">
   <span className={adv?'is-good':''}>{adv}/{enemies.length} с преимуществом</span>
   <span className={p.weakTo.length?'is-warn':'is-good'}>{p.weakTo.length?'Уязвим: '+p.weakTo.map(typeName).join(', '):'Нет известной уязвимости'}</span>
   {p.autoBlocked&&<span className="is-warn">Автоатака заблокирована</span>}
 </div>};
 function renderSlot(s:TeamSlot,i:number){
  const m=d.species[s.id],stats=getTeamStats(s,d),auto=m&&duelAutoattackForSpecies(m,autoattacks),cap=teamSkillCap(s.level),profile=analysis.profiles.find(p=>p.row===i);
  const knownSkills=[...new Set([...(pools[s.id]??[]),...s.skills.filter(Boolean)])].sort((a,b)=>skillName(a).localeCompare(skillName(b),'ru'));
  const selectedSkills=s.skills.filter(Boolean);
  return <section className={`yk-ideal-card yk-team-slot yk-team-editor ${m?'is-filled':'is-empty'} ${i>=3?'is-reserve':''}`} key={i}>
    <header>
      <span className="yk-team-slot-label"><span className="yk-tool-step">{i<3?i+1:i-2}</span><span><small>{i<3?'Активная позиция':'Резерв'}</small><b>{TEAM_ROWS[i]}</b></span></span>
      {m&&<button type="button" className="yk-team-remove" aria-label={`Убрать ${monName(s.id)} из позиции ${TEAM_ROWS[i]}`} onClick={()=>update(i,emptyTeamSlot())}>×</button>}
    </header>
    <button className="yk-team-select-mon" type="button" aria-label={`Выбрать Яккамона: ${TEAM_ROWS[i]}`} onClick={()=>openPicker(i)}>
      {m?<><Sprite id={m.id} has name="" size={50}/><span><b>{monName(m.id)}</b><small><TypeIcon type={m.type}/>{typeName(m.type)}</small><RarityChip rarity={m.rarity} label={m.rarityRu||m.rarity}/></span><i>Изменить</i></>:<><span className="yk-team-placeholder"><YkIcon name="dex" size={27}/></span><span><b>Выбрать Яккамона</b><small>Из каталога</small></span><i>+</i></>}
    </button>
    {m&&<>
      {auto&&<p className="yk-team-autoattack"><TypeIcon type={auto.type}/> Автоатака: <b>{auto.nameRu||auto.name}</b> · {typeName(auto.type)}{i===2&&auto.range==='melee'&&<small className="yk-team-warn">Недоступна сзади</small>}</p>}
      <div className="yk-ideal-fields">
        <label>Уровень<input type="number" min="1" max="30" className="yk-select" value={s.level} onChange={e=>{const level=clampLevel(+e.target.value);update(i,{level,skills:s.skills.slice(0,teamSkillCap(level)),stats:{}})}}/></label>
        <label>Тир<select className="yk-select" value={s.tier} onChange={e=>update(i,{tier:e.target.value,stats:{}})}>{tierOptions.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Архетип<select className="yk-select" value={s.arch} onChange={e=>update(i,{arch:e.target.value,stats:{}})}>{m.archetypes.map(a=><option key={a} value={a}>{archetypes[a]?.ru||a}</option>)}</select></label>
      </div>
      {stats&&<div className="yk-ideal-stats yk-team-stats">{statKeys.map(k=><div key={k}><small>{k.toUpperCase()}</small><b>{fmt(stats[k],0)}</b></div>)}</div>}
      <details className="yk-team-options">
        <summary>Статы из игры {actualTeamStats(s)?'· заполнены':'· оценочные'}</summary>
        <div className="yk-team-manual-stats">{statKeys.map(k=><label key={k}>{k.toUpperCase()}<input aria-label={`${TEAM_ROWS[i]} ${k.toUpperCase()} из игры`} type="number" min="1" max="99999" placeholder={String(stats?.[k]??'')} className="yk-select" value={s.stats?.[k]??''} onChange={e=>update(i,{stats:{...s.stats,[k]:e.target.value===''?undefined:Math.min(99999,Math.max(1,Math.floor(+e.target.value)||1))}})}/></label>)}</div>
        <small>Введи все четыре поля, чтобы заменить оценочные статы фактическими.</small>
        <button type="button" className="yk-clear" onClick={()=>update(i,{stats:{}})}>Сбросить статы</button>
      </details>
      <details className="yk-team-options" open={selectedSkills.length>0||undefined}>
       <summary>Активные навыки <span>{selectedSkills.length}/{cap}</span></summary>
       {Array.from({length:cap},(_,n)=><label key={n}>Навык {n+1}<select className="yk-select" value={s.skills[n]||''} onChange={e=>{const next=Array.from({length:cap},(_,j)=>s.skills[j]||'');next[n]=e.target.value;update(i,{skills:next})}}>
          <option value="">Не указан</option>{knownSkills.map(id=>{const blocked=skillConflicts([id,...s.skills.filter((v,j)=>v&&j!==n)],conflicts).length>0;return <option value={id} key={id} disabled={blocked}>{skillName(id)}{blocked?' · несовместим':''}</option>})}
         </select>{i===2&&skills[s.skills[n]]?.position?.from==='front-middle'&&<small className="yk-team-warn">Требует переднего или среднего ряда</small>}</label>)}
       <small>Указывай открытые навыки своей особи. Известные запрещённые пары недоступны; каталог не гарантирует выпадение остальных сочетаний.</small>
      </details>
      {profile&&profileNotes(profile)}
      <a className="yk-dex-hunt-link" href={`/yakkamon/ideal?species=${m.id}`}>Подобрать идеальный набор</a>
    </>}
  </section>;
 }
 function planCards(ps:TeamProfile[]){return <div className="yk-team-plan-grid">{ps.map(p=><article key={p.row} className="yk-team-plan-mon"><small>{TEAM_ROWS[p.row]}</small><div><Sprite id={p.slot.id} has name="" size={49}/><span><b>{monName(p.slot.id)}</b><small>{archetypes[p.slot.arch]?.ru||p.slot.arch} · {p.slot.tier} · ур. {p.slot.level}</small></span></div>{p.attackTypes.length>0&&renderTypeList(p.attackTypes)}{profileNotes(p)}</article>)}</div>}
 return <div className="yk-ideal yk-team-lab">
  <section className="yk-ideal-card yk-team-target">
   <div className="yk-tool-form-title"><span className="yk-tool-step">01</span><div><h2>Против кого сражаемся?</h2><small>Проверка по стихии или реальному составу арены</small></div></div>
   <div className="yk-team-target-fields"><label>Режим<select className="yk-select" value={battleId} onChange={e=>chooseBattle(e.target.value)}><option value="">Одна стихия</option>{battleGroups.map(group=><optgroup key={group} label={group}>{battles.filter(b=>b.group===group).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>)}</select></label>
     {!battle?<label>Стихия противника<select className="yk-select" value={target} onChange={e=>{setTarget(e.target.value);setShowCatalog(false)}}>{Object.keys(matrix).map(t=><option key={t} value={t}>{typeName(t)}</option>)}</select></label>:<div className="yk-team-target-title"><b>{battle.group}</b><small>{battle.name}</small><a className="yk-dex-hunt-link" href="/yakkamon/zaly">Все залы и награды</a></div>}
   </div>
   <div className="yk-team-enemies">{enemies.map((e,i)=><div className="yk-team-enemy" key={i}>{e.species?<Sprite id={e.species} has={!!d.species[e.species]} name="" size={50}/>:<TypeIcon type={e.type} size={38}/>}<div><b>{e.name}</b><small><TypeIcon type={e.type}/>{typeName(e.type)}{e.level?' · ур. '+e.level:''}{e.reserve?' · резерв':''}</small>{e.skills.length>0&&<small>{e.skills.map(skillName).join(', ')}</small>}</div></div>)}</div>
   <div className="yk-team-incoming"><b>Известные стихии атак</b>{renderTypeList(incoming)}<small>{battle?'Учитываются автоатаки и указанные в конфиге навыки, но не скрытые наборы ИИ.':'Для выбранной стихии берётся стандартная автоатака.'}</small></div>
  </section>
  <div className="yk-tool-section-title"><h2><span className="yk-tool-step">02</span> Твой отряд</h2><span>{count} / 3 активных · <a className="yk-dex-hunt-link" href="#team-recommend">Подобрать с нуля</a></span></div>
  <div className="yk-team-grid">{slots.slice(0,3).map((s,i)=>renderSlot(s,i))}</div>
  <details className="yk-ideal-card yk-team-reserve-panel" open={owned>count||undefined}><summary><span><YkIcon name="dex" size={18}/> Резерв</span><b>{slots.slice(3).filter(s=>s.id).length} / 3</b></summary><div className="yk-team-grid yk-team-reserves">{slots.slice(3).map((s,i)=>renderSlot(s,i+3))}</div></details>
  {owned>0&&<div className="yk-team-roster-toolbar"><small>Отряд сохраняется в этом браузере.</small><button className="yk-clear" type="button" onClick={()=>setSlots(blank())}>Очистить отряд</button></div>}
  {count>0?<section className="yk-ideal-card yk-team-analysis" id="team-analysis">
   <div className="yk-tool-form-title"><span className="yk-tool-step">03</span><div><h2>Анализ команды</h2><small>Ориентир именно против выбранной цели</small></div></div>
   <div className="yk-team-kpis"><div><small>Покрытие целей</small><strong>{covered}/{enemies.length}</strong><span>Есть атака с преимуществом</span></div><div><small>Уязвимые бойцы</small><strong>{analysis.profiles.filter(p=>p.weakTo.length).length}/{count}</strong><span>К известным атакам врага</span></div><div><small>Заблокировано</small><strong>{analysis.profiles.reduce((n,p)=>n+p.blocked.length+Number(p.autoBlocked),0)}</strong><span>Автоатаки и навыки по ряду</span></div></div>
   {enemyMax>0&&analysis.profiles.some(p=>p.slot.level<enemyMax)&&<div className="yk-team-alert">У противника есть бойцы до {enemyMax}-го уровня. Часть твоего отряда ниже по уровню; преимущество стихии не заменяет прокачку.</div>}
   <p className="yk-team-small">Лучший доступный множитель стихии атаки каждого бойца против каждой цели (не итоговый урон).</p><div className="yk-team-matchups">{enemies.map((enemy,i)=><div key={i} className="yk-team-matchup"><span><TypeIcon type={enemy.type} size={23}/><b>{enemy.name}</b></span><div>{analysis.profiles.map(p=>{const edge=p.coverage[i]??0;return <span key={p.row} className={edge>1?'is-good':edge<1?'is-warn':''} title={monName(p.slot.id)}><Sprite id={p.slot.id} has name="" size={27}/><b>{edge?fmt(edge,2)+'×':'Нет атаки'}</b></span>})}</div></div>)}</div>
   <div className="yk-team-coverage-summary"><b>Доступные стихии ударов отряда</b>{renderTypeList(activeAttackTypes)}</div>
   <details className="yk-team-options"><summary>Покрытие всех 13 стихий</summary><div className="yk-team-coverage">{Object.keys(matrix).map(t=>{const good=activeAttackTypes.some(a=>matrix[a]?.[t]>1);return <div className={`yk-type-coverage ${good?'has-advantage':''}`} key={t}><TypeIcon type={t} size={23}/><span><b>{typeName(t)}</b><small>{good?'Есть преимущество':'Нет преимущества'}</small></span></div>})}</div></details>
   <div className="yk-tool-section-title"><h3>Синергии и ограничения</h3></div>
   {insights.length?<div className="yk-team-insights">{insights.map((v,i)=><article key={i} className={v.kind==='good'?'is-good':'is-warn'}><b>{v.source}{v.target?' + '+v.target:''}{v.skill?' · '+skillName(v.skill):''}</b><span>{v.text}</span></article>)}</div>:<p className="yk-team-small">Явных позиционных конфликтов и известных синергий нет. Добавь реальные активные навыки для более точного анализа.</p>}
  </section>:<div className="yk-team-empty-analysis"><YkIcon name="battle" size={26}/><div><b>Добавь бойцов для анализа своей команды</b><small>Или подбери пример состава из подтверждённых мест встречи ниже.</small></div></div>}
  <section className="yk-ideal-card yk-team-recommend" id="team-recommend">
   <div className="yk-tool-form-title"><span className="yk-tool-step">04</span><div><h2>Как улучшить состав?</h2><small>Сначала используй своих бойцов, затем проверь альтернативы</small></div></div>
   {owned>0&&<div className="yk-team-recommend-block"><div className="yk-tool-section-title"><h3>Расстановка из твоего резерва</h3><span>{improved?'Найден вариант лучше':'Текущая расстановка оптимальна по модели'}</span></div>
    {planCards(optimized.profiles)}
    {improved?<><p>Оценка {fmt(analysis.score,2)} · рекомендованный состав {fmt(optimized.score,2)} балла. Вариант учитывает доступность атак по позиции, выживаемость и покрытие.</p><button className="yk-picker-page-btn yk-team-action" type="button" onClick={()=>setSlots(optimized.slots)}>Применить расстановку</button></>:<p className="yk-team-small">Перебраны все комбинации и позиции введённых бойцов. Добавь резерв для большего выбора.</p>}
   </div>}
   <div className="yk-team-recommend-block">
    <div className="yk-tool-section-title"><h3>Подбор из каталога</h3><span>{available.length} видов с подтверждёнными местами встреч</span></div>
    <div className="yk-team-catalog-controls">
      <label>Доступные зоны<select className="yk-select" value={region} onChange={e=>{setRegion(e.target.value);setShowCatalog(false)}}><option value="all">Все зоны</option>{knownZones.map(z=><option key={z} value={z}>До зоны «{zoneLabels[z]}»</option>)}</select></label>
      <label>Уровень<input className="yk-select" type="number" min="1" max="30" value={catalogLevel} onChange={e=>setCatalogLevel(clampLevel(+e.target.value))}/></label>
      <label>Тир<select className="yk-select" value={catalogTier} onChange={e=>setCatalogTier(e.target.value)}>{tierOptions.map(t=><option key={t}>{t}</option>)}</select></label>
      <button className="yk-picker-page-btn yk-team-action" type="button" onClick={()=>setShowCatalog(true)}>Подобрать состав</button>
    </div>
    <p className="yk-team-small">Подбор по известным автоатакам, оценочным статам и выбранной зоне. Навыки не выдумываются. Наличие зоны в списке не гарантирует, что она уже доступна твоему тренеру.</p>
    {showCatalog&&catalog&&<><h4>Рекомендуемая тройка · {fmt(catalog.score,2)} балла</h4>{planCards(catalog.profiles)}<div className="yk-team-catalog-locations">{catalog.profiles.map(p=><span key={p.row}><b>{monName(p.slot.id)}</b>: {locationName(p.slot.id)} <a href={`/yakkamon/ideal?species=${p.slot.id}`}>Навыки</a></span>)}</div><button className="yk-picker-page-btn yk-team-action" type="button" onClick={()=>setSlots(catalog.slots)}>Подставить как новый отряд</button></>}
    {showCatalog&&!catalog&&<p>Недостаточно видов для трёх разных бойцов. Расширь список зон.</p>}
   </div>
   {count===3&&<div className="yk-team-recommend-block"><div className="yk-tool-section-title"><h3>Кого заменить?</h3><span>При равном уровне и тире</span></div>
     {replacements.length?<div className="yk-team-replacement-list">{replacements.map(r=><article key={r.slot.id}><Sprite id={r.slot.id} has name="" size={48}/><div><b>{monName(r.slot.id)} <span className="yk-team-gain">+{fmt(r.gain,2)} балла</span></b><small>Вместо {monName(slots[r.index].id)} · {TEAM_ROWS[r.index]} · {locationName(r.slot.id)}</small>{profileNotes(r.profile)}</div><button className="yk-picker-page-btn" type="button" onClick={()=>update(r.index,r.slot)}>Подставить</button></article>)}</div>:<p className="yk-team-small">Среди подтверждённых в выбранных зонах видов не найдено улучшения на одних автоатаках. Другие навыки и реальные статы могут изменить результат.</p>}
   </div>}
   <details className="yk-team-options"><summary>Как считается оценка</summary><p>Оценка не является вероятностью победы. Сравнивается условный вклад доступных автоатак и простых выбранных ударов, стойкость к наиболее опасной известной стихии (для переднего ряда её вес выше), покрытие целей и небольшая прибавка за навыки поддержки. Стихийные множители дуэли: преимущество ×1,6; сопротивление ×0,63. Не моделируются очередность ходов, динамические эффекты, особенности ИИ, расход зарядов и фактический рандом. Сравнивать баллы имеет смысл только в одинаковых условиях.</p></details>
  </section>
  <dialog ref={dialog} className="yk-team-picker" aria-labelledby="team-picker-title" onCancel={()=>setPicker(null)} onClose={()=>setPicker(null)} onClick={e=>{if(e.target===e.currentTarget)setPicker(null)}}>
   <div className="yk-team-picker-inner"><header><div><h2 id="team-picker-title">Выбери Яккамона</h2><small>{picker!==null?TEAM_ROWS[picker]:''}</small></div><button type="button" className="yk-team-remove" aria-label="Закрыть выбор" onClick={()=>setPicker(null)}>×</button></header>
   <label className="yk-team-picker-search"><YkIcon name="search" size={17}/><input className="yk-select" ref={pickerSearch} placeholder="Имя, номер или стихия" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/><small>{filtered.length} из {species.length}</small></label>
   <div className="yk-team-picker-grid">{filtered.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(m=><button type="button" key={m.id} className="yk-team-picker-mon" aria-pressed={picker!==null&&slots[picker].id===m.id} onClick={()=>selectMon(m)}><Sprite id={m.id} has name="" size={44}/><span><b>{m.name||m.id}</b><small><TypeIcon type={m.type}/>{typeName(m.type)}</small><RarityChip rarity={m.rarity} label={m.rarityRu||m.rarity}/></span></button>)}</div>
   {!filtered.length&&<p>Яккамоны не найдены.</p>}
   <div className="yk-team-picker-pagination"><button type="button" className="yk-picker-page-btn" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Назад</button><small>Страница {currentPage+1} из {maxPage}</small><button type="button" className="yk-picker-page-btn" disabled={currentPage+1>=maxPage} onClick={()=>setPage(currentPage+1)}>Далее</button></div>
   </div>
  </dialog>
 </div>;
}
