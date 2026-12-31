import type {FishingObserved} from './fishing-observed';
import {isBumpkinAvatarToken} from './bumpkin-avatar-token';
import type {FarmFriendship} from './farm-friendship';
import type {CaveSnapshot} from './sfl-cave';
import type {DigSnapshot} from './sfl-digging';
import type {PrngCounters} from './farm-prng-data';
/** Public allowlisted snapshot for existing calculator presets.
 * No private game session, coordinates, wallet, Telegram ID or unrestricted
 * inventory object is sent by this endpoint. */
import type {FarmFx} from './farm-fx';
import type { MechanicSnapshot } from './sfl-mechanic-snapshot';
import type { FarmReadiness } from './farm-readiness';
import type { FarmOperations } from './farm-operations';
import type { FarmEconomy } from './farm-economy';
import type {PetSnapshot} from './pet-economics';
export type FarmCalculatorData={friendship?:Record<string,FarmFriendship>;pets?:PetSnapshot[];chapter?:{name:string;ticket:string;balance:number|null;points:number|null};mechanics:MechanicSnapshot;digging?:DigSnapshot|null;cave?:CaveSnapshot|null;
 skills:Record<string,number>;placed:string[];equipped:string[];badges:string[];prngCounters?:PrngCounters|null;fishingObserved?:FishingObserved|null;ownedBoosts?:string[];equipmentSets?:Record<string,string>[];
 temporary:string[];buds:{type:string;stem:string;aura:string}[];
 land:number|null;season:string;faction:string;saltSculptureLevel:number;animalCounts:Record<string,number>;animalLevels:Record<string,Record<string,number>>;buildingCounts:Record<string,number>;buildingLevels:Record<string,number>;stocks:Record<string,number|null>;
};
export type FarmCalculatorSnapshot=FarmCalculatorData&{id:string;name:string;capturedAt:string;vip:boolean;island:string;xp:number|null;level:number|null;ascension:number;coins:number|null;resourceFee?:number|null;flowerRate?:FarmFx|null;readiness?:FarmReadiness;operations?:FarmOperations;economy?:FarmEconomy;avatarToken?:string|null};
export const FARM_SELECTION_KEY='gc-selected-farm-v1';
export const FARM_SELECTION_EVENT='gc:active-farm';
export type FarmSelection={id:string;mode:'manual'|'farm'};
export const validFarmSelectionId=(id:unknown):id is string=>typeof id==='string'&&/^[1-9]\d{0,15}$/.test(id)&&Number.isSafeInteger(Number(id));
export function readFarmSelection():FarmSelection{
 if(typeof window==='undefined')return {id:'',mode:'manual'};
 try{const d=JSON.parse(window.localStorage.getItem(FARM_SELECTION_KEY)||'null');
  if(validFarmSelectionId(d?.id))return {id:d.id,mode:d.mode==='farm'?'farm':'manual'};
 }catch{}
 return {id:'',mode:'manual'};
}
export function saveFarmSelection(s:FarmSelection):void{
 if(typeof window==='undefined')return;
 const value:FarmSelection=validFarmSelectionId(s.id)?s:{id:'',mode:'manual'};
 try{window.localStorage.setItem(FARM_SELECTION_KEY,JSON.stringify(value));}catch{}
 window.dispatchEvent(new CustomEvent(FARM_SELECTION_EVENT,{detail:value}));
}
export const farmRefLink=(id:string,ref:string)=>'/codex?tab=mechanics&ref='+encodeURIComponent(ref)+'&farm='+encodeURIComponent(id);

/** Small public identity shared by the independent React islands in the Codex.
 * Do not cache entire farm snapshots in browser storage. */
export const FARM_IDENTITY_EVENT='gc:farm-identity';
const FARM_IDENTITY_KEY='gc-farm-identity-v2';
export type FarmIdentity={id:string;name:string;level:number|null;capturedAt:string;avatarToken?:string|null};
export function asFarmIdentity(value:unknown):FarmIdentity|null {
 if(!value||typeof value!=='object')return null;
 const d=value as Partial<FarmIdentity>;
 if(!validFarmSelectionId(d.id)||typeof d.name!=='string'||!d.name.trim()||typeof d.capturedAt!=='string'||!Number.isFinite(Date.parse(d.capturedAt)))return null;
 return {id:d.id,name:d.name,level:typeof d.level==='number'&&Number.isFinite(d.level)?d.level:null,capturedAt:d.capturedAt,...(isBumpkinAvatarToken(d.avatarToken)?{avatarToken:d.avatarToken}:{})};
}
export function resolveFarmSelection(saved:FarmSelection,explicit:unknown):FarmSelection {
 return validFarmSelectionId(explicit)?{id:explicit,mode:'farm'}:validFarmSelectionId(saved.id)?saved:{id:'',mode:'manual'};
}
export function readFarmIdentity(id:string):FarmIdentity|null {
 if(typeof window==='undefined'||!validFarmSelectionId(id))return null;
 try { const r=asFarmIdentity(JSON.parse(window.sessionStorage.getItem(FARM_IDENTITY_KEY)||'null'));return r?.id===id?r:null; } catch{return null;}
}
export function publishFarmIdentity(value:unknown):void {
 if(typeof window==='undefined')return;
 const identity=asFarmIdentity(value);if(!identity)return;
 const previous=readFarmIdentity(identity.id);
 if(previous&&Date.parse(previous.capturedAt)>Date.parse(identity.capturedAt))return;
 try{window.sessionStorage.setItem(FARM_IDENTITY_KEY,JSON.stringify(identity));}catch{}
 window.dispatchEvent(new CustomEvent(FARM_IDENTITY_EVENT,{detail:identity}));
}
export function farmContextUrl(url:URL,selection:FarmSelection,explorer=false):URL {
 const next=new URL(url.href);
 if(explorer){if(selection.id)next.searchParams.set('id',selection.id);else next.searchParams.delete('id');}
 else if(selection.mode==='farm'&&selection.id)next.searchParams.set('farm',selection.id);else next.searchParams.delete('farm');
 return next;
}
