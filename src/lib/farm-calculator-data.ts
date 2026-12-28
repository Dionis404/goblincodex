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
export type FarmCalculatorData={pets?:PetSnapshot[];chapter?:{name:string;ticket:string;balance:number|null;points:number|null};mechanics:MechanicSnapshot;digging?:DigSnapshot|null;cave?:CaveSnapshot|null;
 skills:Record<string,number>;placed:string[];equipped:string[];badges:string[];prngCounters?:PrngCounters|null;ownedBoosts?:string[];equipmentSets?:Record<string,string>[];
 temporary:string[];buds:{type:string;stem:string;aura:string}[];
 land:number|null;season:string;faction:string;saltSculptureLevel:number;animalCounts:Record<string,number>;animalLevels:Record<string,Record<string,number>>;buildingCounts:Record<string,number>;buildingLevels:Record<string,number>;stocks:Record<string,number|null>;
};
export type FarmCalculatorSnapshot=FarmCalculatorData&{id:string;name:string;capturedAt:string;vip:boolean;island:string;xp:number|null;level:number|null;ascension:number;coins:number|null;resourceFee?:number|null;flowerRate?:FarmFx|null;readiness?:FarmReadiness;operations?:FarmOperations;economy?:FarmEconomy};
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
