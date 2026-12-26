import { mechanicRank,mechanicSkill,growModel,EMPTY_SCENARIO,type MechanicSetup } from './sfl-growing';
import { PRODUCE_BY_NAME, type ProduceDef } from './sfl-produce-data';
const has=(s:MechanicSetup,n:string)=>s.items.includes(n);
const r=(s:MechanicSetup,name:string,f?:string)=>mechanicSkill(s,name,f);
export const SALT_NODES=[0,1,2,4,6] as const;
export const SALT_FARM_COSTS=[{level:1,coins:200,items:{Wood:30,Stone:20}},{level:2,coins:1000,items:{Stone:15,Iron:5,Salt:100}},{level:3,coins:4000,items:{Wood:500,Gold:40,Salt:200}},{level:4,coins:12000,items:{Gold:100,Salt:1000}}];
export const SALT_SCULPTURE_COSTS=[{level:2,coins:0,items:{'Refined Salt':45,'Capsule Bait':10}},{level:3,coins:500,items:{'Refined Salt':60,'Capsule Bait':10,'Umbrella Bait':10}},{level:4,coins:1000,items:{'Refined Salt':70,'Greenhouse Glow':5,'Greenhouse Goodie':5}},{level:5,coins:1500,items:{'Refined Salt':85,'Sproutroot Surprise':10,'Turbofruit Mix':10}},{level:6,coins:2000,items:{'Refined Salt':100,'Crimson Baitfish':10}}];
export function saltModel(s:MechanicSetup,level:number){
 const nodes=SALT_NODES[Math.min(4,Math.max(0,Math.floor(level)))]??0;
 let hours=7*(r(s,'Salty Seas')||1);if(s.sculpture>=1)hours*=.95;if(has(s,'Salt Worker Gnome'))hours*=.7;
 const maxCharges=3+(s.sculpture>=3?1:0)+(s.sculpture>=6?1:0);
 const perRake=10+r(s,'Wide Rakes')+(has(s,'Deep Sea Salt Cave Background')?5:0)+(has(s,'Salt Worker Gnome')?2:0);
 return {nodes,hours,maxCharges,perRake,seaBlessedChance:r(s,'Sea Blessed'),maxStored:nodes*maxCharges,fullYield:nodes*maxCharges*perRake,perDay:nodes*24/hours*perRake};
}
export function storedSalt(stored:number|null,nextAt:number|null,now:number,intervalHours:number,max:number):number|null{
 if(stored===null||nextAt===null||intervalHours<=0)return null;
 return Math.min(max,Math.max(0,stored)+(now>=nextAt?1+Math.floor((now-nextAt)/(intervalHours*3600000)):0));
}
export function honeyModel(s:MechanicSetup,count:number,flowerDuty:number){
 const rate=1+(has(s,'Queen Bee')?1:0)+(has(s,'Beekeeper Hat')?.2:0)+r(s,'Hyper Bees')+r(s,'Flowery Abode','rate');
 const yieldPerHive=1+(has(s,'Bee Suit')?.1:0)+(has(s,'Honeycomb Shield')?1:0)+r(s,'Sweet Bonus')+(has(s,'King of Bears')?.25:0)+(has(s,'Ruins Flower')?.05:0);
 return {rate,hours:24/rate,yieldPerHive,daily:Math.max(0,count)*rate*yieldPerHive*Math.min(1,Math.max(0,flowerDuty))};
}
export const MACHINE_SEED_RULES=[['Sunflower',null],['Potato',null],['Pumpkin',null],['Rhubarb','Crop Extension Module I'],['Zucchini','Crop Extension Module I'],['Carrot','Crop Extension Module II'],['Cabbage','Crop Extension Module II'],['Yam','Crop Extension Module III'],['Broccoli','Crop Extension Module III']] as const;
export function machineModel(s:MechanicSetup,d:ProduceDef,seeds:number){
 const plotCount=10+r(s,'Field Extension Module'),queueSize=5+r(s,'Field Expansion Module');
 const oilPerHour=(1+r(s,'Crop Processor Unit','oilPenalty')+r(s,'Rapid Rig','oilPenalty'))*(1-r(s,'Oil Gadget')-r(s,'Efficiency Extension Module'));
 const tankHours=48*(r(s,'Leak-Proof Tank')||1);
 const hours=d.hours*(r(s,'Crop Processor Unit','growth')||1)*(r(s,'Rapid Rig','growth')||1)*(has(s,'Groovy Gramophone')?.5:1)*seeds/plotCount;
 const model=growModel(d,s,EMPTY_SCENARIO);
 const allowedRule=MACHINE_SEED_RULES.find(([name])=>name===d.name);
 const allowed=!!allowedRule&&(!allowedRule[1]||mechanicRank(s,allowedRule[1])>0);
 return {plotCount,queueSize,oilPerHour,tankHours,tankOil:tankHours*oilPerHour,hours,totalOil:hours*oilPerHour,output:seeds*model.expected,seedCoins:seeds*model.seedPrice,allowed,rule:allowedRule?.[1]??null};
}
export const MACHINE_CROPS=MACHINE_SEED_RULES.map(([name])=>PRODUCE_BY_NAME.get(name)!).filter(Boolean);
