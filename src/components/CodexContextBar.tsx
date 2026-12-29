import {useEffect,useId,useState,type SubmitEvent} from 'react';
import {getCurrentChapter,type ChapterInfo} from '../lib/chapters';
import {FARM_SELECTION_EVENT,FARM_IDENTITY_EVENT,asFarmIdentity,readFarmIdentity,readFarmSelection,saveFarmSelection,publishFarmIdentity,resolveFarmSelection,farmContextUrl,validFarmSelectionId,type FarmSelection,type FarmIdentity} from '../lib/farm-calculator-data';
import BumpkinAvatar from './BumpkinAvatar';
import './CodexContextBar.css';

const pad=(n:number)=>String(n).padStart(2,'0');
function ChapterBadge({initialChapter}:{initialChapter:ChapterInfo|null}){
 const [now,setNow]=useState<number|null>(null);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const t=setInterval(tick,1000);return()=>clearInterval(t);},[]);
 const chapter=now===null?initialChapter:getCurrentChapter(new Date(now));
 const remain=chapter&&now!==null?Math.max(0,Math.ceil((Date.parse(chapter.endDate)-now)/1000)):null;
 const label=remain===null?'···':`${Math.floor(remain/86400)} д ${pad(Math.floor(remain/3600)%24)}:${pad(Math.floor(remain/60)%60)}:${pad(remain%60)}`;
 const art=chapter?.slug==='cave-dwellers'?'/images/brand/sfl-cave-dwellers.webp':chapter?.banner;
 return <div className="gcc-chapter" aria-label="Текущая глава">
  {art&&<img className="gcc-chapter-art" src={art} alt="" decoding="async"/>}
  <a className="gcc-chapter-name" href="/codex?tab=chapter"><small>{chapter?`ТЕКУЩАЯ ГЛАВА · ${chapter.order}`:'SUNFLOWER LAND'}</small><strong>{chapter?.name??'Межсезонье'}</strong></a>
  {chapter&&<div className="gcc-chapter-timer" aria-live="off"><small>До конца главы</small><b>{label}</b></div>}
 </div>;
}
export default function CodexContextBar({initialChapter,scope='index',initialFarm=''}:{initialChapter:ChapterInfo|null;scope?:'index'|'explorer';initialFarm?:string}){
 const initial=resolveFarmSelection({id:'',mode:'manual'},initialFarm);
 const [selection,setSelection]=useState<FarmSelection>(initial);
 const [identity,setIdentity]=useState<FarmIdentity|null>(null),[loaded,setLoaded]=useState(false),[loading,setLoading]=useState(false),[identityStatus,setIdentityStatus]=useState('');
 const [expanded,setExpanded]=useState(false),[input,setInput]=useState(initial.id),[error,setError]=useState('');
 const fieldId=useId(),panelId=useId();
 const explorer=scope==='explorer';
 // The header, calculator and explorer share the same selection events and URL.
 useEffect(()=>{
  const fromUrl=new URLSearchParams(location.search).get(explorer?'id':'farm');
  const saved=readFarmSelection(),s=resolveFarmSelection(saved,fromUrl);
  const sync=(next:FarmSelection)=>{setSelection(old=>old.id===next.id&&old.mode===next.mode?old:next);const url=farmContextUrl(new URL(location.href),next,explorer);if(url.href!==location.href)history.replaceState(null,'',url);};
  const onSelection=(event:Event)=>sync((event as CustomEvent<FarmSelection>).detail??readFarmSelection());
  const onStorage=()=>sync(readFarmSelection());
  const onBack=()=>{const explicit=new URLSearchParams(location.search).get(explorer?'id':'farm');const next=resolveFarmSelection(readFarmSelection(),explicit);sync(next);if(next.id!==readFarmSelection().id||next.mode!==readFarmSelection().mode)saveFarmSelection(next);};
  window.addEventListener(FARM_SELECTION_EVENT,onSelection);window.addEventListener('storage',onStorage);window.addEventListener('popstate',onBack);
  sync(s);if(s.id!==saved.id||s.mode!==saved.mode)saveFarmSelection(s);setLoaded(true);
  return()=>{window.removeEventListener(FARM_SELECTION_EVENT,onSelection);window.removeEventListener('storage',onStorage);window.removeEventListener('popstate',onBack);};
 },[explorer]);
 useEffect(()=>{setInput(selection.id);setError('');},[selection.id]);
 useEffect(()=>{
  const id=selection.id;setIdentity(readFarmIdentity(id));setLoading(false);setIdentityStatus('');
  if(!loaded||!id)return;
  const ctrl=new AbortController();let pendingTimer:ReturnType<typeof setTimeout>|undefined;
  const receive=(e:Event)=>{const next=asFarmIdentity((e as CustomEvent).detail);if(next?.id===id){setIdentity(old=>old?.id===id&&Date.parse(old.capturedAt)>Date.parse(next.capturedAt)?old:next);setLoading(false);setIdentityStatus('');if(pendingTimer)clearTimeout(pendingTimer);}};
  window.addEventListener(FARM_IDENTITY_EVENT,receive);
  // Passive on farm explorer (its existing profile request supplies the identity).
  // On other tabs only make one small, cached identity request if not already
  // resolved by a calculator; no polling or additional direct game API calls.
  if(!explorer&&!readFarmIdentity(id)){
   pendingTimer=setTimeout(async()=>{
    const cached=readFarmIdentity(id);if(cached){setIdentity(cached);return;}
    setLoading(true);
    try {const response=await fetch('/api/farm-profile.json?'+new URLSearchParams({id,view:'identity'}),{signal:ctrl.signal,cache:'no-store'});if(ctrl.signal.aborted)return;if(!response.ok||response.status===202){setIdentityStatus(response.status===202?'Ожидаем снимок':response.status===429?'Лимит запросов':'Данные недоступны');return;}const d=await response.json();const next=asFarmIdentity(d.identity);if(!ctrl.signal.aborted&&next?.id===id)publishFarmIdentity(next);}
    catch{if(!ctrl.signal.aborted)setIdentityStatus('Данные недоступны');}finally{if(!ctrl.signal.aborted)setLoading(false);}
   },180);
  }
  return()=>{ctrl.abort();if(pendingTimer)clearTimeout(pendingTimer);window.removeEventListener(FARM_IDENTITY_EVENT,receive);};
 },[selection.id,loaded,explorer]);
 const currentIdentity=identity?.id===selection.id?identity:null;
 const captured=currentIdentity?new Date(currentIdentity.capturedAt).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC':null;
 const commit=(next:FarmSelection)=>{setSelection(next);const url=farmContextUrl(new URL(location.href),next,explorer);if(url.href!==location.href)history.replaceState(null,'',url);saveFarmSelection(next);};
 const choose=(e:SubmitEvent)=>{e.preventDefault();const clean=input.trim().replace(/^#\s*/,'');if(!validFarmSelectionId(clean)){setError('Введите корректный Farm ID.');return;}setError('');commit({id:clean,mode:'farm'});setExpanded(false);};
 return <section className="gcc-context" data-current-chapter={initialChapter?'yes':'no'} aria-label="Глава и выбранная ферма">
  <ChapterBadge initialChapter={initialChapter}/>
  <div className="gcc-farm">
   <div className="gcc-farm-main"><span className="gcc-avatar-frame" aria-hidden="true"><BumpkinAvatar token={currentIdentity?.avatarToken} size={56}/></span><div className="gcc-farm-copy"><small>{explorer?'ВЫБРАННАЯ ФЕРМА':'ФЕРМА ДЛЯ РАСЧЁТОВ'}</small>
    <strong>{selection.id?`${currentIdentity?.name||'Ферма'} · #${selection.id}`:'Ферма не выбрана'}</strong>
    <span>{selection.mode==='manual'&&!explorer?'Ручной режим'+(selection.id?' · ферма сохранена':''):captured?`${currentIdentity?.level!=null?'Ур. '+currentIdentity.level+' · ':''}Снимок: ${captured}`:loading?'Загружаем данные…':identityStatus|| (selection.id?'По Farm ID':'Выбери Farm ID')}</span>
   </div></div>
   <div className="gcc-farm-actions">
    {!explorer&&<div className="gcc-mode" role="group" aria-label="Режим расчётов"><button type="button" aria-pressed={selection.mode==='manual'} onClick={()=>commit({...selection,mode:'manual'})}>Вручную</button><button type="button" aria-pressed={selection.mode==='farm'} disabled={!selection.id} onClick={()=>commit({...selection,mode:'farm'})}>По ферме</button></div>}
    <button className="gcc-button" type="button" aria-expanded={expanded} aria-controls={panelId} onClick={()=>setExpanded(v=>!v)}>{expanded?'Свернуть':selection.id?'Сменить':'Выбрать ферму'}</button>
   </div>
  </div>
  {expanded&&<div className="gcc-expanded" id={panelId}><form onSubmit={choose}><label htmlFor={fieldId}>Farm ID</label><input id={fieldId} inputMode="numeric" autoComplete="off" placeholder="Например, 62559" value={input} onChange={e=>{setInput(e.target.value);setError('')}} required/><button type="submit" className="gcc-button gcc-primary">{explorer?'Посмотреть':'Загрузить ферму'}</button>{selection.id&&!explorer&&<a className="gcc-button" href={'/codex/farms?id='+encodeURIComponent(selection.id)}>Обзор фермы</a>}{selection.id&&explorer&&<a className="gcc-button" href={'/codex?tab=mechanics&ref=optimizer&farm='+encodeURIComponent(selection.id)}>Калькулятор фермы</a>}</form>{error&&<p role="alert" className="gcc-error">{error}</p>}</div>}
 </section>;
}
