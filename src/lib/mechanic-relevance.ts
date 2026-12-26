import {mechanicRank,mechanicSkill,type MechanicSetup} from './sfl-growing';
import {miningBreakdown,type MiningName} from './farm-mining-boosts';
import {BUD_BOOST_CATEGORIES,computeBudCategoryValue} from './budBoosts';
import {saltModel,honeyModel,machineModel} from './sfl-production';
import {TOOLS,NO_TOOL_BOOSTS,toolUnitPrice,toolIngredients,type SkillRank,type ToolName} from './toolCosts';
import type {ProduceDef} from './sfl-produce-data';
export const MINING_ITEMS=['Foreman Beaver','Apprentice Beaver','Woody the Beaver','Wood Nymph Wendy','Tiki Totem','Squirrel','Rock Golem','Tunnel Mole','Stone Beetle','Rocky the Mole','Radiant Ray','Iron Idol','Iron Beetle','Nugget','Gilded Swordfish','Gold Beetle','Pickaxe Shark','Crimson Carp','Crim Peckster','Crimstone Armor','Crimstone Hammer','Mushroom Chicken','Crimstone Clam','Crimstone Amulet','Bumpkin Shield','Goblin Shield','Nightshade Shield','Sunflorian Shield','Quarry','Crimstone Spikes Hair'];
export const MINING_SKILLS=["Lumberjack's Extra",'Tough Tree','Tree Charge','Tree Turnaround',"Rock'N'Roll",'Rocky Favor','Ferrous Favor','Iron Bumpkin','Golden Touch','Speed Miner','Iron Hustle','Midas Sprint','Midas Rush','Fire Kissed','Fireside Alchemist','Money Tree',"Feller's Discount",'Frugal Miner'];
export const MINING_BADGES=['Discord Mod','Lumberjack','Prospector','Gold Rush','Artist','Logger'];
export const SALT_ITEMS=['Salt Worker Gnome','Deep Sea Salt Cave Background'];
export const SALT_SKILLS=['Salty Seas','Wide Rakes','Sea Blessed','Cheap Rakes'];
export const HONEY_ITEMS=['Queen Bee','Beekeeper Hat','Bee Suit','Honeycomb Shield','King of Bears','Ruins Flower'];
export const HONEY_SKILLS=['Hyper Bees','Flowery Abode','Sweet Bonus'];
export const MACHINE_SKILLS=['Field Expansion Module','Field Extension Module','Crop Processor Unit','Rapid Rig','Oil Gadget','Efficiency Extension Module','Leak-Proof Tank','Crop Extension Module I','Crop Extension Module II','Crop Extension Module III'];
export type MechanicCandidateKind='item'|'skill'|'badge';
/** A bonus is relevant only when it changes the numerical model, including
 * capacity, unlocking, or resource consumption. Check on/off at the actual rank. */
export function scenarioEffectApplies(setup:MechanicSetup,n:string,kind:MechanicCandidateKind,measure:(s:MechanicSetup)=>unknown):boolean{
 let on:MechanicSetup,off:MechanicSetup;
 if(kind==='item'){off={...setup,items:setup.items.filter(x=>x!==n)};on={...off,items:[...off.items,n]};}
 else if(kind==='badge'){off={...setup,badges:setup.badges.filter(x=>x!==n)};on={...off,badges:[...off.badges,n]};}
 else{off={...setup,skills:{...setup.skills,[n]:0}};on={...setup,skills:{...setup.skills,[n]:Math.max(1,mechanicRank(setup,n))}};}
 return JSON.stringify(measure(on))!==JSON.stringify(measure(off));
}
export function applicableNames(setup:MechanicSetup,items:readonly string[],skills:readonly string[],badges:readonly string[],measure:(s:MechanicSetup)=>unknown){
 return new Set([...items.filter(n=>scenarioEffectApplies(setup,n,'item',measure)),...skills.filter(n=>scenarioEffectApplies(setup,n,'skill',measure)),...badges.filter(n=>scenarioEffectApplies(setup,n,'badge',measure))]);
}
export function miningScenario(s:MechanicSetup,resource:MiningName,volcano:boolean,manualBud:number|null=null,critical?:(name:string,probability:number)=>boolean){
 const cat=BUD_BOOST_CATEGORIES.find(c=>c.key===resource.toLowerCase()&&c.kind==='yield');
 const shield=({bumpkins:'Bumpkin Shield',goblins:'Goblin Shield',nightshades:'Nightshade Shield',sunflorians:'Sunflorian Shield'} as Record<string,string>)[s.faction];
 return miningBreakdown(resource,{has:n=>s.items.includes(n),worn:n=>s.items.includes(n),owns:n=>s.badges.includes(n),skill:(n,f)=>mechanicSkill(s,n,f),bud:()=>manualBud??(cat?Math.max(0,...s.buds.map(b=>computeBudCategoryValue(b,cat))):0),shieldName:shield&&s.items.includes(shield)?shield:null,volcano},critical);
}
export const MINING_TOOLS:Record<MiningName,ToolName>={Wood:'Axe',Stone:'Pickaxe',Iron:'Stone Pickaxe',Gold:'Iron Pickaxe',Crimstone:'Gold Pickaxe'};
export function mechanicToolBoosts(s:MechanicSetup){return {...NO_TOOL_BOOSTS,fellersDiscount:mechanicRank(s,"Feller's Discount") as SkillRank,frugalMiner:mechanicRank(s,'Frugal Miner') as SkillRank,cheapRakes:mechanicRank(s,'Cheap Rakes') as SkillRank,oilRig:mechanicRank(s,'Oil Rig') as SkillRank,artist:s.badges.includes('Artist'),saltSculpture:s.sculpture>=4};}
export function miningToolsPerHarvest(s:MechanicSetup,n:MiningName,multiplier:number){
 return n==='Wood'?(s.items.includes('Foreman Beaver')?0:s.badges.includes('Logger')?multiplier*.5:multiplier):n==='Stone'&&s.items.includes('Quarry')?0:n==='Crimstone'?(s.items.includes('Crimstone Spikes Hair')?0:1):multiplier;
}
export function miningToolSignature(s:MechanicSetup,n:MiningName,multiplier=1){
 const uses=miningToolsPerHarvest(s,n,multiplier),tool=TOOLS.find(t=>t.name===MINING_TOOLS[n])!,b=mechanicToolBoosts(s);
 return {uses,coins:uses*toolUnitPrice(tool,b),resources:uses?Object.fromEntries(Object.entries(toolIngredients(tool,b)).map(([key,v])=>[key,v!*uses])):{}};
}
export function relevantMining(s:MechanicSetup,n:MiningName,volcano:boolean,bud:number|null){
 return applicableNames(s,MINING_ITEMS,MINING_SKILLS,MINING_BADGES,x=>{const b=miningScenario(x,n,volcano,bud);return [b.regular,b.expected,b.normalHours,b.meanHours,b.instantChance,b.fifth,miningToolSignature(x,n),n==='Wood'?mechanicSkill(x,'Money Tree'):0];});
}
export function saltRakeCoins(s:MechanicSetup){return toolUnitPrice(TOOLS.find(t=>t.name==='Salt Rake')!,{...NO_TOOL_BOOSTS,cheapRakes:mechanicRank(s,'Cheap Rakes') as SkillRank,saltSculpture:s.sculpture>=4,artist:s.badges.includes('Artist')});}
export function relevantSalt(s:MechanicSetup,level:number){
 return applicableNames(s,SALT_ITEMS,SALT_SKILLS,['Artist'],x=>[saltModel(x,level),saltRakeCoins(x)]);
}
export function relevantHoney(s:MechanicSetup,count:number,duty:number){
 return applicableNames(s,HONEY_ITEMS,HONEY_SKILLS,[],x=>honeyModel(x,count,duty));
}
export function relevantMachine(s:MechanicSetup,d:ProduceDef,seeds:number,items:string[],skills:string[],badges:string[]){
 return applicableNames(s,items,skills,badges,x=>machineModel(x,d,seeds));
}
/** Generic controls of existing calculators: use their own on/off calculations
 * rather than arbitrary labels. Scope selected is independent of applicability. */
export type BoostScope='relevant'|'all'|'selected';
export const isInBoostScope=(scope:BoostScope,applicable:boolean,selected:boolean)=>scope==='all'||(scope==='selected'?selected:applicable);
export function booleanOrRankChanges<T extends object,K extends keyof T>(state:T,key:K,measure:(s:T)=>unknown):boolean{
 const v=state[key],on=typeof v==='boolean'?true:typeof v==='number'?Math.max(1,v):v,off=typeof v==='boolean'?false:typeof v==='number'?0:v;
 return JSON.stringify(measure({...state,[key]:on}))!==JSON.stringify(measure({...state,[key]:off}));
}
