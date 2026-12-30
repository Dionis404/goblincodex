import {createContext,useContext,useEffect,useRef,useState,useId,type ReactNode,type Dispatch,type SetStateAction,type FormEvent} from 'react';
import {FARM_SELECTION_EVENT,readFarmSelection,saveFarmSelection,publishFarmIdentity,validFarmSelectionId,type FarmSelection,type FarmCalculatorSnapshot} from '../lib/farm-calculator-data';
import {delayAbortable,FARM_REFRESH_POLL_MAX_MS,FARM_REFRESH_POLL_MIN_MS,newerSnapshot,retrySeconds,cooldownSeconds,refreshWaitLabel,diggingMapChanged,caveMapChanged,type FarmRefreshNotice,type FarmRefreshPurpose} from '../lib/farm-refresh';
import './FarmCalculatorContext.css';
type FarmContext={selection:FarmSelection;snapshot:FarmCalculatorSnapshot|null;busy:boolean;refreshing:boolean;message:string;refreshNotice:FarmRefreshNotice|null;choose:(id:string)=>void;mode:(mode:FarmSelection['mode'])=>void;refresh:()=>void;reset:()=>void;revision:number;values:Map<string,unknown>;update:(key:string,value:unknown)=>void};
const Context=createContext<FarmContext|null>(null);
export function useFarmCalculator(){return useContext(Context);}
export function FarmCalculatorProvider({children,live=false,refreshPurpose='normal',refreshMap='digging'}:{children:ReactNode;live?:boolean;refreshPurpose?:FarmRefreshPurpose;refreshMap?:'digging'|'cave'}){
 const [selection,setSelection]=useState<FarmSelection>({id:'',mode:'manual'});
 const [snapshot,setSnapshot]=useState<FarmCalculatorSnapshot|null>(null),[busy,setBusy]=useState(false),[refreshing,setRefreshing]=useState(false),[message,setMessage]=useState(''),[refreshNotice,setRefreshNotice]=useState<FarmRefreshNotice|null>(null),[loadRevision,setLoadRevision]=useState(0),[revision,setRevision]=useState(0);
 const values=useRef(new Map<string,unknown>()),refreshAbort=useRef<AbortController|null>(null),snapshotRef=useRef<FarmCalculatorSnapshot|null>(null);
 function installSnapshot(id:string,next:FarmCalculatorSnapshot){
  const previous=snapshotRef.current;
  if(previous?.id===id&&!newerSnapshot(next.capturedAt,previous.capturedAt)&&next.capturedAt!==previous.capturedAt)return;
  snapshotRef.current=next;publishFarmIdentity(next);
  const mapChanged=previous?.id===id?(refreshMap==='cave'?caveMapChanged(previous.cave,next.cave):diggingMapChanged(previous.digging,next.digging)):undefined;
  for(const key of values.current.keys())if(key.startsWith('farm:')&&!key.startsWith('farm:'+id+':'+next.capturedAt+':'))values.current.delete(key);
  setSnapshot(old=>old?.id===id&&!newerSnapshot(next.capturedAt,old.capturedAt)&&next.capturedAt!==old.capturedAt?old:next);
  // A later passive collector check can finish a request after the active
  // polling budget ended. Never claim completion on a timestamp alone.
  setRefreshNotice(old=>old?.baseline&&newerSnapshot(next.capturedAt,old.baseline)?{kind:'success',text:'Новый снимок получен. Данные обновлены.',baseline:next.capturedAt,mapChanged}:old);
 }
 async function fetchCalculator(id:string,signal:AbortSignal){
  const r=await fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'calculator'}),{signal,cache:'no-store'});
  const data=await r.json().catch(()=>({status:'unavailable'}));
  const next=data.status==='ready'&&data.snapshot?.id===id&&typeof data.snapshot.capturedAt==='string'&&Number.isFinite(Date.parse(data.snapshot.capturedAt))?data.snapshot as FarmCalculatorSnapshot:null;
  return {r,next};
 }
 useEffect(()=>{refreshAbort.current?.abort();refreshAbort.current=null;setRefreshing(false);setRefreshNotice(null);},[selection.id,selection.mode]);
 useEffect(()=>{setRefreshNotice(old=>old?.kind==='cooldown'?null:old);},[refreshPurpose]);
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
    const {r,next}=await fetchCalculator(id,c.signal);
    if(r.status===202&&tries++<7){timer=setTimeout(load,4000);return;}
    if(!r.ok||r.status===202)throw Error(r.status===429?'Лимит запросов, попробуйте позже.':'Снимок пока не получен.');
    if(c.signal.aborted)return;
    if(!next)throw Error('Неверные данные фермы.');
    installSnapshot(id,next);setBusy(false);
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
  refreshAbort.current?.abort();refreshAbort.current=null;setRefreshing(false);setMessage('');setRefreshNotice(null);setSelection(s);saveFarmSelection(s);
  const url=new URL(location.href);if(s.mode==='farm'&&s.id)url.searchParams.set('farm',s.id);else url.searchParams.delete('farm');history.replaceState(null,'',url);
 };
 const choose=(id:string)=>{if(validFarmSelectionId(id))change({id,mode:'farm'});};
 const mode=(mode:FarmSelection['mode'])=>{if(mode==='manual'||selection.id)change({...selection,mode});};
 const refresh=async()=>{
  if(!snapshot||busy||refreshAbort.current||refreshNotice?.retryAt&&refreshNotice.retryAt>Date.now())return;
  const id=snapshot.id,baseline=snapshot.capturedAt,c=new AbortController();refreshAbort.current=c;
  const base='/api/farm-profile.json?id='+encodeURIComponent(id);
  const notify=(kind:FarmRefreshNotice['kind'],text:string,retryAt?:number)=>{if(!c.signal.aborted)setRefreshNotice({kind,text,retryAt,baseline});};
  const getStamp=async()=>{const r=await fetch(base+'&view=stamp',{signal:c.signal,cache:'no-store'});const d=await r.json().catch(()=>({status:'unavailable'}));return {r,d};};
  const acceptNew=async()=>{
   const {r,next}=await fetchCalculator(id,c.signal);
   if(c.signal.aborted)return false;
   if(r.ok&&next&&newerSnapshot(next.capturedAt,baseline)){installSnapshot(id,next);return true;}
   return false;
  };
  const waitFrom=(r:Response,d:{retryAfter?:unknown},fallback:number)=>Math.max(1,retrySeconds(r.headers.get('Retry-After'))??retrySeconds(d.retryAfter)??fallback);
  setRefreshing(true);setMessage('');notify('checking','Проверяем последний снимок фермы…');
  try{
   // Check for a newer collector record first. This also invalidates the
   // site's profile cache, so refreshing a recently updated farm needn't
   // submit an unnecessary forced collection.
   let first:Awaited<ReturnType<typeof getStamp>>|null=null;
   try{first=await getStamp();}catch(e){if(c.signal.aborted)throw e;}
   if(first?.r.status===429){const seconds=waitFrom(first.r,first.d,60);notify('limited','Лимит проверок снимка. Карта пока не обновлена.',Date.now()+seconds*1000);return;}
   if(first?.r.ok&&newerSnapshot(first.d.capturedAt,baseline)){
    notify('checking','Найден новый снимок. Загружаем данные…');
    if(await acceptNew())return;
    // The full projection may still be calculating. Let passive checks
    // retry it rather than enqueueing a duplicate collector request.
    notify('waiting','Новый снимок найден, но данные ещё загружаются. Следующая проверка — автоматически.');return;
   }
   const r=await fetch(base+(refreshPurpose==='digging'?'&purpose=digging':''),{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:c.signal});
   const d=await r.json().catch(()=>({status:'unavailable'}));
   if(r.status===429){const seconds=waitFrom(r,d,60);notify('limited','Лимит запросов на обновление. Карта пока не обновлена.',Date.now()+seconds*1000);return;}
   if(r.status===409){
    // Stamp polling may have invalidated the site's already-opened cache.
    // Read the current snapshot before suggesting another manual request.
    if(await acceptNew())return;
    notify('error','Сайт не подтвердил открытый снимок. Последние данные проверены; попробуйте обновить ещё раз.');return;
   }
   if(!r.ok||!['fresh','refreshing'].includes(d.status))throw Error(d.reason==='not-found'?'Collector не нашёл ферму. Сохранённая карта не изменена.':'Collector не принял запрос. Сохранённая карта не изменена.');
   if(d.status==='fresh'){
    // A force request during the applicable cooldown cannot obtain new
    // game data. Still read the latest saved projection.
    if(await acceptNew())return;
    const stamp=typeof d.capturedAt==='string'?d.capturedAt:first?.r.ok&&typeof first.d.capturedAt==='string'?first.d.capturedAt:baseline;
    const seconds=Math.max(1,retrySeconds(d.retryAfter)??retrySeconds(r.headers.get('Retry-After'))??cooldownSeconds(stamp,Date.now(),refreshPurpose)??60);
    notify('cooldown','Последний снимок ещё свежий. Нового снимка пока нет.',Date.now()+seconds*1000);return;
   }
   const deadline=Date.now()+FARM_REFRESH_POLL_MAX_MS;
   const queuedUntil=Date.now()+Math.max(1,retrySeconds(d.retryAfter)??300)*1000;
   let wait=Math.max(FARM_REFRESH_POLL_MIN_MS,(retrySeconds(d.pollAfter)??10)*1000);
   notify('queue','Запрос принят Collector. Ожидаем новый снимок…');
   while(Date.now()<deadline&&!c.signal.aborted){
    await delayAbortable(Math.min(wait,Math.max(0,deadline-Date.now())),c.signal);
    if(Date.now()>=deadline)break;
    try{
     const check=await getStamp();
     if(check.r.status===429){
      const seconds=waitFrom(check.r,check.d,60);wait=seconds*1000;
      notify('queue','Запрос в очереди; достигнут лимит проверок. Следующая проверка через '+refreshWaitLabel(seconds)+'.');continue;
     }
     if(check.r.ok&&newerSnapshot(check.d.capturedAt,baseline)){
      notify('queue','Новый снимок найден. Загружаем данные…');
      if(await acceptNew())return;
     }
     notify('queue',check.r.ok?'Запрос в очереди. Нового снимка пока нет…':'Collector пока не ответил. Продолжаем проверку…');
    }catch(e){if(c.signal.aborted)throw e;notify('queue','Временно не удалось проверить снимок. Продолжаем ожидание…');}
    wait=Math.min(30_000,wait+5_000);
   }
   notify('waiting',live?'Новый снимок пока не получен. Карта остаётся прежней; продолжаем автоматическую проверку.':'Новый снимок пока не получен. Карта остаётся прежней; попробуйте проверить позже.',Math.max(Date.now(),queuedUntil));
  }catch(e){if(!c.signal.aborted)notify('error',e instanceof Error?e.message:'Не удалось обновить снимок.');}
  finally{if(refreshAbort.current===c){refreshAbort.current=null;if(!c.signal.aborted)setRefreshing(false);}}
 };
 const reset=()=>{for(const key of values.current.keys())if(key.startsWith('farm:'))values.current.delete(key);setRevision(n=>n+1);};
 const update=(key:string,value:unknown)=>{values.current.set(key,value);setRevision(n=>n+1);};
 return <Context.Provider value={{selection,snapshot:snapshot?.id===selection.id?snapshot:null,busy,refreshing,message,refreshNotice,choose,mode,refresh:()=>void refresh(),reset,revision,values:values.current,update}}>{children}</Context.Provider>;
}
/** Status and countdown are shared by all refresh buttons. Status is kept
 * separate from initial-load errors so fetching the new projection cannot erase
 * a cooldown/limit message before the player sees it. */
export function FarmRefreshStatus({notice,now=Date.now(),className='',digging=false}:{notice:FarmRefreshNotice|null;now?:number;className?:string;digging?:boolean}){
 if(!notice)return null;const retry=notice.retryAt?Math.max(0,Math.ceil((notice.retryAt-now)/1000)):0;
 return <div role="status" aria-live="polite" className={'gcf-refresh-notice '+notice.kind+' '+className}><span>{digging&&notice.kind==='success'&&notice.mapChanged===false?'Новый снимок получен, поле пока не изменилось. Если вы уже копали в игре, дождитесь синхронизации.':notice.text}</span>{notice.retryAt!==undefined&&<small aria-live="off">{retry>0?'Следующий запрос через '+refreshWaitLabel(retry):'Можно запросить новый снимок.'}</small>}</div>;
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
export function FarmSettingsBar({supported=true,statusOnly=false,localRefreshStatus=false,centralized=false}:{supported?:boolean;statusOnly?:boolean;localRefreshStatus?:boolean;centralized?:boolean}){
 const ctx=useContext(Context);
 const [input,setInput]=useState(''),[error,setError]=useState(''),[expanded,setExpanded]=useState(false),[now,setNow]=useState(Date.now);
 useEffect(()=>{if(!ctx?.refreshNotice?.retryAt)return;setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[ctx?.refreshNotice?.retryAt]);
 const inputId=useId(),fieldsId=useId();
 useEffect(()=>{setInput(ctx?.selection.id??'')},[ctx?.selection.id]);
 if(!ctx)return null;
 const {selection,snapshot,busy,refreshing,message,refreshNotice}=ctx;
 const cooling=!!refreshNotice?.retryAt&&refreshNotice.retryAt>now;
 const hasFarm=selection.mode==='farm'&&!!snapshot;
 const captured=snapshot?new Date(snapshot.capturedAt).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC':null;
 const submit=(e:FormEvent)=>{e.preventDefault();const clean=input.trim().replace(/^#\s*/,'');if(!validFarmSelectionId(clean)){setError('Введите корректный Farm ID.');return;}setError('');ctx.choose(clean);};
 if(centralized){
  if(selection.mode!=='farm')return null;
  return <div className="gcf-inline-controls" aria-label="Действия с расчётом фермы">
   <div className="gcf-inline-actions"><small>{busy?'Загружаем настройки…':!snapshot?'Нет снимка · пока ручные настройки':!supported?'Общий справочник · без персональных значений':statusOnly?'Данные из снимка фермы':snapshot.temporary.length?'Постоянные бонусы подставлены · временные эффекты отдельно':'Настройки из снимка фермы'}</small>
   {snapshot&&<div>{!localRefreshStatus&&<button type="button" className="gc-btn-secondary" disabled={busy||refreshing||cooling} onClick={ctx.refresh}>{refreshing?'Обновляем…':cooling?'Ожидание':'Обновить снимок'}</button>}{supported&&!statusOnly&&<button type="button" className="gc-btn-secondary" onClick={ctx.reset}>Сбросить настройки</button>}</div>}</div>
   {snapshot&&supported&&snapshot.temporary.length>0&&<details className="gcf-inline-note"><summary>Временные эффекты ({snapshot.temporary.length})</summary><p>{snapshot.temporary.join(', ')}. Учитываются в поддерживаемых механиках; при необходимости задаются вручную.</p></details>}
   {message&&<p role="status">{message}</p>}
   {!localRefreshStatus&&<FarmRefreshStatus notice={refreshNotice} now={now}/>}
  </div>;
 }
 return <section className="gcf-config" aria-label="Режим расчётов">
  <div className="gcf-config-head"><div><p>Данные для расчёта</p><h3>{selection.mode==='farm'&&snapshot?snapshot.name+' · #'+snapshot.id:selection.mode==='farm'?'Ферма #'+selection.id:'Ручной режим'}</h3></div><div className="gcf-mode" role="group" aria-label="Режим"><button type="button" aria-pressed={selection.mode==='manual'} onClick={()=>ctx.mode('manual')}>Вручную</button><button type="button" aria-pressed={selection.mode==='farm'} disabled={!selection.id} onClick={()=>ctx.mode('farm')}>По ферме</button></div></div>
  <div className="gcf-mobile-summary"><small>{hasFarm?('Снимок: '+captured+' · Ур. '+(snapshot?.level??'—')):busy?'Загружаем настройки…':'Можно подставить ноды, бонусы и навыки по Farm ID.'}{hasFarm&&supported&&snapshot?.temporary.length?' · Без временных эффектов':''}</small><button type="button" className="gc-btn-secondary" aria-controls={fieldsId} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Свернуть':hasFarm?'Настройки фермы':'Выбрать ферму'}</button></div>
  <div className="gcf-config-fields" id={fieldsId} data-compact={!expanded&&!busy&&!(selection.mode==='farm'&&!snapshot)}>
  <form className="gcf-select" onSubmit={submit}><label htmlFor={inputId}>Farm ID</label><input id={inputId} inputMode="numeric" autoComplete="off" placeholder="Например, 62559" value={input} onChange={e=>{setInput(e.target.value);setError('')}} required/><button type="submit" className="gc-btn-secondary">Загрузить ферму</button>{selection.id&&<a href={'/codex/farms?id='+selection.id} className="gc-btn-secondary">Обзор фермы</a>}</form>
  {error&&<p role="alert" className="gcf-error">{error}</p>}
  {selection.mode==='farm'&&<div className="gcf-state" aria-busy={busy}><span>{busy?'Загружаем настройки…':snapshot?'Снимок: '+captured:'Нет снимка · пока используются ручные настройки'}</span>{snapshot&&<div><button type="button" className="gc-btn-secondary" disabled={busy||refreshing||cooling} onClick={ctx.refresh}>{refreshing?'Обновляем…':cooling?'Ожидание':'Обновить снимок'}</button><button type="button" className="gc-btn-secondary" onClick={ctx.reset}>Сбросить к ферме</button></div>}</div>}
  {selection.mode==='farm'&&snapshot&&<p className="gcf-profile-note">Уровень {snapshot.level??'—'} · Участков {snapshot.land??'—'} · Навыков {Object.keys(snapshot.skills).length} · {snapshot.vip?'VIP':'Без VIP'}</p>}
  {selection.mode==='farm'&&snapshot&&<p className="gcf-note">{statusOnly?'Показано сохранённое состояние выбранной фермы.':supported?'Постоянные бонусы подставлены из снимка. Можно менять их для сравнения; реальные данные фермы не меняются. Временные усиления, локальные условия и расходники выбираются вручную.':'В этом разделе пока общий справочник, персональные значения не подставляются.'}{snapshot.temporary.length>0&&supported?' Есть временные эффекты: '+snapshot.temporary.slice(0,5).join(', ')+(snapshot.temporary.length>5?'…':'')+'.':''}</p>}
  </div>
  {message&&<p role="status">{message}</p>}
  {(!localRefreshStatus||expanded)&&<FarmRefreshStatus notice={refreshNotice} now={now}/>}
 </section>;
}
