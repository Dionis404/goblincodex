import {caveVisitStatus,type CaveSnapshot,type CaveOffer} from './sfl-cave';
export type OfferReadiness='ready'|'missing'|'unknown';
export type AvailableCaveOffer={offer:CaveOffer;readiness:OfferReadiness;canBuy:number|null;missing:number|null};
/** Show only unlocked, non-exhausted offers from an active visit. Lack of
 * ingredients doesn't lock a slot; expose that separately. Unknown purchases
 * are not silently treated as zero or as exhausted. */
export function availableCaveOffers(data:CaveSnapshot|null,now:number):AvailableCaveOffer[]{
 if(!data||caveVisitStatus(data.visit,now)!=='open'||!data.visit?.offers)return [];
 return data.visit.offers.filter(o=>o.slot<=data.tier&&o.limit>0&&o.left!==0).map(offer=>{
  const missing=offer.owned===null?null:Math.max(0,offer.cost.amount-offer.owned);
  const canBuy=offer.owned===null||offer.left===null?null:Math.min(offer.left,Math.floor(offer.owned/offer.cost.amount));
  const readiness:OfferReadiness=missing!==null&&missing>0?'missing':canBuy!==null&&canBuy>0?'ready':'unknown';
  return {offer,readiness,canBuy,missing};
 }).sort((a,b)=>({ready:0,missing:1,unknown:2}[a.readiness]-({ready:0,missing:1,unknown:2}[b.readiness]))||a.offer.slot-b.offer.slot);
}
