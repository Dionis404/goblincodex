import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { MarketChartData, MarketQuoteKey, ActivityMetric } from '../lib/market-chart';
import type {FarmFx} from '../lib/farm-fx';
import {formatMarketUsd,formatMarketRate} from '../lib/market-fx';
import './RefPriceChart.css';

const dateFormat = new Intl.DateTimeFormat('ru-RU', {day:'2-digit',month:'2-digit',timeZone:'UTC'});
const shortTime = new Intl.DateTimeFormat('ru-RU', {hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
const fullTime = new Intl.DateTimeFormat('ru-RU', {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
const fmt = (n:number|null|undefined) => n==null?'—':n.toLocaleString('ru-RU',{maximumSignificantDigits:7});
const pct=(n:number|null)=>n==null?'':(n>0?'+':'')+n.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%';
const SERIES=[{key:'f',label:'Мин. цена',long:'Минимальная цена лота'},{key:'s',label:'Последняя продажа',long:'Последняя цена сделки'},{key:'o',label:'Лучший офер',long:'Лучшая цена покупки'}] as const;
const ACTIVITY=[{key:'n',label:'Сделки',unit:'сделок'},{key:'q',label:'Продано',unit:'ед.'},{key:'v',label:'Оборот',unit:'FLOWER'}] as const;
const valid=(v:number|null):v is number=>v!==null&&Number.isFinite(v);

function useWidth(){
  const ref=useRef<HTMLDivElement>(null);const [width,setWidth]=useState(520);
  useEffect(()=>{
    const node=ref.current;if(!node)return;
    const ro=new ResizeObserver(e=>{const w=Math.round(e[0].contentRect.width);if(w>0)setWidth(w)});
    ro.observe(node);return()=>ro.disconnect();
  },[]);
  return {ref,width};
}
function keyboardPosition(event:KeyboardEvent,current:number,count:number,set:(n:number)=>void){
  const next=({Home:0,End:count-1,ArrowLeft:current-1,ArrowDown:current-1,ArrowRight:current+1,ArrowUp:current+1} as Record<string,number>)[event.key];
  if(next===undefined)return;event.preventDefault();set(Math.min(count-1,Math.max(0,next)));
}
function tickStep(span:number){
  const size=Math.max(span/4,1e-12),power=10**Math.floor(Math.log10(size));
  return ([1,2,2.5,5,10].find(r=>r*power>=size)??10)*power;
}

function UsdEquivalent({value,rate,inline=false}:{value:number|null|undefined;rate:FarmFx|null;inline?:boolean}){
  const converted=formatMarketUsd(value,rate);
  return converted?<em className={`gc-market-usd${inline?' inline':''}`} title="Эквивалент по текущему курсу FLOWER">≈ {converted}</em>:null;
}
function PricePlot({chart,rate}:{chart:MarketChartData;rate:FarmFx|null}){
  const {ref,width}=useWidth();
  const [visible,setVisible]=useState<Record<MarketQuoteKey,boolean>>({f:true,s:true,o:true});
  const [cursor,setCursor]=useState<number|null>(null);
  const pts=chart.points;
  const has=(key:MarketQuoteKey)=>pts.some(p=>valid(p[key]));
  const enabled=SERIES.filter(s=>visible[s.key]&&has(s.key));
  const values=enabled.flatMap(s=>pts.map(p=>p[s.key]).filter(valid));
  const avg=visible.f&&has('f')?chart.averageFloor:null;if(valid(avg))values.push(avg);
  const activeIdx=Math.min(cursor??pts.length-1,pts.length-1),active=pts[activeIdx];
  const low=values.length?Math.min(...values):0,high=values.length?Math.max(...values):1;
  const margin=Math.max((high-low)*.07,high*.003,1e-9);
  const step=tickStep(high-low+margin*2),min=Math.max(0,Math.floor((low-margin)/step)*step),max=Math.max(min+step,Math.ceil((high+margin)/step)*step);
  const ticks=Array.from({length:Math.min(10,Math.round((max-min)/step)+1)},(_,i)=>min+i*step);
  const left=Math.max(45,...ticks.map(t=>fmt(t).length*6.6+10)),right=Math.max(left+36,width-8),top=17,height=width<380?220:260,bottom=height-28;
  const first=pts[0]?.t??0,last=pts.at(-1)?.t??0,span=last-first;
  const x=(t:number)=>span>0?left+(t-first)*(right-left)/span:(left+right)/2;
  const y=(v:number)=>bottom-(v-min)*(bottom-top)/(max-min);
  const ratios=width<380?[0,.5,1]:[0,.25,.5,.75,1];
  function path(key:MarketQuoteKey){
    let d='',prev:number|null=null;
    for(const p of pts){const v=p[key],px=x(p.t);
      if(valid(prev))d+=`H${px.toFixed(2)}`;
      if(valid(v))d+=valid(prev)?`V${y(v).toFixed(2)}`:`M${px.toFixed(2)},${y(v).toFixed(2)}`;
      prev=v;
    }return d;
  }
  function pointer(e:PointerEvent<SVGSVGElement>){
    const bounds=e.currentTarget.getBoundingClientRect(),px=(e.clientX-bounds.left)*width/bounds.width;
    const t=first+Math.max(0,Math.min(1,(px-left)/(right-left)))*span;
    let best=0;for(let i=1;i<pts.length;i++)if(Math.abs(pts[i].t-t)<Math.abs(pts[best].t-t))best=i;
    setCursor(best);
  }
  return <div className="gc-market-price gc-price-chart" ref={ref}>
    <div className="gc-market-quotes" role="group" aria-label="Линии графика">
      {SERIES.map(s=><button type="button" className={`gc-market-quote gc-market-${s.key}${visible[s.key]&&has(s.key)?' active':''}`} key={s.key}
        aria-pressed={visible[s.key]&&has(s.key)} disabled={!has(s.key)} title={`Показать или скрыть: ${s.long}`}
        onClick={()=>setVisible(v=>({...v,[s.key]:!v[s.key]}))}>
        <span><i/>{s.label}</span><strong>{fmt(chart.current[s.key])}{valid(chart.current[s.key])&&<small> FLOWER</small>}</strong>
        <UsdEquivalent value={chart.current[s.key]} rate={rate}/>
        <small className={chart.change[s.key]===null?'':chart.change[s.key]!>=0?'gc-market-up':'gc-market-down'}>{chart.change[s.key]===null?'Нет сравнимых цен':pct(chart.change[s.key])+' за период'}</small>
      </button>)}
    </div>
    {chart.averageFloor!==null&&<div className="gc-price-chart-average"><span>Средняя мин. цена</span><strong>{fmt(chart.averageFloor)} FLOWER <UsdEquivalent value={chart.averageFloor} rate={rate} inline/></strong><small>Взвешено по времени{chart.averageCoverage<.999?` · покрытие ${Math.round(chart.averageCoverage*100)}%`:''}</small></div>}
    {!active||!values.length?<p className="ph-chart-empty">{pts.length&&SERIES.some(s=>has(s.key))?'Включите хотя бы одну линию.':'Нет котировок за этот период.'}</p>:<>
      <div className="gc-market-readout">
        <time dateTime={new Date(active.t).toISOString()}>{fullTime.format(active.t)} UTC</time>
        <div>{SERIES.map(s=><span key={s.key} className={`gc-market-${s.key}`}><i/>{s.label}: <b>{fmt(active[s.key])}</b><UsdEquivalent value={active[s.key]} rate={rate} inline/></span>)}</div>
      </div>
      <div className="gc-price-chart-track" role="slider" aria-label="Точки графика цены" aria-valuemin={1} aria-valuemax={pts.length} aria-valuenow={activeIdx+1}
        aria-valuetext={`${fullTime.format(active.t)} UTC, ${SERIES.map(s=>s.label+' '+fmt(active[s.key])).join(', ')} FLOWER`} tabIndex={0} onKeyDown={e=>keyboardPosition(e,activeIdx,pts.length,setCursor)}>
        <svg viewBox={`0 0 ${width} ${height}`} className="ph-chart-svg gc-price-chart-svg" aria-hidden="true" onPointerMove={e=>{if(e.pointerType==='mouse')pointer(e)}} onPointerDown={pointer}>
          <text x="0" y="10" className="gc-price-chart-unit">FLOWER</text>
          {ticks.map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} className="gc-price-chart-grid"/><text x={left-6} y={y(v)+4} textAnchor="end">{fmt(v)}</text></g>)}
          {(span>0?ratios:[.5]).map(r=>{const t=first+r*span,px=x(t);return <g key={r}><line x1={px} x2={px} y1={top} y2={bottom} className="gc-price-chart-grid gc-price-chart-grid--day"/><text x={px} y={bottom+18} textAnchor={r===0?'start':r===1?'end':'middle'}>{span<=24*3600000?shortTime.format(t):dateFormat.format(t)}</text></g>})}
          {enabled.map(s=><g key={s.key} className={`gc-market-${s.key}`}><path d={path(s.key)} className="gc-market-line"/>{pts.length===1&&valid(pts[0][s.key])&&<circle cx={x(pts[0].t)} cy={y(pts[0][s.key]!)} r="3" className="gc-market-dot"/>}</g>)}
          {valid(avg)&&<line x1={left} x2={right} y1={y(avg)} y2={y(avg)} className="gc-price-chart-mean-line"/>}
          <line x1={x(active.t)} x2={x(active.t)} y1={top} y2={bottom} className="gc-price-chart-guide"/>
          {enabled.map(s=>valid(active[s.key])&&<circle key={s.key} cx={x(active.t)} cy={y(active[s.key]!)} r="4" className={`gc-market-dot gc-market-${s.key}`}/>)}
        </svg>
      </div>
      <p className="gc-price-chart-note">Линии можно включать и выключать. Последняя продажа — последняя известная цена, не новая сделка в каждой точке. Время UTC.{rate?' Долларовые суммы — пересчёт по текущему, а не историческому курсу.':''}</p>
    </>}
  </div>;
}

function TradingActivity({chart,rate}:{chart:MarketChartData;rate:FarmFx|null}){
  const {ref,width}=useWidth();const [metric,setMetric]=useState<ActivityMetric>('v');const [cursor,setCursor]=useState<number|null>(null);
  const bins=chart.buckets;
  const idx=Math.min(cursor??bins.length-1,bins.length-1),active=bins[idx],chosen=ACTIVITY.find(a=>a.key===metric)!;
  const values=bins.map(b=>b[metric]).filter(valid),max=Math.max(...values,0);
  const height=142,left=45,right=Math.max(82,width-8),top=12,bottom=height-28;
  const x=(t:number)=>left+(t-(bins[0]?.t??0))*(right-left)/Math.max(1,(bins.at(-1)?.end??1)-(bins[0]?.t??0));
  const y=(v:number)=>bottom-(max>0?v/max:0)*(bottom-top);
  const point=(e:PointerEvent<SVGSVGElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect(),px=(e.clientX-rect.left)*width/rect.width;
    const i=bins.findIndex(b=>px<=x(b.end));setCursor(Math.max(0,i===-1?bins.length-1:i));
  };
  return <section className="gc-market-activity" ref={ref} aria-label="Реальные сделки за период">
    <div className="gc-market-activity-heading"><h3>Торговая активность</h3><span>За доступный период</span></div>
    <div className="gc-market-quotes gc-market-metrics" role="group" aria-label="Показатель объёма торгов">
      {ACTIVITY.map(a=><button type="button" className={`gc-market-quote${metric===a.key?' active':''}`} key={a.key} aria-pressed={metric===a.key} onClick={()=>{setMetric(a.key);setCursor(null)}}>
        <span>{a.label}</span><strong>{fmt(chart.activity[a.key])}{valid(chart.activity[a.key])&&<small> {a.unit}</small>}</strong>{a.key==='v'&&<UsdEquivalent value={chart.activity.v} rate={rate}/>}
      </button>)}
    </div>
    {!active||!values.length?<p className="ph-chart-empty">Нет надёжных данных об объёме за этот период.</p>:<>
      <div className="gc-market-volume-readout"><span>{fullTime.format(active.t)} – {fullTime.format(active.end)} UTC</span><b>{fmt(active[metric])}{valid(active[metric])?' '+chosen.unit:' · нет данных'}{metric==='v'&&<UsdEquivalent value={active.v} rate={rate} inline/>}</b></div>
      <div className="gc-price-chart-track" role="slider" aria-label={`Торговая активность: ${chosen.label}`} aria-valuemin={1} aria-valuemax={bins.length} aria-valuenow={idx+1}
        aria-valuetext={`${fullTime.format(active.t)} UTC, ${fmt(active[metric])} ${chosen.unit}`} tabIndex={0} onKeyDown={e=>keyboardPosition(e,idx,bins.length,setCursor)}>
        <svg className="gc-price-chart-svg ph-chart-svg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerMove={e=>{if(e.pointerType==='mouse')point(e)}} onPointerDown={point}>
          {[0,max/2,max].filter((v,i,a)=>a.indexOf(v)===i).map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} className="gc-price-chart-grid"/><text x={left-5} y={y(v)+4} textAnchor="end">{fmt(v)}</text></g>)}
          {bins.map((b,i)=>{const a=x(b.t),z=x(b.end),w=Math.max(1,z-a-2),v=b[metric];return <g key={b.t}>
            {valid(v)?v>0?<rect x={a+1} y={y(v)} width={w} height={bottom-y(v)} rx="2" className={`gc-market-bar${i===idx?' selected':''}`}/>:<line x1={a+1} x2={Math.max(a+2,z-1)} y1={bottom-1} y2={bottom-1} className="gc-market-zero"/>:
              <rect x={a+1} y={top} width={w} height={bottom-top} className="gc-market-missing"/>}
            {i===idx&&<line x1={(a+z)/2} x2={(a+z)/2} y1={top} y2={bottom} className="gc-price-chart-guide"/>}
          </g>})}
          {[0,.5,1].map(r=>{const t=bins[0].t+r*(bins.at(-1)!.end-bins[0].t);return <text key={r} x={x(t)} y={bottom+18} textAnchor={r===0?'start':r===1?'end':'middle'}>{bins.at(-1)!.end-bins[0].t<=24*3600000?shortTime.format(t):dateFormat.format(t)}</text>})}
        </svg>
      </div>
      <p className="gc-price-chart-note">Разница накопительных счётчиков реальных сделок по времени фиксации. Серые области — недоступные данные; ноль означает отсутствие изменений.</p>
    </>}
  </section>;
}
export default function RefPriceChart({chart,rate=null}:{chart:MarketChartData;rate?:FarmFx|null}){
  if(!chart.points.length)return <p className="ph-chart-empty">Нет сохранённых данных для этого предмета за выбранный период.</p>;
  const partial=chart.startAt!==null&&chart.requestedAt!==null&&chart.startAt-chart.requestedAt>60000;
  return <div className="gc-market-analytics">
    {partial&&<p className="gc-market-coverage">Неполная история: данные с {fullTime.format(chart.startAt!)} UTC. Итоги только за доступную часть периода.</p>}
    {chart.endAt!==null&&<p className="gc-market-asof">Последний успешный сбор: {fullTime.format(chart.endAt)} UTC</p>}
    {rate&&<p className="gc-market-asof gc-market-current-fx">1 FLOWER ≈ {formatMarketRate(rate)} · текущий курс ({fullTime.format(Date.parse(rate.capturedAt))} UTC)</p>}
    <PricePlot chart={chart} rate={rate}/><TradingActivity chart={chart} rate={rate}/>
  </div>;
}
