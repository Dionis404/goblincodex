import assert from 'node:assert/strict';
import {equalArtifactRank,exactPrimaryTargets} from '../src/lib/digging-advice';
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

// When a corner crab has two artifact positions, all global layouts are
// known: each direct target covers exactly one of two legal worlds.
r=solveDigging([hole(0,0,'Crab')],['ARTEFACT_THREE'],'Clover Coin');
assert.equal(r.artifactAdvice?.method,'exact');
assert.equal(r.artifactAdvice?.targets[0].kind,'direct');
assert.equal(r.artifactAdvice?.targets[0].share,.5);
assert.ok((r.artifactAdvice?.targets[0].information??0)>0);
r=solveDigging([hole(0,0,'Crab'),hole(0,2,'Sand')],['ARTEFACT_THREE'],'Clover Coin');
assert.equal(r.artifactAdvice?.targets[0].index,1);
assert.equal(r.artifactAdvice?.targets[0].kind,'artifact');
r=solveDigging([hole(0,0,'Clover Coin')],['ARTEFACT_THREE'],'Clover Coin');
assert.equal(r.artifactAdvice?.remaining,0);assert.equal(r.artifactAdvice?.targets.length,0);

// Realistic 18/100 revealed, eight known formations, partial search.
// F10 is a guaranteed profitable shell; F2 is a guaranteed chapter
// artifact deduced from observed bones and scarce placements.
const boardForms:[string,number,number][]=[['ARTEFACT_ONE',0,1],['ARTEFACT_ELEVEN',5,1],['ARTEFACT_THREE',9,3],['COCKLE',3,7],['WOODEN_COMPASS',1,6],['HIEROGLYPH',6,5],['SEAWEED',7,7],['PIRATE_BOUNTY',0,9]];
const board=new Map<number,string>();
for(const [id,x,y] of boardForms)for(const p of DIG_FORMATIONS[id])board.set((p.y+y)*10+p.x+x,p.item==='Seasonal Artefact'?'Clover Coin':p.item);
const adjacent=(i:number)=>[i>=10?i-10:-1,i<90?i+10:-1,i%10>0?i-1:-1,i%10<9?i+1:-1].filter(j=>j>=0);
const indices=[10,20,30,25,26,73,84,0,1,13,16,24,28,40,44,47,62,97];
const revealed=indices.map(i=>hole(i%10,Math.floor(i/10),board.get(i)??(adjacent(i).some(n=>board.has(n))?'Crab':'Sand')));
r=solveDigging(revealed,boardForms.map(f=>f[0]),'Clover Coin',2);
assert.equal(r.analysis,'limited');
assert.equal(r.cells[95].status,'sure');assert.equal(r.cells[95].prediction,'Cockle Shell');
assert.equal(r.artifactAdvice?.targets[0].index,15);assert.equal(r.artifactAdvice?.targets[0].kind,'artifact');
assert.ok(r.artifactAdvice?.targets.every(t=>t.index!==95&&t.share===undefined));
assert.equal(r.artifactAdvice?.remaining,2);
// Completely unseen single-artifact forms still give exploration targets,
// never a percentage from an incomplete search.
r=solveDigging([],['ARTEFACT_THREE','ARTEFACT_THREE'],'Clover Coin',2);
assert.equal(r.artifactAdvice?.method,'relaxed');assert.ok(r.artifactAdvice?.targets.length);
assert.ok(r.artifactAdvice?.targets.every(t=>t.kind!=='artifact'&&t.share===undefined&&t.uncertain));
console.log('artifact priority: exact shares, completed target, sound propagation, profit-vs-artifact fixture and cutoff honesty passed');

// Closed board from the reported 29 Dec farm: 24 equal-quality first moves.
// A centre tie-break replaces the arbitrary row-major D3. The displayed
// evidence is from independent formation placements, not a probability.
const dayPatterns=['ARTEFACT_TWENTY','ARTEFACT_TWENTY_TWO','ARTEFACT_THIRTEEN','HIEROGLYPH','HIEROGLYPH','SEAWEED','SEAWEED','WOODEN_COMPASS'];
r=solveDigging([],dayPatterns,'Clover Coin');
assert.equal(r.analysis,'limited');assert.equal(r.artifactAdvice?.basis,'individual');
const first=r.artifactAdvice!.targets[0];
assert.equal(first.index,44);assert.equal(first.direct,3);assert.equal(first.coverage,35);
assert.deepEqual(first.evidence,{bone:8,nearby:24,total:233});
assert.equal(r.artifactAdvice!.targets.filter(t=>equalArtifactRank(t,first)).length,24);
assert.equal(r.artifactAdvice!.targets.find(t=>t.index===23)?.score,first.score);
assert.ok(first.share===undefined&&first.uncertain);
r=solveDigging([],null,'Clover Coin');assert.equal(r.artifactAdvice?.targets[0].index,44);assert.equal(r.artifactAdvice?.targets[0].coverage,4);
console.log('unopened board: justified centre tie-break, artifact evidence counts, no fake confidence passed');

// Real board reported 30 Dec, before D8 was opened. E8 is a known
// bone. C8 has one matching bone and only weak/absent local evidence.
const reportedPatterns=['ARTEFACT_TWENTY_THREE','ARTEFACT_SEVENTEEN','ARTEFACT_SIXTEEN','HIEROGLYPH','OLD_BOTTLE','OLD_BOTTLE','CLAM_SHELLS'];
const reported=[hole(7,7,'Crab'),hole(4,7,'Camel Bone'),hole(2,4,'Old Bottle'),hole(6,3,'Crab'),hole(5,3,'Crab')];
r=solveDigging(reported,reportedPatterns,'Clover Coin');
assert.equal(r.analysis,'limited');
assert.equal(r.artifactAdvice?.targets[0].index,84); // E9
const c8=r.artifactAdvice!.targets.find(t=>t.index===72)!;
assert.equal(c8.anchor?.index,74);
assert.equal(c8.anchor?.direct,0);
assert.equal(c8.anchor?.bone,1);
assert.equal(c8.anchor?.unrelated,4);
assert.ok(!r.artifactAdvice!.targets.slice(0,3).some(t=>t.index===72));
assert.equal(r.artifactAdvice?.targets[0].uncertain,true);
// D8 was subsequently dug, yielding a second bone. Their joint local
// hypothesis makes E9 the best next dig; this is NOT a guarantee.
const afterD8=[...reported,hole(3,7,'Camel Bone')];
r=solveDigging(afterD8,reportedPatterns,'Clover Coin');
assert.equal(r.artifactAdvice?.targets[0].index,84);
const e9=r.artifactAdvice!.targets[0];
assert.equal(e9.anchor?.index,73);assert.equal(e9.anchor?.related,74);
assert.equal(e9.anchor?.total,3);assert.equal(e9.anchor?.direct,2);
assert.equal(e9.anchor?.bone,1);assert.equal(e9.uncertain,true);
// E9 really contained the Clover Coin. The completed formation's
// bones must not send the player on a new hunt around it.
r=solveDigging([...afterD8,hole(4,8,'Clover Coin')],reportedPatterns,'Clover Coin',120_000,['ARTEFACT_SEVENTEEN']);
assert.equal(r.artifactAdvice?.remaining,2);
assert.ok(r.artifactAdvice?.targets.every(t=>!t.anchor));
// With a fully known small board, count all outcomes, including Sand.
r=solveDigging([hole(0,0,'Crab')],['ARTEFACT_THREE'],'Clover Coin');
assert.ok(r.artifactAdvice!.targets.some(t=>t.results?.sand===1));
assert.ok(r.artifactAdvice!.targets.every(t=>!t.results||Object.values(t.results).reduce((a,b)=>a+b,0)===r.boards));
console.log('reported E8/D8/C8/E9 board: anchored search, no guarantee, completed shape, exact outcomes passed');

// Real farm 1 Jan, immediately before F5 was opened. Two direct targets
// have identical counts despite different information after a miss.
const janPatterns=['ARTEFACT_SEVENTEEN','ARTEFACT_TWENTY_ONE','ARTEFACT_NINETEEN','HIEROGLYPH','COCKLE','OLD_BOTTLE','WOODEN_COMPASS'];
const janBoard=[hole(6,7,'Crab'),hole(2,7,'Crab'),hole(3,4,'Camel Bone'),hole(2,4,'Camel Bone'),hole(3,5,'Clover Coin'),hole(6,3,'Crab'),hole(2,2,'Sand'),hole(6,2,'Crab'),hole(7,3,'Crab'),hole(7,2,'Cockle Shell'),hole(7,6,'Crab'),hole(7,7,'Clover Coin'),hole(3,8,'Vase'),hole(2,9,'Crab'),hole(1,6,'Old Bottle'),hole(2,5,'Old Bottle'),hole(4,2,'Crab'),hole(4,1,'Sand'),hole(6,5,'Sand'),hole(6,8,'Crab'),hole(1,8,'Sand'),hole(9,1,'Sand'),hole(9,5,'Crab')];
r=solveDigging(janBoard,janPatterns,'Clover Coin');
assert.equal(r.analysis,'complete');assert.equal(r.boards,41);
assert.deepEqual(exactPrimaryTargets(r.artifactAdvice).map(t=>t.index),[44,45]);
const janE5=r.artifactAdvice!.targets.find(t=>t.index===44)!,janF5=r.artifactAdvice!.targets.find(t=>t.index===45)!;
assert.equal(janE5.direct,12);assert.equal(janF5.direct,12);
assert.ok(janE5.information!>janF5.information!);
assert.ok(equalArtifactRank(janE5,janF5));
assert.deepEqual(janE5.results,{artifact:12,bone:23,crab:6,sand:0,other:0});
assert.deepEqual(janF5.results,{artifact:12,bone:0,crab:29,sand:0,other:0});
r=solveDigging([...janBoard,hole(5,4,'Clover Coin')],janPatterns,'Clover Coin');
assert.equal(r.artifactAdvice?.remaining,0);assert.equal(exactPrimaryTargets(r.artifactAdvice).length,0);
assert.equal(r.cells[44].prediction,'Camel Bone');
console.log('Jan 1 E5/F5 regression: identical direct priority, differentiated information, completed artifact passed');

// A local click is immediately visible to the solver, never counted twice,
// and the next authoritative snapshot wins even if the user's mark differed.
import {digMarkItems,pendingDigMarks,mergeDigMarks} from '../src/lib/sfl-digging';
const initial=[hole(0,0,'Crab')];
const userMarks=[hole(0,2,'Sand'),hole(0,0,'Clover Coin')];
const pending=pendingDigMarks(initial,userMarks,'Clover Coin');
assert.deepEqual(pending,[{x:0,y:2,item:'Sand',dugAt:null}]);
r=solveDigging(mergeDigMarks(initial,pending,'Clover Coin'),['ARTEFACT_THREE'],'Clover Coin');
assert.equal(r.cells[1].prediction,'Clover Coin');
assert.equal(r.artifactAdvice?.targets[0].index,1);
assert.deepEqual(pendingDigMarks([...initial,hole(0,2,'Crab')],pending,'Clover Coin'),[]);
assert.equal(mergeDigMarks([...initial,hole(0,2,'Crab')],pending,'Clover Coin').length,2);
assert.deepEqual(pendingDigMarks(initial,[null,{x:10,y:0,item:'Sand'},hole(2,2,'invented'),hole(1,1,'Scarab')],'Clover Coin'),[]);
assert.deepEqual(pendingDigMarks([], [hole(1,1,'Sand'),hole(1,1,'Crab')],'Clover Coin'),[{x:1,y:1,item:'Crab',dugAt:null}]);
assert.ok(digMarkItems('Clover Coin').includes('Seaweed'));
assert.ok(digMarkItems('Clover Coin').includes('Clover Coin'));
assert.ok(!digMarkItems('Clover Coin').includes('Scarab'));
assert.ok(!digMarkItems(null).includes('Seasonal Artefact'));
console.log('manual digging observations: live recalculation, validation, deduplication and snapshot reconciliation passed');
