import {sflItemIcon} from './item-icons';
import {bumpkinAvatarToken} from './bumpkin-avatar';
import { FARM_COLLECTIBLE_IDS, FARM_WEARABLE_IDS } from './farm-market-ids.generated';
import { isCollectibleTradeable, isWearableTradeable, isMarketResource, isLimitedTradeResource, WEEKLY_RESOURCE_SALE_LIMITS, LIMITED_MARKETPLACE_FEE, isPetTradeable } from './tradeable';
import { levelForXp, ascensionStandingForXp } from './bumpkinXp';
import type { FarmFx } from './farm-fx';
import { buildFarmAnalysis, type FarmAnalysis, type CatalogBoost } from './farm-economy';
import type {PotionAverage} from './poppy-potion';
import {buildRoutineAlerts,type RoutineAlert} from './routine-notifications';

export const ASSET_GROUPS = ['resources','collectibles','wearables','buds','pets'] as const;
export type AssetGroup = typeof ASSET_GROUPS[number];
export const PRICE_MODES = ['floor','sale','offer'] as const;
export type PriceMode = typeof PRICE_MODES[number];
export interface MarketQuote {
  item_key: string; item_name: string; captured_at: string;
  floor: number | null; latest_sale: number | null; best_offer: number | null;
  listing_count: number | null; offer_count: number | null; flower_price: number | null;
}
type RecordValue = Record<string, unknown>;
export type Asset = {
  key: string; name: string; group: AssetGroup; quantity: number; fee: number | null;
  prices: Record<PriceMode, number | null>; capturedAt: string | null;
  sprite?: string; weeklySaleLimit?: number;
};
export type Totals = Record<PriceMode, {gross: number; net: number | null; priced: number; missing: number}>;
export type FarmProfile = {
  id: string; name: string; capturedAt: string; marketAt: string | null;
  marketAvailable: boolean; flowerRate: FarmFx | null; island: string; xp: number | null; level: number | null; ascension: number;
  balance: number | null; coins: number | null; ticketName: string | null; tickets: number | null;
  vip: boolean; resourceFee: number | null; skills: { name: string; rank: number }[];
  avatarToken: string|null; equipped: string[]; counts: Record<AssetGroup, number>; excluded: number;
  assets: Asset[]; totals: Totals; groups: Record<AssetGroup, Totals>; analysis: FarmAnalysis; routine?:RoutineAlert[]; catalogAvailable:boolean;
};
const asObject = (x: unknown): RecordValue => x && typeof x === 'object' && !Array.isArray(x) ? x as RecordValue : {};
function numeric(x: unknown): number | null {
  if (typeof x !== 'number' && (typeof x !== 'string' || x.trim() === '')) return null;
  const n = Number(x); return Number.isFinite(n) && n >= 0 ? n : null;
}
function positive(x: unknown): number | null { const n = numeric(x); return n != null && n > 0 ? n : null; }
function cleanText(x: unknown, fallback = '') { return typeof x === 'string' ? x.trim().slice(0, 100) || fallback : fallback; }
function idKey(x: string) { return /^[1-9]\d{0,15}$/.test(x) && Number.isSafeInteger(Number(x)); }
export function validFarmId(x: string) { return idKey(x); }
const DAY = 86_400_000;
const TAXES: Record<string, number> = { basic:1, spring:0.55, desert:0.25, volcano:0.15, swamp:0.15, spooky:0.15, crystal:0.15, galaxy:0.15, marble:0.15 };
function vipActive(farm: RecordValue, now: number) {
  const vip = asObject(farm.vip), inv=asObject(farm.inventory);
  const trial = numeric(vip.trialStartedAt), expiry = numeric(vip.expiresAt);
  return !!((trial && trial > now-7*DAY) || (expiry && expiry > now) || positive(inv['Lifetime Farmer Banner']));
}
// Official game types/marketplace.ts + lib/vipAccess.ts + lib/collectibleBuilt.ts.
// The Trading Shrine is not replaced by Golden Shrine; expiry includes extensions.
function resourceFee(farm: RecordValue, now: number, vip: boolean): number | null {
  const island = cleanText(asObject(farm.island).type);
  if (!Object.hasOwn(TAXES,island)) return null;
  const interior=asObject(farm.interior);
  const places=[farm.collectibles,asObject(farm.home).collectibles,asObject(interior.ground).collectibles,asObject(interior.level_one).collectibles];
  const shrine=places.some(place => {
    const a=asObject(place)['Trading Shrine'];
    return Array.isArray(a) && a.some(v=>{
      const p=asObject(v), start=numeric(p.createdAt);
      return start != null && start+30*DAY+(numeric(p.extendedMs)??0)>now;
    });
  });
  return Math.max(0,Math.round((TAXES[island]*(vip?0.5:1)-(shrine?0.025:0))*10000)/10000);
}
export function totalsFor(assets: Asset[]): Totals {
  const result={} as Totals;
  for(const mode of PRICE_MODES) {
    let gross=0,net=0,priced=0,unknownFee=false;
    for(const a of assets) {
      const p=a.prices[mode]; if(p==null) continue;
      const amount=p*a.quantity;
      if(!Number.isFinite(amount)) continue;
      gross+=amount; priced++;
      if(a.fee==null) unknownFee=true; else net+=amount*(1-a.fee);
    }
    result[mode]={gross, net:unknownFee?null:net,priced,missing:assets.length-priced};
  }
  return result;
}
export function buildFarmProfile(input: {
  id: string; farm: unknown; capturedAt: string; quotes: MarketQuote[]; marketAvailable: boolean;
  ticketName?: string; spriteByName?: Map<string,string>; flowerRate?: FarmFx|null; catalog?: CatalogBoost[]; now?: number; potionAverage?:PotionAverage;
}): FarmProfile {
  const now=input.now??Date.now(), outer=asObject(input.farm), farm=asObject(outer.farm??outer);
  const inv=asObject(farm.inventory), wardrobe=asObject(farm.wardrobe);
  const vip=vipActive(farm,now), fee=resourceFee(farm,now,vip);
  const quotes=new Map(input.quotes.map(p=>[p.item_key,p]));
  const quoteNames=new Map(input.quotes.filter(p=>p.item_key.startsWith('collectibles-')).map(p=>[p.item_name.toLowerCase(),p]));
  const assets:Asset[]=[]; let excluded=0;
  const fulfilled=new Set<string>();
  for (const raw of Object.values(asObject(asObject(farm.trades).listings))) {
    const l=asObject(raw);
    if(!l.fulfilledAt&&!l.boughtAt)continue;
    if(l.collection==='buds'||l.collection==='pets') for(const name of Object.keys(asObject(l.items))) {
      const id=name.match(/(?:#)?(\d+)$/)?.[1]; if(id)fulfilled.add(`${l.collection}-${id}`);
    }
  }
  const add=(name:string,group:AssetGroup,quantity:number,id:number|undefined) => {
    const collection=group==='resources'?'collectibles':group;
    const q=id!=null?quotes.get(`${collection}-${id}`):(collection==='collectibles'?quoteNames.get(name.toLowerCase()):undefined);
    const key=q?.item_key??(id!=null?`${collection}-${id}`:`${collection}:${name}`);
    if(fulfilled.has(key)) return;
    const floor=q?.listing_count===0?null:positive(q?.floor);
    const offer=q?.offer_count===0?null:positive(q?.best_offer);
    assets.push({key,name,group,quantity,fee:isLimitedTradeResource(name)?LIMITED_MARKETPLACE_FEE:group==='resources'?fee:0.1,...(isLimitedTradeResource(name)?{weeklySaleLimit:WEEKLY_RESOURCE_SALE_LIMITS[name]}:{}),prices:{floor,sale:positive(q?.latest_sale),offer},capturedAt:q?.captured_at??null,sprite:(group==='wearables'?sflItemIcon(name,'wearable'):group==='resources'||group==='collectibles'?sflItemIcon(name,'inventory'):undefined)??input.spriteByName?.get(`${collection}:${name}`)});
  };
  // Inventory includes placed items and wardrobe includes equipped items;
  // never add collectibles/home/interior/equipped a second time.
  for(const [name,value] of Object.entries(inv)) {
    const n=positive(value); if(n==null) continue;
    if(isMarketResource(name)) add(name,'resources',n,FARM_COLLECTIBLE_IDS[name]);
    else if(isCollectibleTradeable(name,now)) add(name,'collectibles',n,FARM_COLLECTIBLE_IDS[name]);
    else excluded++;
  }
  for(const [name,value] of Object.entries(wardrobe)) {
    const n=positive(value); if(n==null) continue;
    if(isWearableTradeable(name,now)) add(name,'wearables',n,FARM_WEARABLE_IDS[name]); else excluded++;
  }
  for(const id of Object.keys(asObject(farm.buds))) if(idKey(id)) add(`Bud #${id}`,'buds',1,Number(id));
  for(const id of Object.keys(asObject(asObject(farm.pets).nfts))) if(idKey(id)) {
    if(isPetTradeable(Number(id),now)) add(`Pet #${id}`,'pets',1,Number(id)); else excluded++;
  }
  const groups=Object.fromEntries(ASSET_GROUPS.map(g=>[g,totalsFor(assets.filter(a=>a.group===g))])) as FarmProfile['groups'];
  const counts=Object.fromEntries(ASSET_GROUPS.map(g=>[g,assets.filter(a=>a.group===g).length])) as FarmProfile['counts'];
  const island=asObject(farm.island), bumpkin=asObject(farm.bumpkin);
  const ascension=Math.min(100,Math.floor(numeric(island.ascensionLevel)??0));
  const xp=numeric(bumpkin.experience);
  const level=xp==null?null:ascension?ascensionStandingForXp(xp,ascension).level:levelForXp(xp);
  const marketAt=assets.reduce<string|null>((latest,p)=>p.capturedAt&&Number.isFinite(Date.parse(p.capturedAt))&&(!latest||Date.parse(p.capturedAt)>Date.parse(latest))?p.capturedAt:latest,null);
  const skills=Object.entries(asObject(bumpkin.skills)).flatMap(([name,value])=>{
    const rank=positive(value); return rank==null?[]:[{name,rank}];
  }).sort((a,b)=>a.name.localeCompare(b.name));
  return {id:input.id,name:cleanText(farm.username,`Ферма #${input.id}`),capturedAt:input.capturedAt,marketAt,marketAvailable:input.marketAvailable,flowerRate:input.flowerRate??null,
    island:cleanText(island.type,'unknown'),xp,level,ascension,balance:numeric(farm.balance),coins:numeric(farm.coins),ticketName:input.ticketName??null,
    tickets:input.ticketName?numeric(inv[input.ticketName])??0:null,vip,resourceFee:fee,skills,
    avatarToken:bumpkinAvatarToken(bumpkin.equipped),equipped:[...new Set(Object.values(asObject(bumpkin.equipped)).filter((v):v is string=>typeof v==='string'))],counts,excluded,assets,totals:totalsFor(assets),groups,routine:buildRoutineAlerts(farm,Date.parse(input.capturedAt)),catalogAvailable:!!input.catalog?.length,analysis:buildFarmAnalysis(farm,input.quotes,input.catalog??[],fee,now,Number(input.id),Date.parse(input.capturedAt),input.potionAverage)};
}
