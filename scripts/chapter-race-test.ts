import assert from 'node:assert/strict';
import {CHAPTERS} from '../src/lib/chapters';
import {chapterPassTiers,chapterPlanStarts,simulateChapterRace,raceWeeks,raceTaskReward,EMPTY_RACE_TASK,caveDwellerDeliveryTickets,type RaceInput} from '../src/lib/chapter-race';
const chapter=CHAPTERS.find(c=>c.slug==='cave-dwellers')!;
const ms=(d:string)=>Date.parse(d+'T00:00:00Z');
const empty={...EMPTY_RACE_TASK};
const input:RaceInput={chapter,now:ms('2027-01-28')+14*3600000,today:false,weeklyDay:0,tickets:100,points:1000,reserved:25,targetTickets:120,targetPoints:1400,mode:'tickets',daily:{...empty,delivery:10,coins:1,cost:2},weekly:{...empty,chore:20,cost:3},remainingToday:{...empty,delivery:5,cost:1},pass:null};
assert.equal(chapterPlanStarts(chapter),ms('2026-11-09'));
assert.equal(chapterPassTiers(chapter.slug).length,60);
assert.equal(chapterPassTiers(chapter.slug).at(-1)?.points,60000);
assert.deepEqual(raceTaskReward({...empty,delivery:10,bounty:1,chore:3,other:4,coins:2,flower:1}),{tickets:18,points:94,cost:null});
assert.equal(caveDwellerDeliveryTickets('Tywin',true,['Duende Shoes','Duende Pants','Duende Shirt','Duende Shoes'],true),30);
assert.equal(caveDwellerDeliveryTickets('Tywin',false,[],false),10);
const forecast=simulateChapterRace(input)!;
assert.equal(forecast.dailyCount,3);
assert.equal(forecast.weeklyCount,1);
assert.equal(forecast.tickets,125);
assert.equal(forecast.points,1240);
assert.equal(forecast.reached,ms('2027-01-31'));
assert.equal(forecast.deficit,0);
assert.equal(forecast.cost,9);
assert.equal(forecast.costAtGoal,9);
assert.equal(forecast.timeline.at(-1)?.date,ms('2027-01-31')); // exclusive end
assert.equal(raceWeeks(forecast.timeline).length,1);
const withToday=simulateChapterRace({...input,today:true})!;
assert.equal(withToday.tickets,130);
assert.equal(withToday.points,1265);
assert.equal(withToday.dailyCount,3);
assert.equal(withToday.cost,10);
assert.equal(withToday.costAtGoal,10);
assert.equal(withToday.timeline[0].gainedTickets,5); // not today's full daily plan
const points=simulateChapterRace({...input,mode:'points'})!;
assert.equal(points.reached,null);
assert.equal(points.deficit,160);
const partialCost=simulateChapterRace({...input,daily:{...input.daily,cost:null}})!;
assert.equal(partialCost.cost,null);
assert.equal(simulateChapterRace({...input,now:ms('2027-02-01')}),null);
// Pass bonuses are independent of chapter points. All reward thresholds already
// unlocked: one free cap lane previously claimed, premium unclaimed.
const claimed=simulateChapterRace({...input,points:60000,daily:empty,weekly:empty,pass:{freeClaimed:60,premiumClaimed:0,vip:true}})!;
assert.equal(claimed.passTickets,180);
assert.equal(claimed.tickets,255);
assert.equal(claimed.points,60000);
const unclaimed=simulateChapterRace({...input,points:60000,daily:empty,weekly:empty,pass:{freeClaimed:0,premiumClaimed:0,vip:true}})!;
assert.equal(unclaimed.passTickets,360);
assert.equal(unclaimed.tickets,435);
assert.equal(simulateChapterRace({...input,now:ms('2026-11-04'),today:true})!.timeline[0].date,ms('2026-11-09'));
console.log('Chapter race: confirmed tiers, UTC bounds, data separation, known VIP/gear/weather, pass claims and costs.');
