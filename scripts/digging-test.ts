import assert from 'node:assert/strict';
import {projectDigging,solveDigging,DIG_FORMATIONS,type DigHole} from '../src/lib/sfl-digging';
const hole=(x:number,y:number,item:string):DigHole=>({x,y,item,dugAt:1798380000000});
assert.equal(Object.keys(DIG_FORMATIONS).length,41);
let r=solveDigging([hole(0,0,'Crab'),hole(1,1,'Sand'),hole(2,0,'Sand')],null,'Clover Coin');
// The two sand clues forbid both neighbors of this corner crab.
assert.equal(r.analysis,'conflict');
r=solveDigging([hole(0,0,'Crab'),hole(0,2,'Sand')],null,'Clover Coin');
assert.equal(r.cells[1].status,'sure');assert.equal(r.cells[10].status,'empty');assert.equal(r.cells[11].status,'unknown');
r=solveDigging([hole(0,0,'Crab')],null,'Clover Coin');
assert.equal(r.cells[1].status,'possible');assert.equal(r.cells[10].status,'possible');assert.equal(r.cells[11].status,'unknown');
// Artifact singleton and corner crab: exactly two worlds, neither clue is a certainty.
r=solveDigging([hole(0,0,'Crab')],['ARTEFACT_THREE'],'Clover Coin');
assert.equal(r.analysis,'complete');assert.equal(r.boards,2);assert.equal(r.cells[1].status,'possible');assert.equal(r.cells[99].status,'empty');
r=solveDigging([hole(0,0,'Crab'),hole(0,2,'Sand')],['ARTEFACT_THREE'],'Clover Coin');
assert.equal(r.cells[1].prediction,'Clover Coin');assert.equal(r.boards,1);assert.equal(r.cells[2].prediction,'Crab');assert.equal(r.cells[99].prediction,'Sand');
r=solveDigging([hole(4,4,'Wooden Compass')],['WOODEN_COMPASS'],'Clover Coin');
assert.equal(r.cells[43].prediction,'Wood');assert.equal(r.cells[45].prediction,'Wood');
// Duplicate formation instances do not collapse into one.
r=solveDigging([hole(0,0,'Clover Coin'),hole(9,9,'Clover Coin')],['ARTEFACT_THREE','ARTEFACT_THREE'],'Clover Coin');
assert.equal(r.analysis,'complete');assert.equal(r.cells[1].status,'empty');
r=solveDigging([],['ARTEFACT_THREE','ARTEFACT_THREE'],'Clover Coin',2);
assert.equal(r.analysis,'limited');assert(r.cells.every(c=>c.status==='unknown'));
r=solveDigging([hole(4,4,'Wooden Compass')],['WOODEN_COMPASS','ARTEFACT_THREE','ARTEFACT_THREE'],'Clover Coin',2);
assert.equal(r.analysis,'limited');assert.equal(r.cells[43].prediction,'Wood');assert.equal(r.cells[45].prediction,'Wood');
const s=projectDigging({desert:{digging:{grid:[{x:0,y:0,items:{Sand:1}},[{x:2,y:1,items:{Crab:1}},{x:2,y:2,items:{'Camel Bone':2}}]],patterns:['ARTEFACT_ONE'],extraDigs:7,streak:{count:5,collectedAt:1798380000000}}},inventory:{'Sand Shovel':'12','Sand Drill':'8'}},['Heart of Davy Jones','Meerkat'],['Bionic Drill'])!;
assert.equal(s.actions,2);assert.equal(s.holes.length,3);assert.equal(s.limit,55);assert.equal(s.remaining,60);assert.equal(s.streak,5);assert.equal(s.shovels,12);assert.equal(s.invalid,false);
assert.equal(projectDigging({},[],[]),null);
const unknown=projectDigging({desert:{digging:{grid:[{x:99,y:0,items:{Sand:1}}],patterns:['invented']}}},[],[])!;
assert.equal(unknown.invalid,true);assert.equal(unknown.patterns,null);
console.log('digging tests passed');
