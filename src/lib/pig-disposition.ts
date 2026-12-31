import {pigBristles,type AnimalBoosts} from './animals';
import type {FarmBounty} from './farm-operations';

/** A one-off disposal quote, never recurring production.
 * The selected level is the effective trade-in level (claimed yield), not
 * the minimum required by a bounty. Coin rewards are already boosted by
 * projectBounty and are not converted into freely withdrawable FLOWER. */
export function pigDisposition(level:number,boosts:AnimalBoosts,salePrice:number|null,fee:number|null,bounties:FarmBounty[]|undefined) {
 const bristles=pigBristles(level,boosts);
 const sickBristles=Math.round((bristles*.75+1e-10)*100)/100;
 const value=(qty:number)=>qty===0?0:salePrice===null||fee===null?null:qty*salePrice*(1-fee);
 const offers=bounties?.filter(b=>b.name==='Pig'&&b.status==='open'&&typeof b.level==='number'&&b.level<=level&&typeof b.reward.coins==='number'&&b.reward.coins>0)
  .sort((a,b)=>b.reward.coins!-a.reward.coins!||b.level!-a.level!)??null;
 return {bristles,sickBristles,bristleValue:value(bristles),sickBristleValue:value(sickBristles),offers,best:offers?.[0]??null};
}
