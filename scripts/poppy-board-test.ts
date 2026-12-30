import assert from 'node:assert/strict';
import {POTION_REFERENCE,potionAverage,potionCropCost} from '../src/lib/poppy-potion';
import {poppyBoard,valuePoppy,poppyTotals,poppyHistoricalTicketCost,poppyWeek} from '../src/lib/poppy-board';
const at=Date.UTC(2026,11,30),ticket='Duende Cap';
const request=(id:string,name:string,n:number,extra={})=>({id,name,items:{[ticket]:n},...extra});
const raw={requests:[request('cow','Cow',8),request('1','Obsidian',38),request('2','Obsidian',48),request('3','Obsidian',33),request('4','Mark',10,{quantity:3}),request('5','Blue Crab',15)],completed:[{id:'5',soldAt:at-3600000}]};
const b=poppyBoard(raw,at,n=>n==='Obsidian'?1:n==='Mark'?2:0,3)!;
assert.equal(b.requests.length,5);assert.equal(b.bonus,100);assert.equal(b.claimed,false);assert.equal(b.requests[4].ticket,15);assert.equal(b.requests[1].ticket,51);
const v=valuePoppy(b,{buy:{Obsidian:10},offers:{Obsidian:8}},at);
const buy=poppyTotals(v,'remaining','buy',.075);
assert.equal(buy.ready,1);assert.equal(buy.details.find(r=>r.name==='Obsidian'&&r.ticket===51)?.deficit,0);assert.equal(buy.details.filter(r=>r.name==='Obsidian').map(r=>r.deficit!).reduce((a,b)=>a+b,0),2);
assert.equal(buy.totalTickets,38+48+33+10+12+100);assert.equal(buy.total,null);assert.equal(buy.known,30);assert.equal(buy.missingKnown,20);
const sell=poppyTotals(v,'remaining','sell',.075);assert.ok(Math.abs(sell.known-7.2)<1e-8);
assert.equal(poppyBoard({...raw,bonusClaimedAt:at},at)!.claimed,true);
assert.equal(poppyBoard({...raw,completed:[{id:'5',soldAt:poppyWeek(at)-1}]},at),null);
assert.equal(poppyBoard({requests:raw.requests},Date.UTC(2027,0,5))!.bonus,0);
const legacy=poppyBoard({requests:[request('x','Mark',4),request('y','Obsidian',20)]},at,undefined,0,true)!;assert.equal(legacy.requests[0].quantity,null);assert.equal(legacy.requests[1].flower,null);
const done=poppyBoard({requests:[request('x','Obsidian',20)],completed:[{id:'x',soldAt:at}]},at,()=>0,3)!;const t=poppyTotals(valuePoppy(done,{buy:{Obsidian:10},offers:{Obsidian:8}},at),'remaining','buy',.075);assert.equal(t.totalTickets,100);assert.equal(t.total,0);assert.equal(t.perTicket,0);
assert.equal(poppyHistoricalTicketCost(buy),30/buy.totalTickets);
assert.equal(poppyHistoricalTicketCost({...buy,total:null,priced:0}),null);
console.log('Poppy board: eligibility, bonus, repeated stock, fee, unknowns, history checks passed');
// Rare crop/fruit values are NPC coin proceeds at the average of three best
// known crop conversions, no marketplace commission or false market quote.
const exotic=poppyBoard({requests:[request('a','White Carrot',3),request('b','Adirondack Potato',6),request('c','Giant Banana',30)]},at)!;
const exoticPrices={Sunflower:.00002,Potato:.00014,Carrot:.0008};
const exoticV=valuePoppy(exotic,{buy:exoticPrices,offers:{}},at);
assert.equal(exoticV.coinRate,1000);
assert.deepEqual(exoticV.requests.map(r=>r.npcCoins),[800,2400,5000]);
assert.ok(Math.abs(exoticV.requests[0].buy!-200*320/POTION_REFERENCE.mean/1000)<1e-8);
assert.ok(Math.abs(exoticV.requests[1].buy!-600*320/POTION_REFERENCE.mean/1000)<1e-8);
assert.equal(exoticV.requests[2].buy,5);
assert.equal(exoticV.requests[0].potionTickets,200);
assert.equal(exoticV.requests[1].potionTickets,600);
assert.ok(Math.abs(poppyTotals(exoticV,'all','sell',.075).total!-8.2)<1e-8);
assert.ok(Math.abs(poppyTotals(exoticV,'all','buy',.075).total!-(800*320/POTION_REFERENCE.mean/1000+5))<1e-8);
const noRate=valuePoppy(exotic,{buy:{},offers:{}},at);assert.equal(poppyTotals(noRate,'all','sell',.15).total,null);
// Known Sea Urchin recipe: Mariner Pot + 2 Fish Stick; each fish stick
// consumes 6 Red Snapper and 4 season-specific fish, recursively priced.
const sea=poppyBoard({requests:[request('a','Sea Urchin',8)]},at)!;
const marketNames=['Sunflower','Potato','Carrot','Wood','Stone','Feather','Merino Wool','Iron','Gold','Wool','Leather','Egg','Milk','Honey','Cabbage','Kale','Broccoli','Wheat','Corn','Pumpkin','Beetroot','Cauliflower','Parsnip','Radish','Orange','Apple','Banana','Rice','Olive','Grape','Soybean','Barley','Yam','Onion','Turnip','Artichoke','Zucchini','Pepper','Lemon','Blueberry','Tomato','Oil'];
const prices=Object.fromEntries(marketNames.map(n=>[n,.01]));
const seaV=valuePoppy(sea,{buy:prices,offers:prices},at);assert.ok(seaV.requests[0].buy!==null&&seaV.requests[0].buy>0);assert.match(seaV.requests[0].note??'',/2 Fish Stick/);
console.log('Poppy NPC price and recursive Sea Urchin recipe checks passed');

const histogram=potionAverage([{score:'100',entries:5343,farms:16},{score:'90',entries:4365,farms:15},{score:'80',entries:1737,farms:15},{score:'70',entries:684,farms:17},{score:'50',entries:36,farms:13},{score:'0',entries:89,farms:13},{score:'75',entries:468,farms:15}],at)!;
assert.equal(histogram.mean,POTION_REFERENCE.mean);assert.equal(histogram.total,12722);assert.equal(histogram.known,12254);assert.equal(histogram.farms,17);
assert.equal(potionAverage([{score:'100',entries:1,farms:1}],at),null);
assert.equal(potionCropCost('White Carrot',1,1000,histogram,true)!.coins,potionCropCost('White Carrot',1,1000,histogram,false)!.coins/2);
assert.equal(valuePoppy(exotic,{buy:exoticPrices,offers:{}},at,{},histogram,true).requests[0].buy,exoticV.requests[0].buy!/2);
console.log('Poppy Potion House: measured score distribution, average cost and Apron discount passed');
