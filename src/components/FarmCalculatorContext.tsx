import {createContext,useContext,useEffect,useRef,useState,useId,type ReactNode,type Dispatch,type SetStateAction,type FormEvent} from 'react';
import {FARM_SELECTION_EVENT,readFarmSelection,saveFarmSelection,validFarmSelectionId,type FarmSelection,type FarmCalculatorSnapshot} from '../lib/farm-calculator-data';
import './FarmCalculatorContext.css';
type FarmContext={selection:FarmSelection;snapshot:FarmCalculatorSnapshot|null;busy:boolean;refreshing:boolean;message:string;choose:(id:string)=>void;mode:(mode:FarmSelection['mode'])=>void;refresh:()=>void;reset:()=>void;revision:number;values:Map<string,unknown>;update:(key:string,value:unknown)=>void};
const Context=createContext<FarmContext|null>(null);
export function useFarmCalculator(){return useContext(Context);}
export function FarmCalculatorProvider({children,live=false}:{children:ReactNode;live?:boolean}){
 const [selection,setSelection]=useState<FarmSelection>({id:'',mode:'manual'});
 const [snapshot,setSnapshot]=useState<FarmCalculatorSnapshot|null>(null),[busy,setBusy]=useState(false),[refreshing,setRefreshing]=useState(false),[message,setMessage]=useState(''),[loadRevision,setLoadRevision]=useState(0),[revision,setRevision]=useState(0);
 const values=useRef(new Map<string,unknown>()),refreshAbort=useRef<AbortController|null>(null);
 useEffect(()=>{
  const explicit=new URLSearchParams(location.search).get('farm');
  const initial=validFarmSelectionId(explicit)?{id:explicit,mode:'farm' as const}:readFarmSelection();
  if(validFarmSelectionId(explicit))saveFarmSelection(initial);
  setSelection(initial);
  const syncUrl=(s:FarmSelection)=>{const url=new URL(location.href);if(s.mode==='farm'&&s.id)url.searchParams.set('farm',s.id);else url.searchParams.delete('farm');history.replaceState(null,'',url);};
  syncUrl(initial);
  const sync=(e:Event)=>{const s=(e as CustomEvent<FarmSelection>).detail??readFarmSelection();setSelection(s);syncUrl(s);};
  const store=()=>{const s=readFarmSelection();setSelection(s);syncUrl(s);};
  window.addEventListener(FARM_SELECTION_EVENT,sync);window.addEventListener('storage',store);
  return()=>{window.removeEventListener(FARM_SELECTION_EVENT,sync);window.removeEventListener('storage',store);refreshAbort.current?.abort();};
 },[]);
 useEffect(()=>{
  const id=selection.id;if(!id||selection.mode!=='farm'){setBusy(false);return;}
  const c=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined,tries=0;
  setMessage('');setBusy(true);setSnapshot(s=>s?.id===id?s:null);
  async function load(){
   try{
    const r=await fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'calculator'}),{signal:c.signal});
    if(r.status===202&&tries++<7){timer=setTimeout(load,4000);return;}
    if(!r.ok||r.status===202)throw Error(r.status===429?'Лимит запросов, попробуйте позже.':'Снимок пока не получен.');
    const d=await r.json();if(c.signal.aborted)return;
    if(d.status!=='ready'||d.snapshot?.id!==id)throw Error('Неверные данные фермы.');
    for(const key of values.current.keys())if(key.startsWith('farm:')&&!key.startsWith('farm:'+id+':'+d.snapshot.capturedAt+':'))values.current.delete(key);
    setSnapshot(d.snapshot);setBusy(false);
   }catch(e){if(!c.signal.aborted){setMessage(e instanceof Error?e.message:'Не удалось получить ферму.');setBusy(false);}}
  }
  void load();return()=>{c.abort();if(timer)clearTimeout(timer);};
 },[selection.id,selection.mode,loadRevision]);
 // Interactive maps check the existing collector timestamp rather than
 // triggering a costly refresh on every dig. Only while the tab is visible.
 useEffect(()=>{
  if(!live||selection.mode!=='farm'||!snapshot||snapshot.id!==selection.id)return;
  const controller=new AbortController();let pending=false;
  async function check(){
   if(pending||document.visibilityState!=='visible'||refreshing||busy)return;
   pending=true;
   try{
    const r=await fetch('/api/farm-profile.json?'+new URLSearchParams({id:selection.id,view:'stamp'}),{signal:controller.signal});
    if(!r.ok||controller.signal.aborted)return;
    const d=await r.json();
    if(d.status==='ready'&&Date.parse(d.capturedAt)>Date.parse(snapshot!.capturedAt)&&!controller.signal.aborted)setLoadRevision(n=>n+1);
   }catch{/* manual refresh remains available */}finally{pending=false;}
  }
  const timer=setInterval(()=>void check(),30_000);
  const visibility=()=>{if(document.visibilityState==='visible')void check();};
  document.addEventListener('visibilitychange',visibility);
  return()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',visibility);};
 },[live,selection.mode,selection.id,snapshot?.capturedAt,busy,refreshing]);
 const change=(s:FarmSelection)=>{
  refreshAbort.current?.abort();setRefreshing(false);setMessage('');setSelection(s);saveFarmSelection(s);
  const url=new URL(location.href);if(s.mode==='farm'&&s.id)url.searchParams.set('farm',s.id);else url.searchParams.delete('farm');history.replaceState(null,'',url);
 };
 const choose=(id:string)=>{if(validFarmSelectionId(id))change({id,mode:'farm'});};
 const mode=(mode:FarmSelection['mode'])=>{if(mode==='manual'||selection.id)change({...selection,mode});};
 const refresh=async()=>{
  if(!snapshot||refreshing)return;const id=snapshot.id,c=new AbortController();refreshAbort.current=c;setRefreshing(true);setMessage('');
  try{
   const base='/api/farm-profile.json?id='+encodeURIComponent(id);
   const r=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:c.signal});
   const d=await r.json().catch(()=>({status:'unavailable'}));
   if(!r.ok)throw Error(r.status===429?'Лимит обновлений. Попробуйте позже.':'Обновление недоступно.');
   if(d.status==='fresh'){setMessage('Снимок обновлялся менее 5 минут назад.');setLoadRevision(v=>v+1);return;}
   setMessage('Запрос в очереди Collector…');
   for(let i=0;i<6;i++){
    await new Promise(resolve=>setTimeout(resolve,10000));if(c.signal.aborted)return;
    const r=await fetch(base+'&view=stamp',{signal:c.signal});if(r.status===429)break;
    const v=await r.json();if(r.ok&&Date.parse(v.capturedAt)>Date.parse(snapshot.capturedAt)){setLoadRevision(n=>n+1);setMessage('Снимок получен.');return;}
   }
   setMessage('Снимок ещё в очереди. Повторите проверку позже.');
  }catch(e){if(!c.signal.aborted)setMessage(e instanceof Error?e.message:'Не удалось обновить снимок.');}
  finally{if(!c.signal.aborted)setRefreshing(false);}
 };
 const reset=()=>{for(const key of values.current.keys())if(key.startsWith('farm:'))values.current.delete(key);setRevision(n=>n+1);};
 const update=(key:string,value:unknown)=>{values.current.set(key,value);setRevision(n=>n+1);};
 return <Context.Provider value={{selection,snapshot:snapshot?.id===selection.id?snapshot:null,busy,refreshing,message,choose,mode,refresh:()=>void refresh(),reset,revision,values:values.current,update}}>{children}</Context.Provider>;
}
/** Reuse the original calculator UI and formulas, with independent manual and
 * farm "what-if" parameters. Neither edits game data nor updates the farm. */
export function useFarmSetting<T>(key:string,initial:T,importer:(s:FarmCalculatorSnapshot)=>T):[T,Dispatch<SetStateAction<T>>]{
 const ctx=useContext(Context);
 const [manual,setManual]=useState<T>(initial);
 if(!ctx)return [manual,setManual];
 const farm=ctx.selection.mode==='farm'&&ctx.snapshot;
 const storeKey=farm?'farm:'+farm.id+':'+farm.capturedAt+':'+key:'manual:'+key;
 const value=ctx.values.has(storeKey)?ctx.values.get(storeKey) as T:farm?importer(farm):initial;
 const set:Dispatch<SetStateAction<T>>=(next)=>{const current=ctx.values.has(storeKey)?ctx.values.get(storeKey) as T:value;ctx.update(storeKey,typeof next==='function'?(next as (x:T)=>T)(current):next);};
 return [value,set];
}
export function FarmSettingsBar({supported=true,statusOnly=false}:{supported?:boolean;statusOnly?:boolean}){
 const ctx=useContext(Context);
 const [input,setInput]=useState(''),[error,setError]=useState(''),[expanded,setExpanded]=useState(false);
 const inputId=useId(),fieldsId=useId();
 useEffect(()=>{setInput(ctx?.selection.id??'')},[ctx?.selection.id]);
 if(!ctx)return null;
 const {selection,snapshot,busy,refreshing,message}=ctx;
 const hasFarm=selection.mode==='farm'&&!!snapshot;
 const captured=snapshot?new Date(snapshot.capturedAt).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC':null;
 const submit=(e:FormEvent)=>{e.preventDefault();const clean=input.trim().replace(/^#\s*/,'');if(!validFarmSelectionId(clean)){setError('Введите корректный Farm ID.');return;}setError('');ctx.choose(clean);};
 return <section className="gcf-config" aria-label="Режим расчётов">
  <div className="gcf-config-head"><div><p>Данные для расчёта</p><h3>{selection.mode==='farm'&&snapshot?snapshot.name+' · #'+snapshot.id:selection.mode==='farm'?'Ферма #'+selection.id:'Ручной режим'}</h3></div><div className="gcf-mode" role="group" aria-label="Режим"><button type="button" aria-pressed={selection.mode==='manual'} onClick={()=>ctx.mode('manual')}>Вручную</button><button type="button" aria-pressed={selection.mode==='farm'} disabled={!selection.id} onClick={()=>ctx.mode('farm')}>По ферме</button></div></div>
  <div className="gcf-mobile-summary"><small>{hasFarm?('Снимок: '+captured+' · Ур. '+(snapshot?.level??'—')):busy?'Загружаем настройки…':'Можно подставить ноды, бонусы и навыки по Farm ID.'}{hasFarm&&supported&&snapshot?.temporary.length?' · Без временных эффектов':''}</small><button type="button" className="gc-btn-secondary" aria-controls={fieldsId} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Свернуть':hasFarm?'Настройки фермы':'Выбрать ферму'}</button></div>
  <div className="gcf-config-fields" id={fieldsId} data-compact={!expanded&&!busy&&!(selection.mode==='farm'&&!snapshot)}>
  <form className="gcf-select" onSubmit={submit}><label htmlFor={inputId}>Farm ID</label><input id={inputId} inputMode="numeric" autoComplete="off" placeholder="Например, 62559" value={input} onChange={e=>{setInput(e.target.value);setError('')}} required/><button type="submit" className="gc-btn-secondary">Загрузить ферму</button>{selection.id&&<a href={'/codex/farms?id='+selection.id} className="gc-btn-secondary">Обзор фермы</a>}</form>
  {error&&<p role="alert" className="gcf-error">{error}</p>}
  {selection.mode==='farm'&&<div className="gcf-state" aria-busy={busy}><span>{busy?'Загружаем настройки…':snapshot?'Снимок: '+captured:'Нет снимка · пока используются ручные настройки'}</span>{snapshot&&<div><button type="button" className="gc-btn-secondary" disabled={busy||refreshing} onClick={ctx.refresh}>{refreshing?'Обновляем…':'Обновить снимок'}</button><button type="button" className="gc-btn-secondary" onClick={ctx.reset}>Сбросить к ферме</button></div>}</div>}
  {selection.mode==='farm'&&snapshot&&<p className="gcf-profile-note">Уровень {snapshot.level??'—'} · Участков {snapshot.land??'—'} · Навыков {Object.keys(snapshot.skills).length} · {snapshot.vip?'VIP':'Без VIP'}</p>}
  {selection.mode==='farm'&&snapshot&&<p className="gcf-note">{statusOnly?'Показано сохранённое состояние выбранной фермы.':supported?'Постоянные бонусы подставлены из снимка. Можно менять их для сравнения; реальные данные фермы не меняются. Временные усиления, локальные условия и расходники выбираются вручную.':'В этом разделе пока общий справочник, персональные значения не подставляются.'}{snapshot.temporary.length>0&&supported?' Есть временные эффекты: '+snapshot.temporary.slice(0,5).join(', ')+(snapshot.temporary.length>5?'…':'')+'.':''}</p>}
  </div>
  {message&&<p role="status">{message}</p>}
 </section>;
}
