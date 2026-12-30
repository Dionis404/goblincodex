/** Compact public infrastructure snapshot for the new reference sections.
 * Coordinates, queue IDs and all raw objects are kept server-side. */
type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const arr=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const n=(x:unknown):number|null=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null;};
const str=(x:unknown)=>typeof x==='string'?x.slice(0,100):'';
const placed=(v:unknown)=>Object.values(obj(v)).map(obj).filter(p=>!p.removedAt&&typeof p.x==='number'&&Number.isFinite(p.x)&&typeof p.y==='number'&&Number.isFinite(p.y));
export type PlantedGroup={name:string;count:number;recorded:number;meanHours:number|null;harvestsLeft:number|null};
export type TrapSnapshot={slots:number;active:{pot:'Crab Pot'|'Mariner Pot';chum:string|null;count:number}[]};
export function projectTrapSnapshot(f:Obj):TrapSnapshot|null{
 const spots=obj(f.crabTraps).trapSpots;if(!spots||typeof spots!=='object'||Array.isArray(spots))return null;
 const groups=new Map<string,TrapSnapshot['active'][number]>();
 const rows=Object.values(obj(spots)).slice(0,100);
 for(const raw of rows){const t=obj(obj(raw).waterTrap);if(t.type!=='Crab Pot'&&t.type!=='Mariner Pot')continue;
  const chum=typeof t.chum==='string'&&t.chum.length<=70?t.chum:null,k=JSON.stringify([t.type,chum]),found=groups.get(k);
  if(found)found.count++;else groups.set(k,{pot:t.type,chum,count:1});
 }
 return {slots:rows.length,active:[...groups.values()]};
}
export type MechanicSnapshot={traps?:TrapSnapshot|null;crops:PlantedGroup[];fruits:PlantedGroup[];greenhouse:PlantedGroup[];plotCount:number;lavaPitCount?:number;fruitCount:number;potCount:number;oil:number|null;saltLevel:number;salts:{stored:number|null;nextAt:number|null}[];hives:{produced:number|null;attached:number;swarm:boolean}[];machine:{placed:number;queue:{seedCount:number|null;crop:string;readyAt:number|null;stalledAt:number|null;remainingHours:number|null}[]}};
function group(nodes:Obj[],sub:string):PlantedGroup[]{
 const groups=new Map<string,{count:number;sum:number;recorded:number;remaining:number;remainingKnown:number}>();
 for(const p of nodes){const state=obj(p[sub]);const name=str(state.name);if(!name)continue;const g=groups.get(name)??{count:0,sum:0,recorded:0,remaining:0,remainingKnown:0};
  g.count++;const ms=n(state.baseDurationMs);if(ms!==null){g.sum+=ms;g.recorded++;}
  const left=n(state.harvestsLeft);if(left!==null){g.remaining+=left;g.remainingKnown++;}groups.set(name,g);
 }
 return [...groups].map(([name,g])=>({name,count:g.count,recorded:g.recorded,meanHours:g.recorded?g.sum/g.recorded/3600000:null,harvestsLeft:g.remainingKnown===g.count?g.remaining:null})).sort((a,b)=>b.count-a.count);
}
export function mechanicSnapshot(f:Obj):MechanicSnapshot{
 const crops=placed(f.crops),fruits=placed(f.fruitPatches),greenhouse=obj(f.greenhouse),pots=Object.values(obj(greenhouse.pots)).map(obj),salt=obj(f.saltFarm);
 const machines=arr(obj(f.buildings)['Crop Machine']).map(obj).filter(x=>x.coordinates&&!x.removedAt);
 return {traps:projectTrapSnapshot(f),crops:group(crops,'crop'),fruits:group(fruits,'fruit'),greenhouse:group(pots,'plant'),plotCount:crops.length,lavaPitCount:placed(f.lavaPits).length,fruitCount:fruits.length,potCount:pots.length,oil:n(greenhouse.oil),saltLevel:Math.min(4,Math.floor(n(salt.level)??0)),salts:Object.values(obj(salt.nodes)).slice(0,12).map(raw=>{const x=obj(obj(raw).salt);return {stored:n(x.storedCharges),nextAt:n(x.nextChargeAt)};}),
 hives:placed(f.beehives).slice(0,100).map(p=>{const produced=n(obj(p.honey).produced);return {produced:produced===null?null:Math.min(1,produced/86400000),attached:arr(p.flowers).length,swarm:!!p.swarm};}),
 machine:{placed:machines.length,queue:machines.flatMap(m=>arr(m.queue).map(raw=>{const q=obj(raw),remaining=n(q.baseDurationMs);return {seedCount:n(q.seeds),crop:str(q.crop),readyAt:n(q.readyAt),stalledAt:n(q.growsUntil),remainingHours:remaining===null?null:remaining/3600000};})).slice(0,100)}};
}
