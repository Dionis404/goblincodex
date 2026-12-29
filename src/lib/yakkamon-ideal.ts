import { ykFarmerPaces, type YkFarmerPace, ykFarmerWorkSpeedBonus, projectYkStats, type YkStats, type YkStatProgression } from './yakkamon-stats';
import { duelAutoGap, duelChargeSpeed, duelSkillDamage, duelTypeMultiplier, type DuelRules } from './yakkamon-duel';
import type { YkSkill, YkSpecies } from './yakkamon';
import { workSpeed, workInterval, cropTime, refillInterval } from './yakkamon-work';
export type Roll = [string,number][];
export type Objective = 'damage'|'tank'|'support';
export interface IdealTask { id:string; name:string; resource:string; job:'gather'|'farm'|'cook'|'haul'; cycleMs:number; yield:number; stamina:number; refillMs?:number; requiresType?:string; }
export type IdealSkill = YkSkill & { duel?: {fx: Record<string,unknown>[]}|null; position?: {from:string} };
export function availableSkills(roll:Roll,level:number,limit:number) {
 return roll.filter(([,lv])=>lv<=level).slice(0,limit).map(([id])=>id);
}
export function farmEstimate(species:YkSpecies,tier:string,level:number,ids:string[],skills:Record<string,IdealSkill>,task:IdealTask,phase:'day'|'night',fed:number) {
 let percent=0,mult=1,regen=1,outputMultiplier=1,auraOutput=1,extra=0,staminaPercent=0,free=0;
 let excluded=0;
 for(const id of ids) for(const r of skills[id]?.work?.rules ?? []) {
  const w=r.when,e=r.effect;
  const matches=(job?:string)=>!job||job==='work'||job===task.job||(job==='mine'&&task.job==='gather'&&['stone','clay'].includes(task.resource));
  if (r.reach?.who==='others'||(r.reach?.type&&r.reach.type!==species.type)||!matches(r.reach?.doing)||!matches(w?.job)||(w?.resource&&w.resource!==task.resource)||(w?.time&&w.time!==phase)) continue;
  const cond=w?.while?.kind;
  const extraWhen=Object.keys(w??{}).some(k=>!['job','resource','time','while'].includes(k));
  if(extraWhen || e.kind==='speed_per_hour'||cond&&!['alone_at_site','alone_on_job_kind'].includes(cond)){excluded++;continue;}
  switch(e.kind){
   case 'speed':percent+=e.percent??0;break;
   case 'speed_multiplier':mult=Math.max(mult,e.times??1);break;
   case 'node_recharge':regen=Math.max(regen,e.times??1);break;
   case 'output_multiplier':if(r.reach&&r.reach.who!=='self')auraOutput=Math.max(auraOutput,e.times??1);else outputMultiplier*=e.times??1;break;
   case 'bonus_flat':extra+=typeof e.amount==='number'?e.amount:0;break;
   case 'bonus_chance':extra+=(e.percent??0)/100*(e.amount==='double'?task.yield:typeof e.amount==='number'?e.amount:1);break;
   case 'bonus_per':if(e.every)extra+=(e.count==='units'?task.yield:1)/e.every;break;
   case 'stamina_cost':staminaPercent+=e.percent??0;break;
   case 'stamina_free':free=Math.min(100,free+(e.percent??0));break;
   default:excluded++;
  }
 }
 const growth=ykFarmerWorkSpeedBonus(species.rarity,tier,level);
 const factor=workSpeed(growth,percent,fed,mult);
 const harvestMs=task.job==='farm'?cropTime(task.cycleMs,factor):workInterval(task.cycleMs,factor);
 const refillMs=refillInterval(task.refillMs??0,regen);
 const cycle=harvestMs+refillMs;
 const yieldPerCycle=task.yield*outputMultiplier*auraOutput+extra;
 const stamina=task.resource==='berry'?0:task.stamina*Math.max(0,1+staminaPercent/100);
 return {perHour:3600000/Math.max(1,cycle)*yieldPerCycle, staminaPerHour:3600000/Math.max(1,cycle)*stamina*(1-Math.min(100,free)/100),cycleMs:cycle,harvestMs,refillMs,yieldPerCycle,speedFactor:factor,growth,percent,excluded};
}
/** The visible pace does not expose a hidden rank, so estimate both bounds. */
export function farmEstimateForPace(species:YkSpecies,pace:YkFarmerPace,level:number,ids:string[],skills:Record<string,IdealSkill>,task:IdealTask,phase:'day'|'night',fed:number) {
 const ranks=ykFarmerPaces.find(p=>p.id===pace)!.ranks;
 return {
  slow:farmEstimate(species,ranks[0],level,ids,skills,task,phase,fed),
  fast:farmEstimate(species,ranks[ranks.length-1],level,ids,skills,task,phase,fed),
 };
}
export function rankFarmer(rolls:Roll[],species:YkSpecies,tier:string,level:number,skills:Record<string,IdealSkill>,task:IdealTask,phase:'day'|'night',fed:number) {
 const seen=new Set<string>();return rolls.map(r=>availableSkills(r,level,4)).filter(ids=>{const key=[...ids].sort().join(',');if(seen.has(key))return false;seen.add(key);return true;}).map(ids=>({ids,...farmEstimate(species,tier,level,ids,skills,task,phase,fed)})).sort((a,b)=>b.perHour-a.perHour||a.staminaPerHour-b.staminaPerHour);
}
/** Complete work profiles for one exact species, tier bucket and level.
 * Intrinsic work abilities are tracked separately from the 1/4/8 slots.
 * The sample can omit rare valid combinations, but we never mix unrelated rolls.
 */
export interface FarmerProfile {slots:Roll;innate:Roll;ids:string[]}
export function farmerProfiles(rolls:Roll[],level:number,ability?:string|null):FarmerProfile[]{
 const unique=new Map<string,FarmerProfile>();
 for(const roll of rolls){
  const active=roll.filter(([,lv])=>lv<=level);
  const slots=active.filter(([id])=>id!==ability),innate=active.filter(([id])=>id===ability);
  const key=JSON.stringify(active);
  unique.set(key,{slots,innate,ids:active.map(([id])=>id)});
 }
 return [...unique.values()];
}
/** A visible pace may include more than one hidden rank bucket. Keep each
 * complete witnessed profile; the speed interval is a conservative envelope. */
export function farmerProfilesForPace(rolls:Record<string,Roll[]>,pace:YkFarmerPace,level:number,ability?:string|null):FarmerProfile[]{
 return farmerProfiles(pace==='speedy'?[...(rolls.B??[]),...(rolls.S??[])]:rolls.B??[],level,ability);
}
export function farmerSlotOptions(profiles:FarmerProfile[],chosen:string[],index:number):string[]{
 const preceding=chosen.slice(0,index);
 return [...new Set(profiles.filter(p=>preceding.every((id,i)=>!id||p.slots[i]?.[0]===id)).map(p=>p.slots[index]?.[0]).filter(Boolean))];
}
export function completeFarmerProfile(profiles:FarmerProfile[],chosen:string[]):FarmerProfile|undefined{
 return profiles.find(p=>p.slots.length===chosen.length&&p.slots.every(([id],i)=>chosen[i]===id));
}
export function fighterStats(species:YkSpecies,progression:YkStatProgression,level:number,tier:string,objective:Objective) {
 const p=progression.growthTiers[tier];const focus = objective==='damage'?'atk':objective==='tank'?'hp':'spd';
 const rate=(stats:YkStats)=>objective==='damage'?stats.atk:objective==='tank'?stats.hp*(stats.def+10):stats.spd;
 return species.archetypes.filter(a=>progression.archetypes[a]).map(a=>({arch:a,stats:projectYkStats(species,progression,progression.archetypes[a],level,tier,Math.round(p.max*100),undefined,undefined,focus)})).sort((a,b)=>rate(b.stats)-rate(a.stats));
}
export function fighterSkills(rolls:Roll[],skills:Record<string,IdealSkill>,stats:YkStats,level:number,role:Objective,row:string,targetType:string,targetDef:number,speciesType:string,matrix:Record<string,Record<string,number>>,rules:DuelRules) {
 const maxSlots=level>=20?3:level>=10?2:1;
 const results=new Map<string,{ids:string[];score:number;damage:number;utility:number}>();
 const classify=(id:string)=>{
  const s=skills[id];if(s?.isAbility||!s?.duel || (row==='back'&&s.position?.from==='front-middle'))return {damage:0,utility:0,valid:false};
  let damage=0,utility=0;
  for(const f of s.duel.fx){
   if(f.fx==='hit' && typeof f.power==='number'&&!f.powerFrom&&!f.timesIf&&!f.split){ const t=typeof f.type==='string'?f.type:s.type||speciesType;damage+=duelSkillDamage(f.power,stats.atk,targetDef,duelTypeMultiplier(matrix[t]?.[targetType]??1,rules),t==='spirit',rules)*(typeof f.times==='number'?f.times:1)*(1-(typeof f.missPct==='number'?f.missPct:0)/100); }
   if(role==='tank'&&(['shield','heal','regen','taunt','cleanse'].includes(String(f.fx))||f.fx==='stat'&&f.stat==='def'&&(Number(f.flat??f.pct)>0)))utility++;
   if(role==='support'&&(['heal','shield','cleanse','gauge','aura','regen'].includes(String(f.fx))||f.fx==='stat'&&['ally','allies','other-allies','target'].includes(String(f.to))))utility++;
  }
  return {damage,utility,valid:true};
 };
 for(const roll of rolls){
  const ranked=roll.filter(([,l])=>l<=level).map(([id])=>({id,...classify(id)})).filter(s=>s.valid).sort((a,b)=>role==='damage'?b.damage-a.damage:b.utility-a.utility||b.damage-a.damage).slice(0,maxSlots);
  if(!ranked.length)continue;
  const ids=ranked.map(s=>s.id);const key=[...ids].sort().join(',');
  const damage=Math.max(0,...ranked.map(s=>s.damage));const utility=ranked.reduce((n,s)=>n+s.utility,0);const score=role==='damage'?damage:utility;
  results.set(key,{ids,score,damage,utility});
 }
 return [...results.values()].sort((a,b)=>b.score-a.score||b.damage-a.damage);
}
export function fighterTiming(stats:YkStats,rules:DuelRules){return {autoInterval:duelAutoGap(stats.spd,rules)/1000,charge:duelChargeSpeed(stats.spd,rules)};}
