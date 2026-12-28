import {useEffect,useRef,useState} from 'react';
import {dashboardSections,type DashboardTimer} from '../lib/farm-dashboard-model';
import {ALL_CATEGORIES,NOTIFICATION_GROUPS,MINIAPP_TOPICS as topics,miniappTopicLink,timerTopic,timerIcon,optionCount,defaultSettings,demoProfile,parseTime,sameSettings,shouldRefreshSnapshot,timeText,utcText,validSettings,type Account,type AccountResult,type Category,type Profile,type Settings,type NotificationDiagnostics,type MiniAppTab} from '../lib/miniapp-model';
import {groups,topicSprites} from '../lib/sfl-reference-topics';
import type {ProfitableDeliveries} from '../lib/profitable-deliveries';
import './telegram-miniapp.css';

type Tab=MiniAppTab;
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
const cloneSettings=(s:Settings):Settings=>({...s,fastMode:s.fastMode??true,categories:[...s.categories]});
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
function TimerRow({row,now,farmId}:{row:DashboardTimer;now:number;farmId?:string}){
 const due=row.at!==null&&row.at<=now;
 const unit=row.quantityType==='charges'?' зарядов':row.quantityType==='tiles'?' клеток':' шт.';
 const quantity=row.quantity==null?null:(row.quantityType==='expected'?'≈ ':row.quantityType==='base'?'База: ':'')+num(row.quantity)+unit;
 const topic=timerTopic(row),count=optionCount(row.count,['объект','объекта','объектов']);
 const caption=[row.action,row.count>1||!row.action?count:null].filter(Boolean).join(' · ');
 const label=topic?<UrlButton href={miniappTopicLink(topic,farmId)} className="ma-timer-link" label={'Открыть справочник: '+row.label}><b>{row.label}</b></UrlButton>:<b>{row.label}</b>;
 return <div className="ma-timer"><Sprite src={timerIcon(row)}/><div className="ma-timer-label">{label}<small>{caption}</small></div><div className="ma-timer-value"><strong className={due?'ready':''}>{due?(row.approx?'≈ Готово':'Готово'):row.at===null?'Неизвестно':(row.approx?'≈ ':'')+remaining(row.at,now)}</strong>{quantity&&<small>{quantity}</small>}</div></div>;
}
async function accountApi(initData:string,settings?:Settings):Promise<AccountResult>{
 const r=await fetch('/api/miniapp/account.json',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(settings?{initData,settings}:{initData})});
 const data=await r.json();if(!data||typeof data.status!=='string')throw Error('invalid response');
 return data as AccountResult;
}
export default function TelegramMiniApp({dev,demo,initialTab='home'}:{dev:boolean;demo:boolean;initialTab?:Tab}){
 const [theme,setTheme]=useState<'dark'|'light'>('dark');
 const [tab,setTab]=useState<Tab>(initialTab);
 const [status,setStatus]=useState<AppStatus>('loading');
 const [account,setAccount]=useState<Account|null>(null);
 const [available,setAvailable]=useState(true);
 const [diagnostics,setDiagnostics]=useState<NotificationDiagnostics|null>(null);
 const [diagnosticBusy,setDiagnosticBusy]=useState(false);
 const [saved,setSaved]=useState<Settings|null>(null);
 const [draft,setDraft]=useState<Settings|null>(null);
 const [profile,setProfile]=useState<Profile|null>(null);
 const [profileMessage,setProfileMessage]=useState('');
 const [saving,setSaving]=useState(false);
 const [feedback,setFeedback]=useState('');
 const [refreshing,setRefreshing]=useState(false);
 const [filter,setFilter]=useState('');
 const [more,setMore]=useState(false);
 const [moreDeliveries,setMoreDeliveries]=useState(false);
 const [now,setNow]=useState(0);
 const auth=useRef('');
 const mainRef=useRef<HTMLElement|null>(null);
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
   if(result.status==='ready'){setAccount(result.account);setAvailable(result.available);setDiagnostics(result.diagnostics??null);setSaved(result.settings);setDraft(cloneSettings(result.settings));setStatus('ready');}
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
  if(data.status==='pending'){setProfileMessage('Ферма обновляется. Попробуйте чуть позже.');return;}
  if(data.status!=='ready'||!data.snapshot?.readiness||!Number.isFinite(Date.parse(data.snapshot.capturedAt)))throw Error('unavailable');
  const p:Profile={id:String(data.snapshot.id),name:String(data.snapshot.name),level:data.snapshot.level,capturedAt:data.snapshot.capturedAt,vip:data.snapshot.vip===true,readiness:data.snapshot.readiness,routine:Array.isArray(data.snapshot.routine)?data.snapshot.routine:[]};
  if(p.id!==id)throw Error('incorrect farm');
  // Publish the farm itself first: a slow market must not delay the dashboard.
  const prev=profileRef.current,initial=prev?.capturedAt===p.capturedAt?{...p,profitableDeliveries:prev.profitableDeliveries}:p;
  profileRef.current=initial;setProfile(initial);setProfileMessage('');
  // The same server-side historical valuation powers the bot's delivery alerts.
  // Never show raw deliveries if the market or snapshot has not been validated.
  let priced:ProfitableDeliveries|undefined;
  try{
   const response=await fetch('/api/farm-profile.json?id='+encodeURIComponent(id)+'&view=profitable-deliveries',{cache:'no-store',signal:AbortSignal.timeout(15000)});
   const orders:ProfitableDeliveries=await response.json();
   if(orders.status==='ready'&&Date.parse(orders.capturedAt)===Date.parse(p.capturedAt))priced=orders;
  }catch{}
  if(profileRef.current===initial){const updated={...p,profitableDeliveries:priced};profileRef.current=updated;setProfile(updated);}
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
   }catch{if(alive)setProfileMessage('Данные фермы временно недоступны.');}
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
    if(response.status==='refreshing'){queued=true;setProfileMessage('Запрос на обновление отправлен. Данные появятся через некоторое время.');}
    else if(response.status==='limited')setProfileMessage('Коллектор уже проверяет данные. Подождите немного.');
   }
   await readProfile(account.farmId,true);
   if(queued&&profileRef.current?.capturedAt===before)setProfileMessage('Запрос на обновление отправлен. Данные появятся через некоторое время.');
  }catch{setProfileMessage('Не удалось обновить снимок. Попробуйте позже.');}
  finally{refreshLock.current=false;setRefreshing(false);}
 }
 async function checkNotifications(){
  if(demo||!auth.current||diagnosticBusy)return;
  setDiagnosticBusy(true);
  try{const response=await accountApi(auth.current);if(response.status==='ready'){setDiagnostics(response.diagnostics??null);setAvailable(response.available);}else setDiagnostics(null);}
  catch{setDiagnostics(null);}finally{setDiagnosticBusy(false);}
 }
 function navigate(next:Tab){setTab(next);mainRef.current?.scrollTo({top:0,behavior:'instant'});if(next==='notify')void checkNotifications();}
 function change(partial:Partial<Settings>){setDraft(d=>d?{...d,...partial}:d);setFeedback('');}
 function category(key:Category){if(!draft)return;change({categories:draft.categories.includes(key)?draft.categories.filter(k=>k!==key):[...draft.categories,key]});}
 async function save(){
  if(!draft||!dirty||saving||!validSettings(draft))return;
  setSaving(true);setFeedback('');
  try{
   if(demo){const next={...cloneSettings(draft),revision:draft.revision+1};setSaved(next);setDraft(cloneSettings(next));setFeedback('Демо-настройки сохранены в этой сессии.');return;}
   const response=await accountApi(auth.current,draft);
   if(response.status==='ready'){setDiagnostics(response.diagnostics??null);setSaved(response.settings);setDraft(cloneSettings(response.settings));setFeedback('Настройки сохранены.');try{telegram()?.HapticFeedback?.notificationOccurred?.('success');}catch{}}
   else if(response.status==='conflict'){setSaved(response.settings);setDraft({...draft,revision:response.settings.revision});setFeedback('Настройки изменились в боте. Проверьте текущий выбор и сохраните ещё раз, если нужно.');}
   else if(response.status==='unauthorized'){setFeedback('Сессия истекла. Закройте приложение и откройте его снова в Telegram.');}
   else if(response.status==='unbound'){setStatus('unbound');setAccount(null);}
   else setFeedback('Не удалось сохранить. Настройки не изменены.');
  }catch{setFeedback('Не удалось подтвердить сохранение. Проверьте соединение и попробуйте снова.');}
  finally{setSaving(false);}
 }
 const nowValue=now||Date.now();
 const estimate=profile?.profitableDeliveries;
 const profitable=estimate?.status==='ready'&&profile&&nowValue-Date.parse(profile.capturedAt)<=15*60000?estimate.orders:[];
 const shownReadiness=profile?{...profile.readiness,timers:profile.readiness.timers.filter(t=>t.group!=='deliveries'||t.name==='Telegram')}:null;
 const sections=shownReadiness?dashboardSections(shownReadiness,nowValue,4,'all'):null;
 const deliveryRows=profitable.slice(0,4);
 const routineRows=profile&&nowValue-Date.parse(profile.capturedAt)<=15*60000?(profile.routine??[]).filter(r=>r.validUntil>nowValue):[];
 const weatherRows=routineRows.filter(r=>r.category==='weather'),routine=routineRows.filter(r=>r.category!=='weather');
 const stale=profile?nowValue-Date.parse(profile.capturedAt)>15*60000:false;
 const farmLink=account&&!demo?'/codex/farms?id='+encodeURIComponent(account.farmId):'/codex/farms';
 const selectedFarm=account&&!demo?account.farmId:undefined;
 const toolLink=(ref:string)=>miniappTopicLink(ref,selectedFarm);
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
   </main>:account&&draft&&saved&&<main ref={mainRef} className="ma-main">
    {tab==='home'&&<>
     <section className="ma-farm-card">
      <div className="ma-farm-top"><div><p className="ma-kicker">МОЯ ФЕРМА</p><h1>{account.name}</h1><p className="ma-id">#{account.farmId}{profile?.level!=null?' · Ур. '+profile.level:''}{profile?.vip?' · VIP':''}</p></div><img className="ma-farm-image" src="/images/brand/sunflower-land.webp" alt=""/></div>
      <div className="ma-farm-bottom"><span className={'ma-status '+(stale?'warn':'')}><i/>{profile?'Данные '+ago(profile.capturedAt,nowValue):'Загрузка фермы'}</span><button className="ma-text-btn" onClick={refresh} disabled={refreshing}>{refreshing?'Обновляем…':'Обновить'}</button></div>
     </section>
     {profileMessage&&<div className="ma-info" role="status">{profileMessage}</div>}
     {stale&&<div className="ma-info warn">Данные старше 15 минут. После сборов обновите ферму.</div>}
     {!!weatherRows.length&&<section className="ma-panel ma-profitable"><div className="ma-section-head"><h2>Погода на ферме</h2><UrlButton href={toolLink('weather')} className="ma-text-link">Как защититься</UrlButton></div>{weatherRows.map(r=><div className="ma-delivery" key={r.key}><Sprite src={r.icon??icon('icons/codex.webp')}/><div><b>{r.label}</b><small>{r.action} · {r.detail}</small></div></div>)}</section>}
     <section className="ma-metrics" aria-label="Готовность фермы">
      <div className="ma-metric ready"><Sprite src={icon('crops/sunflower/crop.png')}/><span>Готово</span><strong>{sections?sections.ready.length+profitable.length+routine.length:'—'}</strong><small>позиций</small></div>
      <div className="ma-metric"><Sprite src={icon('sfts/clock.webp')}/><span>До 4 часов</span><strong>{sections?sections.soon.length:'—'}</strong><small>позиций</small></div>
      <div className="ma-metric"><Sprite src={icon('resources/plot.png')}/><span>Свободно</span><strong>{sections?sections.idle.reduce((s,x)=>s+x.count,0):'—'}</strong><small>объектов</small></div>
     </section>
     <section className="ma-panel"><div className="ma-section-head"><div><p className="ma-kicker">ПУЛЬС ФЕРМЫ</p><h2>Можно сделать сейчас</h2></div><UrlButton href={farmLink} className="ma-text-link">Открыть ферму</UrlButton></div>
      {sections?sections.ready.length?<>{sections.ready.slice(0,more?sections.ready.length:4).map((r,i)=><TimerRow key={r.name+':'+i} row={r} now={nowValue} farmId={selectedFarm}/>)}{sections.ready.length>4&&<button className="ma-show-more" onClick={()=>setMore(x=>!x)}>{more?'Свернуть':'Ещё '+(sections.ready.length-4)+' позиций'}</button>}</>:<div className="ma-empty">{profitable.length?'Других готовых дел сейчас нет.':'Пока нет готовых ресурсов или доступных действий.'}</div>:<div className="ma-empty">Загружаем данные фермы…</div>}
     </section>
     {!!sections?.soon.length&&<section className="ma-panel"><div className="ma-section-head"><h2>На подходе</h2><span className="ma-muted">Следующие 4 часа</span></div>{sections.soon.slice(0,3).map((r,i)=><TimerRow key={r.name+':'+i} row={r} now={nowValue} farmId={selectedFarm}/>)}</section>}
     {estimate?.status==='ready'&&profitable.length>0&&<section className="ma-panel ma-profitable"><div className="ma-section-head"><h2>Выгодные доставки ({profitable.length})</h2><UrlButton href={toolLink('operations')} className="ma-text-link">Все заказы</UrlButton></div>{deliveryRows.map((o,i)=><div className="ma-delivery" key={o.npc+o.readyAt+i}><Sprite src={icon('icons/scroll.webp')}/><div><b>{o.npc}</b><small>{o.items.map(x=>num(x.required)+' '+x.name).join(' · ')}</small></div><strong>+{o.profit.toLocaleString('ru-RU',{maximumFractionDigits:6})} <img src={icon('icons/flower_token.webp')} alt="FLOWER"/></strong></div>)}</section>}
     {!!routine.length&&<section className="ma-panel ma-profitable"><div className="ma-section-head"><div><h2>Ежедневные дела ({routine.length})</h2><small>По последнему снимку фермы</small></div><button className="ma-text-btn" onClick={()=>navigate('notify')}>Настроить</button></div>{routine.slice(0,5).map((r,i)=><div className="ma-delivery" key={r.key+i}><Sprite src={r.icon??icon('icons/scroll.webp')}/><div><UrlButton href={toolLink(r.topic)} className="ma-timer-link"><b>{r.label}</b></UrlButton><small>{r.action}{r.detail?' · '+r.detail:''}</small></div></div>)}{routine.length>5&&<small>Остальные события можно включить в уведомлениях.</small>}</section>}
     <button className="ma-notify-card" onClick={()=>navigate('notify')}><Sprite src={icon('icons/scroll.webp')}/><div><b>Уведомления</b><small>{saved.enabled?'Включены · '+saved.categories.length+' механик':'Выключены · выбрать события'}</small></div><span className={'ma-badge '+(saved.enabled?'green':'')}>{saved.enabled?'Вкл':'Выкл'}</span></button>
     <section className="ma-panel ma-shortcuts"><div className="ma-section-head"><h2>Быстрый доступ</h2><button className="ma-text-btn" onClick={()=>navigate('tools')}>Все инструменты</button></div><div className="ma-link-grid">{featured.slice(0,4).map(ref=>{const t=topics.find(x=>x.id===ref)!;return <UrlButton key={ref} href={toolLink(ref)} className="ma-tool-card"><Sprite src={icon(topicSprites[ref])}/><b>{t.label}</b></UrlButton>})}</div></section>
     <section className="ma-panel ma-tickets"><Sprite src={icon('icons/gold-pass.png')}/><div><b>Рейтинг тикетов</b><small>{account.ticketsTracked?'Отслеживание включено':'Отслеживание выключено'}</small></div><UrlButton href={BOT} className="ma-text-link">Открыть бот</UrlButton></section>
    </>}
    {tab==='notify'&&<>
     <div className="ma-page-title"><p className="ma-kicker">НАСТРОЙКИ ФЕРМЫ</p><h1>Уведомления</h1><p>Выберите события, о которых бот напишет вам в личный чат.</p></div>
     {!available&&<div className="ma-info warn">Рассылка временно отключена администратором.</div>}
     <section className="ma-panel ma-master"><Sprite src={icon('icons/scroll.webp')}/><div><h2>Получать уведомления</h2><small>Готовые ресурсы и доступные действия</small></div><Toggle on={draft.enabled} label="Включить уведомления" disabled={!available} onChange={()=>change({enabled:!draft.enabled})}/></section>
     <section className="ma-panel ma-master"><Sprite src={icon('sfts/clock.webp')}/><div><h2>Быстрые уведомления</h2><small>{draft.fastMode?'По таймеру · активная ферма до раза в 2 минуты':'Только после подтверждения новым снимком'}</small><small>Если готовность известна заранее, бот напомнит без ожидания новой проверки.</small></div><Toggle on={draft.fastMode} label="Быстрые уведомления по таймеру" onChange={()=>change({fastMode:!draft.fastMode})}/></section>
     <section className="ma-panel ma-quiet">
      <div className="ma-section-head"><div className="ma-inline"><Sprite src={icon('sfts/clock.webp')}/><div><h2>Тихие часы</h2><small>Не беспокоить в выбранное время</small></div></div><Toggle on={draft.quietStart!==null} label="Тихие часы" onChange={()=>change(draft.quietStart===null?{quietStart:0,quietEnd:480}:{quietStart:null,quietEnd:null})}/></div>
      {draft.quietStart!==null&&draft.quietEnd!==null&&<p className="ma-info">За 30 минут до тихих часов бот предупредит, если в первый час тишины будут готовы выбранные ресурсы или действия.</p>}
      {draft.quietStart!==null&&draft.quietEnd!==null&&<div className="ma-time-grid"><label>С<input type="time" value={timeText(draft.quietStart)} onChange={e=>{const v=parseTime(e.target.value);if(v!==null)change({quietStart:v});}}/></label><label>До<input type="time" value={timeText(draft.quietEnd)} onChange={e=>{const v=parseTime(e.target.value);if(v!==null)change({quietEnd:v});}}/></label></div>}
      <div className="ma-tz-row"><label>Часовой пояс<select value={draft.utcOffset} onChange={e=>change({utcOffset:Number(e.target.value)})}>{Array.from({length:105},(_,i)=>-720+i*15).map(v=><option key={v} value={v}>{utcText(v)}</option>)}{draft.utcOffset%15!==0&&<option value={draft.utcOffset}>{utcText(draft.utcOffset)}</option>}</select></label><button className="ma-button ghost" onClick={()=>change({utcOffset:-new Date().getTimezoneOffset()})}>Мой часовой пояс</button></div>
      {!validSettings(draft)&&<p className="ma-error">Начало и конец тихих часов должны различаться.</p>}
     </section>
     <section className="ma-panel ma-quiet">
      <div className="ma-section-head"><div className="ma-inline"><Sprite src={icon('icons/scroll.webp')}/><div><h2>Помощь друзьям</h2><small>Ежедневное напоминание об уборке</small></div></div><Toggle on={draft.socialReminderMinute!=null} label="Напоминать об уборке у друзей" onChange={()=>change({socialReminderMinute:draft.socialReminderMinute==null?20*60:null})}/></div>
      {draft.socialReminderMinute!=null&&<><div className="ma-time-grid"><label>Время напоминания<input type="time" value={timeText(draft.socialReminderMinute)} onChange={e=>{const v=parseTime(e.target.value);if(v!==null)change({socialReminderMinute:v});}}/></label></div><p className="ma-info">По вашему часовому поясу, если уведомления включены и не действуют тихие часы. Бот не проверяет, помогали ли вы сегодня.</p></>}
     </section>
     <div className="ma-section-head ma-cat-head"><div><h2>Механики</h2><small>{draft.categories.length} из {ALL_CATEGORIES.length} выбрано</small></div><div className="ma-actions"><button className="ma-text-btn" onClick={()=>change({categories:[...ALL_CATEGORIES]})}>Все</button><button className="ma-text-btn" onClick={()=>change({categories:[]})}>Снять все</button></div></div>
     {NOTIFICATION_GROUPS.map((group,i)=><details className="ma-panel ma-cat-group" key={group.title} open={i===0?true:undefined}><summary><span><b>{group.title}</b><small>{group.rows.filter(r=>draft.categories.includes(r[0])).length} из {group.rows.length}</small></span><i/></summary>{group.rows.map(([key,label,sprite,hint])=><div className="ma-category" key={key}><Sprite src={icon(sprite)}/><div><b>{label}</b><small>{hint}</small></div><Toggle on={draft.categories.includes(key)} label={label} onChange={()=>category(key)}/></div>)}</details>)}
     {draft.categories.includes('deliveries')&&<section className="ma-panel ma-profitable"><div className="ma-section-head"><div><h2>Выгодные доставки</h2><small>Заказы, которые доступны сейчас</small></div><UrlButton href={toolLink('operations')} className="ma-text-link">Открыть заказы</UrlButton></div>{demo?<p className="ma-info">В рабочем кабинете здесь будут только доступные заказы с положительной денежной оценкой.</p>:(estimate?.status!=='ready'||stale)?<p className="ma-info">Оценка пока недоступна: нужны свежие данные о ферме и рынке.</p>:profitable.length===0?<p className="ma-info">Выгодных доставок с подтверждённой стоимостью сейчас нет.</p>:(moreDeliveries?profitable:deliveryRows).map((o,i)=><div className="ma-delivery" key={o.npc+o.readyAt+i}><Sprite src={icon('icons/scroll.webp')}/><div><b>{o.npc}</b><small>{o.items.map(x=>num(x.required)+' '+x.name).join(' · ')}</small><small>Расход {num(o.cost)} · награда {num(o.reward)} FLOWER</small></div><strong>+{o.profit.toLocaleString('ru-RU',{maximumFractionDigits:6})} <img src={icon('icons/flower_token.webp')} alt="FLOWER"/></strong></div>)}{profitable.length>4&&<button className="ma-show-more" onClick={()=>setMoreDeliveries(v=>!v)}>{moreDeliveries?'Свернуть':'Ещё '+(profitable.length-4)+' выгодных заказов'}</button>}<p className="ma-info">Прибыль = награда в FLOWER и эквивалент монет минус стоимость ресурсов по медиане минимальных цен за 7 дней. Для неторгуемых блюд учитываем базовую стоимость ингредиентов без времени приготовления. Тикеты и предметы в денежную прибыль не входят. Каждый заказ оценён отдельно.</p></section>}
     {!demo&&<details className="ma-panel ma-cat-group ma-coverage ma-diagnostics"><summary><span><b>Работа уведомлений</b><small>{diagnostics?.mode==='quiet'?'Пауза: тихие часы':diagnostics?.mode==='active'?'Уведомления активны':diagnostics?.mode==='disabled'?'Уведомления выключены':diagnostics?.mode==='no_categories'?'Нет выбранных событий':'Статус пока неизвестен'}</small></span><i/></summary>
      {diagnostics?<><p><b>Последняя проверка:</b> {diagnostics.lastCheckAt?ago(diagnostics.lastCheckAt,nowValue):'пока нет данных'}{diagnostics.lastCheckStatus==='error'?' · повторяем проверку':diagnostics.lastCheckStatus==='awaiting_snapshot'?' · ждём свежие данные':diagnostics.lastCheckStatus==='waiting_new_snapshot'?' · ждём новый снимок':''}</p>
      <p><b>Последнее сообщение:</b> {diagnostics.lastDeliveryAt?ago(diagnostics.lastDeliveryAt,nowValue):'пока нет данных'}</p>
      {diagnostics.mode==='quiet'&&diagnostics.quietUntil&&<p>Пауза до {new Date(Date.parse(diagnostics.quietUntil)+saved.utcOffset*60000).toISOString().slice(11,16)} по выбранному часовому поясу.</p>}
      {diagnostics.lastDeliveryStatus&&diagnostics.lastDeliveryStatus!=='sent'&&<p>{({pending:'Отправка начата; подтверждение ещё не получено.',retry:'Telegram временно ограничил отправку. Повторим.',rejected:'Сообщение отклонено. Повторим отправку.',uncertain:'Telegram не подтвердил доставку.',forbidden:'Бот заблокирован в Telegram.'} as Record<string,string>)[diagnostics.lastDeliveryStatus]??'Состояние доставки неизвестно.'}</p>}
      {!!diagnostics.lastDeliveryCategories?.length&&<p>Последняя попытка: {diagnostics.lastDeliveryCategories.map(c=>NOTIFICATION_GROUPS.flatMap(g=>g.rows.map(r=>({key:r[0],label:r[1]}))).find(r=>r.key===c)?.label??c).join(', ')}</p>}</>:<p>Состояние пока недоступно.</p>}
      <div className="ma-diagnostic-actions"><small>Обновляет только состояние бота, не данные фермы.</small><button className="ma-button secondary" onClick={checkNotifications} disabled={diagnosticBusy}>{diagnosticBusy?'Обновляем…':'Обновить статус'}</button></div>
     </details>}
     <details className="ma-panel ma-cat-group ma-coverage"><summary><span><b>Что пока не отслеживается</b><small>Покрытие пилотной версии</small></span><i/></summary><p>Пока нет отдельных уведомлений о некоторых сезонных наградах и продаже животных в баунти. Погода учитывается по прогнозу фермы; после начала и конца события нужен свежий снимок. Показаны только события, которые можно подтвердить по данным API игры.</p></details>
     <div className="ma-info">Быстрый режим следит за известными таймерами каждые 15 секунд. При готовых или скоро готовых ресурсах свежий снимок запрашивается до раза в 2 минуты, иначе реже. Без него готовность подтверждается свежим снимком, обычно от 5 минут. Если посадить и собрать между снимками, бот может не увидеть цикл. После тихих часов нужен новый снимок.</div>

    </>}
    {tab==='tools'&&<>
     <div className="ma-page-title"><p className="ma-kicker">GOBLIN CODEX</p><h1>Инструменты</h1><p>Расчёты и справочник {demo?'в демонстрационном режиме':'с вашей привязанной фермой'}.</p></div>
     <label className="ma-search"><span>Поиск по справочнику</span><input type="search" placeholder="Например, урожай или NFT" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
     {!filter&&<section className="ma-panel"><div className="ma-section-head"><h2>Популярное</h2><span className="ma-muted">Быстрый доступ</span></div><div className="ma-link-grid">{featured.map(ref=>{const t=topics.find(x=>x.id===ref)!;return <UrlButton key={ref} href={toolLink(ref)} className="ma-tool-card"><Sprite src={icon(topicSprites[ref])}/><b>{t.label}</b></UrlButton>})}</div></section>}
     {groups.map(g=>{const matches=visibleTools.filter(t=>t.group===g.id);return matches.length?<details className="ma-panel ma-cat-group" key={g.id} open={filter?true:undefined}><summary><span className="ma-inline"><Sprite src={icon(g.sprite)}/><span><b>{g.label}</b><small>{matches.length} разделов</small></span></span><i/></summary>{matches.map(t=><UrlButton key={t.id} href={toolLink(t.id)} className="ma-tool-list"><Sprite src={icon(topicSprites[t.id]??'icons/codex.webp')}/><div><b>{t.label}</b><small>{t.hint}</small></div><span>Открыть</span></UrlButton>)}</details>:null;})}
     {!visibleTools.length&&<div className="ma-empty">Ничего не найдено.</div>}
     <UrlButton href={miniappTopicLink('optimizer',selectedFarm)} className="ma-button secondary">Открыть весь справочник</UrlButton>
    </>}
   </main>}
   {status==='ready'&&tab==='notify'&&draft&&(dirty||saving||feedback)&&<div className="ma-save" role="status">
    <div><b>{dirty||saving?'Изменения не сохранены':'Настройки сохранены'}</b>{feedback&&<small>{feedback}</small>}</div>
    {dirty||saving?<button className="ma-button primary" disabled={saving||!available||!validSettings(draft)} onClick={save}>{saving?'Сохраняем…':'Сохранить'}</button>:<button className="ma-text-btn" onClick={()=>setFeedback('')} aria-label="Закрыть сообщение">Закрыть</button>}
   </div>}
   {status==='ready'&&<nav className="ma-nav" aria-label="Разделы личного кабинета">{([['home','Ферма','buildings/house.png'],['notify','Уведомления','icons/scroll.webp'],['tools','Справочник','icons/codex.webp']] as const).map(([id,label,sprite])=><button key={id} type="button" className={tab===id?'active':''} aria-current={tab===id?'page':undefined} onClick={()=>navigate(id)}><img src={icon(sprite)} alt=""/><span>{label}</span>{id==='notify'&&dirty&&<i/>}</button>)}</nav>}
  </div>
 </div>;
}
