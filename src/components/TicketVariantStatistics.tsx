import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {GAME_SEASONS,ticketVariantFrequency,type TicketVariantStats,type TicketVariant} from '../lib/delivery-variants';
import type {SeasonName} from '../lib/baitCosts';
import {NPC_PORTRAITS} from '../lib/npc-portraits.generated';
import SflItemIcon from './SflItemIcon';
import './TicketVariantStatistics.css';

const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
const percent=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';
const date=(v:string)=>new Date(v).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const npcName=(npc:string)=>npc==="pumpkin' pete"?'Pumpkin Pete':npc.split(/\s+/).map(s=>s.slice(0,1).toUpperCase()+s.slice(1)).join(' ');
const seasonLabels:Record<SeasonName,string>={spring:'Весна',summer:'Лето',autumn:'Осень',winter:'Зима'};
function Portrait({npc}:{npc:string}){
 const file=Object.hasOwn(NPC_PORTRAITS,npc)?NPC_PORTRAITS[npc]:null;
 return <span className="da-npc-portrait da-npc-portrait-sm" aria-hidden="true">{file?<img src={'/sprites/npcs/'+file+'.webp'} alt="" loading="lazy"/>:npcName(npc).slice(0,1)}</span>;
}
function VariantGroup({npc,rows,season,selected}:{npc:string;rows:TicketVariant[];season:SeasonName|'all';selected:boolean}){
 const [limit,setLimit]=useState(12),[open,setOpen]=useState(selected);
 const dates=rows.flatMap(r=>r.dates),covered=new Set(dates.map(d=>d.day)).size;
 const seasonCoverage=Object.fromEntries(GAME_SEASONS.map(s=>[s,new Set(dates.filter(d=>d.season===s).map(d=>d.day)).size])) as Record<SeasonName,number>;
 return <details className="tv-npc" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><span className="da-npc-name"><Portrait npc={npc}/><strong>{npcName(npc)}</strong></span><span className="tv-npc-count"><b>{covered} дн.</b> <span>· {rows.length} вариантов</span></span></summary>
  <div className="tv-list">{rows.slice(0,limit).map(r=>{
   const f=ticketVariantFrequency(r.dates,covered);
   return <article className="tv-variant" key={JSON.stringify([r.items,r.base])}>
    <div className="da-items">{Object.entries(r.items).map(([name,n])=><span key={name}><SflItemIcon name={name} size={19}/><b>{fmt(n)}</b> {name}</span>)}</div>
    <div className="tv-metrics">
     <div><small>Основной вариант</small><strong className="tv-primary-percent">{percent(f.mainPercent)}</strong><small>{f.main} из {covered} дн.</small></div>
     <div><small>Встречался</small><strong>{percent(f.seenPercent)}</strong><small>{f.seen} из {covered} дн.</small></div>
    </div>
    {season==='all'&&<div className="tv-season-shares" aria-label="Частота основного варианта по сезонам"><span>По сезонам:</span>{GAME_SEASONS.filter(s=>seasonCoverage[s]>0).map(s=>{
     const x=ticketVariantFrequency(r.dates.filter(d=>d.season===s),seasonCoverage[s]);
     return <span className={'tv-season-chip tv-season-'+s} key={s} title={'Основной: '+x.main+' из '+x.coveredDays+' дн.; встречался: '+percent(x.seenPercent)}>{seasonLabels[s]} <b>{percent(x.mainPercent)}</b></span>;
    })}</div>}
   </article>;
  })}</div>
  {limit<rows.length&&<button type="button" className="da-more tv-more" onClick={()=>setLimit(n=>n+12)}>Показать ещё {Math.min(12,rows.length-limit)}</button>}
 </details>;
}
export default function TicketVariantStatistics({navigation,onEconomy}:{navigation:ReactNode;onEconomy:()=>void}){
 const [data,setData]=useState<TicketVariantStats|null>(null),[error,setError]=useState(false),[reload,reloadData]=useState(0),[npc,setNpc]=useState('all'),[season,setSeason]=useState<SeasonName|'all'>('all');
 useEffect(()=>{const c=new AbortController();setError(false);fetch('/api/deliveries/variants.json?v=2',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error('fetch');const d=await r.json();if(!Array.isArray(d.variants)||!Number.isFinite(d.daysCovered))throw Error('shape');return d as TicketVariantStats;}).then(d=>{if(!c.signal.aborted)setData(d)}).catch(()=>{if(!c.signal.aborted)setError(true)});return()=>c.abort();},[reload]);
 const filtered=useMemo(()=>(data?.variants??[]).map(r=>({...r,dates:r.dates.filter(d=>season==='all'||d.season===season)})).filter(r=>r.dates.length>0),[data,season]);
 const groups=useMemo(()=>{const g=new Map<string,TicketVariant[]>();for(const r of filtered){const a=g.get(r.npc)??[];a.push(r);g.set(r.npc,a);}for(const a of g.values())a.sort((x,y)=>y.dates.filter(d=>d.typical).length-x.dates.filter(d=>d.typical).length||y.dates.length-x.dates.length);return [...g.entries()].sort(([a],[b])=>npcName(a).localeCompare(npcName(b)));},[filtered]);
 const shown=groups.filter(([name])=>npc==='all'||npc===name),shownRows=shown.flatMap(([,rows])=>rows);
 const covered=new Set(shownRows.flatMap(r=>r.dates.map(d=>d.day))).size;
 return <section className="da-root tv-root" aria-label="Статистика вариантов доставок">
  <header className="tv-head"><div><h3>Доставки за билеты</h3><span>Варианты заказов NPC по сезонам</span></div><button type="button" className="da-more" onClick={onEconomy}>Экономика</button></header>
  {navigation}
  {error?<div className="da-empty">Не удалось загрузить варианты. <button onClick={()=>reloadData(n=>n+1)}>Повторить</button></div>:!data?<div className="da-empty" role="status">Загружаем варианты доставок…</div>:<>
   <div className="tv-summary"><div><small>Дней с данными</small><strong>{covered}</strong></div><div><small>Вариантов</small><strong>{fmt(shownRows.length)}</strong></div><div><small>NPC</small><strong>{shown.length}</strong></div></div>
   <small className="tv-note">Архив текущей главы{data.since&&data.latest?' · '+date(data.since)+' – '+date(data.latest):''}. Частота по дням с данными выбранного NPC.</small>
   <details className="pd-help"><summary>Как считаем частоту</summary><p>Процент = число дней с вариантом / число UTC-дней с данными этого NPC в выбранном сезоне (или во всех сезонах). «Основной вариант» — самый частый открытый заказ на последнем снимке NPC за день; проценты по сезонам относятся к основному варианту. «Встречался» учитывает и другие корзины, поэтому сумма этих долей может быть больше 100%. Заказ мог оставаться у игроков с прошлого дня. Это историческая частота, а не вероятность будущей доставки. Сезоны определяются по недельному игровому циклу UTC.</p></details>
   <div className="tv-filters"><label className="tv-filter">Сезон <select value={season} onChange={e=>{setSeason(e.target.value as SeasonName|'all');setNpc('all')}}><option value="all">Все сезоны</option>{GAME_SEASONS.map(s=><option key={s} value={s}>{seasonLabels[s]}</option>)}</select></label><label className="tv-filter">NPC <select value={npc} onChange={e=>setNpc(e.target.value)}><option value="all">Все NPC</option>{groups.map(([name])=><option key={name} value={name}>{npcName(name)}</option>)}</select></label></div>
   {shown.length?<div className="tv-groups">{shown.map(([name,rows])=><VariantGroup key={name+':'+npc+':'+season} npc={name} rows={rows} season={season} selected={npc!=='all'}/>)}</div>:<div className="da-empty">Пока нет сохранённых вариантов для этого сезона.</div>}
  </>}
 </section>;
}
