import {HARVEST_CROP_IDS} from './prngMechanics';
import type {MiningName} from './farm-mining-boosts';
/** Current KNOWN_IDS / per-node-name activity streams, verified against
 * upstream chop.ts, stoneMine.ts, ironMine.ts, mineGold.ts and mineCrimstone.ts. */
export const NODE_STREAMS:Record<MiningName,readonly {name:string;id:number;counter:string}[]>={
 Wood:[{name:'Tree',id:618,counter:'Basic Tree Chopped'},{name:'Ancient Tree',id:2702,counter:'Ancient Tree Chopped'},{name:'Sacred Tree',id:2703,counter:'Sacred Tree Chopped'}],
 Stone:[{name:'Stone Rock',id:619,counter:'Stone Rock Mined'},{name:'Fused Stone Rock',id:2700,counter:'Fused Stone Rock Mined'},{name:'Reinforced Stone Rock',id:2701,counter:'Reinforced Stone Rock Mined'}],
 Iron:[{name:'Iron Rock',id:620,counter:'Iron Rock Mined'},{name:'Refined Iron Rock',id:2704,counter:'Refined Iron Rock Mined'},{name:'Tempered Iron Rock',id:2705,counter:'Tempered Iron Rock Mined'}],
 Gold:[{name:'Gold Rock',id:621,counter:'Gold Rock Mined'},{name:'Pure Gold Rock',id:2706,counter:'Pure Gold Rock Mined'},{name:'Prime Gold Rock',id:2707,counter:'Prime Gold Rock Mined'}],
 Crimstone:[{name:'Crimstone Rock',id:635,counter:'Crimstone Mined'}],
};
export const GROW_PRNG_IDS:Record<string,number>={...HARVEST_CROP_IDS,Apple:212,Blueberry:213,Orange:214,Banana:217,Olive:254,Tomato:255,Lemon:256,Duskberry:266,Lunara:267,Celestine:268,'Crystal Leaf':3091};
export const PRNG_COUNTER_KEYS=[...new Set([...Object.values(NODE_STREAMS).flatMap(x=>x.map(y=>y.counter)),...Object.keys(GROW_PRNG_IDS).map(n=>n+' Harvested'),'Salt Harvested','Lava Pit Started'])];
export type PrngCounters=Record<string,number>;
export type PrngNode={group:'crop'|'fruit'|'greenhouse'|'mining';name:string;readyAt:number|null;storedAmount:number|null;storedReward:boolean;rewardSeeds:number;rewardGold:number;rewardCoins:number;fertiliser:string|null;beeSwarm:number;harvestsLeft:number|null;tier:number;multiplier:number;streamName:string|null;areaBonus:number;minesLeft:number|null;resetAt:number|null};
export type PrngSnapshot={counters:PrngCounters;nodes:PrngNode[]};
const object=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const n=(x:unknown)=>{if(typeof x!=='number'&&(typeof x!=='string'||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null;};
/** Only counters used by known public mechanics, no other farmActivity records. */
export function projectPrngCounters(f:Record<string,unknown>):PrngCounters|null{
 if(!f.farmActivity||typeof f.farmActivity!=='object'||Array.isArray(f.farmActivity))return null;
 const a=object(f.farmActivity);return Object.fromEntries(PRNG_COUNTER_KEYS.flatMap(key=>{const v=a[key]===undefined?0:n(a[key]);return v!==null&&Number.isSafeInteger(v)?[[key,v]]:[];}));
}
export function prngNode(group:PrngNode['group'],name:string,readyAt:number|null,state:Record<string,unknown>,node:Record<string,unknown>={},areaBonus=0):PrngNode{
 const reward=object(state.reward),items=Array.isArray(reward.items)?reward.items.map(object):[];
 return {group,name,readyAt:readyAt!==null&&Number.isFinite(readyAt)&&readyAt>=0?readyAt:null,storedAmount:n(state.amount),storedReward:!!state.reward,rewardSeeds:items.filter(i=>i.name===name+' Seed').reduce((a,i)=>a+(n(i.amount)??0),0),rewardGold:items.filter(i=>i.name==='Gold').reduce((a,i)=>a+(n(i.amount)??0),0),rewardCoins:n(reward.coins)??0,fertiliser:typeof object(node.fertiliser).name==='string'?String(object(node.fertiliser).name).slice(0,40):null,beeSwarm:n(object(node.beeSwarm).count)??0,harvestsLeft:n(state.harvestsLeft),tier:n(node.tier)??1,multiplier:n(node.multiplier)??1,streamName:typeof node.name==='string'&&Object.values(NODE_STREAMS).some(list=>list.some(x=>x.name===node.name))?node.name:null,areaBonus,minesLeft:n(node.minesLeft),resetAt:name==='Crimstone'&&readyAt!==null&&n(state.minedAt)!==null?Math.max(readyAt,n(state.minedAt)!+86400000)+86400000:null};
}
export function nodeStream(name:MiningName,tier:number,streamName?:string|null,actual=false){
 const list=NODE_STREAMS[name];if(actual)return list.find(x=>x.name===streamName)??list[0];return list[Math.max(0,Math.min(list.length-1,Math.floor(tier)-1))]??list[0];
}
