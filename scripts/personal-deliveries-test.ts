import assert from 'node:assert/strict';
import {captureDeliveries,deliveryEvents,completedCurrentDeliveries,verifiedDeliveryArchive,personalOpenOrders,type DeliveryEvent} from '../src/lib/personal-deliveries';
import {buildFarmOperations} from '../src/lib/farm-operations';
import {makeDeliveryValuer} from '../src/lib/delivery-analytics';
import {summarizeDeliveryRows,evaluateDeliveryTotal} from '../src/lib/delivery-totals';
const a='2027-01-01T10:00:00.000Z',b='2027-01-01T10:05:00.000Z',c='2027-01-01T10:10:00.000Z',t=Date.parse(a);
const order=(id:string,npc:string,items:Record<string,number>,reward:object={},extra:object={})=>({id,from:npc,items,reward,readyAt:t-1000,...extra});
const oldOrder=order('old','bert',{Wood:5}),money=order('coin','betty',{Egg:2},{coins:150}),cash=order('cash','gordo',{Carrot:3},{sfl:'0.3'});
const state=(orders:unknown[],npcs:unknown={bert:{deliveryCount:2},betty:{deliveryCount:7}})=>({delivery:{orders},npcs,inventory:{Wood:10,Egg:1,Carrot:3},vip:{expiresAt:t+10000000},bumpkin:{equipped:{hat:'Duende Shirt'}}});
const snap=(orders:unknown[],at:string,npcs?:unknown)=>captureDeliveries(state(orders,npcs),at,id=>'hash-'+id);
const first=snap([oldOrder,money,cash],a);
assert.equal(first.valid,true);assert.equal(first.orders.length,3);assert.equal(first.orders[0].base,2);
assert.equal(first.orders[0].ticket,'Duende Cap');assert.equal(first.orders[1].kind,'coins');assert.equal(first.orders[2].kind,'flower');
assert.deepEqual(deliveryEvents(null,first),[]);
const next=snap([order('new','bert',{Stone:8}),money,cash],b,{bert:{deliveryCount:3},betty:{deliveryCount:7}});
const gap=deliveryEvents(first,next);
assert.equal(gap.length,1);assert.equal(gap[0].key,'gap:bert:'+b);assert.equal(gap[0].source,'unmatched');assert.equal(gap[0].from,a);assert.equal(gap[0].items,null);assert.equal(gap[0].kind,null);
assert.equal(deliveryEvents(next,next).length,0);
const skipped=snap([order('new','bert',{Stone:8}),money,cash],b,{bert:{deliveryCount:2,skippedCount:1},betty:{deliveryCount:7}});
assert.deepEqual(deliveryEvents(first,skipped),[]);
const replaced=snap([order('new','bert',{Stone:8}),money,cash],b,{bert:{deliveryCount:3,skippedCount:1},betty:{deliveryCount:7}});
assert.equal(deliveryEvents(first,replaced)[0].source,'unmatched');
const multiple=snap([oldOrder,order('second','bert',{Stone:7}),money],a);
assert.equal(deliveryEvents(multiple,next)[0].source,'unmatched');
const completed=snap([{...oldOrder,completedAt:Date.parse(b)-1000},money,cash],b,{bert:{deliveryCount:3},betty:{deliveryCount:7}});
assert.equal(deliveryEvents(first,completed).length,1);assert.equal(deliveryEvents(first,completed)[0].source,'completed');
assert.equal(deliveryEvents(first,snap([{...oldOrder,completedAt:Date.parse(b)-1000,skippedAt:Date.parse(b)-1001}],b,{bert:{deliveryCount:2}})).length,0);
assert.deepEqual(deliveryEvents(first,captureDeliveries({npcs:{bert:{deliveryCount:3}}},b,x=>x)),[]);
// A disappearing order is never a confirmed completed basket. The board
// only reflects explicit completion markers, even on a later UTC day.
assert.equal(completedCurrentDeliveries(next,'tickets').length,0);
assert.deepEqual(completedCurrentDeliveries(completed,'tickets').map(e=>e.key),['hash-old']);
assert.equal(completedCurrentDeliveries(completed,'coins').length,0);
const overnight=snap([{...oldOrder,completedAt:Date.parse(b)-1000},money,cash],'2027-01-02T00:01:00Z');
assert.equal(completedCurrentDeliveries(overnight,'tickets').length,1);
const legacy:DeliveryEvent={key:'hash-old',npc:'bert',kind:'tickets',items:{Wood:5},base:2,ticket:'Duende Cap',from:a,at:b,source:'counter',count:1};
const [unverified]=verifiedDeliveryArchive([legacy],[]);
assert.equal(unverified.source,'unmatched');assert.equal(unverified.items,null);assert.equal(unverified.kind,null);assert.equal(unverified.base,null);
const corrected=verifiedDeliveryArchive([legacy],completedCurrentDeliveries(completed,'tickets'));
assert.equal(corrected.length,1);assert.equal(corrected[0].source,'completed');
assert.deepEqual(corrected[0].items,{Wood:5});
// Regression: Cornwell's previous 60 Feather order vanished; only the 50
// Feather basket on the current board was marked completed by the game.
const cornOld=order('old-corn','cornwell',{Feather:60}),cornNew=order('new-corn','cornwell',{Feather:50},{},{completedAt:Date.parse(b)-1000});
const cornBefore=snap([cornOld],a,{cornwell:{deliveryCount:2}});
const cornAfter=snap([cornNew],b,{cornwell:{deliveryCount:4}});
const cornEvents=deliveryEvents(cornBefore,cornAfter);
assert.equal(cornEvents.length,2);
assert.deepEqual(completedCurrentDeliveries(cornAfter,'tickets').map(e=>e.items),[{Feather:50}]);
assert.equal(cornEvents.find(e=>e.source==='unmatched')?.items,null);
const completedOps=buildFarmOperations(state([{...oldOrder,completedAt:Date.parse(b)-1000},money,cash]),{timers:[],emptyPlots:0,emptyFruit:0,emptyPots:0,unavailable:0},Date.parse(b));
assert.equal(personalOpenOrders(state([{...oldOrder,completedAt:Date.parse(b)-1000},money,cash]),completedOps.orders,b,Date.parse(b)).filter(x=>x.observation.kind==='tickets').length,0);
const f=state([oldOrder,money,cash,order('second-bert','bert',{Wood:2}),order('placeholder','betty',{})]);
const ops=buildFarmOperations(f,{timers:[],emptyPlots:0,emptyFruit:0,emptyPots:0,unavailable:0},t);
const open=personalOpenOrders(f,ops.orders,a,t);
assert.equal(open.length,4);assert.deepEqual(open[0].available,{Wood:10});assert.equal(open[0].observation.reward,5); // base + VIP + active chapter wearable
assert.equal(open[1].available.Egg,1);assert.equal(open[1].observation.reward,150);assert.equal(open[2].observation.reward,.3);
const valuer=makeDeliveryValuer({Wood:1},{Wood:0.5},t);
const valued=open.filter(x=>x.observation.kind==='tickets').map(o=>valuer.value(o.observation));
const total=summarizeDeliveryRows(valued,undefined,true);
assert.equal(total.npcs,2);assert.equal(total.reward,10);assert.equal(total.buyCost,7);assert.equal(evaluateDeliveryTotal(total,'tickets','buy').pricePerTicket,.7);
assert.equal(evaluateDeliveryTotal(total,'tickets','sell',.075).cost,3.5*.925);
console.log('Personal delivery basket, auto rewards, exact totals, explicit completion, counter changes without attribution, skips and missing snapshots passed');
if(process.env.TEST_DELIVERY_DB){
 process.env.DEV_STAND='true';process.env.DATABASE_URL=process.env.TEST_DELIVERY_DB;
 const {recordPersonalDeliveryCapture,readPersonalDeliveryArchive,getPendingPersonalDeliveryCaptures}=await import('../src/lib/db');
 const pg=await import('pg');const client=new pg.default.Client({connectionString:process.env.TEST_DELIVERY_DB});await client.connect();
 try{
  await client.query('CREATE TABLE IF NOT EXISTS farm_cache(farm_id bigint PRIMARY KEY,data jsonb,updated_at timestamptz NOT NULL)');
  const id='90000000001',other='90000000002';
  await recordPersonalDeliveryCapture(id,first,true);await recordPersonalDeliveryCapture(other,first,true);
  await client.query('INSERT INTO farm_cache VALUES($1,$2::jsonb,$3)',[id,JSON.stringify({farm:state([order('new','bert',{Stone:8}),money,cash],{bert:{deliveryCount:3},betty:{deliveryCount:7}})}),b]);
  const pending=await getPendingPersonalDeliveryCaptures();assert.ok(pending.some(r=>r.farm_id===id));
  // Concurrent repeated cache reads must not duplicate a completion.
  await Promise.all([recordPersonalDeliveryCapture(id,next,false),recordPersonalDeliveryCapture(id,next,true)]);
  assert.equal((await readPersonalDeliveryArchive(id,'tickets')).events.length,1);
  assert.equal((await readPersonalDeliveryArchive(other,'tickets')).events.length,0);
  assert.equal((await readPersonalDeliveryArchive(id,'coins')).events.filter(e=>e.kind==='coins').length,0);
  await recordPersonalDeliveryCapture(id,first,true); // stale snapshot, never rewind
  assert.equal((await readPersonalDeliveryArchive(id,'tickets')).events[0].source,'unmatched');
  const later=snap([{...oldOrder,completedAt:Date.parse(b)-1000},money,cash],c,{bert:{deliveryCount:3},betty:{deliveryCount:7}});
  await recordPersonalDeliveryCapture(id,later,false);
  const history=await readPersonalDeliveryArchive(id,'tickets');
  assert.equal(history.events.filter(e=>e.source==='completed').length,1);assert.equal(history.events.filter(e=>e.source==='unmatched').length,1);assert.equal(history.since,a);
  console.log('PostgreSQL isolated archive: capture, polling, concurrent dedup, per-farm isolation, stale replay and explicit completion passed');
 }finally{
  await client.query("DELETE FROM gc_dev_delivery_events WHERE farm_id IN (90000000001,90000000002); DELETE FROM gc_dev_delivery_cursor WHERE farm_id IN (90000000001,90000000002); DELETE FROM farm_cache WHERE farm_id=90000000001").catch(()=>{});
  await client.end();
 }
}
