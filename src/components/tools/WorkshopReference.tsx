import {useEffect,useMemo,useState} from 'react';
import {useFarmCalculator} from '../FarmCalculatorContext';
import SflItemIcon from '../SflItemIcon';
import {workshopPlan,type WorkshopCategory,type WorkshopItem,type WorkshopResult,type WorkshopVariant} from '../../lib/workshop';
import {PUBLISHED_WORKSHOP_SOURCE,PUBLISHED_WORKSHOP_CROSSCHECK} from '../../lib/workshop-published';
import './WorkshopReference.css';

const groups:([WorkshopCategory|'all',string])[]=[['all','Все'],['materials','Материалы'],['dolls','Куклы'],['beds','Кровати'],['bears','Игрушки']];
const fmt=(n:number|null)=>n===null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:4});
function Money({amount,lower=false}:{amount:number|null;lower?:boolean}){
 return amount===null?<>—</>:<span className="workshop-money">{lower?'≥ ':''}{fmt(amount)}<img src="/sprites/icons/flower_token.webp" alt="FLOWER" width="17" height="17"/></span>;
}
const timeLabel=(t:number)=>t===0?'Мгновенно':t>=3600000?fmt(t/3600000)+' ч':fmt(t/60000)+' мин';
const dateLabel=(s:string)=>new Date(s).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'})+' UTC';
const sourceTitle=(v:WorkshopVariant)=>v.source==='farm'?'Открыт на ферме':v.source==='community'?'Найден у сообщества':v.slots?'Опубликованная схема':'Состав из справочника';
const recipeStatus=(r:WorkshopItem)=>r.discovered?'Открыт':r.variants.some(v=>v.slots)?'Известен':r.variants.length?'Есть состав':'Неизвестен';
export default function WorkshopReference(){
 const ctx=useFarmCalculator(),farmMode=ctx?.selection.mode==='farm'&&!!ctx.selection.id,id=farmMode?ctx?.selection.id:null;
 const stamp=ctx?.snapshot?.id===id?ctx.snapshot?.capturedAt:null;
 const [result,setResult]=useState<WorkshopResult|null>(null),[error,setError]=useState(false),[reload,setReload]=useState(0);
 const [search,setSearch]=useState(''),[category,setCategory]=useState<WorkshopCategory|'all'>('all'),[knownOnly,setKnownOnly]=useState(false),[ownOnly,setOwnOnly]=useState(false);
 const [selected,setSelected]=useState('Doll'),[variant,setVariant]=useState(0),[qty,setQty]=useState(1);
 useEffect(()=>{
  setResult(null);setError(false);if(id&&!stamp)return;
  const controller=new AbortController();
  const url=id?'/api/farm-profile.json?'+new URLSearchParams({id,view:'workshop'}):'/api/workshop.json';
  fetch(url,{signal:controller.signal,cache:id?'no-store':'default'}).then(async r=>{if(!r.ok||r.status===202)throw Error('load');return r.json() as Promise<WorkshopResult>}).then(d=>{if(!controller.signal.aborted&&Array.isArray(d.recipes)&&d.id===(id??null))setResult(d);else if(!controller.signal.aborted)setError(true)}).catch(()=>{if(!controller.signal.aborted)setError(true)});
  return()=>controller.abort();
 },[id,stamp,reload]);
 const data=result?.id===(id??null)?result:null;
 const recipes=data?.recipes??[];
 const filtered=useMemo(()=>recipes.filter(r=>(category==='all'||r.category===category)&&(!knownOnly||r.variants.length>0)&&(!id||!ownOnly||r.discovered)&&r.name.toLowerCase().includes(search.trim().toLowerCase())),[recipes,category,knownOnly,ownOnly,id,search]);
 const active=filtered.find(r=>r.name===selected)??filtered[0];
 useEffect(()=>{setVariant(0);setQty(1)},[active?.name]);
 const v=active?.variants[variant]??active?.variants[0],plan=v?workshopPlan(v,qty):null;
 return <section className="workshop-root" aria-label="Мастерская">
  <header className="workshop-header"><div><h3><SflItemIcon name="Crafting Box" size={32}/> Мастерская</h3><p>Куклы, материалы, кровати и игрушки. Точный рецепт из открытых игровых схем.</p></div>{data&&<div className="workshop-count"><strong>{data.known}/{recipes.length}</strong><span>Известные рецепты</span>{id&&<small>Схемы в снимке: {recipes.filter(r=>r.discovered).length}</small>}</div>}</header>
  {id&&data&&<div className="workshop-farm"><strong>{ctx?.snapshot?.name??'Ферма'} #{id}</strong> · <span>Снимок {data.capturedAt?dateLabel(data.capturedAt):'—'}</span>{data.built===false&&<span className="workshop-warning">Crafting Box не установлен.</span>}</div>}
  {error?<div className="workshop-empty">Не удалось загрузить рецепты. <button type="button" onClick={()=>setReload(n=>n+1)}>Повторить</button></div>:!data?<div className="workshop-empty" role="status">{ctx?.message||'Загружаем рецепты и цены…'}</div>:<>
   {!data.communityAvailable&&<p className="workshop-warning">Схемы сообщества временно недоступны. Показываем только доступные данные.</p>}
   <div className="workshop-toolbar"><div className="workshop-tabs" role="group" aria-label="Вид предметов">{groups.map(([k,label])=><button key={k} type="button" aria-pressed={category===k} onClick={()=>setCategory(k)}>{label}</button>)}</div><input value={search} onChange={e=>setSearch(e.target.value)} aria-label="Поиск рецепта" placeholder="Например, Pig Doll"/></div>
   <div className="workshop-filters"><label><input type="checkbox" checked={knownOnly} onChange={e=>setKnownOnly(e.target.checked)}/> Только известные</label>{id&&<label><input type="checkbox" checked={ownOnly} onChange={e=>setOwnOnly(e.target.checked)}/> Из снимка фермы</label>}<span>{filtered.length} предметов</span></div>
   <div className="workshop-layout">
    <div className="workshop-list" role="group" aria-label="Рецепты">{filtered.map(r=><button type="button" key={r.name} aria-pressed={active?.name===r.name} onClick={()=>{setSelected(r.name);setVariant(0);setQty(1)}} className="workshop-list-item"><SflItemIcon name={r.name} kind="inventory" size={31}/><span><b>{r.name}</b><small className={r.discovered?'workshop-good':''}>{recipeStatus(r)}{!r.available?' · другая глава':''}</small></span></button>)}</div>
    {!active?<div className="workshop-empty">Ничего не найдено.</div>:<article className="workshop-detail">
     <div className="workshop-detail-head"><SflItemIcon name={active.name} kind="inventory" size={46}/><div><h4>{active.name}</h4><small>{timeLabel(active.time)} · базовое время{active.chapter?' · '+active.chapter:''}</small></div>{id&&active.stock!==null&&<span className="workshop-owned">В наличии: {fmt(active.stock)}</span>}</div>
     {!active.available&&<div className="workshop-warning">Этот предмет относится к другой главе. Сейчас крафт недоступен.</div>}
     {!v||!plan?<div className="workshop-empty"><strong>Рецепт пока неизвестен</strong><p>В коде игры есть название и время, но нет расположения ингредиентов. Схему не угадываем.</p></div>:<>
      <div className="workshop-controls"><div><span className={'workshop-source '+(v.source==='farm'?'workshop-good':'')}>{sourceTitle(v)}</span>{v.source==='community'&&<small> · {v.count} кэшированных ферм</small>}</div>{active.variants.length>1&&<label>Схема <select value={active.variants.indexOf(v)} onChange={e=>setVariant(Number(e.target.value))}>{active.variants.map((row,i)=><option key={i} value={i}>{sourceTitle(row)}{row.count?' ('+row.count+')':''}</option>)}</select></label>}<label>Количество <input type="number" min={1} max={999} value={qty} onChange={e=>setQty(Math.max(1,Math.min(999,Math.floor(Number(e.target.value))||1)))}/></label></div>
      {active.variantCount>active.variants.length&&<small className="workshop-muted">Показаны 12 наиболее частых схем с приоритетом личной.</small>}
      {v.source!=='farm'&&id&&<small className="workshop-muted">На выбранной ферме эта схема пока не подтверждена.</small>}
      <div className="workshop-recipe">
       {v.slots?<div className="workshop-grid" aria-label="Сетка крафта 3 на 3">{v.slots.map((part,i)=><div className={'workshop-slot'+(part?' filled':'')} key={i} title={part?part.name:'Пустая клетка'} aria-label={'Клетка '+(i+1)+': '+(part?.name??'пусто')}>{part&&<SflItemIcon name={part.name} kind={part.kind} size={42}/>}</div>)}</div>:<div className="workshop-unknown-grid"><strong>Расположение неизвестно</strong><small>Показан опубликованный состав, не подтверждённая сетка.</small></div>}
       <div className="workshop-ingredient-list"><div className="workshop-subhead">Ингредиенты{qty>1?' на '+qty+' шт.':''}</div>{plan.parts.map(p=><div className="workshop-ingredient" key={p.key}><SflItemIcon name={p.name} kind={p.kind} size={25}/><div><b>{fmt(p.need)} × {p.name}</b>{id&&<small className={p.missing===null?'':p.missing>0?'workshop-bad':'workshop-good'}>{p.available===null?'Остаток неизвестен':'Есть '+fmt(p.available)+(p.missing!>0?' · нужно ещё '+fmt(p.missing):'')}</small>}</div><span><Money amount={p.unitCost===null?null:p.unitCost*p.need}/></span></div>)}</div>
      </div>
      <div className="workshop-metrics"><div><small>Себестоимость за {qty} шт.</small><strong><Money amount={plan.cost??plan.knownCost} lower={plan.cost===null&&plan.knownCost!==null}/></strong></div>{id&&<div><small>Хватает на</small><strong>{plan.max===null?'—':fmt(plan.max)+' шт.'}</strong><span className="workshop-muted">по ресурсам</span></div>}{id&&<div><small>Недостающее</small><strong><Money amount={plan.missingCost}/></strong></div>}{active.marketPrice!==null&&<div><small>Купить готовое</small><strong><Money amount={active.marketPrice*qty}/></strong></div>}</div>
      {plan.cost===null&&<small className="workshop-warning">Не все ингредиенты имеют надёжную цену. ≥ — известный минимум.</small>}
      <details className="workshop-method"><summary>Подробности расчёта</summary><p>Покупка по текущему floor или расчёт производства непродаваемого ингредиента. Неподтверждённая цена не заменяется нулём. Остатки взяты из снимка; размещённые и надетые предметы вычтены. «Хватает на» не учитывает очередь, доступ к мастерской и ограничения игры. Время базовое, без бустов.</p>{v.source==='published'&&<p>Схема опубликована сообществом; не подтверждена снимком выбранной фермы. <a href={PUBLISHED_WORKSHOP_SOURCE} target="_blank" rel="noreferrer">Источник схем</a> · <a href={PUBLISHED_WORKSHOP_CROSSCHECK} target="_blank" rel="noreferrer">Сверка 45 схем</a>. Проверено 01.01.2027.</p>}{plan.parts.some(p=>p.note)&&<ul>{plan.parts.filter(p=>p.note).map(p=><li key={p.key}>{p.name}: {p.note}</li>)}</ul>}<p>Цены: {dateLabel(data.pricedAt)}</p></details>
     </>}
    </article>}
   </div>
  </>}
 </section>;
}
