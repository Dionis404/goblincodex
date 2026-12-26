import {readFileSync,writeFileSync} from 'node:fs';
import {decodeFarmRolls,candidate,effects,gatherResult,cropResult,recommendation,type FarmRollIndex,type FarmCandidate,type WorkAssignment,type FarmJob,type SkillMap,type Phase,type FarmRecommendation,type FarmOptimal} from '../src/lib/yakkamon-farm-optimal';
import {CLAY_STEP_MS,workInterval,clayCompletionTime} from '../src/lib/yakkamon-work';
const root='data/yakkamon/',read=(p:string)=>JSON.parse(readFileSync(root+p,'utf8'));
const plans:FarmRollIndex=decodeFarmRolls(read('world/farm-rolls.json'));
const skills:SkillMap=Object.fromEntries(read('skills.json').map((s:any)=>[s.id,s]));
const species=read('species.json'),encounters=read('world/encounters.json').bySpecies;
const {resourceNodes,crops}=read('world/resources.json'),mutations=read('world/progression.json').cropMutations;
let candidates:FarmCandidate[]=[];
function makeCandidates(catalogue:boolean){
const selected:FarmCandidate[]=[];
for(const m of species.filter((m:any)=>m.name&&(catalogue||encounters[m.id]))){
 for(const variant of encounters[m.id]?[0,2,3]:[0])for(const roll of plans.bySpecies[m.id]['S:'+variant]){
  selected.push(candidate({id:m.id,name:m.name,type:m.type,rarity:m.rarity},variant,roll));
 }
}
return selected;
}
const phases:Phase[]=['day','night'];
const related=new Set(['speed','speed_multiplier','node_recharge','bonus_per','bonus_chance','bonus_flat','output_multiplier','fed_stacks']);
function options(job:FarmJob,resource:string,type?:string,site='main'){
 const unique=new Map<string,WorkAssignment>();
 for(const c of candidates){
  if(type&&c.mon.type!==type||job==='dig'&&!['rock','bug'].includes(c.mon.type))continue;
  const key=JSON.stringify([c.mon.type,c.growth,c.fed,c.skills.filter(([id])=>skills[id]?.work?.rules.some(r=>related.has(r.effect.kind))).map(([id])=>id).sort()]);
  if(!unique.has(key))unique.set(key,{candidate:c,job,resource,site});
 }
 return [...unique.values()];
}
function shortlist(options:WorkAssignment[],phase:Phase,n=20,shared=false){
 // Preserve builds with useful different auras. Score with a neutral peer when the site is shared.
 const scores=options.map(a=>{
  const neutral:WorkAssignment={...a,candidate:{...a.candidate,skills:[],fed:1,growth:0}};
  const team=shared?[a,neutral]:[a];
  const self=effects(team,0,phase,skills),peer=shared?effects(team,1,phase,skills):null;
  return {a,score:self.speed,self,peer};
 });
 const set=new Set<WorkAssignment>();
 for(const sorted of [
  [...scores].sort((a,b)=>b.score-a.score),
  [...scores].sort((a,b)=>b.self.speed*b.self.yield-a.self.speed*a.self.yield),
  [...scores].sort((a,b)=>(b.peer?.speed??0)-(a.peer?.speed??0)||b.score-a.score),
  [...scores].sort((a,b)=>b.self.recharge-a.self.recharge||b.score-a.score),
 ])for(const s of sorted.slice(0,n))set.add(s.a);
 // Also retain the best candidate for every outgoing aura pattern.
 const best=new Map<string,typeof scores[number]>();
 for(const s of scores){
  const key=s.a.candidate.skills.filter(([id])=>skills[id]?.work?.rules.some(r=>related.has(r.effect.kind)&&r.reach&&r.reach.who!=='self')).map(([id])=>id).sort().join();
  if(!best.has(key)||best.get(key)!.score<s.score)best.set(key,s);
 }
 for(const s of best.values())set.add(s.a);
 return [...set];
}
function bestOf(results:FarmRecommendation[]):FarmOptimal{
 if(!results.length)throw Error('No valid plan');
 return {fastest:results.reduce((a,b)=>b.cycleMs<a.cycleMs||b.cycleMs===a.cycleMs&&b.perHour>a.perHour?b:a),productive:results.reduce((a,b)=>b.perHour>a.perHour||b.perHour===a.perHour&&b.cycleMs<a.cycleMs?b:a)};
}
function calculate(catalogue:boolean){
 candidates=makeCandidates(catalogue);
 const output:Record<string,FarmOptimal>={};
for(const [id,node] of Object.entries(resourceNodes) as [string,any][]){
 const all=options('gather',node.resource,node.requiresType);
 if(id==='clay')continue;
 const results:FarmRecommendation[]=[];
 for(const phase of phases){
  const gatherers=all;
  if(node.regen){
   const regens=options('regen',node.resource,'grass').sort((a,b)=>effects([b],0,phase,skills).speed-effects([a],0,phase,skills).speed).slice(0,1);
   for(const g of gatherers) {results.push(gatherResult([g],phase,skills,node));for(const r of regens)results.push(gatherResult([g,r],phase,skills,node));}
  }else for(const g of all)results.push(gatherResult([g],phase,skills,node));
 }
 output['gather-'+id]=bestOf(results);
 console.log(id,output['gather-'+id].productive.perHour);
}
const growerTypes:Record<string,string>={rockfruit:'rock',grass:'grass',psycrop:'psychic'};
for(const [id,crop] of Object.entries(crops) as [string,any][]){
 const base=crop.base??id,partner=Object.entries(mutations[base]??{}).find(([,v])=>v===id)?.[0];
 const results:FarmRecommendation[]=[];
 for(const phase of phases){
  const gs=shortlist(options('farm',crop.resource,growerTypes[base]),phase,8,true);
  const ps=partner?shortlist(options('farm',crop.resource,partner),phase,8,true):[null];
  const ws=shortlist(options('irrigate','water','water'),phase,5,true);
  for(const g of gs)for(const p of ps){
   const team=p?[g,p]:[g];results.push(cropResult(team,phase,skills,crop));
   for(const w of ws)results.push(cropResult([...team,w],phase,skills,crop));
  }
 }
 output['crop-'+id]=bestOf(results);console.log(id,output['crop-'+id].productive.perHour);
}
const clayResults:FarmRecommendation[]=[];
for(const phase of phases){
 const pool=shortlist(options('dig','clay'),phase,6,true);
 const collectors=options('gather','clay');
 // Exact discrete completion for the strongest 4-worker combinations found
 // using coordinate search from several legal homogeneous and diverse teams.
 const start=pool.slice(0,12);
 const evaluate=(team:WorkAssignment[])=>clayCompletionTime(team.map((_,i)=>workInterval(CLAY_STEP_MS,effects(team,i,phase,skills).speed)));
 let best:WorkAssignment[]|undefined,bestTime=Infinity;
 for(const initial of start){
  const team=Array(4).fill(initial) as WorkAssignment[];
  for(let pass=0;pass<3;pass++)for(let i=0;i<4;i++){
   let bestOption=team[i],time=evaluate(team);
   for(const opt of pool){team[i]=opt;const t=evaluate(team);if(t<time){time=t;bestOption=opt;}}
   team[i]=bestOption;
  }
  const time=evaluate(team);if(time<bestTime){best=team.slice();bestTime=time;}
 }
 for(const g of collectors){const e=effects([g],0,phase,skills),collectMs=workInterval(3000,e.speed);clayResults.push(recommendation([...best!,g],phase,bestTime+collectMs,e.yield,{digMs:bestTime,collectMs}));}
}
output['gather-clay']=bestOf(clayResults);console.log('clay',output['gather-clay'].productive.perHour);
return output;
}
const byResource=calculate(false),catalogue=calculate(true);
for(const [id,rec] of Object.entries(byResource)){
 const alt=catalogue[id];
 if(alt.fastest.cycleMs<rec.fastest.cycleMs||alt.productive.perHour>rec.productive.perHour)rec.catalogue={fastest:alt.fastest.cycleMs<rec.fastest.cycleMs?alt.fastest:rec.fastest,productive:alt.productive.perHour>rec.productive.perHour?alt.productive:rec.productive};
}
writeFileSync(root+'world/farm-optimal.json',JSON.stringify({samplesPerCase:plans.samplesPerCase,byResource},null,1)+'\n');
