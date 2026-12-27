import rawFormations from './digging-formations.generated.json';
import {getCurrentChapter} from './chapters';
import {sflItemIcon} from './item-icons';

// Formation offsets from Sunflower Land game's desert.ts, revision
// 32a0a47af83610f2fe7ff142948ac9ec006d7183. Coordinates are translated,
// not rotated; only public, already-revealed holes are consumed.
export const DIG_FORMATIONS:Record<string,{x:number;y:number;item:string}[]>=rawFormations;
export const DIG_ITEMS=[...new Set(['Sand','Crab',...Object.values(DIG_FORMATIONS).flat().map(x=>x.item),...['Scarab','Cow Skull','Ancient Clock','Broken Pillar','Coprolite','Moon Crystal','Ammonite Shell','Salt Dino Egg','Otter Pebble','Clover Coin']])].filter(x=>x!=='Seasonal Artefact');
export const DIG_BOOSTS=[{name:'Heart of Davy Jones',amount:20},{name:'Pharaoh Chicken',amount:1},{name:'Bionic Drill',amount:5},{name:'Meerkat',amount:5}] as const;
export type DigHole={x:number;y:number;item:string;dugAt:number|null};
export type DigSnapshot={holes:DigHole[];patterns:string[]|null;completed:string[];actions:number;extra:number;limit:number;remaining:number;boosts:string[];shovels:number|null;drills:number|null;streak:number|null;claimedAt:number|null;lastDigAt:number|null;invalid:boolean};
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const value=(x:unknown)=>typeof x==='number'||typeof x==='string'&&x.trim()?Number(x):NaN;
const integer=(x:unknown):number|null=>{const n=value(x);return Number.isSafeInteger(n)&&n>=0?n:null;};
const validCoord=(n:number)=>Number.isInteger(n)&&n>=0&&n<10;
const nameList=(x:unknown)=>Array.isArray(x)?x.filter((s):s is string=>typeof s==='string'&&Object.hasOwn(DIG_FORMATIONS,s)).slice(0,100):[];
export function projectDigging(f:Record<string,unknown>,placed:string[],equipped:string[]):DigSnapshot|null {
 const d=obj(obj(f.desert).digging),grid=d.grid;
 if(!Array.isArray(grid))return null;
 const holes=new Map<number,DigHole>();let invalid=grid.length>100;
 for(const entry of grid.slice(0,100)){
  const group=Array.isArray(entry)?entry:[entry];if(group.length>100)invalid=true;
  for(const raw of group.slice(0,100)){
   const h=obj(raw),x=value(h.x),y=value(h.y),item=Object.keys(obj(h.items))[0],dugAt=integer(h.dugAt);
   if(!validCoord(x)||!validCoord(y)||!item||!DIG_ITEMS.includes(item)&&!sflItemIcon(item,'inventory')){invalid=true;continue;}
   const index=y*10+x,old=holes.get(index);if(old&&old.item!==item)invalid=true;
   holes.set(index,{x,y,item,dugAt});
  }
 }
 const patterns=Array.isArray(d.patterns)&&d.patterns.length<=100&&d.patterns.every(x=>typeof x==='string'&&Object.hasOwn(DIG_FORMATIONS,x))?nameList(d.patterns):null;
 const boosts=DIG_BOOSTS.filter(b=>(b.name==='Bionic Drill'?equipped:placed).includes(b.name));
 const limit=25+boosts.reduce((s,b)=>s+b.amount,0),extra=integer(d.extraDigs)??0,actions=grid.length;
 const inventory=obj(f.inventory),streak=obj(d.streak);
 return {holes:[...holes.values()],patterns,completed:nameList(d.completedPatterns),actions,extra,limit,remaining:Math.max(0,limit-actions)+extra,boosts:boosts.map(b=>b.name),shovels:f.inventory?integer(inventory['Sand Shovel'])??0:null,drills:f.inventory?integer(inventory['Sand Drill'])??0:null,streak:integer(streak.count),claimedAt:integer(streak.collectedAt),lastDigAt:Math.max(0,...[...holes.values()].map(h=>h.dugAt??0))||null,invalid};
}
export function digArtifact(at:number){return getCurrentChapter(new Date(at))?.artifact??null;}
export type DigStatus='unknown'|'sand'|'crab'|'found'|'possible'|'empty'|'sure';
export type DigCell={x:number;y:number;item?:string;status:DigStatus;prediction?:string;reason?:string};
const BITS=Array.from({length:100},(_,i)=>1n<<BigInt(i));
function neighbors(i:number){const x=i%10,y=Math.floor(i/10);return [y>0?i-10:-1,y<9?i+10:-1,x>0?i-1:-1,x<9?i+1:-1].filter(j=>j>=0);}
const mask=(indexes:number[])=>indexes.reduce((s,i)=>s|BITS[i],0n);
const NEIGHBORS=BITS.map((_,i)=>neighbors(i));
const NEIGHBOR_MASKS=NEIGHBORS.map(mask);
type Placement={mask:bigint;items:[number,string][]};
export type DigSolution={cells:DigCell[];analysis:'clues'|'complete'|'limited'|'conflict';boards:number};

export function solveDigging(holes:DigHole[],patterns:string[]|null,artifact:string|null,budget=120_000):DigSolution {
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
 const basic=(analysis:DigSolution['analysis']='clues'):DigSolution=>({cells,analysis,boards:0});
 if(!patterns?.length||patterns.length>30||!artifact||patterns.some(p=>!Object.hasOwn(DIG_FORMATIONS,p)))return basic();
 // Enumerate all consistent non-overlapping translations of today's shapes.
 // At a search cutoff no exact conclusions are inferred from partial results.
 const groups=patterns.map(p=>{
  const form=DIG_FORMATIONS[p],out:Placement[]=[];
  for(let y=-Math.min(...form.map(c=>c.y));y<10-Math.max(...form.map(c=>c.y));y++)
   for(let x=-Math.min(...form.map(c=>c.x));x<10-Math.max(...form.map(c=>c.x));x++){
    const items=form.map(c=>[(y+c.y)*10+x+c.x,c.item==='Seasonal Artefact'?artifact:c.item] as [number,string]);
    if(items.every(([i,item])=>!blocked.has(i)&&(!known.has(i)||known.get(i)===item)))out.push({mask:mask(items.map(([i])=>i)),items});
   }
  return out;
 }).sort((a,b)=>a.length-b.length);
 if(groups.some(g=>!g.length))return basic('conflict');
 const suffix:bigint[]=Array(groups.length+1).fill(0n);
 for(let i=groups.length-1;i>=0;i--)suffix[i]=suffix[i+1]|groups[i].reduce((s,p)=>s|p.mask,0n);
 let all=0n,any=0n,boards=0,steps=0,limited=false;
 const commonItems=new Map<number,string>();const stack:Placement[]=[];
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
   any|=occupied;boards++;return;
  }
  for(const placement of groups[depth]){
   if((placement.mask&occupied)!==0n)continue;
   stack.push(placement);visit(depth+1,occupied|placement.mask);stack.pop();if(limited)return;
  }
 }
 visit(0,0n);
 if(limited)return basic('limited');
 if(!boards)return basic('conflict');
 for(let i=0;i<100;i++)if(!known.has(i)){
  if((BITS[i]&all)!==0n){cells[i].status='sure';cells[i].prediction=commonItems.get(i);cells[i].reason='Клад присутствует во всех допустимых размещениях формаций.';}
  else if((BITS[i]&any)===0n){cells[i].status='empty';cells[i].reason='Ни одна допустимая формация не занимает эту клетку.';}
  else{cells[i].status='possible';cells[i].reason='Клетка входит в часть допустимых размещений формаций.';}
 }
 return {cells,analysis:'complete',boards};
}
