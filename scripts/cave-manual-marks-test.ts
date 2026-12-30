import assert from 'node:assert/strict';
import {solveCave,caveBatchKey,pendingCaveMarks,mergeCaveMarks,type CaveBatch,type CaveDugTile} from '../src/lib/sfl-cave';
const now=1_798_380_000_000;
const b=(dug:CaveDugTile[]=[],recipe:CaveBatch['recipe']='Mushroom'):CaveBatch=>({recipe,startedAt:null,readyAt:null,extraMushroomTiles:0,extraBeetleTiles:0,dug,invalid:false});
const tile=(x:number,y:number,kind:CaveDugTile['kind'],clue:number|null):CaveDugTile=>({x,y,kind,item:kind,amount:1,clue});
// Replay the eight real revealed cells of the Mud plot. Manual marks
// immediately affect the solver; an API observation supersedes either a
// matching or conflicting mark, and the next batch has its own identity.
const realMud={...b([
 tile(2,0,'Mud',0),tile(1,1,'Mud',0),tile(0,2,'Mud',1),
 tile(2,2,'Mud',0),tile(4,2,'Mud',1),tile(1,4,'Mud',1),
 tile(2,4,'Mud',0),tile(4,4,'Mushroom',1)
 ],'Mud'),startedAt:now-2000,readyAt:now-1000};
const initial=solveCave(realMud);
assert.equal(initial.boards,8);assert.equal(initial.cells[15],1);assert.equal(initial.cells[19],1);
const a4={...tile(0,3,'Beetle',null),item:'Pink Beetle'};
const e4={...tile(4,3,'Mushroom',1),item:'Wild Mushroom'};
const merged=mergeCaveMarks(realMud,[a4]);
assert.equal(realMud.dug.length,8);assert.equal(merged.dug.length,9);assert.equal(solveCave(merged).cells[19],1);
assert.deepEqual(pendingCaveMarks(realMud,[a4,a4]),[a4]);
const refreshed={...realMud,dug:[...realMud.dug,a4]};
assert.deepEqual(pendingCaveMarks(refreshed,[a4,e4]),[e4]);
assert.equal(mergeCaveMarks(refreshed,[a4,e4]).dug.length,10);
const conflicting={...a4,kind:'Mushroom' as const,item:'Magic Mushroom',clue:0};
assert.equal(mergeCaveMarks(refreshed,[conflicting]).dug.at(-1)?.item,'Pink Beetle');
assert.notEqual(caveBatchKey(1,realMud),caveBatchKey(2,realMud));
assert.notEqual(caveBatchKey(1,realMud),caveBatchKey(1,{...realMud,startedAt:now}));
assert.equal(mergeCaveMarks(realMud,[]).dug.length,8);
console.log('manual cave marks: actual 8-cell replay, exact suggestions, confirmation, conflict, undo and batch isolation passed');

assert.deepEqual(pendingCaveMarks(realMud,[{...a4,x:9},{...a4,clue:4},{...a4,item:'Mud'}]),[]);
