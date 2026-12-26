import type {YkSpecies} from './yakkamon';
import {projectYkStats,ykTierMidpoint,type YkStats,type YkStatProgression} from './yakkamon-stats';
import {duelAutoattackForSpecies,duelAutoGap,duelTypeMultiplier,type DuelAutoattackData,type DuelRules} from './yakkamon-duel';

export type TeamSlot={id:string;level:number;tier:string;arch:string;skills:string[];stats?:Partial<YkStats>};
export type TeamEffect={fx:string;type?:string;to?:string;stat?:string;flat?:number;pct?:number;power?:number;powerFrom?:unknown;timesIf?:unknown;split?:unknown;times?:number;missPct?:number;aura?:{kind:string;type?:string;on?:string;pct?:number};[key:string]:unknown};
export type TeamSkill={id:string;name:string;nameRu:string|null;type:string;position?:{from:string;targets?:string[]};fx:TeamEffect[];aim?:string};
export type TeamEnemy={species?:string;name:string;type:string;level?:number;skills:string[];reserve?:boolean};
export type TeamBattle={id:string;name:string;group:string;enemies:TeamEnemy[]};
export type TeamData={species:Record<string,YkSpecies>;skills:Record<string,TeamSkill>;progression:YkStatProgression;matrix:Record<string,Record<string,number>>;autoattacks:DuelAutoattackData&{rules:DuelRules};conflicts:Record<string,string[]>};
export const TEAM_ROWS=['Передний','Средний','Задний','Резерв 1','Резерв 2','Резерв 3'];
export const emptyTeamSlot=():TeamSlot=>({id:'',level:10,tier:'B',arch:'balanced',skills:[]});
export const teamSkillCap=(level:number)=>level>=20?3:level>=10?2:1;
const statKeys=['hp','atk','def','spd'] as const;
export const actualTeamStats=(s:TeamSlot)=>statKeys.every(k=>typeof s.stats?.[k]==='number'&&Number.isFinite(s.stats[k])&&s.stats[k]!>0)?s.stats as YkStats:undefined;
export function getTeamStats(s:TeamSlot,d:TeamData){
 const m=d.species[s.id],t=d.progression.growthTiers[s.tier],a=d.progression.archetypes[s.arch];
 return m&&t&&a?(actualTeamStats(s)??projectYkStats(m,d.progression,a,s.level,s.tier,ykTierMidpoint(t))):undefined;
}
const allowed=(s:TeamSkill,row:number)=>row!==2||s.position?.from!=='front-middle';
export function skillConflicts(ids:string[],conflicts:Record<string,string[]>){
 return ids.flatMap((id,i)=>ids.slice(i+1).filter(other=>id===other||conflicts[id]?.includes(other)||conflicts[other]?.includes(id)).map(other=>[id,other] as [string,string]));
}
export function normalizeTeamSlot(s:unknown,d:TeamData):TeamSlot{
 if(!s||typeof s!=='object')return emptyTeamSlot();
 const v=s as TeamSlot,m=d.species[v.id];if(!m)return emptyTeamSlot();
 const level=Math.max(1,Math.min(30,Math.floor(Number(v.level)||10)));
 const tier=Object.hasOwn(d.progression.growthTiers,v.tier)?v.tier:'B';
 const arch=m.archetypes.includes(v.arch)?v.arch:m.archetypes[0];
 const ids:string[]=[];for(const id of Array.isArray(v.skills)?v.skills.slice(0,teamSkillCap(level)):[]){ids.push(typeof id==='string'&&d.skills[id]&&!ids.includes(id)&&!skillConflicts([...ids,id].filter(Boolean),d.conflicts).length?id:'');}
 const stats=Object.fromEntries(statKeys.flatMap(k=>typeof v.stats?.[k]==='number'&&Number.isFinite(v.stats[k])&&v.stats[k]!>0?[[k,Math.min(99999,v.stats[k]!)]]:[]));
 return {id:m.id,level,tier,arch,skills:ids,stats};
}
const multiplier=(attack:string,defence:string,d:TeamData)=>duelTypeMultiplier(d.matrix[attack]?.[defence]??1,d.autoattacks.rules);
const unique=(v:string[])=>[...new Set(v)];
const hits=(skill:TeamSkill)=>skill.fx.filter(f=>f.fx==='hit');
const hitType=(f:TeamEffect)=>f.type??'normal';
const positive=(f:TeamEffect)=>(f.flat??0)>0||(f.pct??0)>0;
// Explicit ally-targeted effects only; do not infer stacking or guaranteed timing.
export const isTeamSupport=(s:TeamSkill)=>s.fx.some(f=>{
 const ally=['allies','front_ally','other_allies','ally'].includes(f.to??'')||(f.to==='target'&&s.aim==='ally');
 return ally&&(['heal','regen','shield','cleanse','gauge','aura'].includes(f.fx)||(f.fx==='stat'&&positive(f)));
});
function enemyTypes(e:TeamEnemy,row:number,d:TeamData){
 const auto=duelAutoattackForSpecies({id:e.species??'',type:e.type},d.autoattacks);
 const types=auto&&(row!==2||auto.range!=='melee')?[auto.type]:[];
 for(const id of e.skills){const s=d.skills[id];if(s&&allowed(s,row))for(const f of hits(s))types.push(hitType(f));}
 return unique(types);
}
export function enemyAttackTypes(enemies:TeamEnemy[],d:TeamData){
 // Reserved enemies can join later; their exact eventual row is unknown.
 return unique(enemies.flatMap((e,i)=>enemyTypes(e,e.reserve?0:i,d)));
}
export type TeamProfile={slot:TeamSlot;row:number;stats:YkStats;autoType?:string;autoBlocked:boolean;available:TeamSkill[];blocked:TeamSkill[];attackTypes:string[];coverage:number[];incoming:number;weakTo:string[];resist:string[];pressure:number;bulk:number;support:number;score:number};
export function analyzeTeamFighter(slot:TeamSlot,row:number,enemies:TeamEnemy[],d:TeamData,teammates=2):TeamProfile|undefined{
 const species=d.species[slot.id],stats=getTeamStats(slot,d);if(!species||!stats)return;
 const auto=duelAutoattackForSpecies(species,d.autoattacks);
 const autoBlocked=!!auto&&row===2&&auto.range==='melee';
 const selected=slot.skills.slice(0,teamSkillCap(slot.level)).map(id=>d.skills[id]).filter(Boolean);
 const available=selected.filter(s=>allowed(s,row)),blocked=selected.filter(s=>!allowed(s,row));
 const attackTypes=unique([...(auto&&!autoBlocked?[auto.type]:[]),...available.flatMap(s=>hits(s).map(hitType))]);
 const coverage=enemies.map(e=>attackTypes.length?Math.max(...attackTypes.map(t=>multiplier(t,e.type,d))):0);
 const incomingTypes=enemyAttackTypes(enemies,d);
 const incoming=incomingTypes.length?Math.max(...incomingTypes.map(t=>multiplier(t,species.type,d))):1;
 const weakTo=incomingTypes.filter(t=>multiplier(t,species.type,d)>1),resist=incomingTypes.filter(t=>multiplier(t,species.type,d)<1);
 // A relative pressure proxy, not real DPS: basic attacks plus 1/4 of the
 // strongest simple selected hit. Conditional / dynamic damage is not scored.
 const average=(vals:number[])=>vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:1;
 const autoPressure=auto&&!autoBlocked?((stats.atk+10)/30)*(auto.power/25)*(2000/duelAutoGap(stats.spd,d.autoattacks.rules))*average(enemies.map(e=>multiplier(auto.type,e.type,d))):0;
 const skillPressure=Math.max(0,...available.flatMap(s=>hits(s).filter(f=>typeof f.power==='number'&&!f.powerFrom&&!f.timesIf&&!f.split).map(f=>
  ((stats.atk+10)/30)*(f.power!/25)*(typeof f.times==='number'?f.times:1)*(1-(typeof f.missPct==='number'?f.missPct:0)/100)*average(enemies.map(e=>multiplier(hitType(f),e.type,d)))
  )));
 const pressure=autoPressure+skillPressure*.25;
 // Spirit ignores defence; use the least favourable effective bulk.
 const tankAgainst=(t:string)=>Math.sqrt(stats.hp*(t==='spirit'?10:stats.def+10))/100/multiplier(t,species.type,d);
 const bulk=incomingTypes.length?Math.min(...incomingTypes.map(tankAgainst)):Math.sqrt(stats.hp*(stats.def+10))/100;
 const support=teammates>0?available.filter(isTeamSupport).length:0;
 const score=.65*pressure+(.5*[1.3,.8,.5][row])*bulk+.12*Math.min(2,support)-.1*blocked.length;
 return {slot,row,stats,autoType:auto&&!autoBlocked?auto.type:undefined,autoBlocked,available,blocked,attackTypes,coverage,incoming,weakTo,resist,pressure,bulk,support,score};
}
export function teamScore(profiles:TeamProfile[],enemies:TeamEnemy[]){
 const cover=enemies.map((_,i)=>Math.max(0,...profiles.map(p=>p.coverage[i]??0)));
 return {score:profiles.reduce((sum,p)=>sum+p.score,0)+2*(cover.length?cover.reduce((a,b)=>a+b,0)/cover.length:0),coverage:cover};
}
export function analyzeLineup(slots:TeamSlot[],enemies:TeamEnemy[],d:TeamData){
 const count=slots.slice(0,3).filter(s=>d.species[s.id]).length;
 const profiles=slots.slice(0,3).flatMap((slot,row)=>{const a=analyzeTeamFighter(slot,row,enemies,d,Math.max(0,count-1));return a?[a]:[]});
 return {profiles,...teamScore(profiles,enemies)};
}
type Plan={slots:TeamSlot[];profiles:TeamProfile[];score:number;coverage:number[]};
/** Test every arrangement of up to six actually entered individuals. */
export function optimizeRoster(slots:TeamSlot[],enemies:TeamEnemy[],d:TeamData):Plan{
 const indexed=slots.map((slot,i)=>({slot,i})).filter(v=>d.species[v.slot.id]);
 const count=Math.min(3,indexed.length);
 const profiles=indexed.map(v=>Array.from({length:3},(_,row)=>analyzeTeamFighter(v.slot,row,enemies,d,Math.max(0,count-1))!));
 const current=analyzeLineup(slots,enemies,d);let best:Plan={slots:[...slots],...current};
 function search(chosen:number[]){
  if(chosen.length===count){
   const ps=chosen.map((j,row)=>profiles[j][row]);const result=teamScore(ps,enemies);
   if(result.score>best.score+1e-8||best.profiles.length<count){
    const active=chosen.map(j=>indexed[j].slot);const reserve=indexed.filter((_,j)=>!chosen.includes(j)).map(v=>v.slot);
    best={slots:[...active,...Array.from({length:3-active.length},emptyTeamSlot),...reserve,...Array.from({length:3-reserve.length},emptyTeamSlot)],profiles:ps,...result};
   }return;
  }
  for(let i=0;i<indexed.length;i++)if(!chosen.includes(i))search([...chosen,i]);
 }
 if(count)search([]);return best;
}
type Candidate={slot:TeamSlot;profile:TeamProfile};
function candidateRows(species:YkSpecies[],level:number,tier:string,enemies:TeamEnemy[],d:TeamData):Candidate[][]{
 return [0,1,2].map(row=>species.flatMap(m=>{
  let best:Candidate|undefined;
  for(const arch of m.archetypes){
   const slot:TeamSlot={id:m.id,level,tier,arch,skills:[]};const profile=analyzeTeamFighter(slot,row,enemies,d);
   if(profile&&(!best||profile.score>best.profile.score))best={slot,profile};
  }return best?[best]:[];
 }));
}
/** Exhaustively compare distinct catalogued species, with only known autoattacks. */
export function suggestCatalogLineup(species:YkSpecies[],level:number,tier:string,enemies:TeamEnemy[],d:TeamData):Plan|undefined{
 if(species.length<3)return;
 const rows=candidateRows(species,level,tier,enemies,d);let best:Plan|undefined;
 for(const a of rows[0])for(const b of rows[1])if(b.slot.id!==a.slot.id)for(const c of rows[2])if(c.slot.id!==a.slot.id&&c.slot.id!==b.slot.id){
  const ps=[a.profile,b.profile,c.profile],result=teamScore(ps,enemies);
  if(!best||result.score>best.score)best={slots:[a.slot,b.slot,c.slot,...Array.from({length:3},emptyTeamSlot)],profiles:ps,...result};
 }return best;
}
export function replacementOptions(slots:TeamSlot[],species:YkSpecies[],enemies:TeamEnemy[],d:TeamData){
 const current=analyzeLineup(slots,enemies,d), used=new Set(slots.filter(s=>s.id).map(s=>s.id));
 const out:{index:number;slot:TeamSlot;gain:number;profile:TeamProfile}[]=[];
 if(current.profiles.length!==3)return out;
 for(let row=0;row<3;row++){
  const old=slots[row];
  const candidates=candidateRows(species.filter(m=>!used.has(m.id)),old.level,old.tier,enemies,d)[row];
  for(const c of candidates){const next=slots.map((s,i)=>i===row?c.slot:s);const result=analyzeLineup(next,enemies,d);const gain=result.score-current.score;if(gain>1e-7)out.push({index:row,slot:c.slot,gain,profile:c.profile});}
 }
 const distinct=new Set<string>();return out.sort((a,b)=>b.gain-a.gain).filter(v=>{if(distinct.has(v.slot.id))return false;distinct.add(v.slot.id);return true;}).slice(0,3);
}

export type TeamInsight={kind:'good'|'warn';skill?:string;source:string;target?:string;text:string};
const name=(id:string,d:TeamData)=>d.species[id]?.name||id;
export function teamInsights(profiles:TeamProfile[],d:TeamData):TeamInsight[]{
 const out:TeamInsight[]=[];
 for(const p of profiles){
  const src=name(p.slot.id,d),others=profiles.filter(x=>x!==p);
  const front=profiles.find(x=>x.row===0),strongest=others.slice().sort((a,b)=>b.stats.atk-a.stats.atk)[0];
  if(p.autoBlocked)out.push({kind:'warn',source:src,text:'Ближняя автоатака недоступна с задней позиции.'});
  for(const s of p.blocked)out.push({kind:'warn',source:src,skill:s.id,text:'Этот навык требует переднего или среднего ряда.'});
  if(p.weakTo.length&&p.row===0)out.push({kind:'warn',source:src,text:'Передний боец уязвим к известным атакам противника.'});
  for(const s of p.available){
   for(const f of s.fx){
    if(f.fx==='ko'&&f.to==='self')out.push({kind:'warn',source:src,skill:s.id,text:'Приём выводит самого бойца из боя. Не используй его как обычную ротацию.'});
    if(f.fx==='retreat'&&f.to==='self')out.push({kind:'warn',source:src,skill:s.id,text:'Навык отправляет бойца в резерв; проверь, кто займёт его место.'});
    if(f.fx==='aura'&&f.aura?.kind==='no_autos')out.push({kind:'warn',source:src,skill:s.id,text:'Эффект отключает автоатаки: не рассчитывай на постоянный обычный урон.'});
    if(f.fx==='aura'&&f.aura?.kind==='takes_more'&&f.aura.type){
     const ally=others.find(x=>x.attackTypes.includes(f.aura!.type!));
     if(ally)out.push({kind:'good',source:src,skill:s.id,target:name(ally.slot.id,d),text:'Повышает получаемый целью урон подходящей стихии; у союзника есть такая атака.'});
    }
    const allyEffect=['allies','front_ally','other_allies','ally'].includes(f.to??'')||(f.to==='target'&&s.aim==='ally');
    if(!allyEffect)continue;
    let target:TeamProfile|undefined,text:string|undefined;
    if(f.fx==='stat'&&positive(f)&&f.stat==='atk'){target=f.to==='front_ally'?front:strongest;text='Усиление атаки полезно бойцу с высоким ATK.';}
    if(f.fx==='gauge'&&positive(f)){target=strongest;text='Можно ускорить заряд атакующего союзника.';}
    if(['heal','shield','regen','cleanse'].includes(f.fx)){target=front;text='Поддержка помогает бойцу, принимающему первые удары.';}
    if(target&&target!==p&&text)out.push({kind:'good',source:src,skill:s.id,target:name(target.slot.id,d),text});
   }
   if(isTeamSupport(s)&&!others.length)out.push({kind:'warn',source:src,skill:s.id,text:'Нет второго бойца для поддержки.'});
  }
 }
 const seen=new Set<string>();return out.filter(x=>{const key=JSON.stringify(x);if(seen.has(key))return false;seen.add(key);return true;});
}
