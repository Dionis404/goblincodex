import assert from 'node:assert/strict';
import {refreshAdmissionSeconds} from "../src/lib/farm-refresh";
import {diggingRefreshParams} from "../src/lib/digging-refresh-queue";
import {cooldownSeconds,windowRetrySeconds,retrySeconds,newerSnapshot,refreshWaitLabel,diggingMapChanged,caveMapChanged,delayAbortable} from '../src/lib/farm-refresh';
const now=Date.parse('2026-12-28T13:15:00Z');
assert.equal(cooldownSeconds('2026-12-28T13:11:01Z',now),61);
assert.equal(cooldownSeconds('2026-12-28T13:09:00Z',now),0);
assert.equal(cooldownSeconds('invalid',now),null);
assert.equal(windowRetrySeconds([now-40_000,now-20_000],2,300_000,now),260); // IP window, not 60 seconds
assert.equal(windowRetrySeconds([now-40_000,now-20_000,now-10_000,now-1000],4,60_000,now),20);
assert.equal(windowRetrySeconds([now-301_000,now-100_000],2,300_000,now),0);
assert.equal(retrySeconds('45',now),45);
assert.equal(retrySeconds('Mon, 28 Dec 2026 13:15:20 GMT',now),20);
assert.equal(retrySeconds(null,now),null);
assert.equal(newerSnapshot('2026-12-28T13:15:01Z','2026-12-28T13:15:00Z'),true);
assert.equal(newerSnapshot('2026-12-28T13:15:00Z','2026-12-28T13:15:00Z'),false);
assert.equal(newerSnapshot('bad','2026-12-28T13:15:00Z'),false);
assert.equal(refreshWaitLabel(61),'1 мин 01 сек');
const old={holes:[{x:1,y:2,item:'Sand'},{x:0,y:0,item:'Crab'}],patterns:['ARTEFACT_ONE']};
assert.equal(diggingMapChanged(old,{...old,holes:[...old.holes].reverse()}),false);
assert.equal(diggingMapChanged(old,{...old,holes:[...old.holes,{x:2,y:3,item:'Crab'}]}),true);
assert.equal(diggingMapChanged(old,null),undefined);
const c=new AbortController();const sleep=delayAbortable(10000,c.signal);c.abort();await assert.rejects(sleep);
console.log('farm refresh: actual cooldown, rate windows, Retry-After, older snapshot rejection, field equality and abort passed');

// 90-second interactive cooldown, retaining the five-minute ordinary route.
assert.equal(cooldownSeconds('2026-12-28T13:13:31Z',now,'digging'),1);
assert.equal(cooldownSeconds('2026-12-28T13:13:30Z',now,'digging'),0);
assert.equal(cooldownSeconds('2026-12-28T13:13:30Z',now,'normal'),210);
const dig=(at:number)=>({at,purpose:'digging' as const}),normal=(at:number)=>({at,purpose:'normal' as const});
// One person can dig every 90s; mixed use cannot exceed the shared cap.
assert.equal(refreshAdmissionSeconds([dig(now-270000),dig(now-180000),dig(now-90000)],[],'digging',now),0);
assert.equal(refreshAdmissionSeconds([dig(now-270000),dig(now-180000),dig(now-90000),dig(now-1000)],[],'digging',now),30);
assert.equal(refreshAdmissionSeconds([normal(now-270000),normal(now-90000)],[],'normal',now),30);
assert.equal(refreshAdmissionSeconds([],[dig(now-40000),dig(now-20000)],'digging',now),20);
assert.equal(refreshAdmissionSeconds([],[dig(now-40000),dig(now-20000)],'normal',now),0);
assert.equal(refreshAdmissionSeconds([],[normal(now-40000),normal(now-30000),normal(now-20000),dig(now-10000)],'digging',now),20);
assert.deepEqual(diggingRefreshParams('62559'),['62559',90,5]);
console.log('interactive digging refresh: 90 seconds, ordinary cap, shared global limits, queue pressure passed');

const cave={tier:2,machines:[{slot:1,batch:{recipe:'Mud',startedAt:1,readyAt:2,dug:[{x:0,y:0,kind:'Mud',clue:0},{x:1,y:2,kind:'Beetle',item:'Green Beetle'}]}},{slot:2,batch:null}]};
assert.equal(caveMapChanged(cave,{...cave,machines:[...cave.machines].reverse()}),false);
assert.equal(caveMapChanged(cave,{...cave,machines:[{...cave.machines[0],batch:{...cave.machines[0].batch,dug:[...cave.machines[0].batch!.dug].reverse()}},cave.machines[1]]}),false);
assert.equal(caveMapChanged(cave,{...cave,machines:[{...cave.machines[0],batch:{...cave.machines[0].batch,dug:[...cave.machines[0].batch!.dug,{x:4,y:3,kind:'Mushroom',clue:1}]}},cave.machines[1]]}),true);
assert.equal(caveMapChanged(cave,null),undefined);
console.log('cave refresh: identical vs updated revealed plots, same shared 90-second budget');
