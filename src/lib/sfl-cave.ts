/** Sunflower Land caveRecipes/caveTiers/cavePatch/caveMerchant, revision
 * 32a0a47af83610f2fe7ff142948ac9ec006d7183.
 * Only public revealed records are consumed, never a hidden seed. */
import {sflItemIcon} from './item-icons';
export const CAVE_RECIPES={
 Mushroom:{mushrooms:6,beetles:2,mud:17,multiplier:1,ingredients:{Wood:10}},
 Beetle:{mushrooms:3,beetles:5,mud:17,multiplier:1,ingredients:{Egg:30}},
 Mud:{mushrooms:3,beetles:2,mud:20,multiplier:2,ingredients:{}}
} as const;
export type CaveRecipe=keyof typeof CAVE_RECIPES;
export const CAVE_MUD_CROPS:Record<string,number>={Sunflower:500,Potato:80,Rhubarb:40,Pumpkin:20,Zucchini:20,Carrot:10,Yam:10,Cabbage:5,Broccoli:5,Soybean:3,Beetroot:3,Pepper:3,Cauliflower:2,Parsnip:2,Eggplant:2,Corn:2,Onion:2,Wheat:2,Turnip:2,Radish:2,Kale:2,Artichoke:2,Barley:2,Rice:1,Olive:1};
export const CAVE_TIERS=[
 {tier:2,island:'desert',coins:500,materials:{Mud:80,Wood:25,Stone:10},hours:2},
 {tier:3,island:'volcano',coins:1000,materials:{Mud:160,Wood:50,Stone:25,Leather:10},hours:4},
 {tier:4,island:'swamp',coins:2500,materials:{Mud:320,Wood:75,Stone:50,Leather:15},hours:8},
 {tier:5,island:'spooky',coins:5000,materials:{Mud:640,Wood:100,Stone:75,'Pig Bristles':20},hours:12},
 {tier:6,island:'crystal',coins:10000,materials:{Mud:960,Wood:150,Stone:100,'Pig Bristles':30},hours:24},
 {tier:7,island:'galaxy',coins:20000,materials:{Mud:1440,Wood:200,Stone:150,'Pig Bristles':40},hours:36},
 {tier:8,island:'marble',coins:40000,materials:{Mud:2200,Wood:250,Stone:200,'Pig Bristles':50},hours:48}
] as const;
export const CAVE_BEETLES=['Green Beetle','Blue Beetle','Pink Beetle','Amber Beetle'] as const;
export const CAVE_MUSHROOMS=['Wild Mushroom','Magic Mushroom'] as const;
export type CaveTileKind='Mushroom'|'Beetle'|'Mud';
export type CaveDugTile={x:number;y:number;kind:CaveTileKind|null;item:string|null;amount:number|null;clue:number|null};
export type CaveBatch={recipe:CaveRecipe;startedAt:number|null;readyAt:number|null;extraMushroomTiles:number;extraBeetleTiles:number;dug:CaveDugTile[];invalid:boolean};
export type CaveMachine={slot:number;batch:CaveBatch|null};
// The game may keep a fully revealed placeholder/previous batch on an idle
// machine. A 25/25 record does not mean the player has dug the current plot.
export function cavePatchStatus(batch:CaveBatch|null,now:number):'idle'|'growing'|'ready'|'unknown'{
 if(!batch||batch.dug.length>=25)return 'idle';
 if(batch.readyAt===null)return 'unknown';
 return batch.readyAt>now?'growing':'ready';
}
export function makeCaveMark(batch:CaveBatch,x:number,y:number,item:string,clue:number|null):CaveDugTile|null{
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>4||y<0||y>4)return null;
 const kind=item==='Mud'?'Mud':CAVE_MUSHROOMS.some(n=>n===item)?'Mushroom':CAVE_BEETLES.some(n=>n===item)?'Beetle':null;
 if(!kind||kind!=='Beetle'&&clue!==null&&(!Number.isInteger(clue)||clue<0||clue>4))return null;
 return {x,y,kind,item,amount:kind==='Mud'?CAVE_RECIPES[batch.recipe].multiplier:1,clue:kind==='Beetle'?null:clue};
}
export function caveBatchKey(slot:number,batch:CaveBatch):string{
 return [slot,batch.recipe,batch.startedAt??'?',batch.readyAt??'?',batch.extraMushroomTiles,batch.extraBeetleTiles].join(':');
}
/** Only locally marked cells absent from the actual snapshot are provisional.
 * A new snapshot is authoritative even when it contradicts a local mark. */
export function pendingCaveMarks(batch:CaveBatch,marks:CaveDugTile[]):CaveDugTile[]{
 const confirmed=new Set(batch.dug.map(t=>t.y*5+t.x));
 const pending=new Map<number,CaveDugTile>();
 for(const t of marks){
  if(!t||!Number.isInteger(t.x)||!Number.isInteger(t.y)||t.x<0||t.x>4||t.y<0||t.y>4)continue;
  const validItem=t.kind==='Mud'?t.item==='Mud':t.kind==='Mushroom'?CAVE_MUSHROOMS.some(n=>n===t.item):t.kind==='Beetle'?CAVE_BEETLES.some(n=>n===t.item):false;
  if(!validItem||t.clue!==null&&(!Number.isInteger(t.clue)||t.clue<0||t.clue>4)||t.kind==='Beetle'&&t.clue!==null)continue;
  const i=t.y*5+t.x;
  if(!confirmed.has(i)&&t.kind)pending.set(i,t);
 }
 return [...pending.values()];
}
export function mergeCaveMarks(batch:CaveBatch,marks:CaveDugTile[]):CaveBatch{
 const local=pendingCaveMarks(batch,marks);
 return local.length?{...batch,dug:[...batch.dug,...local]}:batch;
}
export type CaveOffer={slot:number;cost:{item:string;amount:number};reward:{item:string;amount:number};limit:number;left:number|null;owned:number|null};
export type CaveVisit={index:number;opensAt:number;closesAt:number;nextOpensAt:number;generous:boolean;offers:CaveOffer[]|null};
export type CaveSnapshot={tier:number;builtAt:number|null;buildingReadyAt:number|null;buildingPlaced:boolean;machines:CaveMachine[];construction:{tier:number;readyAt:number}|null;visit:CaveVisit|null;inventory:Record<string,number|null>;firstBatch:boolean|null};
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const num=(v:unknown):number|null=>{const n=typeof v==='number'||typeof v==='string'&&v.trim()?Number(v):NaN;return Number.isFinite(n)&&n>=0?n:null;};
const int=(v:unknown,min:number,max:number):number|null=>{const n=num(v);return n!==null&&Number.isInteger(n)&&n>=min&&n<=max?n:null;};
const timestamp=(v:unknown)=>int(v,0,8.64e15);
const knownItem=(x:unknown):x is string=>typeof x==='string'&&x.length<=100&&!!sflItemIcon(x,'inventory');
export function caveComposition(recipe:CaveRecipe,extraMushrooms=0,extraBeetles=0){
 const r=CAVE_RECIPES[recipe];
 return {Mushroom:r.mushrooms+extraMushrooms,Beetle:r.beetles+extraBeetles,Mud:r.mud-extraMushrooms-extraBeetles};
}
function projectBatch(raw:unknown):CaveBatch|null{
 const b=obj(raw),recipe=b.recipe;
 if(typeof recipe!=='string'||!Object.hasOwn(CAVE_RECIPES,recipe))return null;
 const skills=obj(b.skills),extraMushroomTiles=int(skills.extraMushroomTiles,0,3)??0,extraBeetleTiles=int(skills.extraBeetleTiles,0,3)??0;
 let invalid=Object.keys(obj(b.dug)).length>25;
 const dug:CaveDugTile[]=[];
 for(const [key,val] of Object.entries(obj(b.dug)).slice(0,25)){
  if(!/^[0-4],[0-4]$/.test(key)){invalid=true;continue;}
  const [x,y]=key.split(',').map(Number),d=obj(val),tile=obj(d.tile),kind=tile.type;
  let item:string|null=null,amount:number|null=null;
  if(kind==='Mud'){item='Mud';amount=num(tile.amount);}
  if(kind==='Mushroom'&&CAVE_MUSHROOMS.some(n=>n===tile.mushroom)){item=tile.mushroom as string;amount=1;}
  if(kind==='Beetle'&&CAVE_BEETLES.some(n=>n===tile.beetle)){item=tile.beetle as string;amount=1;}
  const clue=kind==='Beetle'?null:int(d.clue,0,4);
  if(!item||amount===null)invalid=true;
  if(d.clue!==undefined&&kind!=='Beetle'&&clue===null)invalid=true;
  dug.push({x,y,kind:item?kind as CaveTileKind:null,item,amount,clue});
 }
 return {recipe:recipe as CaveRecipe,startedAt:timestamp(b.startedAt),readyAt:timestamp(b.readyAt),extraMushroomTiles,extraBeetleTiles,dug,invalid};
}
export function projectCave(f:Obj):CaveSnapshot|null{
 const cave=obj(f.cave),tier=int(cave.tier,1,8);if(tier===null)return null;
 const buildings=obj(f.buildings),b=Array.isArray(buildings.Cave)?buildings.Cave.map(obj).filter(x=>!!x.coordinates):[];
 const inventory=obj(f.inventory);
 const own=(name:string)=>f.inventory?num(inventory[name])??0:null;
 const machineObj=obj(cave.machines);
 const machines:CaveMachine[]=Object.entries(machineObj).flatMap(([slot,m])=>{
   const s=int(slot,1,tier);return s===null?[]:[{slot:s,batch:projectBatch(obj(m).batch)}];
 }).sort((a,b)=>a.slot-b.slot);
 const c=obj(cave.construction),ct=int(c.tier,2,8),cr=timestamp(c.readyAt);
 const v=obj(cave.merchantVisit),index=int(v.index,0,Number.MAX_SAFE_INTEGER),opensAt=timestamp(v.opensAt),closesAt=timestamp(v.closesAt),nextOpensAt=timestamp(v.nextOpensAt);
 let visit:CaveVisit|null=null;
 if(index!==null&&opensAt!==null&&closesAt!==null&&nextOpensAt!==null&&closesAt>opensAt&&nextOpensAt>=closesAt){
   const purchaseMap=obj(cave.merchant).purchases;
   const purchases=obj(obj(purchaseMap)[String(index)]);
   let offers:CaveOffer[]|null=null;
   if(Array.isArray(v.offers)&&v.offers.length<=8){
     const result:CaveOffer[]=[];let valid=true;
     for(const raw of v.offers){
       const o=obj(raw),slot=int(o.slot,1,8),limit=int(o.limit,0,Number.MAX_SAFE_INTEGER),cost=obj(o.cost),reward=obj(o.reward),ca=num(cost.amount),ra=num(reward.amount);
       if(slot===null||limit===null||ca===null||ca<=0||ra===null||ra<=0||!knownItem(cost.item)||!knownItem(reward.item)||result.some(r=>r.slot===slot)){valid=false;continue;}
       result.push({slot,cost:{item:cost.item,amount:ca},reward:{item:reward.item,amount:ra},limit,left:purchaseMap&&typeof purchaseMap==='object'&&!Array.isArray(purchaseMap)&&(!Object.hasOwn(purchases,String(slot))||int(purchases[String(slot)],0,Number.MAX_SAFE_INTEGER)!==null)?Math.max(0,limit-(int(purchases[String(slot)],0,Number.MAX_SAFE_INTEGER)??0)):null,owned:own(cost.item)});
     }
     if(valid)offers=result.sort((a,b)=>a.slot-b.slot);
   }
   visit={index,opensAt,closesAt,nextOpensAt,generous:v.generous===true,offers};
 }
 const items=['Mud','Wild Mushroom','Magic Mushroom',...CAVE_BEETLES,'Sand Shovel','Sand Drill','Wood','Stone','Egg','Leather','Oil','Crimstone','Pig Bristles',...Object.keys(CAVE_MUD_CROPS)];
 return {tier,builtAt:timestamp(cave.builtAt),buildingReadyAt:b.length?Math.min(...b.map(x=>timestamp(x.readyAt)??0)):null,buildingPlaced:b.length>0,machines,
  construction:ct!==null&&cr!==null?{tier:ct,readyAt:cr}:null,visit,inventory:Object.fromEntries([...new Set(items)].map(x=>[x,own(x)])),firstBatch:!f.farmActivity?null:!machines.some(m=>m.batch)&&!(num(obj(f.farmActivity)['Cave Tile Dug'])??0)};
}
/** Exact marginals of binary occupancy boards, with a known total and counts
 * on orthogonal neighbours. Board arrangements are equally likely per game
 * sampleCavePatch, but beetle vs mushroom identity remains uncertain.
 * A forward/backward DP counts valid row transitions; no seed is accepted.
 */
export function solveCave(batch:CaveBatch):{boards:number;cells:(number|null)[];state:'complete'|'missing'|'conflict'}{
 const empty=(state:'missing'|'conflict')=>({boards:0,cells:Array<number|null>(25).fill(null),state});
 if(batch.invalid||batch.dug.some(t=>t.kind===null))return empty('missing');
 const comp=caveComposition(batch.recipe,batch.extraMushroomTiles,batch.extraBeetleTiles);
 const count=comp.Mushroom+comp.Beetle;
 const found={Mud:0,Mushroom:0,Beetle:0};
 for(const t of batch.dug)if(t.kind)found[t.kind]++;
 if(Object.keys(found).some(k=>found[k as CaveTileKind]>comp[k as CaveTileKind]))return empty('conflict');
 const bit=(row:number,x:number)=>(row>>x)&1;
 const pop=(n:number)=>{let r=0;while(n){r+=n&1;n>>=1;}return r;};
 const fixed=new Map(batch.dug.map(t=>[t.y*5+t.x,t.kind==='Mud'?0:1]));
 const clues=new Map(batch.dug.filter(t=>t.clue!==null).map(t=>[t.y*5+t.x,t.clue!]));
 const patterns=Array.from({length:5},(_,y)=>Array.from({length:32},(_,m)=>m).filter(m=>Array.from({length:5},(_,x)=>!fixed.has(y*5+x)||fixed.get(y*5+x)===bit(m,x)).every(Boolean)));
 const rowClues=Array.from({length:5},(_,y)=>Array.from({length:5},(_,x)=>({x,clue:clues.get(y*5+x)})).filter(c=>c.clue!==undefined));
 const ok=(y:number,a:number,b:number,c:number)=>{for(const {x,clue} of rowClues[y])if(clue!==bit(a,x)+bit(c,x)+(x>0?bit(b,x-1):0)+(x<4?bit(b,x+1):0))return false;return true;};
 // No clues = symmetry of all undug positions; no expensive search.
 if(clues.size===0){
   const unknown=25-fixed.size,remaining=count-found.Mushroom-found.Beetle;
   if(remaining<0||remaining>unknown)return empty('conflict');
   let boards=1;for(let i=1;i<=remaining;i++)boards=boards*(unknown-i+1)/i;
   return {boards:Math.round(boards),cells:Array.from({length:25},(_,i)=>fixed.has(i)?fixed.get(i)!:remaining/unknown),state:'complete'};
 }
 const memo=new Map<string,number>();
 const ways=(y:number,above:number,row:number,sum:number):number=>{
   if(sum>count||sum+(4-y)*5<count)return 0;
   if(y===4)return sum===count&&ok(y,above,row,0)?1:0;
   const key=[y,above,row,sum].join(':');const got=memo.get(key);if(got!==undefined)return got;
   let n=0;for(const below of patterns[y+1])if(ok(y,above,row,below))n+=ways(y+1,row,below,sum+pop(below));memo.set(key,n);return n;
 };
 const weights=Array(25).fill(0);
 type State={above:number;row:number;sum:number;prefix:number};
 let frontier:State[]=patterns[0].map(row=>({above:0,row,sum:pop(row),prefix:1}));
 const boards=frontier.reduce((n,s)=>n+ways(0,s.above,s.row,s.sum),0);
 if(!boards)return empty('conflict');
 for(let y=0;y<5;y++){
   const next=new Map<string,State>();
   for(const s of frontier){
     const w=ways(y,s.above,s.row,s.sum);if(!w)continue;
     for(let x=0;x<5;x++)if(bit(s.row,x))weights[y*5+x]+=s.prefix*w;
     if(y===4)continue;
     for(const below of patterns[y+1])if(ok(y,s.above,s.row,below)){
       const sum=s.sum+pop(below);if(!ways(y+1,s.row,below,sum))continue;
       const key=[s.row,below,sum].join(':'),old=next.get(key);
       if(old)old.prefix+=s.prefix;else next.set(key,{above:s.row,row:below,sum,prefix:s.prefix});
     }
   }
   frontier=[...next.values()];
 }
 return {boards,cells:weights.map(w=>w/boards),state:'complete'};
}
export function caveVisitStatus(visit:CaveVisit|null,now:number):'unknown'|'open'|'away'|'refresh'{
 if(!visit)return 'unknown';
 if(now>=visit.opensAt&&now<visit.closesAt)return 'open';
 return now>=visit.nextOpensAt?'refresh':'away';
}
