import {FARM_WEARABLE_IDS} from './farm-market-ids.generated';
import {BUMPKIN_AVATAR_SLOTS,isBumpkinAvatarToken} from './bumpkin-avatar-token';

/** Encode only the public main Bumpkin's equipped slots, not holdings, farm
 * ID, username, wallet, background, or other player data. Unknown gear is
 * not guessed: the UI can use its existing fallback until the IDs are synced. */
export function bumpkinAvatarToken(equipped:unknown):string|null {
 if(!equipped||typeof equipped!=='object'||Array.isArray(equipped))return null;
 const parts=equipped as Record<string,unknown>;
 const ids:number[]=[];
 for(const slot of BUMPKIN_AVATAR_SLOTS){
  const value=parts[slot];
  if(slot==='background'||value==null||value===''){ids.push(0);continue;}
  if(typeof value!=='string'||!Object.hasOwn(FARM_WEARABLE_IDS,value))return null;
  ids.push(FARM_WEARABLE_IDS[value]);
 }
 while(ids.length>2&&ids.at(-1)===0)ids.pop();
 const token=ids.join('_');
 return isBumpkinAvatarToken(token)?token:null;
}
