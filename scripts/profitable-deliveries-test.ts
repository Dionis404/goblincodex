import assert from 'node:assert/strict';
import {profitableDeliveries} from '../src/lib/profitable-deliveries';
import type {FarmOrder} from '../src/lib/farm-operations';
import type {OptimizerMarket,OptimizerQuote} from '../src/lib/farm-optimizer-market';
const now=Date.UTC(2026,11,28,12,0),captured=new Date(now-60_000).toISOString();
const quote=(price:number):OptimizerQuote=>({floor:99,sale:99,offer:99,capturedAt:captured,tradeable:true,averageFloor:price,averageFloorDays:7,averageFloorCapturedAt:captured});
const market:OptimizerMarket={Wood:quote(.02),Stone:quote(.03),Sunflower:quote(.0001),Carrot:quote(.001),Potato:quote(.0002)};
const reward=(flower:number,coins=0)=>({flower,coins,items:[]});
const order=(id:string,r:number,extra:Partial<FarmOrder>={}):FarmOrder=>({npc:id,status:'open',readyAt:now-120000,items:[{name:'Wood',required:10,available:10}],reward:reward(r),projectedReward:reward(r),...extra});
const rows=[
 order('profit',.5),
 order('loss',.1),
 order('break-even',.2),
 order('unknown',1,{items:[{name:'Gold',required:1,available:1}]}),
 order('missing',.5,{items:[{name:'Wood',required:10,available:9}]}),
 order('blocked',.5,{blocked:true}),
 order('future',.5,{readyAt:now+1}),
 order('not-at-capture',.5,{readyAt:now-1000}),
 order('completed',.5,{status:'completed'}),
 order('vip-blocked',.5,{note:'NPC требует Cropkeeper; право сдачи проверьте в игре'}),
 order('tickets',0,{projectedReward:{flower:0,coins:0,items:[{name:'Ticket',count:10}]}}),
 order('boosted',.05,{projectedReward:reward(.6)}),
 order('coins',0,{projectedReward:reward(0,1000)}),
];
const config={skills:{},badges:[]};
const result=profitableDeliveries(rows,market,config,captured,now);
assert.equal(result.status,'ready');
if(result.status==='ready'){
 assert.deepEqual(result.orders.map(x=>x.npc).sort(),['boosted','coins','profit']);
 assert.equal(result.orders.find(x=>x.npc==='profit')?.cost,.2); // not current spike of 99
 assert(Math.abs(result.orders.find(x=>x.npc==='profit')!.profit-.3)<1e-10);
 assert.equal(result.unpriced,1);
 assert(result.coinRate!>0);
}
assert.equal(profitableDeliveries(rows,{},config,captured,now).status,'unavailable');
assert.equal(profitableDeliveries(rows,market,config,new Date(now-16*60_000).toISOString(),now).status,'unavailable');
const stale=profitableDeliveries([order('stale-price',.5)],{...market,Wood:{...market.Wood,averageFloorCapturedAt:new Date(now-2*86400000).toISOString()}},config,captured,now);
assert(stale.status==='ready'&&stale.orders.length===0&&stale.unpriced===1);
console.log('Profitable deliveries: historical prices, boosts, stock, ready time, VIP, no ticket valuation, unknown costs, stale prices verified.');
