import { FARM_COLLECTIBLE_IDS, FARM_WEARABLE_IDS } from './farm-market-ids.generated';
import { WEARABLE_NAMES } from './wearableNames';
import { isMarketResource, isCollectibleTradeable, isWearableTradeable, isPetTradeable } from './tradeable';

export const MARKET_RANKING_PERIODS = [24,168,720,2160] as const;
export type MarketRankingHours=typeof MARKET_RANKING_PERIODS[number];
export const MARKET_RANKING_HOURS=24;
export const MARKET_RANKING_LIMIT = 5;

/**
 * The collector records changes of cumulative marketplaceActivity counters.
 * Sum neither snapshots nor per-date totals: subtract the last counter at the
 * beginning of the covered interval from the latest one. Exclude items with
 * no baseline, unknown trades, or observed counter resets.
 *
 * The two boundaries are successful marketplace polls (USD heartbeat from
 * the same transaction). The start is at most 15min before target; end is
 * at most 1h old. The sparse change log is valid across quiet periods.
 */
export const MARKET_RANKING_SQL = `
WITH clock AS (
  SELECT max(captured_at) AS end_at FROM flower_price_history
), bounds AS (
  SELECT end_at,
    (SELECT max(captured_at) FROM flower_price_history
      WHERE captured_at<=end_at-make_interval(hours=>$1::int)
        AND captured_at>=end_at-make_interval(hours=>$1::int)-interval '15 minutes') AS start_at
  FROM clock
  WHERE end_at>=now()-interval '1 hour' AND end_at<=now()+interval '5 minutes'
), covered AS (
  SELECT * FROM bounds WHERE start_at IS NOT NULL
), changes AS MATERIALIZED (
  SELECT p.item_key,p.item_name,p.captured_at,p.trades,p.quantity,p.volume,p.floor,p.listing_count
  FROM covered b JOIN sfl_resource_prices p ON p.captured_at>b.start_at AND p.captured_at<=b.end_at
  WHERE p.snapshot_date>=(b.start_at AT TIME ZONE 'UTC')::date
    AND p.snapshot_date<=(b.end_at AT TIME ZONE 'UTC')::date
    AND p.item_key ~ '^(collectibles|wearables|pets|buds)-[0-9]+$'
), keys AS (
  SELECT DISTINCT item_key FROM changes
), anchors AS (
  SELECT p.item_key,p.item_name,p.captured_at,p.trades,p.quantity,p.volume,p.floor,p.listing_count
  FROM keys k CROSS JOIN covered b
  CROSS JOIN LATERAL (
    SELECT item_key,item_name,captured_at,trades,quantity,volume,floor,listing_count FROM sfl_resource_prices
    WHERE item_key=k.item_key AND captured_at<=b.start_at ORDER BY captured_at DESC LIMIT 1
  ) p
), states AS (
  SELECT * FROM anchors
  UNION ALL
  SELECT c.* FROM changes c JOIN anchors a USING(item_key)
), deltas AS (
  SELECT item_key,item_name,captured_at,trades,quantity,volume,floor,listing_count,
    trades-lag(trades) OVER w AS trade_delta,
    quantity-lag(quantity) OVER w AS quantity_delta,
    volume-lag(volume) OVER w AS volume_delta
  FROM states WINDOW w AS (PARTITION BY item_key ORDER BY captured_at)
), totals AS (
  SELECT item_key,max(item_name) AS item_name,
    sum(trade_delta)::double precision AS trades,
    CASE WHEN count(quantity)=count(*) AND min(quantity)>=0 AND min(quantity_delta)>=0
      THEN sum(quantity_delta)::double precision ELSE NULL END AS quantity,
    CASE WHEN count(volume)=count(*) AND min(volume)>=0 AND min(volume_delta)>=0
      AND bool_and(volume::text NOT IN ('NaN','Infinity','-Infinity'))
      THEN sum(volume_delta)::double precision ELSE NULL END AS volume
  FROM deltas GROUP BY item_key
  HAVING count(trades)=count(*) AND min(trades)>=0 AND min(trade_delta)>=0 AND sum(trade_delta)>0
), names AS (
  SELECT DISTINCT ON(item_key) item_key,item_name,floor,listing_count
  FROM deltas ORDER BY item_key,captured_at DESC
)
SELECT b.start_at,b.end_at,n.item_key,n.item_name,t.trades,t.quantity,t.volume,
  CASE WHEN a.listing_count IS DISTINCT FROM 0 AND a.floor>0 AND a.floor::text NOT IN ('NaN','Infinity','-Infinity')
    THEN a.floor::double precision END AS start_price,
  CASE WHEN n.listing_count IS DISTINCT FROM 0 AND n.floor>0 AND n.floor::text NOT IN ('NaN','Infinity','-Infinity')
    THEN n.floor::double precision END AS end_price
FROM covered b LEFT JOIN names n ON true
LEFT JOIN anchors a ON a.item_key=n.item_key
LEFT JOIN totals t ON t.item_key=n.item_key
`;

export type MarketRankingRow = {
  start_at: Date | string;
  end_at: Date | string;
  item_key: string | null;
  item_name: string | null;
  trades: number | null;
  quantity: number | null;
  volume: number | null;
  start_price?: number | null;
  end_price?: number | null;
};

export type MarketRankingItem = {
  key: string;
  name: string;
  category: 'resources' | 'items' | 'pets' | 'buds';
  icon?: string;
  subtitle?: string;
};

export type MarketRankingEntry = MarketRankingItem & {
  trades: number;
  quantity: number | null;
  volume: number | null;
};

export type MarketPriceMovement = MarketRankingItem & {
  startPrice: number;
  endPrice: number;
  changePct: number;
};
export type MarketRankGroup = 'resources' | 'nfts' | 'pets' | 'buds';
export type MarketMovementGroup = Record<MarketRankGroup, MarketPriceMovement[]>;

export type MarketRanking = {
  startAt: string | null;
  endAt: string | null;
  resources: MarketRankingEntry[];
  nfts: MarketRankingEntry[];
  pets: MarketRankingEntry[];
  buds: MarketRankingEntry[];
  rising: MarketMovementGroup;
  falling: MarketMovementGroup;
};

// Exclude these special collectibles from rankings only; keep price history intact.
const RANKING_EXCLUDED_COLLECTIBLES = new Set(['Stone Beetle', 'CluckCoin']);
const collectibleNames = new Map(Object.entries(FARM_COLLECTIBLE_IDS).map(([name,id])=>[id,name]));
const wearableNames = new Map(Object.entries(FARM_WEARABLE_IDS).map(([name,id])=>[id,name]));
const nonnegative = (n: number | null): number | null => n!==null&&Number.isFinite(n)&&n>=0 ? n : null;

export function makeMarketRanking(rows: MarketRankingRow[], now = Date.now(), hours:MarketRankingHours=MARKET_RANKING_HOURS): MarketRanking {
  const result:MarketRanking={startAt:null,endAt:null,resources:[],nfts:[],pets:[],buds:[],rising:{resources:[],nfts:[],pets:[],buds:[]},falling:{resources:[],nfts:[],pets:[],buds:[]}};
  const first=rows[0];
  const start = first ? new Date(first.start_at).getTime() : NaN;
  const end = first ? new Date(first.end_at).getTime() : NaN;
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<now-3600000||end>now+300000||
    end-start<hours*3600000||end-start>(hours*60+15)*60000) return result;
  result.startAt=new Date(start).toISOString();
  result.endAt=new Date(end).toISOString();
  for(const row of rows){
    if(!row.item_key) continue;
    const match=/^(collectibles|wearables|buds|pets)-(\d+)$/.exec(row.item_key);
    if(!match) continue;
    const key=row.item_key, id=Number(match[2]);
    let category:MarketRankingItem['category'];
    let name:string|undefined;
    if(match[1]==='collectibles'){
      name=collectibleNames.get(id)??row.item_name??undefined;
      if(!name || RANKING_EXCLUDED_COLLECTIBLES.has(name))continue;
      if(isMarketResource(name))category='resources';
      else if(isCollectibleTradeable(name,now))category='items';
      else continue;
    }else if(match[1]==='wearables'){
      name=wearableNames.get(id)??WEARABLE_NAMES[id];
      if(!name||!isWearableTradeable(name,now))continue;
      category='items';
    }else if(match[1]==='buds'){
      name=`Bud #${id}`; category='buds';
    }else{
      if(!isPetTradeable(id,now))continue;
      name=`Pet #${id}`; category='pets';
    }
    const item:MarketRankingItem={key,name,category};
    const group:MarketRankGroup=category==='items'?'nfts':category;
    if(row.trades!==null&&Number.isSafeInteger(row.trades)&&row.trades>0){
      result[group].push({...item,trades:row.trades,quantity:nonnegative(row.quantity),volume:nonnegative(row.volume)});
    }
    const startPrice=row.start_price, endPrice=row.end_price;
    if(startPrice!=null&&endPrice!=null&&Number.isFinite(startPrice)&&Number.isFinite(endPrice)&&startPrice>0&&endPrice>0&&startPrice!==endPrice){
      const changePct=(endPrice-startPrice)/startPrice*100;
      if(Number.isFinite(changePct))result[changePct>0?'rising':'falling'][group].push({...item,startPrice,endPrice,changePct});
    }
  }
  const order=(a:MarketRankingEntry,b:MarketRankingEntry)=>b.trades-a.trades||(b.volume??0)-(a.volume??0)||a.key.localeCompare(b.key);
  for(const group of ['resources','nfts','pets','buds'] as const){
    result[group]=result[group].sort(order).slice(0,MARKET_RANKING_LIMIT);
    result.rising[group]=result.rising[group].sort((a,b)=>b.changePct-a.changePct||a.key.localeCompare(b.key)).slice(0,MARKET_RANKING_LIMIT);
    result.falling[group]=result.falling[group].sort((a,b)=>a.changePct-b.changePct||a.key.localeCompare(b.key)).slice(0,MARKET_RANKING_LIMIT);
  }
  return result;
}
