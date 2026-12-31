import {cycleRow,foodPrice,xpPerFeed,MAX_LEVEL,type AnimalBoosts,type CycleRow} from './animals';
import {PIG_FEEDS} from './animalData.generated';
import {PIG_FISH_NAMES,fishStock,stockBySlop} from './fishing-observed';

export type PigGroup={level:number;count:number};
type Supply=Record<string,number>;
const add=(s:Supply,n:string,q:number)=>{if(q>1e-8)s[n]=(s[n]??0)+q;};
const EPS=1e-8;
export type StockFeedRow={row:CycleRow;count:number;used:Supply;buy:Supply;remaining:Supply;cost:number|null;unpriced:number};
export type PigStockPlan={count:number;cost:number|null;marketCost:number|null;fishUsed:number;fishAvailable:ReturnType<typeof stockBySlop>;fishRemaining:ReturnType<typeof stockBySlop>;used:Supply;buy:Supply;foods:Supply;unpriced:number;rows:StockFeedRow[]};

/** A one-off plan for the next average full cycle. Fish in inventory do not
 * incur additional cash expense, but aren't free recurring production. Allocate
 * each actual fish at most once across the herd; no invented market price. */
function allocate(row:CycleRow,n:number,stock:Supply,prices:Record<string,number|null>):StockFeedRow{
 const remaining={...stock},used:Supply={},buy:Supply={};let needed=row.foodUnits*n;
 const eligible=PIG_FISH_NAMES[row.food as keyof typeof PIG_FISH_NAMES]??[];
 // Consume the largest piles first; the user may reserve valuable fish in game.
 for(const name of [...eligible].sort((a,b)=>(remaining[b]??0)-(remaining[a]??0)||a.localeCompare(b))){
  const take=Math.min(needed,remaining[name]??0);add(used,name,take);remaining[name]=(remaining[name]??0)-take;needed-=take;if(needed<EPS)break;
 }
 const fallback=foodPrice(row.food,prices);
 if(needed<EPS)return {row,count:n,used,buy,remaining,cost:0,unpriced:0};
 if(fallback.unit===null)return {row,count:n,used,buy,remaining,cost:null,unpriced:needed};
 for(const [name,q] of fallback.ingredients)add(buy,name,q*needed);
 return {row,count:n,used,buy,remaining,cost:needed*fallback.unit,unpriced:0};
}
export function pigStockPlan(groups:PigGroup[],b:AnimalBoosts,prices:Record<string,number|null>,stocks:Record<string,number|null>|undefined,loves:number,mode:'favorite'|'best'='favorite'):PigStockPlan|null{
 const start=fishStock(stocks);if(!start||!groups.length||groups.some(g=>!Number.isInteger(g.level)||g.level<0||g.level>MAX_LEVEL||!Number.isInteger(g.count)||g.count<=0))return null;
 let remaining=start;const rows:StockFeedRow[]=[],buy:Supply={},used:Supply={},foods:Supply={};
 let cost=0,marketCost=0,complete=true,marketKnown=true,unpriced=0,count=0;
 const allChoices=(level:number)=>Object.keys(PIG_FEEDS).filter(n=>xpPerFeed('Pig',level,n,b)>0).map(n=>cycleRow('Pig',level,b,prices,null,n,loves));
 // A deterministic bounded heuristic (not a proof of globally cheapest mix).
 // Expensive levels first: prevents repeated use of the same inventory.
 for(const g of [...groups].sort((a,b)=>b.level-a.level)){
  const favorite=cycleRow('Pig',g.level,b,prices,null,undefined,loves),choices=mode==='best'?allChoices(g.level):[favorite];
  const market=choices.filter(r=>r.feedCost!==null).sort((a,b)=>a.feedCost!-b.feedCost!)[0];
  if(!market)marketKnown=false;else marketCost+=market.feedCost!*g.count;
  const plans=choices.map(r=>allocate(r,g.count,remaining,prices));
  // Prefer known cost, then more complete coverage; favorite is a valid fallback.
  const plan=plans.sort((a,b)=>(a.cost??Infinity)-(b.cost??Infinity)||a.unpriced-b.unpriced)[0]??allocate(favorite,g.count,remaining,prices);
  remaining=plan.remaining;rows.push(plan);count+=g.count;add(foods,plan.row.food,plan.row.foodUnits*g.count);
  Object.entries(plan.used).forEach(([n,q])=>add(used,n,q));Object.entries(plan.buy).forEach(([n,q])=>add(buy,n,q));
  if(plan.cost===null)complete=false;else cost+=plan.cost;unpriced+=plan.unpriced;
 }
 return {count,cost:complete?cost:null,marketCost:marketKnown?marketCost:null,fishUsed:Object.values(used).reduce((a,b)=>a+b,0),fishAvailable:stockBySlop(start),fishRemaining:stockBySlop(remaining),used,buy,foods,unpriced,rows};
}
