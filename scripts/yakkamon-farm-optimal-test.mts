import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidate,decodeFarmRolls,witnessedPlan,effects,gatherResult,cropResult,digResult,variantBucket,type FarmOptimal,type SkillMap,type WorkAssignment,type FarmRecommendation} from '../src/lib/yakkamon-farm-optimal';
const root='data/yakkamon/',read=(p:string)=>JSON.parse(readFileSync(root+p,'utf8'));
const plans=decodeFarmRolls(read('world/farm-rolls.json'));
const skills:SkillMap=Object.fromEntries(read('skills.json').map((s:any)=>[s.id,s]));
const resources=read('world/resources.json');
const {byResource}: {byResource:Record<string,FarmOptimal>}=read('world/farm-optimal.json');
const ids=Object.keys(plans.bySpecies);
for(const pair of [['friendly','proud-minded'],['dexterous','naturally-handy'],['light-seeker','night-crawler']]){
 assert.equal(witnessedPlan(plans,ids,pair,10,'speedy',undefined,'S'),false,pair.join('+'));
}
const anyId=ids.find(id=>plans.bySpecies[id]['S:0'].some(p=>p.some(([s,l])=>s==='dexterous'&&l===8)))!;
const sample=plans.bySpecies[anyId]['S:0'].find(p=>p.some(([s,l])=>s==='dexterous'&&l===8))!;
assert.ok(witnessedPlan(plans,[anyId],sample.map(([s])=>s),10,'speedy',undefined,'S'));
assert.equal(witnessedPlan(plans,[anyId],sample.map(([s])=>s),1,'speedy',undefined,'S'),false);
const paceOnly={samplesPerCase:1,bySpecies:{a:{'S:0':[[['friendly',4] as [string,number]]],'B:0':[[['dexterous',4] as [string,number]]]}},conflicts:{}};
assert.ok(witnessedPlan(paceOnly,['a'],['friendly'],4,'speedy'));
assert.ok(witnessedPlan(paceOnly,['a'],['dexterous'],4,'speedy'));
assert.equal(witnessedPlan(paceOnly,['a'],['friendly','dexterous'],8,'speedy'),false);
assert.equal(witnessedPlan(paceOnly,['a'],['friendly'],4,'steady'),false);
const mon={id:'arok',name:'Arok',type:'rock',rarity:'common'};
const a:WorkAssignment={candidate:candidate(mon,0,[['friendly',1],['mine-master',4]]),job:'dig',resource:'clay',site:'main'};
const b:WorkAssignment={...a,candidate:candidate(mon,0,[['mine-master',1]])};
const c:WorkAssignment={...a,candidate:candidate(mon,0,[])};
assert.equal(effects([a],0,'day',skills).speed,effects([{...a,candidate:candidate(mon,0,[['mine-master',4]])}],0,'day',skills).speed);
// Friendly applies to its owner only while another worker shares the same clay pit.
const friendly:WorkAssignment={...a,candidate: candidate(mon,0,[['friendly',4]])};
const withoutFriendly:WorkAssignment={...friendly,candidate: candidate(mon,0,[])};
assert.equal(effects([friendly],0,'day',skills).speed,effects([withoutFriendly],0,'day',skills).speed);
assert.ok(effects([friendly,c],0,'day',skills).speed>effects([withoutFriendly,c],0,'day',skills).speed,'Friendly active with partner at pit');
assert.equal(effects([friendly,c],1,'day',skills).speed,effects([withoutFriendly,c],1,'day',skills).speed,'Friendly is not an aura');
assert.equal(effects([friendly,{...c,site:'other'}],0,'day',skills).speed,effects([withoutFriendly],0,'day',skills).speed,'Friendly does not activate on another pit');

assert.equal(effects([a,b,c],2,'day',skills).speed,effects([b,c],1,'day',skills).speed,'same aura not stacked');
const verify=(id:string,r:FarmRecommendation)=>{
 assert.ok(Number.isFinite(r.perHour)&&r.perHour>0&&r.cycleMs>0,id);
 for(const {candidate:c} of r.workers){
  const pool=plans.bySpecies[c.mon.id]['S:'+variantBucket(c.variant)];
  assert.ok(pool.some(p=>JSON.stringify(p)===JSON.stringify(c.skills)),c.mon.id+' roll witness');
  assert.equal(c.fed,c.skills.some(([s])=>s==='connoisseur')?3:1);
  for(const [s] of c.skills)assert.ok(!c.skills.some(([o])=>plans.conflicts[s]?.includes(o)),s+' conflict');
 }
 let actual:FarmRecommendation;
 if(id==='gather-clay'){
  assert.equal(r.workers.filter(w=>w.job==='dig').length,4);
  assert.ok(r.workers.slice(0,4).every(w=>['rock','bug'].includes(w.candidate.mon.type)));
  actual=digResult(r.workers.slice(0,4),r.workers[4],r.phase,skills);
 }else if(id.startsWith('gather-'))actual=gatherResult(r.workers,r.phase,skills,resources.resourceNodes[id.slice(7)]);
 else actual=cropResult(r.workers,r.phase,skills,resources.crops[id.slice(5)]);
 assert.equal(actual.cycleMs,r.cycleMs,id+': time');assert.equal(actual.perHour,r.perHour,id+': output');
};
assert.equal(Object.keys(byResource).length,12);
for(const [id,res] of Object.entries(byResource)){
 for(const r of [res,res.catalogue].filter(Boolean) as FarmOptimal[]){
  verify(id,r.fastest);verify(id,r.productive);
  assert.ok(r.fastest.cycleMs<=r.productive.cycleMs,id);
  assert.ok(r.productive.perHour>=r.fastest.perHour,id);
 }
}
console.log('12 resource cards: every recommendation has a legal roll witness; conflicts, level locks, aura deduplication and exact result checks passed.');
