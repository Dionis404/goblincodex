import rawFormations from './digging-formations.generated.json';
import {getCurrentChapter} from './chapters';
import {sflItemIcon} from './item-icons';
import {exactArtifactAdvice,relaxedArtifactAdvice,clueArtifactAdvice,type ArtifactAdvice,type DigWorld} from './digging-advice';

// Formation offsets from Sunflower Land game's desert.ts, revision
// 32a0a47af83610f2fe7ff142948ac9ec006d7183. Coordinates are translated,
// not rotated; only public, already-revealed holes are consumed.
export const DIG_FORMATIONS:Record<string,{x:number;y:number;item:string}[]>=rawFormations;
export const DIG_ITEMS=[...new Set(['Sand','Crab',...Object.values(DIG_FORMATIONS).flat().map(x=>x.item),...['Scarab','Cow Skull','Ancient Clock','Broken Pillar','Coprolite','Moon Crystal','Ammonite Shell','Salt Dino Egg','Otter Pebble','Clover Coin']])].filter(x=>x!=='Seasonal Artefact');
export const DIG_BOOSTS=[{name:'Heart of Davy Jones',amount:20},{name:'Pharaoh Chicken',amount:1},{name:'Bionic Drill',amount:5},{name:'Meerkat',amount:5}] as const;
export type DigHole={x:number;y:number;item:string;dugAt:number|null;items?:{name:string;amount:number}[]};
export type DigSnapshot={holes:DigHole[];patterns:string[]|null;completed:string[];actions:number;extra:number;limit:number;remaining:number;boosts:string[];shovels:number|null;drills:number|null;streak:number|null;claimedAt:number|null;lastDigAt:number|null;invalid:boolean;toolUses?:{shovel:number;drill:number;unknown:number}};
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const value=(x:unknown)=>typeof x==='number'||typeof x==='string'&&x.trim()?Number(x):NaN;
const integer=(x:unknown):number|null=>{const n=value(x);return Number.isSafeInteger(n)&&n>=0?n:null;};
const validCoord=(n:number)=>Number.isInteger(n)&&n>=0&&n<10;
const nameList=(x:unknown)=>Array.isArray(x)?x.filter((s):s is string=>typeof s==='string'&&Object.hasOwn(DIG_FORMATIONS,s)).slice(0,100):[];
export function projectDigging(f:Record<string,unknown>,placed:string[],equipped:string[]):DigSnapshot|null {
 const d=obj(obj(f.desert).digging),grid=d.grid;
 if(!Array.isArray(grid))return null;
 const holes=new Map<number,DigHole>();let invalid=grid.length>100;const toolUses={shovel:0,drill:0,unknown:0};
 for(const entry of grid.slice(0,100)){
  const group=Array.isArray(entry)?entry:[entry];if(group.length>100)invalid=true;
  const tools=group.map(h=>obj(h).tool);if(tools.length&&tools.every(t=>t==='Sand Shovel'))toolUses.shovel++;else if(tools.length&&tools.every(t=>t==='Sand Drill'))toolUses.drill++;else toolUses.unknown++;
  for(const raw of group.slice(0,100)){
   const h=obj(raw),x=value(h.x),y=value(h.y),item=Object.keys(obj(h.items))[0],dugAt=integer(h.dugAt);
   if(!validCoord(x)||!validCoord(y)||!item||!DIG_ITEMS.includes(item)&&!sflItemIcon(item,'inventory')){invalid=true;continue;}
   const items=Object.entries(obj(h.items)).flatMap(([name,q])=>{const amount=value(q);return (DIG_ITEMS.includes(name)||!!sflItemIcon(name,'inventory'))&&Number.isFinite(amount)&&amount>0?[{name,amount}]:[];});
   if(!items.length||items.length!==Object.keys(obj(h.items)).length)invalid=true;
   const index=y*10+x,old=holes.get(index);if(old&&old.item!==item)invalid=true;
   holes.set(index,{x,y,item,dugAt,items});
  }
 }
 const patterns=Array.isArray(d.patterns)&&d.patterns.length<=100&&d.patterns.every(x=>typeof x==='string'&&Object.hasOwn(DIG_FORMATIONS,x))?nameList(d.patterns):null;
 const boosts=DIG_BOOSTS.filter(b=>(b.name==='Bionic Drill'?equipped:placed).includes(b.name));
 const limit=25+boosts.reduce((s,b)=>s+b.amount,0),extra=integer(d.extraDigs)??0,actions=grid.length;
 const inventory=obj(f.inventory),streak=obj(d.streak);
 return {holes:[...holes.values()],patterns,completed:nameList(d.completedPatterns),actions,extra,limit,remaining:Math.max(0,limit-actions)+extra,boosts:boosts.map(b=>b.name),shovels:f.inventory?integer(inventory['Sand Shovel'])??0:null,drills:f.inventory?integer(inventory['Sand Drill'])??0:null,streak:integer(streak.count),claimedAt:integer(streak.collectedAt),lastDigAt:Math.max(0,...[...holes.values()].map(h=>h.dugAt??0))||null,invalid,toolUses};
}
export function digArtifact(at:number){return getCurrentChapter(new Date(at))?.artifact??null;}
// Local observations are clues only: quantities and tool usage remain
// authoritative from the game snapshot. A confirmed cell always wins.
export function digMarkItems(artifact:string|null):string[]{
 const base=['Sand','Crab','Camel Bone',...Object.values(DIG_FORMATIONS).flat().map(x=>x.item)].filter(x=>x!=='Seasonal Artefact');
 return [...new Set([...base.slice(0,3),...(artifact?[artifact]:[]),...base.slice(3)])];
}
export function pendingDigMarks(confirmed:DigHole[],marks:unknown,artifact:string|null):DigHole[]{
 if(!Array.isArray(marks))return [];
 const known=new Set(confirmed.map(h=>h.y*10+h.x)),allowed=new Set(digMarkItems(artifact)),pending=new Map<number,DigHole>();
 for(const raw of marks.slice(0,100)){
  const h=obj(raw),{x,y,item}=h;
  if(typeof x!=='number'||typeof y!=='number'||!validCoord(x)||!validCoord(y)||typeof item!=='string'||!allowed.has(item)||known.has(y*10+x))continue;
  pending.set(y*10+x,{x,y,item,dugAt:null});
 }
 return [...pending.values()];
}
export function mergeDigMarks(confirmed:DigHole[],marks:unknown,artifact:string|null):DigHole[]{
 return [...confirmed,...pendingDigMarks(confirmed,marks,artifact)];
}

export type DigStatus='unknown'|'sand'|'crab'|'found'|'possible'|'empty'|'sure';
export type DigCell={x:number;y:number;item?:string;status:DigStatus;prediction?:string;reason?:string};
const BITS=Array.from({length:100},(_,i)=>1n<<BigInt(i));
function neighbors(i:number){const x=i%10,y=Math.floor(i/10);return [y>0?i-10:-1,y<9?i+10:-1,x>0?i-1:-1,x<9?i+1:-1].filter(j=>j>=0);}
const mask=(indexes:number[])=>indexes.reduce((s,i)=>s|BITS[i],0n);
const NEIGHBORS=BITS.map((_,i)=>neighbors(i));
const NEIGHBOR_MASKS=NEIGHBORS.map(mask);
type Placement={mask:bigint;items:[number,string][]};
export type DigSolution={cells:DigCell[];analysis:'clues'|'complete'|'limited'|'conflict';boards:number;artifactAdvice?:ArtifactAdvice};

export function solveDigging(holes:DigHole[],patterns:string[]|null,artifact:string|null,budget=120_000,completedPatterns:string[]=[]):DigSolution {
 const known=new Map(holes.map(h=>[h.y*10+h.x,h.item]));
 const cells:DigCell[]=BITS.map((_,i)=>({x:i%10,y:Math.floor(i/10),item:known.get(i),status:known.has(i)?known.get(i)==='Sand'?'sand':known.get(i)==='Crab'?'crab':'found':'unknown'}));
 const sand=cells.flatMap((c,i)=>c.status==='sand'?[i]:[]),crabs=cells.flatMap((c,i)=>c.status==='crab'?[i]:[]),treasures=cells.flatMap((c,i)=>c.status==='found'?[i]:[]);
 const blocked=new Set(sand.flatMap(i=>NEIGHBORS[i]));
 const foundMask=mask(treasures);
 const conflict=()=>({cells:cells.map(c=>c.item?c:{x:c.x,y:c.y,status:'unknown' as const}),analysis:'conflict' as const,boards:0});
 if(treasures.some(i=>blocked.has(i)))return conflict();
 for(let i=0;i<100;i++)if(!known.has(i)){
  if(blocked.has(i)){cells[i].status='empty';cells[i].reason='Рядом открыт песок.';}
  else if(NEIGHBORS[i].some(j=>crabs.includes(j))){cells[i].status='possible';cells[i].reason='Рядом открыт краб.';}
 }
 for(const i of crabs){
  if(NEIGHBORS[i].some(j=>cells[j].status==='found'))continue;
  const candidates=NEIGHBORS[i].filter(j=>!known.has(j)&&!blocked.has(j));
  if(!candidates.length)return conflict();
  if(candidates.length===1){cells[candidates[0]].status='sure';cells[candidates[0]].reason='Единственная оставшаяся клетка рядом с крабом.';}
 }
 const annotateEmpty=()=>{
  for(let i=0;i<100;i++)if(cells[i].status==='empty'){
   const near=NEIGHBORS[i].map(j=>cells[j].status);
   if(near.some(s=>s==='sure'||s==='found')){cells[i].prediction='Crab';cells[i].reason='Клада здесь нет, но рядом гарантирован клад: при раскопке появится краб.';}
   else if(near.every(s=>s==='sand'||s==='crab'||s==='empty')){cells[i].prediction='Sand';cells[i].reason='Клада нет в этой клетке и во всех её соседях: при раскопке появится песок.';}
  }
 };
 const basic=(analysis:DigSolution['analysis']='clues'):DigSolution=>{annotateEmpty();return {cells,analysis,boards:0,artifactAdvice:analysis==='conflict'?undefined:clueArtifactAdvice(cells,artifact)};};
 if(!patterns?.length||patterns.length>30||!artifact||patterns.some(p=>!Object.hasOwn(DIG_FORMATIONS,p)))return basic();
 // Enumerate all consistent non-overlapping translations of today's shapes.
 // At a search cutoff no exact conclusions are inferred from partial results.
 // A completed formation is known to have every tile revealed. For
 // duplicate instances, only restrict the reported number of copies.
 const completedCounts=new Map<string,number>();
 for(const p of completedPatterns)completedCounts.set(p,(completedCounts.get(p)??0)+1);
 const groups=patterns.map(p=>{
  const form=DIG_FORMATIONS[p],out:Placement[]=[];
  for(let y=-Math.min(...form.map(c=>c.y));y<10-Math.max(...form.map(c=>c.y));y++)
   for(let x=-Math.min(...form.map(c=>c.x));x<10-Math.max(...form.map(c=>c.x));x++){
    const items=form.map(c=>[(y+c.y)*10+x+c.x,c.item==='Seasonal Artefact'?artifact:c.item] as [number,string]);
    if(items.every(([i,item])=>!blocked.has(i)&&(!known.has(i)||known.get(i)===item)))out.push({mask:mask(items.map(([i])=>i)),items});
   }
  const completed=completedCounts.get(p)??0;
  if(completed>0){
   completedCounts.set(p,completed-1);
   const fullyRevealed=out.filter(c=>c.items.every(([i,item])=>known.get(i)===item));
   // Ignore a stale completed marker rather than invent a contradiction.
   if(fullyRevealed.length)return fullyRevealed;
  }
  return out;
 });
 // Sound constraint propagation before the expensive global search.
 // If a known tile (or an unresolved crab's neighborhood) can only be
 // explained by one pattern instance, that instance must cover it.
 // Likewise, cells shared by every translation of a group cannot overlap
 // other groups. This tightens target placements even at a search cutoff.
 const requiredMasks=[...treasures.map(i=>BITS[i]),...crabs.filter(i=>(NEIGHBOR_MASKS[i]&foundMask)===0n).map(i=>NEIGHBOR_MASKS[i])];
 for(let pass=0;pass<12;pass++){
  let changed=false;
  if(groups.some(g=>!g.length))return basic('conflict');
  for(const required of requiredMasks){
   const owners=groups.flatMap((g,index)=>g.some(p=>(p.mask&required)!==0n)?[index]:[]);
   if(!owners.length)return basic('conflict');
   if(owners.length===1){const i=owners[0],before=groups[i],after=before.filter(p=>(p.mask&required)!==0n);if(after.length!==before.length){groups[i]=after;changed=true;}}
  }
  for(let i=0;i<groups.length;i++){
   const g=groups[i];if(!g.length)return basic('conflict');
   const forced=g.reduce((m,p)=>m&p.mask,g[0].mask);if(!forced)continue;
   for(let j=0;j<groups.length;j++)if(j!==i){const before=groups[j],after=before.filter(p=>(p.mask&forced)===0n);if(!after.length)return basic('conflict');if(after.length!==before.length){groups[j]=after;changed=true;}}
  }
  if(!changed)break;
 }
 groups.sort((a,b)=>a.length-b.length);
 if(groups.some(g=>!g.length))return basic('conflict');
 const suffix:bigint[]=Array(groups.length+1).fill(0n);
 for(let i=groups.length-1;i>=0;i--)suffix[i]=suffix[i+1]|groups[i].reduce((s,p)=>s|p.mask,0n);
 let all=0n,any=0n,boards=0,steps=0,limited=false;
 const commonItems=new Map<number,string>();const stack:Placement[]=[],worlds:DigWorld[]=[];
 const remainingArtifacts=Math.max(0,patterns.reduce((n,p)=>n+DIG_FORMATIONS[p].filter(c=>c.item==='Seasonal Artefact').length,0)-holes.filter(h=>h.item===artifact).length);
 const canSatisfy=(m:bigint)=>(m&foundMask)===foundMask&&crabs.every(i=>(NEIGHBOR_MASKS[i]&m)!==0n);
 function visit(depth:number,occupied:bigint){
  if(limited)return;
  if(++steps>budget||boards>=3000){limited=true;return;}
  if(!canSatisfy(occupied|suffix[depth]))return;
  if(depth===groups.length){
   const current=new Map(stack.flatMap(p=>p.items));
   if(boards===0){all=occupied;for(const [i,item] of current)commonItems.set(i,item);}else{
    all&=occupied;for(const [i,item] of commonItems)if(current.get(i)!==item)commonItems.delete(i);
   }
   any|=occupied;boards++;worlds.push({occupied,items:current});return;
  }
  for(const placement of groups[depth]){
   if((placement.mask&occupied)!==0n)continue;
   stack.push(placement);visit(depth+1,occupied|placement.mask);stack.pop();if(limited)return;
  }
 }
 visit(0,0n);
 if(limited){
  // Independent implications are still valid even if the global enumeration
  // hits its budget. Never derive them from the incomplete solution sample.
  const possible=suffix[0];
  if(!canSatisfy(possible))return basic('conflict');
  const deductions=new Map<number,Set<string>>();
  const force=(placements:Placement[])=>{
   if(!placements.length)return;
   let common=placements[0].mask;for(const p of placements)common&=p.mask;
   for(const [i] of placements[0].items)if((common&BITS[i])!==0n){
    const types=deductions.get(i)??new Set<string>();
    for(const p of placements){const item=p.items.find(([at])=>at===i)?.[1];if(item)types.add(item);}
    deductions.set(i,types);
   }
  };
  for(const g of groups)force(g);
  // An already discovered treasure must be part of one of today's patterns.
  // Intersect all remaining placements that could actually contain it.
  for(const i of treasures)force(groups.flatMap(g=>g.filter(p=>(p.mask&BITS[i])!==0n)));
  for(let i=0;i<100;i++)if(!known.has(i)){
   if((BITS[i]&possible)===0n){cells[i].status='empty';cells[i].reason='Ни одна отдельная формация не может занять эту клетку.';}
   if(deductions.has(i)){const types=deductions.get(i)!;cells[i].status='sure';cells[i].prediction=types.size===1?[...types][0]:undefined;cells[i].reason='Клетка обязательна для одной из известных формаций.';}
  }
  for(const i of crabs){
   if(NEIGHBORS[i].some(j=>cells[j].status==='found'||cells[j].status==='sure'))continue;
   const near=NEIGHBORS[i].filter(j=>!known.has(j)&&(BITS[j]&possible)!==0n);
   if(near.length===1){cells[near[0]].status='sure';cells[near[0]].reason='Единственная возможная соседняя клетка краба по формациям.';}
  }
  const result=basic('limited');result.artifactAdvice=relaxedArtifactAdvice(cells,groups,artifact,remainingArtifacts);return result;
 }
 if(!boards)return basic('conflict');
 for(let i=0;i<100;i++)if(!known.has(i)){
  if((BITS[i]&all)!==0n){cells[i].status='sure';cells[i].prediction=commonItems.get(i);cells[i].reason='Клад присутствует во всех допустимых размещениях формаций.';}
  else if((BITS[i]&any)===0n){cells[i].status='empty';cells[i].reason='Ни одна допустимая формация не занимает эту клетку.';}
  else{cells[i].status='possible';cells[i].reason='Клетка входит в часть допустимых размещений формаций.';}
 }
 annotateEmpty();
 return {cells,analysis:'complete',boards,artifactAdvice:exactArtifactAdvice(cells,worlds,artifact,remainingArtifacts)};
}
