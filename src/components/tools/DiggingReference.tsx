import {useEffect,useMemo,useRef,useState} from 'react';
import {useFarmCalculator,FarmRefreshStatus} from '../FarmCalculatorContext';
import {digArtifact,DIG_FORMATIONS,DIG_BOOSTS,digMarkItems,pendingDigMarks,mergeDigMarks,solveDigging,type DigHole,type DigStatus} from '../../lib/sfl-digging';
import {equalArtifactRank,exactPrimaryTargets,type ArtifactTarget} from '../../lib/digging-advice';
import {cooldownSeconds,refreshWaitLabel} from '../../lib/farm-refresh';
import {sflItemIcon} from '../../lib/item-icons';
import {treasureCoins,profitableDigTargets,type DigEconomicBoosts} from '../../lib/digging-economics';
import {useDiggingEconomics,DigEconomyStrip,DigCellEconomics,DigFoundSummary,DiggingEconomics} from './DiggingEconomics';
import './DiggingReference.css';

const LABELS:Record<string,string>={'Sand':'Песок','Crab':'Краб','Camel Bone':'Кость верблюда','Clover Coin':'Клеверная монета','Seasonal Artefact':'Артефакт главы','Wood':'Древесина','Stone':'Камень','Vase':'Ваза','Hieroglyph':'Иероглиф','Old Bottle':'Старая бутылка','Cockle Shell':'Ракушка Cockle','Wooden Compass':'Деревянный компас','Sea Cucumber':'Морской огурец','Pipi':'Пипи','Seaweed':'Водоросли','Starfish':'Морская звезда','Clam Shell':'Ракушка Clam','Coral':'Коралл','Pearl':'Жемчужина','Pirate Bounty':'Пиратская добыча','Sand Shovel':'Лопата','Sand Drill':'Песчаный бур','Oil':'Нефть','Crimstone':'Кримстоун','Leather':'Кожа','Iron Compass':'Железный компас','Emerald Compass':'Изумрудный компас'};
const label=(s:string)=>LABELS[s]??s;
const coord=(x:number,y:number)=>String.fromCharCode(65+x)+(y+1);
const statusLabels:Record<DigStatus,string>={unknown:'Неизвестно',sand:'Открыт песок',crab:'Открыт краб',found:'Найден клад',possible:'Возможный клад',empty:'Клада нет',sure:'Гарантированный клад'};
const ARTEFACT_NUMBERS=['ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN','ELEVEN','TWELVE','THIRTEEN','FOURTEEN','FIFTEEN','SIXTEEN','SEVENTEEN','EIGHTEEN','NINETEEN','TWENTY','TWENTY_ONE','TWENTY_TWO','TWENTY_THREE','TWENTY_FOUR'];
const SHAPE_LABELS:Record<string,string>={HIEROGLYPH:'Иероглиф',OLD_BOTTLE:'Старые бутылки',COCKLE:'Ракушки Cockle',WOODEN_COMPASS:'Деревянный компас',SEA_CUCUMBERS:'Морские огурцы',SEAWEED:'Водоросли',CLAM_SHELLS:'Ракушки Clam',CORAL:'Коралл',PEARL:'Жемчужина',PIRATE_BOUNTY:'Пиратская добыча'};
const shapeName=(id:string)=>id.startsWith('ARTEFACT_')?(ARTEFACT_NUMBERS.includes(id.slice(9))?'Артефакт №'+(ARTEFACT_NUMBERS.indexOf(id.slice(9))+1):'Артефакт'):id.includes('_ARTEFACT_FORMATION')?({MONDAY:'Понедельник',TUESDAY:'Вторник',WEDNESDAY:'Среда',THURSDAY:'Четверг',FRIDAY:'Пятница',SATURDAY:'Суббота',SUNDAY:'Воскресенье'}[id.split('_')[0]]??'Артефакт дня'):SHAPE_LABELS[id]??label(id);
function Sprite({name,className=''}:{name:string;className?:string}){const src=sflItemIcon(name,'inventory')??sflItemIcon(name);return src?<img src={src} alt="" className={'gc-dig-sprite '+className}/>:<span aria-hidden="true" className={'gc-dig-fallback '+className}>?</span>;}
const utcDay=(t:number)=>new Date(t).toISOString().slice(0,10);
const stamp=(t:number)=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC';
function Shape({id,artifact,done,boosts}:{id:string;artifact:string|null;done:boolean;boosts:DigEconomicBoosts}){
 const form=DIG_FORMATIONS[id];if(!form)return null;
 const total=form.reduce((n,p)=>n+(treasureCoins(p.item==='Seasonal Artefact'?artifact??p.item:p.item,boosts)??0),0);
 const x=Math.min(...form.map(c=>c.x)),y=Math.min(...form.map(c=>c.y)),w=Math.max(...form.map(c=>c.x))-x+1,h=Math.max(...form.map(c=>c.y))-y+1;
 return <div className={'gc-dig-shape'+(done?' is-done':'')}><div className="gc-dig-mini" style={{gridTemplateColumns:'repeat('+w+', 24px)',gridTemplateRows:'repeat('+h+',24px)'}}>{form.map((p,i)=><div key={i} style={{gridColumn:p.x-x+1,gridRow:p.y-y+1}} title={label(p.item==='Seasonal Artefact'?artifact??p.item:p.item)}><Sprite name={p.item==='Seasonal Artefact'?artifact??p.item:p.item}/></div>)}</div><div><strong>{shapeName(id)}</strong><small>{done?'Собрана':form.length+' клеток'} · {total.toLocaleString('ru-RU',{maximumFractionDigits:2})} монет NPC</small></div></div>;
}
export default function DiggingReference(){
 const ctx=useFarmCalculator(),[now,setNow]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[]);
 const key=(ctx?.selection.mode==='farm'?'farm:'+ctx.selection.id:'manual')+':'+utcDay(now);
 return <DiggingBoard key={key} now={now} storageKey={'gc-dig-markings:v1:'+key}/>;
}
function DiggingBoard({now,storageKey}:{now:number;storageKey:string}){
 const ctx=useFarmCalculator();const isFarm=ctx?.selection.mode==='farm';
 const snapshot=isFarm&&ctx?.snapshot?.id===ctx.selection.id?ctx.snapshot:null;const data=snapshot?.digging;
 const economy=useDiggingEconomics();const [tab,setTab]=useState<'map'|'economy'|'prices'>('map');
 const [goal,setGoal]=useState<'artifact'|'profit'>('artifact');
 const [selected,setSelected]=useState(0),[inspected,setInspected]=useState(false),[filter,setFilter]=useState(false),[editOpen,setEditOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const [manual,setManual]=useState<DigHole[]>([]),[loaded,setLoaded]=useState(false);
 useEffect(()=>{
  try{setManual(pendingDigMarks([],JSON.parse(sessionStorage.getItem(storageKey)??'[]'),digArtifact(now)));}catch{/* storage unavailable */}
  setLoaded(true);
 },[storageKey]);
 useEffect(()=>{if(loaded)try{sessionStorage.setItem(storageKey,JSON.stringify(manual));}catch{/* storage unavailable */}},[storageKey,manual,loaded]);
 const date=snapshot?Date.parse(snapshot.capturedAt):now;
 const boardDate=data?.lastDigAt??date;
 const outdated=!!data&&(utcDay(date)!==utcDay(now)||utcDay(boardDate)!==utcDay(now));
 const artifact=digArtifact(boardDate);
 const confirmed=useMemo(()=>data?.holes??[],[data?.holes]);
 const editable=!isFarm||!!data&&!outdated&&!data.invalid;
 const pending=useMemo(()=>editable?pendingDigMarks(confirmed,manual,artifact):[],[editable,confirmed,manual,artifact]);
 const holes=useMemo(()=>mergeDigMarks(confirmed,pending,artifact),[confirmed,pending,artifact]);
 const localIndices=new Set(pending.map(h=>h.y*10+h.x));
 const confirmedIndices=new Set(confirmed.map(h=>h.y*10+h.x));
 const selectedEditable=editable&&!confirmedIndices.has(selected);
 useEffect(()=>{
  if(!editable||!loaded)return;
  setManual(prev=>{const next=pendingDigMarks(confirmed,prev,artifact);return JSON.stringify(prev)===JSON.stringify(next)?prev:next;});
 },[editable,confirmed,artifact,loaded]);
 useEffect(()=>{
  const el=dialog.current;if(!el)return;
  if(editOpen&&selectedEditable&&tab==='map'){if(!el.open)el.showModal();}
  else if(el.open)el.close();
  if(editOpen&&(!selectedEditable||tab!=='map'))setEditOpen(false);
 },[editOpen,selectedEditable,tab]);
 const solution=useMemo(()=>solveDigging(holes,isFarm&&!outdated&&!data?.invalid?data?.patterns??null:null,artifact,120_000,isFarm&&!outdated&&!data?.invalid?data?.completed??[]:[]),[holes,isFarm,outdated,data?.patterns,data?.completed,data?.invalid,artifact]);
 const disabled=isFarm&&(!data||outdated||data.invalid)||solution.analysis==='conflict';
 const cells=solution.cells;
 const sure=disabled?[]:cells.filter(c=>c.status==='sure');
 const recommended=profitableDigTargets(sure,economy.boosts,economy.p,economy.shovel);
 const possible=disabled?[]:cells.filter(c=>c.status==='possible');
 const found=holes.filter(c=>c.item!=='Sand'&&c.item!=='Crab');
 const artefacts=artifact?found.filter(c=>c.item===artifact).length:null;
 const artefactTotal=data?.patterns?data.patterns.reduce((sum,id)=>sum+(DIG_FORMATIONS[id]?.filter(p=>p.item==='Seasonal Artefact').length??0),0):null;
 const advice=disabled||solution.analysis==='conflict'?undefined:solution.artifactAdvice;
 const targets=(advice?.targets??[]).slice(0,3);
 const preferred=goal==='artifact'?targets[0]?.index:recommended.profitable[0]?recommended.profitable[0].cell.y*10+recommended.profitable[0].cell.x:undefined;
 const best=targets[0];
 const tied=best?(advice?.targets.filter(t=>equalArtifactRank(t,best)).length??0):0;
 const primary=exactPrimaryTargets(advice);
 const primaryCells=new Set(primary.map(t=>t.index));
 const equalDirect=primary.length>1;
 const multiChoice=goal==='artifact'&&equalDirect;
 const showRecommended=(index:number)=>!disabled&&(multiChoice?primaryCells.has(index):preferred===index);
 const directTieInfo=equalDirect&&best?.kind==='direct'&&primary.some(t=>(t.information??0)<(best.information??0)-1e-8);

 const cellName=(index:number)=>coord(index%10,Math.floor(index/10));
 const anchorName=(t:ArtifactTarget)=>t.anchor?cellName(t.anchor.index)+(t.anchor.related===undefined?'':' + '+cellName(t.anchor.related)):'';
 const adviceLabel=(t:ArtifactTarget)=>t.kind==='artifact'?'Точный артефакт':advice?.method==='exact'&&t.kind==='direct'?'Возможный артефакт':t.anchor?(t.anchor.related===undefined?'Проверка кости ':'Проверка костей ')+anchorName(t):'Разведка';
 const detail=inspected?advice?.targets.find(t=>t.index===selected)??best:best;
 const selectCell=(index:number,showEditor=false)=>{setSelected(index);setInspected(true);setEditOpen(showEditor&&editable&&!confirmedIndices.has(index));};
 const adviceReason=(t:ArtifactTarget)=>{
  if(t.kind==='artifact')return 'Артефакт следует из открытых подсказок.';
  if(t.anchor){const a=t.anchor;return [a.direct?'Артефакт: '+a.direct:null,a.bone?'кость: '+a.bone:null,a.nearby?'клад рядом: '+a.nearby:null,a.unrelated?'без связи: '+a.unrelated:null].filter(Boolean).join(' · ')+' (из '+a.total+')';}
  if(t.evidence)return (t.evidence.total-t.coverage)+' из '+t.evidence.total+' размещений без подсказки об артефакте. Пустой ход возможен.';
  if(advice?.method==='exact'&&t.share!==undefined&&t.share>0)return 'Артефакт в '+t.direct+' из '+t.coverage+' допустимых раскладок.';
  if(advice?.method==='clues')return holes.length===0?'Внутри поля можно проверить четыре соседние клетки.':'Позволяет проверить ещё неизвестных соседей.';
  return 'Результат различает возможные положения артефактов.';
 };
 const target=cells[selected];
 const snapshotWait=isFarm&&snapshot?cooldownSeconds(snapshot.capturedAt,now,'digging')??0:0;
 const serverWait=ctx?.refreshNotice?.retryAt?Math.max(0,Math.ceil((ctx.refreshNotice.retryAt-now)/1000)):0;
 const refreshWait=Math.max(snapshotWait,serverWait);
 const cooling=refreshWait>0;
 const remaining=Math.max(0,Math.floor((Date.parse(utcDay(now)+'T00:00:00Z')+86400000-now)/1000));
 const reset=[Math.floor(remaining/3600),Math.floor(remaining%3600/60),remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
 const completed=new Map<string,number>();for(const p of data?.completed??[])completed.set(p,(completed.get(p)??0)+1);
 function record(item:string){
  if(!selectedEditable)return;
  setManual(old=>pendingDigMarks(confirmed,[...old.filter(h=>h.y*10+h.x!==selected),...(item?[{x:selected%10,y:Math.floor(selected/10),item,dugAt:null}]:[])],artifact));
  setEditOpen(false);
 }
 return <section className="gc-dig">
 <div className="gc-dig-intro">
 <div><h2>Карта раскопок</h2><p>{isFarm?snapshot?'Ферма #'+snapshot.id+' · '+snapshot.name:'Загружаем данные фермы…':'Ручной режим · отмечайте открытые клетки'}</p></div>
 <div className="gc-dig-reset"><small>До сброса в 00:00 UTC</small><strong>{reset}</strong></div>
 </div>
 <nav className="gc-dig-tabs" aria-label="Раскопки">{([{id:'map',label:'Карта',icon:'Sand Shovel'},{id:'economy',label:'Экономика',icon:'Coins'},{id:'prices',label:'Цены сокровищ',icon:'Pirate Bounty'}] as const).map(t=><button type="button" key={t.id} aria-pressed={tab===t.id} onClick={()=>setTab(t.id)}><Sprite name={t.icon}/>{t.label}</button>)}</nav>
 {isFarm&&!data&&<div className="gc-dig-notice" role="status">{ctx?.busy?'Получаем сохранённые раскопки…':'В снимке нет данных раскопок. Обновите ферму в настройках или переключитесь на ручной режим.'}</div>}
 {tab==='map'&&isFarm&&data&&<><div className="gc-dig-stats">
 <div><Sprite name="Sand Shovel"/><span>Осталось раскопок<strong>{outdated?'—':data.remaining}</strong><small>{data.actions} действий в снимке</small></span></div>
 <div><Sprite name={artifact??'Camel Bone'}/><span>Артефакты главы<strong>{artefacts??'—'} / {artefactTotal??3}</strong><small>{artifact?label(artifact):'Глава неизвестна'}</small></span></div>
 <div><Sprite name="Pirate Bounty"/><span>Найдено кладов<strong>{found.length}{data.patterns?' / '+data.patterns.reduce((n,p)=>n+(DIG_FORMATIONS[p]?.length??0),0):''}</strong><small>{holes.length} открытых клеток</small></span></div>
 <div><Sprite name="Sand Drill"/><span>Инструменты<strong>{data.shovels??'—'} / {data.drills??'—'}</strong><small>Лопаты / буры</small></span></div>
 </div><div className="gc-dig-subline"><span>Серия: {data.streak??'—'} дн. {data.claimedAt&&utcDay(data.claimedAt)===utcDay(now)?'· Награда получена сегодня':''}</span><span>Снимок: {stamp(date)} · проверка каждые 30 с</span>{data.lastDigAt&&<span>Последняя раскопка: {stamp(data.lastDigAt)}</span>}</div></>}
 {tab!=='prices'&&isFarm&&data&&!outdated&&now-date>15*60000&&<div className="gc-dig-notice">{tab==='map'?'Снимку больше 15 минут. Новые находки можно отметить вручную или обновить снимок.':'Снимку больше 15 минут. Итоги могут не включать последние раскопки.'}</div>}
 {outdated&&<div className="gc-dig-notice">Это карта предыдущего дня. Подсказки отключены до получения актуального поля. Откройте локацию в игре и обновите снимок фермы.</div>}
 {solution.analysis==='conflict'&&editable&&pending.length>0&&<div className="gc-dig-notice" role="status">Ручные отметки не согласуются с картой. Проверьте их: подсказки временно отключены.</div>}
 {data?.invalid&&isFarm&&<div className="gc-dig-notice">Часть данных поля не распознана. Не используйте эту карту как подсказку.</div>}
 {pending.length>0&&isFarm&&<small>Экономика и расход инструментов пока по снимку; ручные отметки учитываются на карте и в подсказках.</small>}
 {tab==='map'&&<DigEconomyStrip economy={economy} holes={isFarm?confirmed:holes} data={data} artifact={artifact} disabled={disabled}/>}
 {tab!=='map'?<DiggingEconomics economy={economy} holes={isFarm?confirmed:holes} data={data} artifact={artifact} disabled={disabled} tab={tab} label={label}/>:<div className="gc-dig-layout">
 <div className="gc-dig-card">
 <div className="gc-dig-card-head"><div><h3>Поле 10 × 10</h3><div className="gc-dig-tallies"><span className="gc-dig-dot sure"/> {sure.length} точно <span className="gc-dig-dot possible"/> {possible.length} возможно · {holes.length}/100 открыто</div></div>{isFarm?<button type="button" className="gc-btn-secondary" disabled={!snapshot||ctx?.busy||ctx?.refreshing||cooling} onClick={ctx?.refresh}>{ctx?.refreshing||ctx?.busy?'Обновляем…':cooling?'Через '+refreshWaitLabel(refreshWait):'Обновить'}</button>:<button type="button" className="gc-btn-secondary" onClick={()=>setManual([])}>Очистить</button>}</div>
 {isFarm&&<FarmRefreshStatus notice={ctx?.refreshNotice??null} now={now} className="gc-dig-refresh" digging/>}
 {preferred!==undefined&&!disabled&&(multiChoice?<div className="gc-dig-board-next gc-dig-board-multi"><Sprite name="Sand Shovel"/><span>Следующий раскоп <span className="gc-dig-equal-cells">{primary.slice(0,3).map(t=><button type="button" key={t.index} aria-label={'Выбрать '+cellName(t.index)} aria-pressed={inspected&&selected===t.index} onClick={()=>selectCell(t.index)}>{cellName(t.index)}</button>)}{primary.length>3&&<small>+{primary.length-3} на карте</small>}</span></span><small>{best?.kind==='artifact'?'Точные артефакты':'Равная доля прямой находки'}</small></div>:<button type="button" className="gc-dig-board-next" onClick={()=>selectCell(preferred)}><Sprite name="Sand Shovel"/><span>Следующий раскоп <strong>{coord(cells[preferred].x,cells[preferred].y)}</strong></span><small>{goal==='profit'?'Выгодная находка':best?.kind==='artifact'?'Точный артефакт':advice?.method==='exact'&&best?.kind==='direct'?'Возможный артефакт':'Разведка'}</small></button>)}
 <div className="gc-dig-board" aria-label="Карта раскопок, столбцы A–J, строки 1–10">
 <span/>{Array.from({length:10},(_,i)=><span className="gc-dig-axis" key={'col'+i}>{String.fromCharCode(65+i)}</span>)}
 {Array.from({length:10},(_,y)=><div className="gc-dig-row" key={y}><span className="gc-dig-axis">{y+1}</span>{cells.slice(y*10,y*10+10).map((c,i)=>{
 const index=y*10+i,st=disabled&&!c.item?'unknown':c.status,show=c.item??(!disabled&&(st==='sure'||st==='empty')?c.prediction:undefined),isSelected=selected===index,isRecommended=showRecommended(index);
 return <button type="button" key={index} aria-label={coord(c.x,c.y)+' — '+(show?label(show)+' · ':'')+statusLabels[st]+(isRecommended?' · Следующий раскоп':'')+(localIndices.has(index)?' · вручную':'')} aria-pressed={isSelected} title={coord(c.x,c.y)+' · '+(isRecommended?'Следующий раскоп · ':'')+statusLabels[st]+(show&&treasureCoins(show,economy.boosts)!==null?' · '+treasureCoins(show,economy.boosts)?.toLocaleString('ru-RU',{maximumFractionDigits:2})+' монет за 1 шт.':'')} onClick={()=>selectCell(index,true)} className={'gc-dig-cell '+st+(isSelected?' selected':'')+(filter&&st!=='sure'&&!c.item&&!isRecommended?' muted':'')+(!c.item&&show?' predicted':'')+(isRecommended?' recommended':'')+(localIndices.has(index)?' manual-entry':'')}>{localIndices.has(index)&&<span className="gc-dig-manual-marker" title="Ручная отметка">✎</span>}{show?<Sprite name={show}/>:st==='sure'?<span className="gc-dig-mark">✓</span>:st==='possible'?<span className="gc-dig-mark">?</span>:st==='empty'?<span className="gc-dig-mark">×</span>:isRecommended?<Sprite name="Sand Shovel" className="gc-dig-next-shovel"/>:null}{isRecommended&&<span className="gc-dig-next-badge" aria-hidden="true">1</span>}</button>;
 })}</div>)}
 </div>
 <div className="gc-dig-controls"><label className="gc-dig-switch"><input type="checkbox" checked={filter} onChange={e=>setFilter(e.target.checked)}/> Выделить точные клетки</label><span>{coord(target.x,target.y)}</span></div>
 {editable&&<div className="gc-dig-local-info"><small>{isFarm&&pending.length?'Ручные отметки: '+pending.length+' · до подтверждения снимком':'Нажмите на клетку и выберите находку.'}</small>{isFarm&&pending.length>0&&<button type="button" className="gc-btn-secondary" onClick={()=>setManual([])}>Сбросить отметки</button>}</div>}
 {selectedEditable&&inspected&&<button type="button" className="gc-btn-secondary gc-dig-open-picker" onClick={()=>setEditOpen(true)}>{target.item?'Изменить отметку':'Отметить '+cellName(selected)}</button>}
 {isFarm&&inspected&&confirmedIndices.has(selected)&&<small>Клетка {cellName(selected)} подтверждена снимком игры.</small>}
 <dialog ref={dialog} className="gc-dig-mark-dialog" aria-label={'Отметить клетку '+cellName(selected)} onClose={()=>setEditOpen(false)} onCancel={()=>setEditOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setEditOpen(false);}}>
  <div className="gc-dig-mark-panel">
   <div className="gc-dig-mark-head"><div><small>Результат раскопа</small><h3>Клетка {cellName(selected)}</h3></div><button type="button" className="gc-dig-mark-close" aria-label="Закрыть" onClick={()=>setEditOpen(false)}>×</button></div>
   <div className="gc-dig-mark-group" role="group" aria-label="Основные находки">{digMarkItems(artifact).slice(0,artifact?4:3).map(item=><button type="button" key={item} aria-label={label(item)} aria-pressed={target.item===item} onClick={()=>record(item)}><Sprite name={item}/><span>{label(item)}</span></button>)}</div>
   <div className="gc-dig-mark-group" role="group" aria-label="Сокровища">{digMarkItems(artifact).slice(artifact?4:3).map(item=><button type="button" key={item} aria-label={label(item)} aria-pressed={target.item===item} onClick={()=>record(item)}><Sprite name={item}/><span>{label(item)}</span></button>)}</div>
   {target.item&&selectedEditable&&<button className="gc-btn-secondary" type="button" onClick={()=>record('')}>Убрать отметку</button>}
  </div>
 </dialog>
 <DigFoundSummary economy={economy} holes={isFarm?confirmed:holes} data={data} label={label} compact outdated={outdated} unavailable={isFarm&&!data}/>
 </div>
 <aside className="gc-dig-side">
 <div className="gc-dig-card gc-dig-next"><div className="gc-dig-card-head"><h3>Куда копать</h3>{!disabled&&goal==='profit'&&<small>Выгодных: {recommended.profitable.length}</small>}{!disabled&&goal==='artifact'&&advice?.remaining!==null&&advice?.remaining!==undefined&&<small>Осталось: {advice.remaining}</small>}</div>
 <div className="gc-dig-goal" role="group" aria-label="Цель раскопок"><button type="button" aria-pressed={goal==='artifact'} onClick={()=>setGoal('artifact')}><Sprite name={artifact??'Camel Bone'}/>Артефакты главы</button><button type="button" aria-pressed={goal==='profit'} onClick={()=>setGoal('profit')}><Sprite name="Coins"/>Прибыль</button></div>
 {solution.analysis==='conflict'&&editable?<p>Подсказки противоречат друг другу. Проверьте ручные отметки или обновите карту.</p>:disabled?<p>Нет свежих подсказок.</p>:goal==='artifact'?<>
 {advice?.remaining===0?<p>Все артефакты дня уже открыты. Можно переключиться на прибыль.</p>:targets.length?<>
 {holes.length===0?<p>Поле ещё не открыто. Начинаем с разведки: ищем клетку, которая может дать артефакт или полезную подсказку о его положении.</p>:<p>Ищем артефакты главы и клетки, которые дадут полезные подсказки для следующего хода.</p>}
 <div className="gc-dig-artifact-targets">{targets.map((t,i)=>{
 const c=cells[t.index],isPrimary=primaryCells.has(t.index);return <button key={t.index} type="button" aria-label={'Выбрать '+coord(c.x,c.y)+' · '+adviceLabel(t)} onClick={()=>selectCell(t.index)} className={(i===0||isPrimary?'top-target ':'')+(inspected&&selected===t.index?'inspected-target':'')}>
 <Sprite name={t.kind==='artifact'?artifact??'Camel Bone':'Sand Shovel'}/><strong>{coord(c.x,c.y)}</strong><span><b>{equalDirect&&isPrimary?(t.kind==='artifact'?'Точный артефакт':'Равная доля прямой находки'):i===0?'Лучший ход · '+adviceLabel(t):equalArtifactRank(t,best!)?'Равноценный вариант':adviceLabel(t)}</b><small>{adviceReason(t)}{isPrimary&&directTieInfo&&i===0?' Больше информации для следующих ходов.':''}</small></span></button>;})}</div>
 {detail&&<div className="gc-dig-why"><strong>Почему {cellName(detail.index)}?</strong>
 {detail.kind==='artifact'?<p>По открытым клеткам и формациям артефакт здесь обязателен.</p>:detail.anchor?<><p>{detail.anchor.related===undefined?'От найденной кости '+anchorName(detail)+' остаётся '+detail.anchor.total+' возможных положений формации.':'Если кости '+anchorName(detail)+' принадлежат одной формации, остаётся '+detail.anchor.total+' вариантов.'}</p>
 <div className="gc-dig-evidence four"><span><Sprite name={artifact??'Camel Bone'}/><b>{detail.anchor.direct}</b>артефакт</span><span><Sprite name="Camel Bone"/><b>{detail.anchor.bone}</b>кость</span><span><Sprite name="Crab"/><b>{detail.anchor.nearby}</b>клад рядом</span><span className="no-hint"><Sprite name="Sand"/><b>{detail.anchor.unrelated}</b>без связи</span></div>
 <small>{detail.anchor.unrelated>0?'Возможен пустой ход: эта клетка может не дать сведений об указанной формации.':detail.anchor.related!==undefined?'В рамках этой гипотезы ход связан с формацией; кости могут оказаться из разных кладов.':'Во всех рассмотренных положениях этой формации клетка даёт находку или соседнюю подсказку.'} Краб может относиться к другому кладу. Это не проценты вероятности.</small></>:detail.evidence?<><p>Из {detail.evidence.total} {advice?.basis==='combinations'?'сочетаний формаций':'отдельных размещений формаций'}:</p><div className="gc-dig-evidence four"><span><Sprite name={artifact??'Camel Bone'}/><b>{detail.direct}</b>артефакт</span><span><Sprite name="Camel Bone"/><b>{detail.evidence.bone}</b>кость</span><span><Sprite name="Crab"/><b>{detail.evidence.nearby}</b>клад рядом</span><span className="no-hint"><Sprite name="Sand"/><b>{detail.evidence.total-detail.coverage}</b>без связи</span></div><small>Без связи — не значит обязательно песок: там может быть другая формация. Находка не гарантирована.</small></>:detail.results?<><p>В {detail.coverage} допустимых раскладках возможны разные результаты:</p><div className="gc-dig-evidence four"><span><Sprite name={artifact??'Camel Bone'}/><b>{detail.results.artifact}</b>артефакт</span><span><Sprite name="Camel Bone"/><b>{detail.results.bone}</b>кость</span><span><Sprite name="Crab"/><b>{detail.results.crab}</b>краб</span><span className="no-hint"><Sprite name="Sand"/><b>{detail.results.sand}</b>песок</span>{detail.results.other>0&&<span><b>{detail.results.other}</b>другой клад</span>}</div><small>{detail.results.sand>0?'Пустой ход возможен: песок не даёт находку, но исключает соседние клетки.':'В рассмотренных полных раскладках песок не выпадает.'}</small></>:<p>{holes.length===0?'Нет известных формаций: выбираем клетку в центре с четырьмя соседями.':'Используем уже открытые подсказки и число ещё неизвестных соседей. Пустой ход возможен.'}</p>}
 {equalDirect&&primaryCells.has(detail.index)&&<small>{primary.length===2?primary.map(t=>cellName(t.index)).join(' и '):primary.length+' выделенных клеток'} имеют одинаковую долю прямой находки.{directTieInfo&&best?.index===detail.index?' Эта клетка даёт больше сведений при разведке, но доля прямой находки та же.':''} Можно выбрать любую из выделенных.</small>}
 {advice?.method!=='exact'&&detail.index===best?.index&&tied>1&&<small>Равноценных по оценке клеток: {tied}. Из них выбираем ближайшую к центру поля.</small>}
 {holes.length===0&&<small>Если выпадет песок, исключим клад здесь и у четырёх соседей (если они есть); если краб — узнаем, что клад рядом.</small>}
 </div>}
 {advice?.method==='relaxed'&&<small className="gc-dig-advice-note">Полные раскладки ещё не перебраны: оцениваем {advice.basis==='combinations'?'сочетания артефактных формаций':'отдельные размещения артефактных формаций'}, без процентов вероятности.</small>}
 {advice?.method==='exact'&&<small className="gc-dig-advice-note">Доля допустимых размещений — не вероятность игрового генератора.</small>}
 {advice?.method==='clues'&&<small className="gc-dig-advice-note">Формации дня не подтверждены. Предложена разведка по соседним известным клеткам, артефакт не гарантирован.</small>}
 </>:<p>{solution.analysis==='conflict'?'Подсказки противоречат друг другу. Обновите карту или исправьте отмеченные клетки.':'Нет подтверждённых кандидатов артефакта. Обновите карту.'}</p>}
 </>:<>{recommended.profitable.length?<><p>Чистая оценка лопатой, с учётом стоимости материалов.</p><div className="gc-dig-targets">{recommended.profitable.map(({cell:c,net,coinEquivalent})=><button key={c.y*10+c.x} onClick={()=>setSelected(c.y*10+c.x)}>{c.prediction?<Sprite name={c.prediction}/>:<span className="gc-dig-dot sure"/>}<strong>{coord(c.x,c.y)}</strong><small>{label(c.prediction!)}<br/><b className="gc-dig-target-net">+{(coinEquivalent??net).toLocaleString('ru-RU',{maximumFractionDigits:coinEquivalent===null?4:2})} {coinEquivalent===null?'FLOWER':'монет'}</b></small></button>)}</div></>:sure.length?<p>{recommended.unknown?'Нет подтверждённых прибыльных клеток. Часть находок или инструментов не оценена.':'Среди гарантированных находок нет прибыльных для лопаты.'}</p>:<p>Пока нет гарантированных клеток. Откройте песок или краба, чтобы сузить область поиска.</p>}
 {recommended.unprofitable>0&&<small>Убыточные и нулевые находки скрыты из рекомендаций: {recommended.unprofitable}. Все клетки остаются на карте.</small>}</>}
 <div className="gc-dig-explain">{solution.analysis==='complete'&&!disabled?'Проверены все допустимые размещения формаций: '+solution.boards.toLocaleString('ru-RU')+'.':solution.analysis==='limited'&&!disabled?'Вариантов слишком много для полного перебора. Точные клетки и разведочные рекомендации отмечены отдельно.':solution.analysis==='conflict'&&editable?'Формации или подсказки не согласуются. Точные выводы из формаций не используются.':'Подсказки строятся по открытым клеткам.'}</div></div>
 <details className="gc-dig-card gc-dig-selected-detail"><summary><strong>Выбранная клетка: {coord(target.x,target.y)} · {target.item?label(target.item):disabled?'Неизвестно':target.prediction?(target.status==='empty'?'Прогноз: ':'')+label(target.prediction):statusLabels[target.status]}</strong></summary>
 <p>{target.item?localIndices.has(selected)?'Отмечено вручную.':'Открыто на карте.':disabled?'Нет актуальных данных для подсказки.':target.reason??'Недостаточно подсказок в соседних клетках.'}</p>
 <DigCellEconomics economy={economy} cells={cells} selected={selected} disabled={disabled}/>
 </details>
 <div className="gc-dig-card gc-dig-secondary">
 {isFarm&&data&&<details className="gc-dig-aux" data-dig-aux="formations">
 <summary><span className="gc-dig-aux-title">Формации дня</span><span className="gc-dig-aux-value">{data.completed.length} / {data.patterns?.length??'—'}</span></summary>
 <div className="gc-dig-aux-body">{data.patterns?.length?<div className="gc-dig-shapes">{data.patterns.map((p,i)=>{const count=completed.get(p)??0;if(count)completed.set(p,count-1);return <Shape key={p+i} id={p} artifact={artifact} done={count>0} boosts={economy.boosts}/>;})}</div>:<p>Формации отсутствуют или не распознаны в сохранении.</p>}</div>
 </details>}
 <details className="gc-dig-aux gc-dig-legend" data-dig-aux="legend"><summary><span className="gc-dig-aux-title">Как читать карту</span><span className="gc-dig-mini-legend" aria-label="Точный клад, возможный клад, клада нет"><i className="gc-dig-dot sure"/><i className="gc-dig-dot possible"/><i className="gc-dig-dot empty"/></span></summary>
 <div className="gc-dig-aux-body"><p><span className="gc-dig-dot next"/> Рекомендуемый следующий раскоп</p><p><span className="gc-dig-dot sure"/> Точный клад</p><p><span className="gc-dig-dot possible"/> Возможный клад</p><p><span className="gc-dig-dot empty"/> Клада нет</p><p><Sprite name="Sand"/> Песок: во всех четырёх соседних клетках нет клада.</p><p><Sprite name="Crab"/> Краб: хотя бы в одной соседней клетке есть клад.</p><p>Полупрозрачные песок и краб на серых клетках — прогноз, а не уже открытая находка. Диагонали не учитываются.</p></div></details>
 {isFarm&&data&&<details className="gc-dig-aux" data-dig-aux="boosts"><summary><span className="gc-dig-aux-title">Лимит и бонусы</span><span className="gc-dig-aux-value">{data.limit} действий{data.extra>0?' · +'+data.extra:''}</span></summary>
 <div className="gc-dig-aux-body"><p>Базовый лимит — 25 действий. Дополнительных попыток осталось: {data.extra}.</p>{DIG_BOOSTS.slice().sort((a,b)=>Number(data.boosts.includes(b.name))-Number(data.boosts.includes(a.name))).map(b=><div className={'gc-dig-boost'+(data.boosts.includes(b.name)?' active':'')} key={b.name}><Sprite name={b.name}/><span>{b.name}</span><strong>+{b.amount}</strong></div>)}</div></details>}
 </div>
 </aside></div>}
 <details className="gc-ref-explainer"><summary>Как рассчитываются подсказки</summary><p>Используются только уже открытые клетки, известные формации дня и правила игры. Цель «Артефакты главы» при полном переборе сначала сравнивает долю раскладок с прямой находкой; клетки с одинаковой долей выделяет вместе. Полезность дополнительных подсказок служит вторичным критерием. Если перебор не завершён, учитываем отдельные положения или сочетания артефактных формаций. Если уже найдена кость, приоритет получают клетки, которые помогают найти артефакт именно этой формации; соседние кости проверяем также как гипотезу одной фигуры. Показываем варианты без связи с формацией, а не только удачные. При одинаковой оценке выводим ходы ближе к центру первыми. Не выдаём предположения за вероятности или гарантии. Карта отображает сохранение фермы, не выполняет игровые действия и не показывает скрытые серверные данные.</p><p>Правила и формации: <a href="https://github.com/sunflower-land/sunflower-land/blob/32a0a47af83610f2fe7ff142948ac9ec006d7183/src/features/game/types/desert.ts" target="_blank" rel="noreferrer">исходный код Sunflower Land</a>.</p></details>
 </section>;
}
