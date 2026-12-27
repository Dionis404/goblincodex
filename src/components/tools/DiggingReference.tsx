import {useEffect,useMemo,useState} from 'react';
import {useFarmCalculator} from '../FarmCalculatorContext';
import {digArtifact,DIG_FORMATIONS,DIG_ITEMS,DIG_BOOSTS,solveDigging,type DigHole,type DigStatus} from '../../lib/sfl-digging';
import {sflItemIcon} from '../../lib/item-icons';
import './DiggingReference.css';

const LABELS:Record<string,string>={'Sand':'Песок','Crab':'Краб','Camel Bone':'Кость верблюда','Clover Coin':'Клеверная монета','Seasonal Artefact':'Артефакт главы','Wood':'Древесина','Stone':'Камень','Vase':'Ваза','Hieroglyph':'Иероглиф','Old Bottle':'Старая бутылка','Cockle Shell':'Ракушка Cockle','Wooden Compass':'Деревянный компас','Sea Cucumber':'Морской огурец','Pipi':'Пипи','Seaweed':'Водоросли','Starfish':'Морская звезда','Clam Shell':'Ракушка Clam','Coral':'Коралл','Pearl':'Жемчужина','Pirate Bounty':'Пиратская добыча'};
const label=(s:string)=>LABELS[s]??s;
const coord=(x:number,y:number)=>String.fromCharCode(65+x)+(y+1);
const statusLabels:Record<DigStatus,string>={unknown:'Неизвестно',sand:'Открыт песок',crab:'Открыт краб',found:'Найден клад',possible:'Возможный клад',empty:'Клада нет',sure:'Гарантированный клад'};
const shapeName=(id:string)=>id.startsWith('ARTEFACT_')?'Артефакт · '+id.slice(9):id.includes('_ARTEFACT_FORMATION')?({MONDAY:'Понедельник',TUESDAY:'Вторник',WEDNESDAY:'Среда',THURSDAY:'Четверг',FRIDAY:'Пятница',SATURDAY:'Суббота',SUNDAY:'Воскресенье'}[id.split('_')[0]]??id):label(id.toLowerCase().replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()));
function Sprite({name,className=''}:{name:string;className?:string}){const src=sflItemIcon(name,'inventory')??sflItemIcon(name);return src?<img src={src} alt="" className={'gc-dig-sprite '+className}/>:<span aria-hidden="true" className={'gc-dig-fallback '+className}>?</span>;}
const utcDay=(t:number)=>new Date(t).toISOString().slice(0,10);
const stamp=(t:number)=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC';
function Shape({id,artifact,done}:{id:string;artifact:string|null;done:boolean}){
 const form=DIG_FORMATIONS[id];if(!form)return null;
 const x=Math.min(...form.map(c=>c.x)),y=Math.min(...form.map(c=>c.y)),w=Math.max(...form.map(c=>c.x))-x+1,h=Math.max(...form.map(c=>c.y))-y+1;
 return <div className={'gc-dig-shape'+(done?' is-done':'')}><div className="gc-dig-mini" style={{gridTemplateColumns:'repeat('+w+', 24px)',gridTemplateRows:'repeat('+h+',24px)'}}>{form.map((p,i)=><div key={i} style={{gridColumn:p.x-x+1,gridRow:p.y-y+1}} title={label(p.item==='Seasonal Artefact'?artifact??p.item:p.item)}><Sprite name={p.item==='Seasonal Artefact'?artifact??p.item:p.item}/></div>)}</div><div><strong>{shapeName(id)}</strong><small>{done?'Собрана':form.length+' клеток'}</small></div></div>;
}
export default function DiggingReference(){
 const ctx=useFarmCalculator();const isFarm=ctx?.selection.mode==='farm';
 const snapshot=isFarm?ctx?.snapshot:null;const data=snapshot?.digging;
 const [now,setNow]=useState(Date.now),[manual,setManual]=useState<DigHole[]>([]),[selected,setSelected]=useState(0),[filter,setFilter]=useState(false),[manualItem,setManualItem]=useState('Sand');
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[]);
 useEffect(()=>{setSelected(0);setFilter(false);},[snapshot?.id,isFarm]);
 const date=snapshot?Date.parse(snapshot.capturedAt):now;
 const boardDate=data?.lastDigAt??date;
 const outdated=!!data&&(utcDay(date)!==utcDay(now)||utcDay(boardDate)!==utcDay(now));
 const artifact=digArtifact(boardDate);
 const holes=isFarm?data?.holes??[]:manual;
 const solution=useMemo(()=>solveDigging(holes,isFarm&&!outdated&&!data?.invalid?data?.patterns??null:null,artifact),[holes,isFarm,outdated,data?.patterns,data?.invalid,artifact]);
 const disabled=isFarm&&(!data||outdated||data.invalid);
 const cells=solution.cells;
 const sure=disabled?[]:cells.filter(c=>c.status==='sure');
 const possible=disabled?[]:cells.filter(c=>c.status==='possible');
 const found=holes.filter(c=>c.item!=='Sand'&&c.item!=='Crab');
 const artefacts=artifact?found.filter(c=>c.item===artifact).length:null;
 const target=cells[selected];
 const remaining=Math.max(0,Math.floor((Date.parse(utcDay(now)+'T00:00:00Z')+86400000-now)/1000));
 const reset=[Math.floor(remaining/3600),Math.floor(remaining%3600/60),remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
 const completed=new Map<string,number>();for(const p of data?.completed??[])completed.set(p,(completed.get(p)??0)+1);
 function record(item:string){setManual(old=>[...old.filter(h=>h.y*10+h.x!==selected),...(item?[{x:selected%10,y:Math.floor(selected/10),item,dugAt:null}]:[])]);}
 return <section className="gc-dig">
 <div className="gc-dig-intro">
 <div><h2>Карта раскопок</h2><p>{isFarm?snapshot?'Ферма #'+snapshot.id+' · '+snapshot.name:'Загружаем данные фермы…':'Ручной режим · отмечайте открытые клетки'}</p></div>
 <div className="gc-dig-reset"><small>До сброса в 00:00 UTC</small><strong>{reset}</strong></div>
 </div>
 {isFarm&&!data&&<div className="gc-dig-notice" role="status">{ctx?.busy?'Получаем сохранённые раскопки…':'В снимке нет данных раскопок. Обновите ферму в настройках или переключитесь на ручной режим.'}</div>}
 {isFarm&&data&&<><div className="gc-dig-stats">
 <div><Sprite name="Sand Shovel"/><span>Осталось раскопок<strong>{outdated?'—':data.remaining}</strong><small>{data.actions} действий в снимке</small></span></div>
 <div><Sprite name={artifact??'Camel Bone'}/><span>Артефакты главы<strong>{artefacts??'—'} / 3</strong><small>{artifact?label(artifact):'Глава неизвестна'}</small></span></div>
 <div><Sprite name="Pirate Bounty"/><span>Найдено кладов<strong>{found.length}{data.patterns?' / '+data.patterns.reduce((n,p)=>n+(DIG_FORMATIONS[p]?.length??0),0):''}</strong><small>{holes.length} открытых клеток</small></span></div>
 <div><Sprite name="Sand Drill"/><span>Инструменты<strong>{data.shovels??'—'} / {data.drills??'—'}</strong><small>Лопаты / буры</small></span></div>
 </div><div className="gc-dig-subline"><span>Серия: {data.streak??'—'} дн. {data.claimedAt&&utcDay(data.claimedAt)===utcDay(now)?'· Награда получена сегодня':''}</span><span>Снимок: {stamp(date)}</span>{data.lastDigAt&&<span>Последняя раскопка: {stamp(data.lastDigAt)}</span>}</div></>}
 {outdated&&<div className="gc-dig-notice">Это карта предыдущего дня. Подсказки отключены до получения актуального поля. Откройте локацию в игре и обновите снимок фермы.</div>}
 {data?.invalid&&isFarm&&<div className="gc-dig-notice">Часть данных поля не распознана. Не используйте эту карту как подсказку.</div>}
 <div className="gc-dig-layout">
 <div className="gc-dig-card">
 <div className="gc-dig-card-head"><div><h3>Поле 10 × 10</h3><div className="gc-dig-tallies"><span className="gc-dig-dot sure"/> {sure.length} точно <span className="gc-dig-dot possible"/> {possible.length} возможно · {holes.length}/100 открыто</div></div>{isFarm?<button type="button" className="gc-btn-secondary" disabled={!snapshot||ctx?.refreshing} onClick={ctx?.refresh}>{ctx?.refreshing?'Обновляем…':'Обновить'}</button>:<button type="button" className="gc-btn-secondary" onClick={()=>setManual([])}>Очистить</button>}</div>
 <div className="gc-dig-board" aria-label="Карта раскопок, столбцы A–J, строки 1–10">
 <span/>{Array.from({length:10},(_,i)=><span className="gc-dig-axis" key={'col'+i}>{String.fromCharCode(65+i)}</span>)}
 {Array.from({length:10},(_,y)=><div className="gc-dig-row" key={y}><span className="gc-dig-axis">{y+1}</span>{cells.slice(y*10,y*10+10).map((c,i)=>{
 const index=y*10+i,st=disabled&&!c.item?'unknown':c.status,show=c.item??(!disabled&&st==='sure'?c.prediction:undefined),isSelected=selected===index;
 return <button type="button" key={index} aria-label={coord(c.x,c.y)+' — '+(show?label(show)+' · ':'')+statusLabels[st]} aria-pressed={isSelected} title={coord(c.x,c.y)+' · '+statusLabels[st]} onClick={()=>setSelected(index)} className={'gc-dig-cell '+st+(isSelected?' selected':'')+(filter&&st!=='sure'&&!c.item?' muted':'')}>{show?<Sprite name={show}/>:st==='sure'?<span className="gc-dig-mark">✓</span>:st==='possible'?<span className="gc-dig-mark">?</span>:st==='empty'?<span className="gc-dig-mark">×</span>:null}</button>;
 })}</div>)}
 </div>
 <div className="gc-dig-controls"><label><input type="checkbox" checked={filter} onChange={e=>setFilter(e.target.checked)}/> Выделить точные клетки</label><span>{coord(target.x,target.y)}</span></div>
 <div className="gc-dig-detail"><strong>{coord(target.x,target.y)} · {target.item?label(target.item):disabled?'Неизвестно':target.prediction?label(target.prediction):statusLabels[target.status]}</strong>
 <p>{target.item?'Открыто на карте.':disabled?'Нет актуальных данных для подсказки.':target.reason??'Недостаточно подсказок в соседних клетках.'}</p>
 {!isFarm&&<div className="gc-dig-edit"><select aria-label="Результат раскопки" value={manualItem} onChange={e=>setManualItem(e.target.value)}>{DIG_ITEMS.map(name=><option key={name} value={name}>{label(name)}</option>)}</select><button className="gc-btn-secondary" onClick={()=>record(manualItem)}>Отметить</button><button className="gc-btn-secondary" onClick={()=>record('')}>Убрать</button></div>}</div>
 </div>
 <aside className="gc-dig-side">
 <div className="gc-dig-card"><h3>Куда копать</h3>{disabled?<p>Нет свежих подсказок.</p>:sure.length?<div className="gc-dig-targets">{sure.map(c=><button key={c.y*10+c.x} onClick={()=>setSelected(c.y*10+c.x)}>{c.prediction?<Sprite name={c.prediction}/>:<span className="gc-dig-dot sure"/>}<strong>{coord(c.x,c.y)}</strong><small>{c.prediction?label(c.prediction):'Клад'}</small></button>)}</div>:<p>Пока нет гарантированных клеток. Откройте песок или краба, чтобы сузить область поиска.</p>}
 <div className="gc-dig-explain">{solution.analysis==='complete'&&!disabled?'Проверены все допустимые размещения формаций: '+solution.boards.toLocaleString('ru-RU')+'.':solution.analysis==='limited'&&!disabled?'Вариантов формаций слишком много. Показаны только выводы по открытым подсказкам.':solution.analysis==='conflict'&&!disabled?'Формации или подсказки не согласуются. Точные выводы из формаций не используются.':'Подсказки строятся по открытым клеткам.'}</div></div>
 {isFarm&&data&&<div className="gc-dig-card"><h3>Формации дня <small>{data.completed.length} / {data.patterns?.length??'—'}</small></h3>{data.patterns?.length?<div className="gc-dig-shapes">{data.patterns.map((p,i)=>{const count=completed.get(p)??0;if(count)completed.set(p,count-1);return <Shape key={p+i} id={p} artifact={artifact} done={count>0}/>;})}</div>:<p>Формации отсутствуют или не распознаны в сохранении.</p>}</div>}
 <div className="gc-dig-card gc-dig-legend"><h3>Как читать карту</h3><p><span className="gc-dig-dot sure"/> Точный клад</p><p><span className="gc-dig-dot possible"/> Возможный клад</p><p><span className="gc-dig-dot empty"/> Клада нет</p><p><Sprite name="Sand"/> Песок: во всех четырёх соседних клетках нет клада.</p><p><Sprite name="Crab"/> Краб: хотя бы в одной соседней клетке есть клад.</p><p>Диагональные клетки не учитываются.</p></div>
 {isFarm&&data&&<div className="gc-dig-card"><h3>Базовый и бонусный лимит: {data.limit}</h3><p>Базовый лимит — 25 действий. Дополнительных попыток осталось: {data.extra}.</p>{DIG_BOOSTS.map(b=><div className={'gc-dig-boost'+(data.boosts.includes(b.name)?' active':'')} key={b.name}><Sprite name={b.name}/><span>{b.name}</span><strong>+{b.amount}</strong></div>)}</div>}
 </aside></div>
 <details className="gc-ref-explainer"><summary>Как рассчитываются подсказки</summary><p>Используются только уже открытые клетки, известные формации дня и правила игры. Если перебор не завершён, не выдаём предположения о формациях за гарантии. Карта отображает сохранение фермы, не выполняет игровые действия и не показывает скрытые серверные данные.</p><p>Правила и формации: <a href="https://github.com/sunflower-land/sunflower-land/blob/32a0a47af83610f2fe7ff142948ac9ec006d7183/src/features/game/types/desert.ts" target="_blank" rel="noreferrer">исходный код Sunflower Land</a>.</p></details>
 </section>;
}
