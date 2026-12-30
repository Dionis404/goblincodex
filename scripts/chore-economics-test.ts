import assert from 'node:assert/strict';
import {valueChoreBoard,choreTotals,choreRowsFromArchive} from '../src/lib/chore-economics';
import {choreDefinition} from '../src/lib/farm-order-mechanics';
import type {FarmChore} from '../src/lib/farm-operations';
const at=Date.UTC(2026,11,30),ticket='Duende Cap';
const task=(npc:string,name:string,progress:number|null,count=2):FarmChore=>({kind:'npc',npc,name,status:'open',progress,requirement:choreDefinition(name)?.requirement??null,resetsAt:null,reward:{coins:null,flower:null,items:[{name:ticket,count}]},boosts:[]});
const prices:Record<string,number>={Sunflower:.00002,Potato:.00014,Carrot:.0008,Wheat:.01,Egg:.02,Wood:.02,Stone:.01,Iron:.08,Gold:.12,Wool:.03,'Merino Wool':.05,Feather:.01,Leather:.04,Barley:.02,Milk:.03,Pumpkin:.01,Beetroot:.01,Cabbage:.01,Cauliflower:.02,Radish:.02,Apple:.02,Orange:.01,Blueberry:.01,Lemon:.01,Rice:.03,Olive:.04,Grape:.03,Honey:.02,Parsnip:.01,Corn:.01,Zucchini:.01,Yam:.01,Soybean:.01,Pepper:.01,Onion:.01,Turnip:.01,Artichoke:.01,Kale:.01,Broccoli:.01,Oil:.02};
const market={buy:prices,offers:prices};
const rows=[task('a','Fish 50 times',40),task('b','Fish 275 times',40),task('c','Cook Wheat Cakes 10 times',1),task('d','Harvest Carrots 75 times',50),task('e','Collect 15 Honey',10),task('f','Mine Gold 55 times',18)];
const b=valueChoreBoard(rows,market,at,at)!;assert.equal(b.rows.length,6);
const cook=b.rows[2];assert.equal(cook.remaining,9);assert.ok(Math.abs(cook.rest!.cost!-9*(35*.01+30*.02))<1e-8);assert.equal(cook.rest?.output['Wheat Cake'],9);
const carrot=b.rows[3];assert.equal(carrot.rest?.output.Carrot,25);assert.equal(carrot.rest?.inputs.coins,25*.875*.5);
assert.equal(b.rows[4].rest?.output.Honey,5);assert.equal(b.rows[4].rest?.cost,0);
const t=choreTotals(b,'remaining','gross');assert.equal(t.unique,5);assert.equal(t.tickets,12);assert.ok(t.cost!==null);assert.ok(Math.abs(t.cost!-b.rows.slice(1).reduce((s,r)=>s+r.rest!.cost!,0))<1e-8);
const net=choreTotals(b,'remaining','net');assert.ok(net.cost!==null&&net.cost<t.cost!);
const done=valueChoreBoard([{...rows[2],status:'completed',progress:12}],market,at,at)!;assert.equal(choreTotals(done,'remaining','gross').tickets,0);
const missing=valueChoreBoard([rows[2]],{buy:{},offers:{}},at,at)!;assert.equal(choreTotals(missing,'remaining','gross').cost,null);
const archived=choreRowsFromArchive([{npc:'a',task:'Cook Wheat Cakes 10 times',reward:{items:{[ticket]:2}},startedAt:Date.UTC(2026,11,28)}]);assert.equal(archived[0].baseReward!.items[0].count,2);assert.equal(archived[0].progress,null);assert.equal(valueChoreBoard(archived,market,Date.UTC(2027,0,5),at),null);
console.log('Chore: action counts, crop/food costs, sale output, duplicate actions, unknowns, history checks passed');

const digging=valueChoreBoard([task('dig','Dig 50 times',40)],market,at,at)!;
assert.equal(digging.rows[0].rest!.proceeds,0);assert.equal(choreTotals(digging,'remaining','net').cost,choreTotals(digging,'remaining','gross').cost);

// Every NPC observed on the current and archived Chore boards must have a
// genuine local portrait, rather than the task's resource icon.
import {existsSync} from 'node:fs';
import {NPC_PORTRAITS,NPC_PORTRAIT_RENDER_URLS} from '../src/lib/npc-portraits.generated';
const choreNpcs=['bert','betty','birdie','blacksmith','chase','corale','cornwell','eldric','finley','finn','garth','gordo','grimbly','grimtooth','guria','miranda','old salty','peggy','petro','pharaoh',"pumpkin' pete",'raven','tango','timmy','tywin','victoria'];
for(const name of choreNpcs){
 assert.ok(NPC_PORTRAITS[name],`Missing NPC portrait: ${name}`);
 assert.ok(NPC_PORTRAIT_RENDER_URLS[name],`Missing portrait origin: ${name}`);
 assert.ok(existsSync(new URL('../public/sprites/npcs/'+NPC_PORTRAITS[name]+'.webp',import.meta.url)),`Missing local portrait asset: ${name}`);
}
