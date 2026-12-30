import assert from 'node:assert/strict';
import {projectCave,caveComposition,solveCave,caveVisitStatus,cavePatchStatus,type CaveBatch,type CaveDugTile} from '../src/lib/sfl-cave';
const now=1_798_380_000_000;
const cave={tier:2,builtAt:now-1000,machines:{'1':{batch:{recipe:'Beetle',startedAt:now-10000,readyAt:now-100,seed:'a'.repeat(32),skills:{extraMushroomTiles:1,extraBeetleTiles:3},dug:{'0,0':{dugAt:now-11,tile:{type:'Mud',amount:1},clue:0},'2,2':{dugAt:now-10,tile:{type:'Beetle',beetle:'Pink Beetle'}}}}},'2':{}},merchantVisit:{index:7,opensAt:now-5000,closesAt:now+5000,nextOpensAt:now+10000,generous:true,offers:[{slot:1,cost:{item:'Green Beetle',amount:2},reward:{item:'Wood',amount:5},limit:3}]},merchant:{purchases:{'7':{'1':1}}}};
const f={cave,buildings:{Cave:[{coordinates:{x:1,y:2},readyAt:now-1}]},inventory:{'Green Beetle':'7','Sand Shovel':12},farmActivity:{'Cave Tile Dug':5}};
const snapshot=projectCave(f)!;
assert.equal(snapshot.tier,2);assert.equal(snapshot.machines.length,2);assert.equal(snapshot.machines[0].batch!.extraBeetleTiles,3);assert.equal(snapshot.machines[1].batch,null);assert.equal(snapshot.visit!.offers![0].left,2);assert.equal(snapshot.visit!.offers![0].owned,7);
assert(!JSON.stringify(snapshot).includes('seed'));assert(!JSON.stringify(snapshot).includes('coordinates'));assert.equal(snapshot.buildingPlaced,true);
assert.equal(projectCave({}),null);assert.equal(projectCave({cave:{...cave,merchant:undefined}})!.visit!.offers![0].left,null);
assert.equal(projectCave({cave:{...cave,merchantVisit:{...cave.merchantVisit,offers:undefined}}})!.visit!.offers,null);
assert.equal(projectCave({cave:{...cave,merchantVisit:{...cave.merchantVisit,offers:[{...cave.merchantVisit.offers[0],slot:99}]}}})!.visit!.offers,null);
assert.equal(caveVisitStatus(snapshot.visit,now),'open');assert.equal(caveVisitStatus(snapshot.visit,now+6000),'away');assert.equal(caveVisitStatus(snapshot.visit,now+12000),'refresh');assert.equal(caveVisitStatus(null,now),'unknown');
assert.deepEqual(caveComposition('Beetle',3,3),{Mushroom:6,Beetle:8,Mud:11});assert.deepEqual(caveComposition('Mud'),{Mushroom:3,Beetle:2,Mud:20});
const b=(dug:CaveDugTile[]=[],recipe:CaveBatch['recipe']='Mushroom'):CaveBatch=>({recipe,startedAt:null,readyAt:null,extraMushroomTiles:0,extraBeetleTiles:0,dug,invalid:false});
const tile=(x:number,y:number,kind:CaveDugTile['kind'],clue:number|null):CaveDugTile=>({x,y,kind,item:kind,amount:1,clue});
let r=solveCave(b());assert.equal(r.boards,1081575);assert(r.cells.every(p=>p===8/25));
r=solveCave(b([tile(0,0,'Mud',0)]));assert.equal(r.cells[1],0);assert.equal(r.cells[5],0);assert.equal(r.cells[6],8/22);assert.equal(r.boards,319770);
r=solveCave(b([tile(0,0,'Mud',2)]));assert.equal(r.cells[1],1);assert.equal(r.cells[5],1);assert.equal(r.cells[6],6/22);
r=solveCave(b([tile(0,0,'Mud',3)]));assert.equal(r.state,'conflict');
r=solveCave(b([tile(0,0,null,null)]));assert.equal(r.state,'missing');
r=solveCave(b([tile(0,0,'Mud',0),tile(0,1,'Beetle',null)]));assert.equal(r.state,'conflict');
// Independently enumerate remaining 5x5 binary boards for a small partially dug field.
const trueBoard=new Set([1,3,7,9,12,16,19,23]);
const fixture=b(Array.from({length:10},(_,i)=>{
 const x=i%5,y=Math.floor(i/5),kind=trueBoard.has(i)?i===3?'Beetle':'Mushroom':'Mud';
 const ns=[x>0?i-1:-1,x<4?i+1:-1,y>0?i-5:-1,y<4?i+5:-1];
 return tile(x,y,kind,kind==='Beetle'?null:ns.filter(j=>trueBoard.has(j)).length);
}));
const known=new Map(fixture.dug.map(t=>[t.y*5+t.x,t.kind==='Mud'?0:1]));
const open=Array.from({length:25},(_,i)=>i).filter(i=>!known.has(i));const sums=Array(25).fill(0);let boards=0;
for(let mask=0;mask<2**open.length;mask++){
 const values=Array.from({length:25},(_,i)=>known.get(i)??0);open.forEach((v,j)=>values[v]=(mask>>j)&1);
 if(values.reduce((n,x)=>n+x,0)!==8)continue;
 let valid=true;for(const t of fixture.dug){if(t.clue===null)continue;const i=t.y*5+t.x,ns=[t.x>0?i-1:-1,t.x<4?i+1:-1,t.y>0?i-5:-1,t.y<4?i+5:-1];if(ns.reduce((n,x)=>n+(values[x]??0),0)!==t.clue){valid=false;break;}}
 if(valid){boards++;values.forEach((x,i)=>sums[i]+=x);}
}
r=solveCave(fixture);assert(boards>1);assert.equal(r.boards,boards);r.cells.forEach((p,i)=>assert.equal(p,sums[i]/boards));
console.log('cave projection, offers and exact board solver tests passed');

// An empty plot may have a retained 25-cell placeholder from the game.
assert.equal(cavePatchStatus(null,now),'idle');
const placeholder={...b(Array.from({length:25},(_,i)=>tile(i%5,Math.floor(i/5),'Mud',null)),'Mud'),readyAt:now-1000};
assert.equal(cavePatchStatus(placeholder,now),'idle');
assert.equal(cavePatchStatus({...b(),readyAt:now+1000},now),'growing');
assert.equal(cavePatchStatus({...b(),readyAt:now-1000},now),'ready');
assert.equal(cavePatchStatus(b(),now),'unknown');
console.log('cave machine state: never started, retained full batch, growing, ready and unknown passed');
