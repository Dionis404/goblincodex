import {useEffect,useRef,useState} from 'react';
import {dashboardSections,type DashboardTimer} from '../lib/farm-dashboard-model';
import {ALL_CATEGORIES,NOTIFICATION_GROUPS,defaultSettings,demoProfile,parseTime,sameSettings,shouldRefreshSnapshot,timeText,utcText,validSettings,type Account,type AccountResult,type Category,type Profile,type Settings} from '../lib/miniapp-model';
import {groups,topics,topicSprites} from '../lib/sfl-reference-topics';
import './telegram-miniapp.css';

type Tab='home'|'notify'|'tools';
type AppStatus='loading'|'ready'|'unauthorized'|'unbound'|'unavailable';
type TelegramApp={
 initData?:string;colorScheme?:'light'|'dark';ready?:()=>void;expand?:()=>void;
 onEvent?:(event:string,callback:()=>void)=>void;offEvent?:(event:string,callback:()=>void)=>void;
 setHeaderColor?:(color:string)=>void;setBackgroundColor?:(color:string)=>void;
 enableClosingConfirmation?:()=>void;disableClosingConfirmation?:()=>void;
 openLink?:(url:string)=>void;openTelegramLink?:(url:string)=>void;
 HapticFeedback?:{notificationOccurred?:(type:'success'|'warning'|'error')=>void};
};
const telegram=()=>typeof window==='undefined'?undefined:(window as Window&{Telegram?:{WebApp?:TelegramApp}}).Telegram?.WebApp;
const BOT='https://t.me/SFL_Goblin_Bot';
const cloneSettings=(s:Settings):Settings=>({...s,categories:[...s.categories]});
const num=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const ago=(at:string,now:number)=>{const mins=Math.max(0,Math.floor((now-Date.parse(at))/60000));return !Number.isFinite(mins)?'время неизвестно':mins<1?'только что':mins<60?mins+' мин назад':mins<1440?Math.floor(mins/60)+' ч назад':Math.floor(mins/1440)+' д назад';};
const remaining=(at:number,now:number)=>{const m=Math.max(1,Math.ceil((at-now)/60000));return m<60?m+' мин':m<1440?Math.floor(m/60)+' ч '+(m%60?m%60+' мин':''):Math.floor(m/1440)+' д '+Math.floor(m%1440/60)+' ч';};
const icon=(path:string)=>'/sprites/'+path;
function Sprite({src,className=''}:{src?:string;className?:string}){return <span className={'ma-sprite '+className}>{src&&<img src={src} alt="" draggable={false}/>}</span>;}
function Toggle({on,label,onChange,disabled=false}:{on:boolean;label:string;onChange:()=>void;disabled?:boolean}){
 return <button type="button" className={'ma-toggle '+(on?'on':'')} role="switch" aria-checked={on} aria-label={label} onClick={onChange} disabled={disabled}><span/></button>;
}
function UrlButton({href,children,className='ma-button secondary',label}:{href:string;children:React.ReactNode;className?:string;label?:string}){
 return <a className={className} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} onClick={event=>{
  const web=telegram();if(!web?.initData)return;
  const url=new URL(href,window.location.origin).href;
  try{if(url.startsWith('https://t.me/')&&web.openTelegramLink){event.preventDefault();web.openTelegramLink(url);}else if(web.openLink){event.preventDefault();web.openLink(url);}}catch{window.open(url,'_blank','noopener,noreferrer');}
 }}>{children}</a>;
}
function TimerRow({row,now}:{row:DashboardTimer;now:number}){
 const due=row.at!==null&&row.at<=now;
 const unit=row.quantityType==='charges'?' зарядов':row.quantityType==='tiles'?' клеток':' шт.';
 const quantity=row.quantity==null?null:(row.quantityType==='expected'?'≈ ':'')+num(row.quantity)+unit;
 return <div className="ma-timer"><Sprite src={row.icon}/><div className="ma-timer-label"><b>{row.label}</b><small>{row.action||num(row.count)+' объектов'}{row.action?' · '+num(row.count):''}</small></div><div className="ma-timer-value"><strong className={due?'ready':''}>{due?'Готово':row.at===null?'—':remaining(row.at,now)}</strong>{quantity&&<small>{quantity}</small>}</div></div>;
}
async function accountApi(initData:string,settings?:Settings):Promise<AccountResult>{
 const r=await fetch('/api/miniapp/account.json',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(settings?{initData,settings}:{initData})});
 const data=await r.json();if(!data||typeof data.status!=='string')throw Error('invalid response');
 return data as AccountResult;
}
export default function TelegramMiniApp({dev,demo}:{dev:boolean;demo:boolean}){
 const [theme,setTheme]=useState<'dark'|'light'>('dark');
 const [tab,setTab]=useState<Tab>('home');
 const [status,setStatus]=useState<AppStatus>('loading');
 const [account,setAccount]=useState<Account|null>(null);
 const [available,setAvailable]=useState(true);
 const [saved,setSaved]=useState<Settings|null>(null);
 const [draft,setDraft]=useState<Settings|null>(null);
 const [profile,setProfile]=useState<Profile|null>(null);
 const [profileMessage,setProfileMessage]=useState('');
 const [saving,setSaving]=useState(false);
 const [feedback,setFeedback]=useState('');
 const [refreshing,setRefreshing]=useState(false);
 const [filter,setFilter]=useState('');
 const [more,setMore]=useState(false);
 const [now,setNow]=useState(0);
 const auth=useRef('');
 const profileRef=useRef<Profile|null>(null);
 const refreshLock=useRef(false);
 const lastAutoRefresh=useRef(0);
 const dirty=!!saved&&!!draft&&!sameSettings(saved,draft);

 async function connect(){
  setStatus('loading');setFeedback('');
  if(demo){
   const initial=cloneSettings({...defaultSettings,enabled:true,quietStart:0,quietEnd:480});
   setAccount({farmId:'12345',name:'Демо-ферма',ticketsTracked:true});setSaved(initial);setDraft(cloneSettings(initial));
   const snapshot=demoProfile(Date.now());profileRef.current=snapshot;setProfile(snapshot);setStatus('ready');return;
  }
  const init=telegram()?.initData??'';auth.current=init;
  if(!init){setStatus('unauthorized');return;}
  try{
   const result=await accountApi(init);
   if(result.status==='ready'){setAccount(result.account);setAvailable(result.available);setSaved(result.settings);setDraft(cloneSettings(result.settings));setStatus('ready');}
   else setStatus(result.status==='unbound'?'unbound':result.status==='unauthorized'?'unauthorized':'unavailable');
  }catch{setStatus('unavailable');}
 }
 useEffect(()=>{
  setNow(Date.now());const web=telegram();
  const color=()=>setTheme(web?.colorScheme??(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'));
  color();
  try{web?.ready?.();web?.expand?.();web?.onEvent?.('themeChanged',color);}catch{}
  void connect();
  const tick=window.setInterval(()=>setNow(Date.now()),30_000);
  return ()=>{clearInterval(tick);try{web?.offEvent?.('themeChanged',color);}catch{}};
 },[demo]);
 useEffect(()=>{
  const web=telegram(),bg=theme==='dark'?'#171a1f':'#efe6cb';
  try{web?.setHeaderColor?.(bg);web?.setBackgroundColor?.(bg);}catch{}
  document.body.style.background=bg;
 },[theme]);
 useEffect(()=>{const web=telegram();try{if(dirty)web?.enableClosingConfirmation?.();else web?.disableClosingConfirmation?.();}catch{};return()=>{try{web?.disableClosingConfirmation?.();}catch{}};},[dirty]);
 async function readProfile(id:string,stamp=false){
  if(stamp)await fetch('/api/farm-profile.json?id='+encodeURIComponent(id)+'&view=stamp',{cache:'no-store'}).catch(()=>null);
  const r=await fetch('/api/farm-profile.json?id='+encodeURIComponent(id)+'&view=calculator',{cache:'no-store'});
  const data=await r.json();
  if(data.status==='pending'){setProfileMessage('Снимок обновляется коллектором. Попробуйте чуть позже.');return;}
  if(data.status!=='ready'||!data.snapshot?.readiness||!Number.isFinite(Date.parse(data.snapshot.capturedAt)))throw Error('unavailable');
  const p:Profile={id:String(data.snapshot.id),name:String(data.snapshot.name),level:data.snapshot.level,capturedAt:data.snapshot.capturedAt,vip:data.snapshot.vip===true,readiness:data.snapshot.readiness};
  if(p.id!==id)throw Error('incorrect farm');
  profileRef.current=p;setProfile(p);setProfileMessage('');
 }
 useEffect(()=>{
  if(!account||demo||status!=='ready')return;
  let alive=true,loading=false;
  lastAutoRefresh.current=0;
  const load=async()=>{
   if(!alive||document.visibilityState==='hidden'||refreshLock.current||loading)return;
   loading=true;
   try{
    await readProfile(account.farmId,true);
    const p=profileRef.current;
    if(alive&&p?.id===account.farmId&&shouldRefreshSnapshot(p.capturedAt,Date.now(),lastAutoRefresh.current)){
     lastAutoRefresh.current=Date.now();
     await refresh();
    }
   }catch{if(alive)setProfileMessage('Снимок временно недоступен.');}
   finally{loading=false;}
  };
  void load();const i=window.setInterval(()=>void load(),60_000);
  return ()=>{alive=false;clearInterval(i);};
 },[account?.farmId,status,demo]);
 async function refresh(){
  if(!account||refreshLock.current)return;
  if(demo){const p=demoProfile(Date.now());profileRef.current=p;setProfile(p);setNow(Date.now());setProfileMessage('Демо обновлено. Реальных запросов нет.');return;}
  refreshLock.current=true;lastAutoRefresh.current=Date.now();setRefreshing(true);
  try{
   const before=profileRef.current?.capturedAt;let queued=false;
   if(profileRef.current){
    const r=await fetch('/api/farm-profile.json?id='+encodeURIComponent(account.farmId),{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    const response=await r.json();
    if(response.status==='refreshing'){queued=true;setProfileMessage('Запрос отправлен коллектору. Снимок появится после обновления.');}
    else if(response.status==='limited')setProfileMessage('Коллектор уже проверяет данные. Подождите немного.');
   }
   await readProfile(account.farmId,true);
   if(queued&&profileRef.current?.capturedAt===before)setProfileMessage('Запрос отправлен коллектору. Снимок появится после обновления.');
  }catch{setProfileMessage('Не удалось обновить снимок. Попробуйте позже.');}
  finally{refreshLock.current=false;setRefreshing(false);}
 }
 function navigate(next:Tab){setTab(next);window.scrollTo({top:0,behavior:'instant'});}
 function change(partial:Partial<Settings>){setDraft(d=>d?{...d,...partial}:d);setFeedback('');}
 function category(key:Category){if(!draft)return;change({categories:draft.categories.includes(key)?draft.categories.filter(k=>k!==key):[...draft.categories,key]});}
 async function save(){
  if(!draft||!dirty||saving||!validSettings(draft))return;
  setSaving(true);setFeedback('');
  try{
   if(demo){const next={...cloneSettings(draft),revision:draft.revision+1};setSaved(next);setDraft(cloneSettings(next));setFeedback('Демо-настройки сохранены в этой сессии.');return;}
   const response=await accountApi(auth.current,draft);
   if(response.status==='ready'){setSaved(response.settings);setDraft(cloneSettings(response.settings));setFeedback('Настройки сохранены.');try{telegram()?.HapticFeedback?.notificationOccurred?.('success');}catch{}}
   else if(response.status==='conflict'){setSaved(response.settings);setDraft({...draft,revision:response.settings.revision});setFeedback('Настройки изменились в боте. Проверьте текущий выбор и сохраните ещё раз, если нужно.');}
   else if(response.status==='unauthorized'){setFeedback('Сессия истекла. Закройте приложение и откройте его снова в Telegram.');}
   else if(response.status==='unbound'){setStatus('unbound');setAccount(null);}
   else setFeedback('Не удалось сохранить. Настройки не изменены.');
  }catch{setFeedback('Не удалось подтвердить сохранение. Проверьте соединение и попробуйте снова.');}
  finally{setSaving(false);}
 }
 const nowValue=now||Date.now();
 const sections=profile?dashboardSections(profile.readiness,nowValue,4,'all'):null;
 const stale=profile?nowValue-Date.parse(profile.capturedAt)>15*60000:false;
 const farmLink=account&&!demo?'/codex/farms?id='+encodeURIComponent(account.farmId):'/codex/farms';
 const toolLink=(ref:string)=>'/codex?tab=mechanics&ref='+encodeURIComponent(ref)+(account&&!demo&&ref!=='prices'?'&farm='+encodeURIComponent(account.farmId):'');
 const featured=['optimizer','prices','operations','digging','cave','pet-calculator'];
 const visibleTools=topics.filter(t=>!filter||[t.label,t.id,t.hint].some(v=>v.toLowerCase().includes(filter.trim().toLowerCase())));
 return <div className={'ma-root '+theme}>
  <div className="ma-shell">
   <header className="ma-top"><div className="ma-brand"><img src="/images/brand/goblin.webp" alt=""/><div><b>GoblinCodex</b><span>Личный кабинет</span></div></div><div className="ma-top-actions">{demo&&<span className="ma-demo-chip">DEMO</span>}<button className="ma-icon-btn" onClick={()=>setTheme(t=>t==='dark'?'light':'dark')} aria-label="Сменить тему"><img src={'/images/brand/'+(theme==='dark'?'sun.svg':'moon.svg')} alt=""/></button></div></header>
   {demo&&<div className="ma-demo-banner">Демонстрационные данные. Реальные настройки и ферма не изменяются.</div>}
   {status!=='ready'?<main className="ma-main ma-login">
    <div className="ma-login-art"><img src="/images/brand/goblin.webp" alt=""/></div>
    <p className="ma-kicker">GOBLIN BOT</p>
    <h1>{status==='loading'?'Открываем кабинет…':status==='unbound'?'Привяжите ферму':status==='unavailable'?'Сервис пока недоступен':'Ваша ферма в Telegram'}</h1>
    <p>{status==='loading'?'Проверяем защищённую сессию.':status==='unbound'?'Сначала откройте Goblin Bot и отправьте /start, чтобы привязать номер фермы.':status==='unavailable'?'Не удалось подключиться к личному кабинету. Повторите попытку позже.':'Откройте личный кабинет из Goblin Bot. Вход через Telegram позволяет безопасно найти вашу привязанную ферму.'}</p>
    {status==='loading'?<span className="ma-loader" aria-label="Загрузка"/>:<><UrlButton href={BOT} className="ma-button primary">Открыть Goblin Bot</UrlButton><button className="ma-button secondary" onClick={connect}>Повторить подключение</button>{dev&&!demo&&<a href="/miniapp?demo=1" className="ma-button ghost">Посмотреть демо</a>}</>}
   </main>:account&&draft&&saved&&<main className={'ma-main '+(tab==='notify'?'ma-notify-active':'')}>
    {tab==='home'&&<>
     <section className="ma-farm-card">
      <div className="ma-farm-top"><div><p className="ma-kicker">МОЯ ФЕРМА</p><h1>{account.name}</h1><p className="ma-id">#{account.farmId}{profile?.level!=null?' · Ур. '+profile.level:''}{profile?.vip?' · VIP':''}</p></div><img className="ma-farm-image" src="/images/brand/sunflower-land.webp" alt=""/></div>
      <div className="ma-farm-bottom"><span className={'ma-status '+(stale?'warn':'')}><i/>{profile?'Снимок '+ago(profile.capturedAt,nowValue):'Загрузка фермы'}</span><button className="ma-text-btn" onClick={refresh} disabled={refreshing}>{refreshing?'Обновляем…':'Обновить'}</button></div>
     </section>
     {profileMessage&&<div className="ma-info" role="status">{profileMessage}</div>}
     {stale&&<div className="ma-info warn">Снимок старше 15 минут. Если уже собирали ресурсы, обновите данные.</div>}
     <section className="ma-metrics" aria-label="Готовность фермы">
      <div className="ma-metric ready"><Sprite src={icon('crops/sunflower/crop.png')}/><span>Готово</span><strong>{sections?sections.ready.length:'—'}</strong><small>позиций</small></div>
      <div className="ma-metric"><Sprite src={icon('sfts/clock.webp')}/><span>До 4 часов</span><strong>{sections?sections.soon.length:'—'}</strong><small>позиций</small></div>
      <div className="ma-metric"><Sprite src={icon('resources/plot.png')}/><span>Свободно</span><strong>{sections?sections.idle.reduce((s,x)=>s+x.count,0):'—'}</strong><small>объектов</small></div>
     </section>
     <section className="ma-panel"><div className="ma-section-head"><div><p className="ma-kicker">ПУЛЬС ФЕРМЫ</p><h2>Пора собирать</h2></div><UrlButton href={farmLink} className="ma-text-link">Все дела</UrlButton></div>
      {sections?sections.ready.length?<>{sections.ready.slice(0,more?sections.ready.length:4).map((r,i)=><TimerRow key={r.name+':'+i} row={r} now={nowValue}/>)}{sections.ready.length>4&&<button className="ma-show-more" onClick={()=>setMore(x=>!x)}>{more?'Свернуть':'Ещё '+(sections.ready.length-4)+' позиций'}</button>}</>:<div className="ma-empty">По снимку пока ничего не готово.</div>:<div className="ma-empty">Ожидаем данные фермы…</div>}
     </section>
     {!!sections?.soon.length&&<section className="ma-panel"><div className="ma-section-head"><h2>На подходе</h2><span className="ma-muted">Следующие 4 часа</span></div>{sections.soon.slice(0,3).map((r,i)=><TimerRow key={r.name+':'+i} row={r} now={nowValue}/>)}</section>}
     <button className="ma-notify-card" onClick={()=>navigate('notify')}><Sprite src={icon('icons/scroll.webp')}/><div><b>Уведомления</b><small>{saved.enabled?'Включены · '+saved.categories.length+' механик':'Выключены · настройте под себя'}</small></div><span className={'ma-badge '+(saved.enabled?'green':'')}>{saved.enabled?'Вкл':'Выкл'}</span></button>
     <section className="ma-panel ma-shortcuts"><div className="ma-section-head"><h2>Быстрый доступ</h2><button className="ma-text-btn" onClick={()=>navigate('tools')}>Все инструменты</button></div><div className="ma-link-grid">{featured.slice(0,4).map(ref=>{const t=topics.find(x=>x.id===ref)!;return <UrlButton key={ref} href={toolLink(ref)} className="ma-tool-card"><Sprite src={icon(topicSprites[ref])}/><b>{t.label}</b></UrlButton>})}</div></section>
     <section className="ma-panel ma-tickets"><Sprite src={icon('icons/gold-pass.png')}/><div><b>Лидерборд тикетов</b><small>{account.ticketsTracked?'Отслеживание включено':'Отслеживание выключено'}</small></div><UrlButton href={BOT} className="ma-text-link">В боте</UrlButton></section>
    </>}
    {tab==='notify'&&<>
     <div className="ma-page-title"><p className="ma-kicker">НАСТРОЙКИ ФЕРМЫ</p><h1>Уведомления</h1><p>Выберите, о чём Goblin Bot будет сообщать вам лично.</p></div>
     {!available&&<div className="ma-info warn">Рассылка временно отключена администратором.</div>}
     <section className="ma-panel ma-master"><Sprite src={icon('icons/scroll.webp')}/><div><h2>Уведомлять о готовности</h2><small>Новые ресурсы в одном сообщении</small></div><Toggle on={draft.enabled} label="Включить уведомления" disabled={!available} onChange={()=>change({enabled:!draft.enabled})}/></section>
     <section className="ma-panel ma-quiet">
      <div className="ma-section-head"><div className="ma-inline"><Sprite src={icon('sfts/clock.webp')}/><div><h2>Тихие часы</h2><small>Ночью бот не пишет</small></div></div><Toggle on={draft.quietStart!==null} label="Тихие часы" onChange={()=>change(draft.quietStart===null?{quietStart:0,quietEnd:480}:{quietStart:null,quietEnd:null})}/></div>
      {draft.quietStart!==null&&draft.quietEnd!==null&&<div className="ma-time-grid"><label>С<input type="time" value={timeText(draft.quietStart)} onChange={e=>{const v=parseTime(e.target.value);if(v!==null)change({quietStart:v});}}/></label><label>До<input type="time" value={timeText(draft.quietEnd)} onChange={e=>{const v=parseTime(e.target.value);if(v!==null)change({quietEnd:v});}}/></label></div>}
      <div className="ma-tz-row"><label>Часовой пояс<select value={draft.utcOffset} onChange={e=>change({utcOffset:Number(e.target.value)})}>{Array.from({length:105},(_,i)=>-720+i*15).map(v=><option key={v} value={v}>{utcText(v)}</option>)}{draft.utcOffset%15!==0&&<option value={draft.utcOffset}>{utcText(draft.utcOffset)}</option>}</select></label><button className="ma-button ghost" onClick={()=>change({utcOffset:-new Date().getTimezoneOffset()})}>Мой пояс</button></div>
      {!validSettings(draft)&&<p className="ma-error">Начало и конец тихих часов должны различаться.</p>}
     </section>
     <div className="ma-section-head ma-cat-head"><div><h2>Механики</h2><small>{draft.categories.length} из {ALL_CATEGORIES.length} выбрано</small></div><div className="ma-actions"><button className="ma-text-btn" onClick={()=>change({categories:[...ALL_CATEGORIES]})}>Все</button><button className="ma-text-btn" onClick={()=>change({categories:[]})}>Снять</button></div></div>
     {NOTIFICATION_GROUPS.map((group,i)=><details className="ma-panel ma-cat-group" key={group.title} open={i===0?true:undefined}><summary><span><b>{group.title}</b><small>{group.rows.filter(r=>draft.categories.includes(r[0])).length} из {group.rows.length}</small></span><i/></summary>{group.rows.map(([key,label,sprite,hint])=><div className="ma-category" key={key}><Sprite src={icon(sprite)}/><div><b>{label}</b><small>{hint}</small></div><Toggle on={draft.categories.includes(key)} label={label} onChange={()=>category(key)}/></div>)}</details>)}
     <div className="ma-info">Новые готовые ресурсы проверяются обычно раз в 5–10 минут. Быстрые сборы между снимками могут не попасть в уведомления. После тихих часов проверяется свежий снимок, уже собранное не присылается.</div>
     {feedback&&<div className="ma-info" role="status">{feedback}</div>}
     <div className="ma-save"><div><b>{dirty?'Есть несохранённые изменения':'Настройки сохранены'}</b><small>{dirty?'Сохраните, чтобы бот применил их.':'Изменения вступают в силу после сохранения.'}</small></div><button className="ma-button primary" disabled={!dirty||saving||!available||!validSettings(draft)} onClick={save}>{saving?'Сохраняем…':'Сохранить'}</button></div>
    </>}
    {tab==='tools'&&<>
     <div className="ma-page-title"><p className="ma-kicker">GOBLIN CODEX</p><h1>Инструменты</h1><p>Расчёты и справочник {demo?'в демонстрационном режиме':'с вашей привязанной фермой'}.</p></div>
     <label className="ma-search"><span>Поиск по справочнику</span><input type="search" placeholder="Например, урожай или NFT" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
     {!filter&&<section className="ma-panel"><div className="ma-section-head"><h2>Популярное</h2><span className="ma-muted">Быстрый доступ</span></div><div className="ma-link-grid">{featured.map(ref=>{const t=topics.find(x=>x.id===ref)!;return <UrlButton key={ref} href={toolLink(ref)} className="ma-tool-card"><Sprite src={icon(topicSprites[ref])}/><b>{t.label}</b></UrlButton>})}</div></section>}
     {groups.map(g=>{const matches=visibleTools.filter(t=>t.group===g.id);return matches.length?<details className="ma-panel ma-cat-group" key={g.id} open={filter?true:undefined}><summary><span className="ma-inline"><Sprite src={icon(g.sprite)}/><span><b>{g.label}</b><small>{matches.length} разделов</small></span></span><i/></summary>{matches.map(t=><UrlButton key={t.id} href={toolLink(t.id)} className="ma-tool-list"><Sprite src={icon(topicSprites[t.id]??'icons/codex.webp')}/><div><b>{t.label}</b><small>{t.hint}</small></div><span>Открыть</span></UrlButton>)}</details>:null;})}
     {!visibleTools.length&&<div className="ma-empty">Ничего не найдено.</div>}
     <UrlButton href="/codex" className="ma-button secondary">Открыть весь справочник</UrlButton>
    </>}
   </main>}
   {status==='ready'&&<nav className="ma-nav" aria-label="Разделы личного кабинета">{([['home','Ферма','buildings/house.png'],['notify','Уведомления','icons/scroll.webp'],['tools','Справочник','icons/codex.webp']] as const).map(([id,label,sprite])=><button key={id} type="button" className={tab===id?'active':''} aria-current={tab===id?'page':undefined} onClick={()=>navigate(id)}><img src={icon(sprite)} alt=""/><span>{label}</span>{id==='notify'&&dirty&&<i/>}</button>)}</nav>}
  </div>
 </div>;
}
