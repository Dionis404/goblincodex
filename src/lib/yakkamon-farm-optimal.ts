import {ykFarmerWorkSpeedBonus,type YkVariant} from './yakkamon-stats';
import {workSpeed,workInterval,refillInterval,cropTime,cropCombinedSpeed,clayCompletionTime,CLAY_STEP_MS} from './yakkamon-work';
import type {YkWorkRule} from './yakkamon';

export type FarmRoll = [string,number][];
export interface FarmRollIndex {samplesPerCase:number;bySpecies:Record<string,Record<string,FarmRoll[]>>;conflicts:Record<string,string[]>}
export interface EncodedFarmRollIndex {samplesPerCase:number;bySpecies:Record<string,Record<string,string[]>>;conflicts:Record<string,string[]>;skillIds:string[]}
const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+,-./:;<=>?@[]^_{|}~';
export function decodeFarmRolls(data:EncodedFarmRollIndex):FarmRollIndex{
 return {samplesPerCase:data.samplesPerCase,conflicts:data.conflicts,bySpecies:Object.fromEntries(Object.entries(data.bySpecies).map(([id,cases])=>[id,Object.fromEntries(Object.entries(cases).map(([key,plans])=>[key,plans.map(p=>Array.from({length:p.length/2},(_,i)=>[data.skillIds[alphabet.indexOf(p[2*i])],+p[2*i+1]] as [string,number]))]))]))};
}
export interface FarmMon {id:string;name:string;type:string;rarity:string}
export type FarmJob='gather'|'regen'|'dig'|'farm'|'irrigate';
export interface FarmCandidate {mon:FarmMon;variant:number;skills:FarmRoll;fed:number;growth:number}
export interface WorkAssignment {candidate:FarmCandidate;job:FarmJob;resource:string;site:string}
export type SkillMap=Record<string,{work?:{rules:YkWorkRule[]}|null;name:string;nameRu?:string|null}>;
export type Phase='day'|'night';
export interface FarmRecommendation {phase:Phase;cycleMs:number;yield:number;perHour:number;workers:WorkAssignment[];digMs?:number;collectMs?:number;refillMs?:number}
export interface FarmOptimal {fastest:FarmRecommendation;productive:FarmRecommendation;catalogue?:FarmOptimal}
export const variantBucket=(variant?:number)=>variant===2?2:variant?3:0;
export function witnessedPlan(index:FarmRollIndex,monIds:Iterable<string>,ids:string[],level:number,pace:string,variant?:number,tier?:string,fed=0){
  if(ids.some(id=>ids.some(other=>index.conflicts[id]?.includes(other))))return false;
  const need=fed>1?[...ids,'connoisseur']:ids;
  const tiers=tier?[tier==='S'?'S':'B']:pace==='speedy'?['S','B']:['B'];
  // A visible Speedy pace spans both hidden buckets. Keep whole witnessed plans
  // from either; the displayed speed interval is an envelope, not proof of both bounds.
  for(const mon of monIds)if(tiers.some(t=>(index.bySpecies[mon]?.[t+':'+variantBucket(variant)]??[]).some(plan=>need.every(id=>plan.some(([skill,lv])=>skill===id&&lv<=level)))))return true;
  return need.length===0;
}
export function candidate(mon:FarmMon,variant:number,skills:FarmRoll):FarmCandidate{
  return {mon,variant,skills,fed:skills.some(([id])=>id==='connoisseur')?3:1,growth:ykFarmerWorkSpeedBonus(mon.rarity,'S',10,variant?variant as YkVariant:undefined)};
}
const workMatches=(requested:string|undefined,job:FarmJob,resource:string,expected?:string)=>!requested||requested==='work'||requested===job&&(!expected||expected===resource)||requested==='mine'&&(job==='dig'||job==='gather'&&['stone','clay'].includes(resource));
const slotKind=(job:FarmJob,resource:string)=>job==='gather'||job==='regen'?job+':'+resource:job;
export function effects(team:WorkAssignment[],targetIndex:number,phase:Phase,skills:SkillMap,baseYield=1){
 const target=team[targetIndex], seen=new Set<string>();
 let percent=0,mult=1,regen=1,ownOutput=1,auraOutput=1,extra=0,stamina=0,free=0;
 for(const [i,source] of team.entries())for(const [id] of source.candidate.skills)for(const [k,r] of (skills[id]?.work?.rules??[]).entries()){
   const who=r.reach?.who??'self',w=r.when,e=r.effect;
   if(who==='self'&&i!==targetIndex||who==='others'&&i===targetIndex||w?.time&&w.time!==phase)continue;
   if(target.job==='dig'&&id==='silk-show')continue;
   if(!workMatches(w?.job,source.job,source.resource,w?.resource)||!workMatches(r.reach?.doing,target.job,target.resource))continue;
   if(r.reach?.type&&r.reach.type!==target.candidate.mon.type||r.reach?.sameJob&&slotKind(source.job,source.resource)!==slotKind(target.job,target.resource)||r.reach?.sameJobType&&source.job!==target.job)continue;
   const shared=team.some((other,j)=>j!==i&&other.site===source.site);
   const sameKind=team.some((other,j)=>j!==i&&other.job===source.job);
   const cond=w?.while?.kind;
   if(cond==='site_shared'&&!shared||cond==='alone_at_site'&&shared||cond==='alone_on_job_kind'&&sameKind||cond&&!['site_shared','alone_at_site','alone_on_job_kind'].includes(cond))continue;
   // Only constant, explicitly modelled rules. No unsupported conditional/temporary bonuses.
   if(who!=='self'){const key=id+':'+k;if(seen.has(key))continue;seen.add(key)}
   switch(e.kind){
     case 'speed':percent+=e.percent??0;break;
     case 'speed_multiplier':mult=Math.max(mult,e.times??1);break;
     case 'node_recharge':regen=Math.max(regen,e.times??1);break;
     case 'output_multiplier':if(who==='self')ownOutput*=e.times??1;else auraOutput=Math.max(auraOutput,e.times??1);break;
     case 'bonus_per':extra+=(e.count==='units'?baseYield:1)/(e.every??Infinity);break;
     case 'bonus_chance':extra+=(e.percent??0)/100*(e.amount==='double'?baseYield:e.amount??0);break;
     case 'bonus_flat':extra+=typeof e.amount==='number'?e.amount:0;break;
     case 'stamina_cost':stamina+=e.percent??0;break;
     case 'stamina_free':free=Math.min(100,free+(e.percent??0));break;
   }
 }
 return {speed:workSpeed(target.candidate.growth,percent,target.candidate.fed,mult),recharge:regen,yield:baseYield*ownOutput*auraOutput+extra,extra,stamina,free};
}
export function recommendation(team:WorkAssignment[],phase:Phase,cycleMs:number,yieldPerCycle:number,detail:Partial<Pick<FarmRecommendation,'digMs'|'collectMs'|'refillMs'>>={}):FarmRecommendation{
 return {phase,cycleMs,yield:yieldPerCycle,perHour:3600000*yieldPerCycle/cycleMs,workers:team,...detail};
}
export function gatherResult(team:WorkAssignment[],phase:Phase,skills:SkillMap,node:{tickMs:number;yield:number;regenMs:number|null;bottomless?:boolean}){
 // Regeneration can only be assigned to an exhausted node, and the engine removes it after refill.
 // Do not assume both workers are simultaneously active on each step.
 const g=effects([team[0]],0,phase,skills,node.yield);
 const collectMs=workInterval(node.tickMs,g.speed);
 const refillMs=node.bottomless?0:refillInterval(node.regenMs??0,g.recharge,team[1]?workInterval(20000,effects([team[1]],0,phase,skills).speed):undefined);
 return recommendation(team,phase,collectMs+refillMs,g.yield,{collectMs,refillMs});
}
export function cropResult(team:WorkAssignment[],phase:Phase,skills:SkillMap,crop:{cycleMs:number;yield:number}){
 const gs=team.map((_,i)=>effects(team,i,phase,skills,crop.yield));
 const partner=team.findIndex((a,i)=>i>0&&a.job==='farm'),water=team.findIndex(a=>a.job==='irrigate');
 const cycle=cropTime(crop.cycleMs,cropCombinedSpeed(gs[0].speed,partner<0?undefined:gs[partner].speed),water<0?undefined:gs[water].speed);
 return recommendation(team,phase,cycle,gs[0].yield+(partner<0?0:gs[partner].extra));
}
export function digResult(diggers:WorkAssignment[],collector:WorkAssignment,phase:Phase,skills:SkillMap){
 const digMs=clayCompletionTime(diggers.map((_,i)=>workInterval(CLAY_STEP_MS,effects(diggers,i,phase,skills).speed)));
 const g=effects([collector],0,phase,skills),collectMs=workInterval(3000,g.speed);
 return recommendation([...diggers,collector],phase,digMs+collectMs,g.yield,{digMs,collectMs});
}
