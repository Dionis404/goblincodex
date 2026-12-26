import assert from 'node:assert/strict';
import { miningBreakdown,miningTier } from '../src/lib/farm-mining-boosts';
import { buildFarmAnalysis } from '../src/lib/farm-economy';
import { buildFarmOperations } from '../src/lib/farm-operations';
import { buildReadiness } from '../src/lib/farm-readiness';
const empty={has:()=>false,owns:()=>false,worn:()=>false,skill:()=>0,bud:()=>0,shieldName:null,volcano:false};
for(const name of ['Wood','Stone','Iron','Gold','Crimstone'] as const){
 const b=miningBreakdown(name,empty);
 assert.equal(b.regular,1);
 assert.equal(b.expected,b.baselineExpected); // no bonus from native critical hits or fifth mine
}
const wood=miningBreakdown('Wood',{...empty,has:n=>['Foreman Beaver','Apprentice Beaver','Squirrel'].includes(n),skill:n=>({"Tough Tree":30,"Tree Charge":.9,"Tree Turnaround":15,"Lumberjack's Extra":.1} as Record<string,number>)[n]??0});
assert.equal(wood.regular,1.4);assert.equal(wood.expected,2.32);assert.equal(wood.normalHours,.9);assert.equal(wood.meanHours,.765);
assert.equal(miningTier(wood,'Wood',2,4).expected,9.78);assert.equal(miningTier(wood,'Wood',2,4).expectedBase,5.3);
const crim=miningBreakdown('Crimstone',{...empty,worn:n=>n==='Crimstone Hammer',skill:n=>n==='Fire Kissed'?1:0});
assert.equal(crim.regular,1);assert.equal(crim.fifth,6);assert.equal(crim.expected,2);
const now=Date.parse('2026-12-26T20:00:00Z');
const f={island:{type:'volcano'},inventory:{Wood:'10',Stone:'2'},stock:{'Wheat Seed':'20',Pickaxe:'3'},dailyRewards:{chest:{collectedAt:now-1000,code:'DO_NOT_EXPOSE'},streaks:12},
 bumpkin:{skills:{'Rocky Favor':3,'Ferrous Favor':1},equipped:{}},collectibles:{'Emerald Turtle':[{coordinates:{x:1,y:1}}],'Tin Turtle':[{coordinates:{x:2,y:1}}]},
 stones:{a:{x:1,y:0,tier:2,multiplier:4,stone:{baseDurationMs:0}},b:{x:7,y:7,stone:{baseDurationMs:1000}}},iron:{a:{x:0,y:1,stone:{}}},delivery:{orders:[{from:'A',items:{Wood:3},reward:{coins:100},readyAt:now},{from:'B',items:{Stone:5},reward:{items:{'Duende Cap':2}},readyAt:now},{from:'C',items:{Wood:1},reward:{},completedAt:now,readyAt:now}]}};
const a=buildFarmAnalysis(f,[],[],.15,now);
const s=a.economy.production.find(x=>x.name==='Stone')!;
assert.equal(s.boosts.regular,2.4);assert.equal(s.boosts.expected,2.6);
assert.equal(s.boosts.tiers[1].areaBonus,.6);
assert.equal(s.boosts.tiers[1].normal,12.5);assert.equal(s.boosts.tiers[1].expected,13.3);
assert.equal(s.covered,2);assert.equal(s.boosts.normalHours,4); // old timers do not set forecast rate
assert.ok(a.bonuses.find(b=>b.name==='Rocky Favor')?.resourceIds?.includes('iron'));
const op=buildFarmOperations(f,buildReadiness(f,now),now);
assert.equal(op.stock.length,2);assert.equal(op.orders.length,3);assert.equal(op.orders[0].reward.coins,100);assert.equal(op.orders[1].items[0].available,2);assert.equal(op.orders[1].reward.items[0].count,2);assert.equal(op.orders[2].status,'completed');assert.equal(op.daily.streak,12);
assert.ok(!JSON.stringify(op).includes('DO_NOT_EXPOSE'));
console.log('mining: baseline/native, wood pre-additive chance, tier multipliers, recovery, AoE, streak and public operations OK');
