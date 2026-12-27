/** Market history is a sparse log of changes, not a series of fresh trades.
 * Quotes remain in effect until the next observed state; counter differences
 * describe activity since the preceding state. Never sum cumulative counters. */
export type MarketChartRow = {
  requested_at: Date|string;
  start_at: Date|string|null;
  end_at: Date|string;
  captured_at: Date|string|null;
  floor:number|null; latest_sale:number|null; best_offer:number|null;
  listing_count:number|null; offer_count:number|null;
  trades:number|null; quantity:number|null; volume:number|null;
};
export type MarketQuote = {f:number|null;s:number|null;o:number|null};
export type MarketQuoteKey = keyof MarketQuote;
export type MarketPoint = MarketQuote & {t:number};
export type ActivityMetric = 'n'|'q'|'v';
export type MarketActivity = {n:number|null;q:number|null;v:number|null};
export type MarketBucket = MarketActivity & {t:number;end:number};
export type MarketChartData = {
  requestedAt:number|null; startAt:number|null; endAt:number|null;
  points:MarketPoint[];
  current:MarketQuote;
  change:MarketQuote;
  averageFloor:number|null;
  averageCoverage:number;
  activity:MarketActivity;
  buckets:MarketBucket[];
  totalPoints:number;
};
const metrics=['n','q','v'] as const;
const quotes=['f','s','o'] as const;
const emptyQuote=():MarketQuote=>({f:null,s:null,o:null});
const emptyActivity=():MarketActivity=>({n:null,q:null,v:null});
export const emptyMarketChart=():MarketChartData=>({
  requestedAt:null,startAt:null,endAt:null,points:[],current:emptyQuote(),change:emptyQuote(),
  averageFloor:null,averageCoverage:0,activity:emptyActivity(),buckets:[],totalPoints:0,
});
const stamp=(v:Date|string|null)=>v==null?NaN:new Date(v).getTime();
const positive=(v:number|null):number|null=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
const counter=(v:number|null,integer=false):number|null=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&(!integer||Number.isSafeInteger(v))?v:null;
const quote=(r:MarketChartRow):MarketQuote=>({f:r.listing_count===0?null:positive(r.floor),s:positive(r.latest_sale),o:r.offer_count===0?null:positive(r.best_offer)});
const counters=(r:MarketChartRow):MarketActivity=>({n:counter(r.trades,true),q:counter(r.quantity),v:counter(r.volume)});

export function buildMarketChart(rows:MarketChartRow[]):MarketChartData{
  const result=emptyMarketChart();
  if(!rows.length)return result;
  const requested=stamp(rows[0].requested_at),covered=stamp(rows[0].start_at),end=stamp(rows[0].end_at);
  if(!Number.isFinite(requested)||!Number.isFinite(end)||end<requested)return result;
  result.requestedAt=requested;result.endAt=end;
  if(!Number.isFinite(covered)||covered>end)return result;
  const states=rows.filter(r=>Number.isFinite(stamp(r.captured_at))&&stamp(r.captured_at)<=end)
    .map(r=>({t:stamp(r.captured_at),p:quote(r),c:counters(r)})).sort((a,b)=>a.t-b.t);
  if(!states.length)return result;
  // A state before the coverage boundary is the anchor, not a trade.
  const start=Math.max(covered,states[0].t);result.startAt=start;result.totalPoints=states.length;
  const timeline=states.map((r,i)=>i===0?{...r,t:start}:r);
  // Only latest state at an identical capture instant is meaningful.
  const data=[...new Map(timeline.map(r=>[r.t,r])).values()];
  const first=data[0],last=data[data.length-1];
  result.current=last.p;
  for(const k of quotes){
    const a=first.p[k],b=last.p[k];
    if(a!==null&&b!==null&&end>start)result.change[k]=(b-a)/a*100;
  }
  let weighted=0,knownMs=0;
  for(let i=0;i<data.length;i++){
    const duration=Math.max(0,(data[i+1]?.t??end)-data[i].t);
    const price=data[i].p.f;
    if(price!==null){weighted+=price*duration;knownMs+=duration;}
  }
  if(knownMs>0){result.averageFloor=weighted/knownMs;result.averageCoverage=knownMs/(end-start);}
  // Uniform time samples keep sparse changes from distorting the horizontal
  // scale; the two ends are always preserved. No interpolated prices.
  const maximum=112;
  const stamps=data.length<=maximum-1?[...data.map(p=>p.t),end]:
    Array.from({length:maximum},(_,i)=>Math.round(start+(end-start)*i/(maximum-1)));
  let index=0;
  result.points=[...new Set(stamps)].map(t=>{
    while(index+1<data.length&&data[index+1].t<=t)index++;
    return {t,...data[index].p};
  });
  const hour=3600000,span=end-requested;
  const step=span<=25*hour?hour:span<=8*24*hour?6*hour:span<=31*24*hour?24*hour:48*hour;
  const base=Math.floor(start/step)*step;
  const size=Math.max(1,Math.ceil((end-base)/step));
  const buckets:MarketBucket[]=Array.from({length:size},(_,i)=>({
    t:Math.max(start,base+i*step),end:Math.min(end,base+(i+1)*step),n:0,q:0,v:0,
  }));
  const bin=(t:number)=>Math.min(size-1,Math.max(0,Math.floor((t-base)/step)));
  const invalidate=(key:ActivityMetric,a:number,b:number)=>{
    for(let i=bin(a);i<=bin(b);i++)buckets[i][key]=null;
  };
  for(let i=1;i<data.length;i++){
    const prev=data[i-1],next=data[i];
    for(const k of metrics){
      const a=prev.c[k],b=next.c[k];
      if(a===null||b===null||b<a){invalidate(k,prev.t,next.t);continue;}
      const bucket=buckets[bin(next.t)];
      if(bucket[k]!==null)bucket[k]!+=b-a;
    }
  }
  for(const k of metrics){
    if(last.c[k]===null)invalidate(k,last.t,end);
    // Without an elapsed interval, the initial lifetime counter does not
    // establish whether a sale occurred within the selected period.
    result.activity[k]=end>start&&buckets.every(b=>b[k]!==null)?buckets.reduce((sum,b)=>sum+b[k]!,0):null;
    if(end===start)buckets[0][k]=null;
  }
  result.buckets=buckets;
  return result;
}
