import {useEffect,useRef,useState} from 'react';
import {useFarmCalculator,useFarmSetting} from './FarmCalculatorContext';
import {getCurrentChapter,type ChapterInfo} from '../lib/chapters';
import {chapterPassTiers,chapterPassSprite,EMPTY_RACE_TASK,simulateChapterRace,raceWeeks,TICKET_ORDER_BASES,CAVE_DWELLERS_TICKET_WEARABLES,caveDwellerDeliveryTickets,type RaceTask,type TicketNpc} from '../lib/chapter-race';
import './ChapterRacePlanner.css';

const format=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const date=(v:number)=>new Date(v).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const num=(v:string)=>Math.max(0,Number(v)||0);
const fields=[['delivery','Тикеты за доставки'],['bounty','Тикеты за баунти'],['chore','Тикеты за поручения NPC'],['coins','Доставки за монеты, шт.'],['flower','Доставки за FLOWER, шт.'],['other','Прочие тикеты (без очков)']] as const;
function TaskFields({task,onChange}:{task:RaceTask;onChange:(t:RaceTask)=>void}){
  return <div className="cr-fields">
    {fields.map(([id,label])=><label key={id}>{label}<input type="number" step={1} min={0} value={task[id]} onChange={e=>onChange({...task,[id]:Math.floor(num(e.target.value))})}/></label>)}
    <label>Расходы, FLOWER<input type="number" step="any" min={0} placeholder="Неизвестны" value={task.cost??''} onChange={e=>onChange({...task,cost:e.target.value===''?null:num(e.target.value)})}/></label>
  </div>;
}
function BonusGuide(){
  const [npc,setNpc]=useState<TicketNpc>("Pumpkin' Pete"),[vip,setVip]=useState(false),[items,setItems]=useState<string[]>([]),[double,setDouble]=useState(false);
  return <details className="cr-disclosure">
    <summary>Проверить бонусы одной доставки</summary>
    <div className="cr-fields">
      <label>NPC<select value={npc} onChange={e=>setNpc(e.target.value as TicketNpc)}>{Object.entries(TICKET_ORDER_BASES).map(([name,value])=><option key={name}>{name}</option>)}</select></label>
      <label className="cr-check"><input type="checkbox" checked={vip} onChange={e=>setVip(e.target.checked)}/> VIP · +2</label>
      {CAVE_DWELLERS_TICKET_WEARABLES.map(item=><label key={item} className="cr-check"><input type="checkbox" checked={items.includes(item)} onChange={e=>setItems(s=>e.target.checked?[...s,item]:s.filter(x=>x!==item))}/>{item} · +1</label>)}
      <label className="cr-check"><input type="checkbox" checked={double} onChange={e=>setDouble(e.target.checked)}/> Double Delivery · первая доставка у NPC за день UTC</label>
    </div>
    <b>{caveDwellerDeliveryTickets(npc,vip,items,double)} Duende Cap</b>
    <p className="cr-muted">Для поручений NPC VIP даёт +2, активная одежда +1 за вещь. Баунти получают бонус одежды, но не VIP. Двойная доставка умножает весь итог только при действующем погодном эффекте и ещё не использованном бонусе этого NPC. Введите полученное количество в план вручную, чтобы не прибавить бонус дважды.</p>
  </details>;
}
function Planner({chapter}:{chapter:ChapterInfo}){
  const tiers=chapterPassTiers(chapter.slug);
  const [mode,setMode]=useState<'points'|'tickets'>('points');
  const [tier,setTier]=useState(tiers.length);
  const [manualPoints,setManualPoints]=useState(25000);
  const [targetTickets,setTargetTickets]=useState(1000);
  const [tickets,setTickets]=useState(0),[points,setPoints]=useState(0),[reserved,setReserved]=useState(0);
  const [daily,setDaily]=useState({...EMPTY_RACE_TASK}),[weekly,setWeekly]=useState({...EMPTY_RACE_TASK}),[today,setToday]=useState({...EMPTY_RACE_TASK});
  const [includeToday,setIncludeToday]=useState(false),[weeklyDay,setWeeklyDay]=useState(1);
  const [includePass,setIncludePass]=useState(false),[freeClaimed,setFreeClaimed]=useState(0),[premiumClaimed,setPremiumClaimed]=useState(0);
  const farm=useFarmCalculator();
  const [vip,setVip]=useFarmSetting('chapter-race-vip',false,s=>s.vip);
  const snapshot=farm?.selection.mode==='farm'?farm.snapshot:null;
  const chapterData=snapshot?.chapter?.name===chapter.name&&snapshot.chapter.ticket===chapter.ticket?snapshot.chapter:null;
  const snapshotLabel=snapshot?'#'+snapshot.id+' · '+new Date(snapshot.capturedAt).toLocaleString('ru-RU',{timeZone:'UTC'})+' UTC':'';
  const usable=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
  const edited=useRef({balance:false,points:false});
  const autoFrom=useRef({balance:'',points:''}),lastFarm=useRef('');
  const [imported,setImported]=useState<{balance?:string;points?:string}>({});
  const canImport=!!chapterData&&(usable(chapterData.balance)||usable(chapterData.points));
  // Fill each field once when a matching snapshot first arrives. A later
  // refresh must not silently overwrite a manual plan.
  useEffect(()=>{
    if(!snapshot||!chapterData)return;
    if(lastFarm.current!==snapshot.id){edited.current={balance:false,points:false};lastFarm.current=snapshot.id;setImported({});}
    const source=snapshot.id+':'+snapshot.capturedAt;
    const label=snapshotLabel;
    const applied:{balance?:string;points?:string}={};
    if(!edited.current.balance&&autoFrom.current.balance!==source&&usable(chapterData.balance)){
      autoFrom.current.balance=source;setTickets(chapterData.balance);applied.balance=label;
    }
    if(!edited.current.points&&autoFrom.current.points!==source&&usable(chapterData.points)){
      autoFrom.current.points=source;setPoints(chapterData.points);applied.points=label;
    }
    if(applied.balance||applied.points)setImported(previous=>({...previous,...applied}));
  },[snapshot?.id,snapshot?.capturedAt,chapterData?.balance,chapterData?.points,chapterData?.name,chapterData?.ticket]);
  function applyFarm(){
    if(!snapshot||!chapterData)return;
    const applied:{balance?:string;points?:string}={};
    if(usable(chapterData.balance)){setTickets(chapterData.balance);autoFrom.current.balance=snapshot.id+':'+snapshot.capturedAt;edited.current.balance=false;applied.balance=snapshotLabel;}
    if(usable(chapterData.points)){setPoints(chapterData.points);autoFrom.current.points=snapshot.id+':'+snapshot.capturedAt;edited.current.points=false;applied.points=snapshotLabel;}
    setImported(previous=>({...previous,...applied}));
  }
  const targetPoints=tier>0?tiers[tier-1]?.points??manualPoints:manualPoints;
  const targetTier=tiers[tier-1];
  const result=simulateChapterRace({chapter,now:Date.now(),today:includeToday,weeklyDay,tickets,points,reserved,targetTickets,targetPoints,mode,daily,weekly,remainingToday:today,pass:includePass?{vip,freeClaimed,premiumClaimed}:null});
  const rewardItems=(lane:'free'|'premium')=>Object.entries(targetTier?.[lane]??{}).map(([n,count])=><span className="cr-reward" key={n}>{chapterPassSprite(n)&&<img src={'/sprites/'+chapterPassSprite(n)} alt=""/>}{n}{count!==1?' ×'+count:''}</span>);
  return <section className="cr-planner">
    <header className="cr-header">
      <div><small>ПЛАНИРОВЩИК ГЛАВЫ</small><h2>{chapter.name}</h2><p>До {date(Date.parse(chapter.endDate))} 00:00 UTC</p></div>
      <img src="/sprites/icons/gold-pass.png" width={48} height={48} alt=""/>
    </header>
    <div className="cr-toggle" role="group" aria-label="Цель">{([['points','Chapter Pass'],['tickets','Тикеты']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{label}</button>)}</div>
    <div className="cr-fields">
      {mode==='points'?<label>Цель<select value={tier} onChange={e=>setTier(Number(e.target.value))}><option value={0}>Указать число очков</option>{tiers.map((t,i)=><option value={i+1} key={i}>{i+1} · {format(t.points)} очков · {Object.keys(t.free).join(', ')} / {Object.keys(t.premium).join(', ')}</option>)}</select></label>:<label>Цель, {chapter.ticket}<input min={0} type="number" value={targetTickets} onChange={e=>setTargetTickets(num(e.target.value))}/></label>}
      {mode==='points'&&tier===0&&<label>Цель, очки<input type="number" min={0} value={manualPoints} onChange={e=>setManualPoints(num(e.target.value))}/></label>}
      <label>Сейчас на балансе, {chapter.ticket}<input type="number" min={0} value={tickets} onChange={e=>{edited.current.balance=true;setTickets(num(e.target.value));setImported(old=>({...old,balance:undefined}));}}/>{imported.balance&&<small>Из снимка {imported.balance}</small>}</label>
      <label>Текущие очки Chapter Pass<input type="number" min={0} value={points} onChange={e=>{edited.current.points=true;setPoints(num(e.target.value));setImported(old=>({...old,points:undefined}));}}/>{imported.points&&<small>Из снимка {imported.points}</small>}</label>
      <label>Тикеты на другие покупки / ставки<input type="number" min={0} value={reserved} onChange={e=>setReserved(num(e.target.value))}/></label>
    </div>
    {snapshot&&<div className="cr-sub"><span>{chapterData?<>Снимок #{snapshot.id} · {new Date(snapshot.capturedAt).toLocaleString('ru-RU',{timeZone:'UTC'})} UTC · {snapshot.vip?'VIP активен в снимке':'без VIP в снимке'}{!usable(chapterData.balance)||!usable(chapterData.points)?' · часть данных недоступна, заполните вручную':''}</>:'Нет данных текущей главы в снимке: заполните вручную'}</span><button type="button" className="gc-btn-secondary" disabled={!canImport} onClick={applyFarm}>Подставить данные фермы</button></div>}
    {mode==='points'&&targetTier&&<div className="cr-rewards"><div><small>Free</small>{rewardItems('free')}</div><div><small>VIP (нужен активный доступ при получении)</small>{rewardItems('premium')}</div></div>}
    <div className="cr-metrics">
      <div><small>Прогноз к концу главы</small><strong>{result?format(mode==='tickets'?result.tickets:result.points):'—'}</strong><span>{mode==='tickets'?chapter.ticket:'очков'}</span></div>
      <div><small>Не хватает к цели</small><strong>{result?format(result.deficit):'—'}</strong></div>
      <div><small>Цель по сценарию</small><strong>{result?.alreadyReached?'Уже достигнута':result?.reached!==null&&result?.reached!==undefined?date(result.reached):'Не достигнута'}</strong><span>{result?.reached!==null&&result?.reached!==undefined&&result.costAtGoal!==null?'Расходы до цели: '+format(result.costAtGoal)+' FLOWER':'дата UTC, не обещание результата'}</span></div>
    </div>
    <p className="cr-muted">Очки и тикеты считаются отдельно: за тикет доставки или баунти — 5 очков, за тикет NPC-поручения — 3, за подходящую доставку за монеты или FLOWER — 10 очков. Трата тикетов не забирает очки. Баланс в расчёте показан за вычетом резерва на другие покупки.</p>
    <div className="cr-sub"><h3>План на обычный день</h3><span>После сегодняшнего дня</span></div>
    <TaskFields task={daily} onChange={setDaily}/>
    <details className="cr-disclosure" open={includeToday||undefined}>
      <summary>Остаток заданий на сегодня</summary>
      <label className="cr-check"><input type="checkbox" checked={includeToday} onChange={e=>setIncludeToday(e.target.checked)}/> Учесть только то, что ещё не выполнено сегодня (UTC)</label>
      {includeToday&&<TaskFields task={today} onChange={setToday}/>}
    </details>
    <details className="cr-disclosure">
      <summary>Дополнительные задания раз в неделю</summary>
      <label>Плановый день сдачи<select value={weeklyDay} onChange={e=>setWeeklyDay(Number(e.target.value))}>{['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'].map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label>
      <TaskFields task={weekly} onChange={setWeekly}/>
      <p className="cr-muted">Не повторяйте здесь задания, уже включённые в обычный день. День сдачи — ваша настройка, не обещание появления заданий.</p>
    </details>
    {tiers.length>0&&<details className="cr-disclosure">
      <summary>Тикеты из наград Chapter Pass</summary>
      <label className="cr-check"><input type="checkbox" checked={includePass} onChange={e=>setIncludePass(e.target.checked)}/> Учитывать ещё не полученные тикеты пропуска</label>
      {includePass&&<div className="cr-fields">
        <label>Последний полученный Free уровень<input type="number" min={0} max={tiers.length} value={freeClaimed} onChange={e=>setFreeClaimed(Math.min(tiers.length,num(e.target.value)))}/></label>
        <label>Последний полученный VIP уровень<input type="number" min={0} max={tiers.length} value={premiumClaimed} onChange={e=>setPremiumClaimed(Math.min(tiers.length,num(e.target.value)))}/></label>
        <label className="cr-check"><input type="checkbox" checked={vip} onChange={e=>setVip(e.target.checked)}/> Смогу забрать VIP-награды</label>
      </div>}
      <p className="cr-muted">Уже полученные уровни нужны для исключения двойного счёта. Наградные тикеты увеличивают баланс, но не начисляют очки. {includePass&&result?format(result.passTickets)+' тикетов в сценарии, из них уже доступно '+format(result.openingPassTickets)+'.':''}</p>
    </details>}
    {chapter.slug==='cave-dwellers'&&<BonusGuide/>}
    <div className="cr-sub"><h3>Расклад по неделям UTC</h3><span>{result?result.dailyCount+' будущих дней, '+result.weeklyCount+' еженедельных сдач':''}</span></div>
    {result&&<div className="cr-scroll"><table><thead><tr><th>Период</th><th>Тикеты +</th><th>Очки +</th><th>Баланс</th><th>Очки всего</th></tr></thead><tbody>{raceWeeks(result.timeline).map(w=><tr key={w.from}><td>{date(w.from)} — {date(w.to)}</td><td>{format(w.gainedTickets)}</td><td>{format(w.gainedPoints)}</td><td>{format(w.tickets)}</td><td>{format(w.points)}</td></tr>)}</tbody></table></div>}
    <p className="cr-muted">Расходы по введённым задачам: <b>{result?.cost!==null&&result?.cost!==undefined?format(result.cost)+' FLOWER':'оценка неполная'}</b>. Введите итоговые награды после действующих бонусов. Погода, состав будущих заданий, доступность ингредиентов и ставки аукционов не прогнозируются. Цель в тикетах — накопление, а не гарантия выигрыша лота.</p>
    <a className="cr-source" href="https://github.com/sunflower-land/sunflower-land/blob/42fd202dab6393b59f44de6591e7e77efa107cd7/src/features/game/types/tracks.ts" target="_blank" rel="noreferrer">Механика очков в исходном коде игры</a>
  </section>;
}
export default function ChapterRacePlanner({chapter}: {chapter?:ChapterInfo}={}){
  const active=chapter??getCurrentChapter();
  return active?<Planner key={active.slug} chapter={active}/>:<p>Расписание следующей главы ещё не опубликовано.</p>;
}
