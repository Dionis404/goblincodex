import {NPC_NAMES} from './npcGiftData.generated';
export type FarmFriendship={points:number;claimedAtPoints:number|null};
function obj(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
function points(value:unknown):number|null{
 if(typeof value!=='number'&&!(typeof value==='string'&&value.trim()))return null;
 const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:null;
}
/** Only game NPC names and numeric progression. No dialogue, quest metadata or IDs. */
export function projectFarmFriendship(farm:Record<string,unknown>):Record<string,FarmFriendship>|undefined{
 if(!farm.npcs||typeof farm.npcs!=='object'||Array.isArray(farm.npcs))return undefined;
 const npcs=obj(farm.npcs);
 return Object.fromEntries(NPC_NAMES.flatMap(name=>{
  const friendship=obj(obj(npcs[name]).friendship),current=points(friendship.points);
  if(current===null)return [];
  const claimed=friendship.giftClaimedAtPoints===undefined?0:points(friendship.giftClaimedAtPoints);
  return [[name,{points:current,claimedAtPoints:claimed!==null&&claimed<=current?claimed:null}]];
 }));
}

/** Match getNextGift: planned gifts are consumed by last claimed threshold,
 * not by points reached. Repeats advance from the last actual claim. */
export function nextFriendshipThreshold(planned:number[],repeat:number|null,current:number,claimed:number|null):number|null{
 const sorted=[...planned].sort((a,b)=>a-b),last=sorted.at(-1)??0;
 if(claimed!==null){
  return sorted.find(n=>n>claimed)??(repeat!==null&&repeat>0?claimed+repeat:null);
 }
 return sorted.find(n=>n>current)??(repeat!==null&&repeat>0?last+(Math.floor(Math.max(0,current-last)/repeat)+1)*repeat:null);
}
