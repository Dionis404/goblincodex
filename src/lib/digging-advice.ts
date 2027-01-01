import type {DigCell} from './sfl-digging';

export type DigPlacement={mask:bigint;items:[number,string][]};
export type DigWorld={occupied:bigint;items:Map<number,string>};
type PlacementEvidence={bone:number;nearby:number;total:number};
type AnchorEvidence=PlacementEvidence&{index:number;related?:number;direct:number;unrelated:number};
export type ArtifactTarget={index:number;kind:'artifact'|'direct'|'scout';score:number;direct:number;coverage:number;uncertain:boolean;information?:number;share?:number;evidence?:PlacementEvidence;anchor?:AnchorEvidence;results?:{artifact:number;bone:number;crab:number;sand:number;other:number};outcomes?:number};
export type ArtifactAdvice={targets:ArtifactTarget[];remaining:number|null;method:'exact'|'relaxed'|'clues';candidates:number;basis?:'combinations'|'individual'};
const bits=Array.from({length:100},(_,i)=>1n<<BigInt(i));
const near=(i:number)=>[i>=10?i-10:-1,i<90?i+10:-1,i%10>0?i-1:-1,i%10<9?i+1:-1].filter(j=>j>=0);
const adjacent=bits.map((_,i)=>near(i).reduce((n,j)=>n|bits[j],0n));
const countBits=(m:bigint)=>bits.reduce((n,b)=>n+Number((m&b)!==0n),0);
const entropy=(counts:Iterable<number>,total:number)=>{let h=0;for(const c of counts){const p=c/total;if(p>0)h-=p*Math.log2(p);}return h;};
function add(map:Map<string,number>,key:string){map.set(key,(map.get(key)??0)+1);}
const unknown=(c:DigCell)=>!c.item;
const predetermined=(c:DigCell)=>!!c.prediction&&(c.status==='sure'||c.status==='empty');
// The original row-major fallback made identical central cells appear ranked
// differently. Prefer the centre only after all meaningful scores tie.
const rankScore=(t:ArtifactTarget)=>Number.isFinite(t.score)?Math.round(t.score*1e10):t.score;
// Exact direct targets with equal coverage of legal worlds share the same
// priority. Information from a miss is a secondary ordering, not a higher
// direct discovery rate. For incomplete searches retain the heuristic tie.
export const equalArtifactRank=(a:ArtifactTarget,b:ArtifactTarget)=>a.kind===b.kind&&(
 a.share!==undefined&&b.share!==undefined&&a.kind!=='scout'
  ?a.direct*b.coverage===b.direct*a.coverage
  :rankScore(a)===rankScore(b)&&a.direct===b.direct
);
export const exactPrimaryTargets=(advice:ArtifactAdvice|undefined):ArtifactTarget[]=>{
 const first=advice?.targets[0];
 return advice?.method==='exact'&&first&&first.kind!=='scout'
  ?advice.targets.filter(t=>equalArtifactRank(t,first)):[];
};
const centerDistance=(i:number)=>(i%10-4.5)**2+(Math.floor(i/10)-4.5)**2;
const sorted=(targets:ArtifactTarget[])=>targets.sort((a,b)=>Number(b.kind==='artifact')-Number(a.kind==='artifact')||(rankScore(b)-rankScore(a))||b.direct-a.direct||centerDistance(a.index)-centerDistance(b.index)||a.index-b.index);
// In exact mode direct discovery comes first. Within equal direct counts,
// more informative outcomes can still be recommended for exploration.
const sortedExact=(targets:ArtifactTarget[])=>targets.sort((a,b)=>
 Number(b.kind==='artifact')-Number(a.kind==='artifact')||
 b.direct-a.direct||(rankScore(b)-rankScore(a))||
 centerDistance(a.index)-centerDistance(b.index)||a.index-b.index);

/** Exact enumeration: count all legal layouts, not an assumed generator probability.
 * Direct discovery is ordered first; information about remaining positions
 * is a secondary criterion. Equal direct shares remain equal primary targets.
 * Entropy is never a confidence guarantee. */
export function exactArtifactAdvice(cells:DigCell[],worlds:DigWorld[],artifact:string,remaining:number):ArtifactAdvice {
 const masks=worlds.map(w=>[...w.items].reduce((m,[i,name])=>name===artifact&&!cells[i].item?m|bits[i]:m,0n));
 const union=masks.reduce((a,b)=>a|b,0n),states=new Map<string,number>(),keys=masks.map(m=>m.toString());
 for(const key of keys)add(states,key);
 const stateEntropy=entropy(states.values(),worlds.length),targets:ArtifactTarget[]=[];
 if(remaining>0)for(let i=0;i<100;i++){
   const c=cells[i];if(!unknown(c))continue;
   const hit=masks.reduce((n,m)=>n+Number((m&bits[i])!==0n),0);
   if(hit===worlds.length&&hit>0){targets.push({index:i,kind:'artifact',score:Infinity,direct:hit,coverage:hit,uncertain:false,information:0,share:1});continue;}
   if(predetermined(c)&&!hit)continue;
   const outcomes=new Map<string,number>(),joint=new Map<string,number>();
   for(let j=0;j<worlds.length;j++){
    const w=worlds[j],outcome=w.items.get(i)??((w.occupied&adjacent[i])!==0n?'Crab':'Sand');
    add(outcomes,outcome);add(joint,outcome+'|'+keys[j]);
   }
   const information=Math.max(0,entropy(outcomes.values(),worlds.length)+stateEntropy-entropy(joint.values(),worlds.length));
   if(hit||information>1e-8){
    const share=hit/worlds.length;
    targets.push({index:i,kind:hit?'direct':'scout',score:share*3+information/Math.max(1,stateEntropy),direct:hit,coverage:worlds.length,uncertain:true,information,share,outcomes:outcomes.size,results:{artifact:hit,bone:outcomes.get('Camel Bone')??0,crab:outcomes.get('Crab')??0,sand:outcomes.get('Sand')??0,other:worlds.length-hit-(outcomes.get('Camel Bone')??0)-(outcomes.get('Crab')??0)-(outcomes.get('Sand')??0)}});
   }
 }
 return {targets:sortedExact(targets),remaining,method:'exact',candidates:countBits(union)};
}

/** Independent target-only possibilities. This never treats a partially
 * visited global search as a statistical sample. When target combinations
 * themselves exceed the budget, fall back to all individual placements.
 * The virtual dig signals measure coverage, not probabilities. */
export function relaxedArtifactAdvice(cells:DigCell[],groups:DigPlacement[][],artifact:string,remaining:number,budget=60_000):ArtifactAdvice {
 if(remaining<=0)return {targets:[],remaining,method:'relaxed',candidates:0};
 const targetGroups=groups.filter(g=>g.some(p=>p.items.some(([,n])=>n===artifact)));
 const clueMask=cells.reduce((m,c,i)=>c.item===artifact||c.item==='Camel Bone'?m|bits[i]:m,0n);
 const suffix:bigint[]=Array(targetGroups.length+1).fill(0n);
 for(let i=targetGroups.length-1;i>=0;i--)suffix[i]=suffix[i+1]|targetGroups[i].reduce((m,p)=>m|p.mask,0n);
 type State={target:bigint;footprint:bigint;original?:bigint};
 const configurations=new Map<string,State>();let steps=0,limited=false;
 function visit(depth:number,occupied:bigint,target:bigint,footprint:bigint){
  if(limited)return;if(++steps>budget||configurations.size>=6000){limited=true;return;}
  if(((occupied|suffix[depth])&clueMask)!==clueMask)return;
  if(depth===targetGroups.length){const unknownTarget=target&~clueMask;configurations.set(footprint.toString()+':'+unknownTarget.toString(),{target:unknownTarget,footprint});return;}
  for(const p of targetGroups[depth]){
   if((p.mask&occupied)!==0n)continue;
   const at=p.items.filter(([,n])=>n===artifact).reduce((m,[i])=>m|bits[i],0n);if(!at)continue;
   visit(depth+1,occupied|p.mask,target|at,(at&~clueMask)===0n?footprint:footprint|p.mask);if(limited)return;
  }
 }
 if(targetGroups.length)visit(0,0n,0n,0n);
 // Independent per-formation placements preserve all candidates at cutoff.
 // Exclude placements with an already-open artifact tile from scouting.
 const basis=!limited&&configurations.size?'combinations':'individual';
 const samples:State[][]=basis==='combinations'?[[...configurations.values()]]:targetGroups.map(g=>g.flatMap(p=>{
   const target=p.items.filter(([i,n])=>n===artifact&&!cells[i].item).reduce((m,[i])=>m|bits[i],0n);return !target?[]:[{target,footprint:p.mask}];
 })).filter(g=>g.length>0);
 // Once a bone has been uncovered, prioritize locating its own artifact
 // rather than treating remote independent translations as equally relevant.
 // All compatible local placements are retained, including ones whose
 // artifact is already open (which do not offer a new target).
 const anchors=cells.flatMap((c,index)=>{
  if(c.item!=='Camel Bone')return [];
  const placements=targetGroups.flatMap(g=>g.flatMap(p=>{
   if((p.mask&bits[index])===0n)return [];
   const target=p.items.filter(([i,n])=>n===artifact&&!cells[i].item).reduce((m,[i])=>m|bits[i],0n);
   return [{target,footprint:target?p.mask:0n,original:p.mask}];
  }));
  // Equal geometries from duplicate instances aren't additional evidence.
  const unique=[...new Map(placements.map(p=>[p.target+':'+p.original,p])).values()];
  if(!unique.some(p=>p.target!==0n))return [];
  const local:{index:number;related?:number;placements:State[]}[]=[{index,placements:unique}];
  // An adjacent second bone often identifies the same shape. Explore this
  // hypothesis explicitly, without ruling out two separate formations.
  for(const related of near(index).filter(j=>j>index&&cells[j].item==='Camel Bone')){
   const paired=unique.filter(p=>((p.original??p.footprint)&bits[related])!==0n);
   if(paired.some(p=>p.target!==0n))local.push({index,related,placements:paired});
  }
  return local;
 });
 const union=samples.flat().reduce((m,s)=>m|s.target,0n),targets:ArtifactTarget[]=[];
 for(let i=0;i<100;i++){
  const c=cells[i];if(!unknown(c))continue;
  if(c.status==='sure'&&c.prediction===artifact){targets.push({index:i,kind:'artifact',score:Infinity,direct:1,coverage:1,uncertain:false});continue;}
  if(predetermined(c))continue;
  let direct=0,coverage=0,score=0,bone=0,nearby=0,total=0;
  for(const group of samples){
   const parts=[0,0,0,0]; // artifact, a bone, nearby clue or no footprint
   for(const s of group){
    const kind=(s.target&bits[i])!==0n?0:(s.footprint&bits[i])!==0n?1:(s.footprint&adjacent[i])!==0n?2:3;
    parts[kind]++;
   }
   direct+=parts[0];bone+=parts[1];nearby+=parts[2];coverage+=parts[0]+parts[1]+parts[2];total+=group.length;
   // Prefer direct artifacts; otherwise favor balanced, distinguishing clues.
   // Adjacent signals are weaker: a crab may point to a different formation.
   const n=group.length;
   const split=1-parts.reduce((sum,v)=>sum+(v/n)**2,0);
   score+=parts[0]/n*3+split*(parts[0]+parts[1]+.5*parts[2]+.15*parts[3])/n;
  }
  let anchor:AnchorEvidence|undefined,anchorScore=0;
  for(const a of anchors){
   const parts=[0,0,0,0];
   for(const p of a.placements){
    parts[(p.target&bits[i])!==0n?0:(p.footprint&bits[i])!==0n?1:(p.footprint&adjacent[i])!==0n?2:3]++;
   }
   const n=a.placements.length;
   // Direct findings and bones of this known formation are more useful
   // than a crab, which may belong to a different formation. These are
   // counts of candidate geometries, not generator probabilities.
   const split=1-parts.reduce((sum,v)=>sum+(v/n)**2,0);
   const local=(3*parts[0]/n+1.5*parts[1]/n+0.35*parts[2]/n*split)*(a.related===undefined?1:1.35);
   if(local>anchorScore){anchorScore=local;anchor={index:a.index,related:a.related,total:n,direct:parts[0],bone:parts[1],nearby:parts[2],unrelated:parts[3]};}
  }
  if(score+anchorScore>1e-8&&(direct||coverage||anchor))targets.push({index:i,kind:direct?'direct':'scout',score:score+anchorScore,direct,coverage,uncertain:true,evidence:{bone,nearby,total},anchor});
 }
 return {targets:sorted(targets),remaining,method:'relaxed',candidates:countBits(union),basis};
}

export function clueArtifactAdvice(cells:DigCell[],artifact:string|null):ArtifactAdvice{
 const targets:ArtifactTarget[]=[];
 for(let i=0;i<100;i++){
  const c=cells[i];if(!unknown(c))continue;
  if(artifact&&c.status==='sure'&&c.prediction===artifact){targets.push({index:i,kind:'artifact',score:Infinity,direct:1,coverage:1,uncertain:false});continue;}
  if(predetermined(c))continue;
  const neighbors=near(i).filter(j=>!cells[j].item&&(cells[j].status==='possible'||cells[j].status==='unknown'||cells[j].status==='sure')).length;
  const signal=Number(c.status==='sure')*3+Number(c.status==='possible')*1.5+neighbors*.35;
  if(signal>0)targets.push({index:i,kind:'scout',score:signal,direct:0,coverage:neighbors,uncertain:true});
 }
 return {targets:sorted(targets),remaining:null,method:'clues',candidates:0};
}
