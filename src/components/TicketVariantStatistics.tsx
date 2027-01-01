import {useEffect,useMemo,useState,type ReactNode} from 'react';
import type {TicketVariantStats,TicketVariant} from '../lib/delivery-variants';
import {NPC_PORTRAITS} from '../lib/npc-portraits.generated';
import SflItemIcon from './SflItemIcon';
import './TicketVariantStatistics.css';

const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
const date=(v:string)=>new Date(v).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const npcName=(npc:string)=>npc==="pumpkin' pete"?'Pumpkin Pete':npc.split(/\s+/).map(s=>s.slice(0,1).toUpperCase()+s.slice(1)).join(' ');
function Portrait({npc}:{npc:string}){
 const file=Object.hasOwn(NPC_PORTRAITS,npc)?NPC_PORTRAITS[npc]:null;
 return <span className="da-npc-portrait da-npc-portrait-sm" aria-hidden="true">{file?<img src={'/sprites/npcs/'+file+'.webp'} alt="" loading="lazy"/>:npcName(npc).slice(0,1)}</span>;
}
function VariantGroup({npc,rows,ticket,selected}:{npc:string;rows:TicketVariant[];ticket:string|null;selected:boolean}){
 const [limit,setLimit]=useState(12),[open,setOpen]=useState(selected);
 const total=rows.reduce((n,r)=>n+(r.count??0),0),known=rows.some(r=>r.count!==null);
 return <details className="tv-npc" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><span className="da-npc-name"><Portrait npc={npc}/><strong>{npcName(npc)}</strong></span><span className="tv-npc-count"><b>{known?fmt(total):'—'}</b> заказов <span>· {rows.length} вариантов</span></span></summary>
  <div className="tv-list">{rows.slice(0,limit).map(r=><article className="tv-variant" key={JSON.stringify([r.items,r.base])}>
   <div className="da-items">{Object.entries(r.items).map(([name,n])=><span key={name}><SflItemIcon name={name} size={19}/><b>{fmt(n)}</b> {name}</span>)}</div>
   <div className="tv-metrics">
    <div><small>Заказов</small><strong>{r.count===null?'—':fmt(r.count)}</strong>{r.completed!==null&&r.completed>0&&<small>Сдано: {fmt(r.completed)}</small>}</div>
    <div><small>Награда без бонусов</small><strong className="tv-reward">{ticket&&<SflItemIcon name={ticket} size={19}/>} {fmt(r.base)}</strong></div>
    <div><small>Типичный заказ</small><strong>{r.typicalDays?fmt(r.typicalDays)+' дн.':'—'}</strong>{r.lastTypical&&<small>{date(r.lastTypical)}</small>}</div>
   </div>
  </article>)}</div>
  {limit<rows.length&&<button type="button" className="da-more tv-more" onClick={()=>setLimit(n=>n+12)}>Показать ещё {Math.min(12,rows.length-limit)}</button>}
 </details>;
}
export default function TicketVariantStatistics({navigation,onEconomy}:{navigation:ReactNode;onEconomy:()=>void}){
 const [data,setData]=useState<TicketVariantStats|null>(null),[error,setError]=useState(false),[reload,reloadData]=useState(0),[npc,setNpc]=useState('all');
 useEffect(()=>{const c=new AbortController();setError(false);fetch('/api/deliveries/variants.json',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error('fetch');const d=await r.json();if(!Array.isArray(d.variants)||!Number.isFinite(d.total))throw Error('shape');return d as TicketVariantStats;}).then(d=>{if(!c.signal.aborted)setData(d)}).catch(()=>{if(!c.signal.aborted)setError(true)});return()=>c.abort();},[reload]);
 const groups=useMemo(()=>{const g=new Map<string,TicketVariant[]>();for(const r of data?.variants??[]){const a=g.get(r.npc)??[];a.push(r);g.set(r.npc,a);}return [...g.entries()].sort(([a],[b])=>npcName(a).localeCompare(npcName(b)));},[data]);
 return <section className="da-root tv-root" aria-label="Статистика вариантов доставок">
  <header className="tv-head"><div><h3>Доставки за билеты</h3><span>Варианты заказов NPC</span></div><button type="button" className="da-more" onClick={onEconomy}>Экономика</button></header>
  {navigation}
  {error?<div className="da-empty">Не удалось загрузить варианты. <button onClick={()=>reloadData(n=>n+1)}>Повторить</button></div>:!data?<div className="da-empty" role="status">Загружаем варианты доставок…</div>:<>
   <div className="tv-summary"><div><small>Найдено уникальных заказов</small><strong>{fmt(data.total)}</strong></div><div><small>Вариантов</small><strong>{fmt(data.variants.length)}</strong></div><div><small>NPC</small><strong>{groups.length}</strong></div></div>
   <small className="tv-note">{data.source==='archive'?'Архив уникальных заказов':'Только свежие снимки, архив недоступен'}{data.since?' · с '+date(data.since):''}{data.latest?' · снимок '+date(data.latest):''}. Не все фермы игры.</small>
   <details className="pd-help"><summary>Как считаем частоту</summary><p>Заказы: один идентификатор заказа на одной ферме учитывается один раз, даже если его видели в нескольких снимках. Считаем только заказы, сохранившиеся в кэше, включая те, которые уже были закрыты; «Сдано» — только явно подтверждённые сдачи. Сбор до 500 свежих ферм за проход из существующего кэша, окно {data.days} дней, без дополнительных запросов в игру. Старые данные не содержат ID всех заказов: «Типичный заказ» — число UTC-дней, когда этот вариант был самым частым у NPC. Эти дни не прибавляем к уникальным заказам. Прочерк означает отсутствие данных, не ноль.</p></details>
   <label className="tv-filter">NPC <select value={npc} onChange={e=>setNpc(e.target.value)}><option value="all">Все NPC</option>{groups.map(([name])=><option key={name} value={name}>{npcName(name)}</option>)}</select></label>
   {groups.length?<div className="tv-groups">{groups.filter(([name])=>npc==='all'||npc===name).map(([name,rows])=><VariantGroup key={name+':'+npc} npc={name} rows={rows} ticket={data.ticket} selected={npc!=='all'}/>)}</div>:<div className="da-empty">Пока нет сохранённых вариантов.</div>}
  </>}
 </section>;
}
