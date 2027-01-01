import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {GAME_SEASONS,ticketVariantFrequency,type TicketVariantStats,type TicketVariant,type TicketNpcCost} from '../lib/delivery-variants';
import type {SeasonName} from '../lib/baitCosts';
import {NPC_PORTRAITS} from '../lib/npc-portraits.generated';
import SflItemIcon from './SflItemIcon';
import './TicketVariantStatistics.css';

const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
const percent=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';
const date=(v:string)=>new Date(v).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const npcName=(npc:string)=>npc==="pumpkin' pete"?'Pumpkin Pete':npc.split(/\s+/).map(s=>s.slice(0,1).toUpperCase()+s.slice(1)).join(' ');
const seasonLabels:Record<SeasonName,string>={spring:'Весна',summer:'Лето',autumn:'Осень',winter:'Зима'};
const variantCount=(n:number)=>{const form=new Intl.PluralRules('ru').select(n);return n+' '+(form==='one'?'вариант':form==='few'?'варианта':'вариантов');};
function Portrait({npc}:{npc:string}){
 const file=Object.hasOwn(NPC_PORTRAITS,npc)?NPC_PORTRAITS[npc]:null;
 return <span className="da-npc-portrait da-npc-portrait-sm" aria-hidden="true">{file?<img src={'/sprites/npcs/'+file+'.webp'} alt="" loading="lazy"/>:npcName(npc).slice(0,1)}</span>;
}

function AverageCost({cost,variant=false}:{cost:TicketNpcCost|undefined;variant?:boolean}){
 const value=cost?.avgCost??null;
 const partial=cost&&cost.pricedDays<cost.coveredDays;
 const title=cost?((variant?'Средняя стоимость варианта: ':'Средняя стоимость основного заказа: ')+(value===null?'нет оценки':fmt(value)+' FLOWER')+' · '+cost.pricedDays+' из '+cost.coveredDays+' дней с полной оценкой'+(cost.missingResources?.length?' · Не хватает цены: '+cost.missingResources.join(', '):'')):'Исторические цены недоступны';
 return <span className={variant?"tv-average tv-variant-cost":"tv-average"} title={title} aria-label={title}>
  <small>{partial&&value!==null?'Средняя по оценённым':variant?'Стоимость':'Ср. стоимость'}</small>
  <strong>{value===null?'—':<><span>≈ {fmt(value)}</span><img src="/sprites/icons/flower_token.webp" alt="FLOWER" width={17} height={17}/></>}</strong>
 </span>;
}
function VariantGroup({npc,rows,cost}:{npc:string;rows:TicketVariant[];cost:TicketNpcCost|undefined}){
 const [limit,setLimit]=useState(12);
 const dates=rows.flatMap(r=>r.dates),covered=new Set(dates.map(d=>d.day)).size;
 const seasonCoverage=Object.fromEntries(GAME_SEASONS.map(s=>[s,new Set(dates.filter(d=>d.season===s).map(d=>d.day)).size])) as Record<SeasonName,number>;
 return <details className="tv-npc">
  <summary><span className="da-npc-name"><Portrait npc={npc}/><span className="tv-npc-identity"><strong>{npcName(npc)}</strong><small className="tv-npc-count">{variantCount(rows.length)}</small></span></span><AverageCost cost={cost}/></summary>
  <div className="tv-list">{rows.slice(0,limit).map(r=>{
   const f=ticketVariantFrequency(r.dates,covered);
   return <article className="tv-variant" key={JSON.stringify([r.items,r.base])}>
    <div className="da-items">{Object.entries(r.items).map(([name,n])=><span key={name}><SflItemIcon name={name} size={19}/><b>{fmt(n)}</b> {name}</span>)}</div>
    <div className="tv-variant-metrics">
     <AverageCost cost={r.cost} variant/>
     <div className="tv-metrics" title={f.main+' из '+covered+' дн.'}><small>Частота<span className="tv-frequency-compact"> · {f.main}/{covered}</span></small><strong className="tv-primary-percent">{percent(f.mainPercent)}</strong><small className="tv-frequency-detail">{f.main} из {covered} дн.</small></div>
    </div>
    <div className="tv-season-shares" aria-label="Частота по сезонам"><span className="tv-season-heading">По сезонам:</span>{GAME_SEASONS.filter(s=>seasonCoverage[s]>0).map(s=>{
     const x=ticketVariantFrequency(r.dates.filter(d=>d.season===s),seasonCoverage[s]);
     return <span className={'tv-season-chip tv-season-'+s} key={s} title={x.main+' из '+x.coveredDays+' дн.'}><img src={'/sprites/icons/'+s+'.webp'} alt="" width={16} height={16} loading="lazy"/><span className="tv-season-label">{seasonLabels[s]}</span><b>{percent(x.mainPercent)}</b></span>;
    })}</div>
   </article>;
  })}</div>
  {limit<rows.length&&<button type="button" className="da-more tv-more" onClick={()=>setLimit(n=>n+12)}>Показать ещё {Math.min(12,rows.length-limit)}</button>}
 </details>;
}
export default function TicketVariantStatistics({navigation,onEconomy}:{navigation:ReactNode;onEconomy:()=>void}){
 const [data,setData]=useState<TicketVariantStats|null>(null),[error,setError]=useState(false),[reload,reloadData]=useState(0);
 useEffect(()=>{const c=new AbortController();setError(false);fetch('/api/deliveries/variants.json?v=5',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error('fetch');const d=await r.json();if(!Array.isArray(d.variants)||!Number.isFinite(d.daysCovered))throw Error('shape');return d as TicketVariantStats;}).then(d=>{if(!c.signal.aborted)setData(d)}).catch(()=>{if(!c.signal.aborted)setError(true)});return()=>c.abort();},[reload]);
 const filtered=useMemo(()=>(data?.variants??[]).map(r=>({...r,dates:r.dates.filter(d=>d.typical)})).filter(r=>r.dates.length>0),[data]);
 const groups=useMemo(()=>{const g=new Map<string,TicketVariant[]>();for(const r of filtered){const a=g.get(r.npc)??[];a.push(r);g.set(r.npc,a);}for(const a of g.values())a.sort((x,y)=>y.dates.length-x.dates.length);return [...g.entries()].sort(([a],[b])=>npcName(a).localeCompare(npcName(b)));},[filtered]);
 return <section className="da-root tv-root" aria-label="Статистика вариантов доставок">
  <header className="tv-head"><div><h3>Доставки за билеты</h3><span>Варианты заказов NPC по сезонам</span></div><button type="button" className="da-more" onClick={onEconomy}>Экономика</button></header>
  {navigation}
  {error?<div className="da-empty">Не удалось загрузить варианты. <button onClick={()=>reloadData(n=>n+1)}>Повторить</button></div>:!data?<div className="da-empty" role="status">Загружаем варианты доставок…</div>:<>
   <small className="tv-note">Архив текущей главы{data.since&&data.latest?' · '+date(data.since)+' – '+date(data.latest):''}</small>
   <details className="pd-help"><summary>Как считаем частоту и стоимость</summary><p>Частота = число дней, когда набор ресурсов был самым распространённым открытым заказом NPC на последнем снимке дня, / число дней с данными NPC за соответствующий сезон или весь период. Один день — один основной заказ. Это историческая частота, а не вероятность будущей доставки. Сезоны определяются по недельному игровому циклу UTC.</p><p>Средняя стоимость — оценка покупки, производства или эквивалента продажи NPC за монеты по историческим ценам на момент снимка, без личных бонусов. Каждый день имеет одинаковый вес. Цена варианта — средняя стоимость только за дни, когда этот вариант был основным. Дни без полной оценки пропускаем и помечаем среднее как «по оценённым»; неизвестные цены не считаем нулевыми.</p></details>
   {groups.length?<div className="tv-groups">{groups.map(([name,rows])=><VariantGroup key={name} npc={name} rows={rows} cost={data.npcCosts?.[name]}/>)}</div>:<div className="da-empty">Пока нет сохранённых вариантов.</div>}
  </>}
 </section>;
}
