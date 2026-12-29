import {useEffect,useMemo,useState} from 'react';
import {useFarmCalculator,FarmRefreshStatus} from '../FarmCalculatorContext';
import {digArtifact,DIG_FORMATIONS,DIG_ITEMS,DIG_BOOSTS,solveDigging,type DigHole,type DigStatus} from '../../lib/sfl-digging';
import {equalArtifactRank,type ArtifactTarget} from '../../lib/digging-advice';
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
 const ctx=useFarmCalculator();const isFarm=ctx?.selection.mode==='farm';
 const snapshot=isFarm?ctx?.snapshot:null;const data=snapshot?.digging;
 const economy=useDiggingEconomics();const [tab,setTab]=useState<'map'|'economy'|'prices'>('map');
 const [goal,setGoal]=useState<'artifact'|'profit'>('artifact');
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
 const adviceLabel=(kind:string)=>kind==='artifact'?'Точный артефакт':kind==='direct'?'Возможный артефакт':'Разведка';
 const adviceReason=(t:ArtifactTarget)=>{
  if(t.kind==='artifact')return 'Артефакт следует из открытых подсказок.';
  if(t.evidence)return t.direct>0?'Может содержать артефакт или дать подсказку о его формации.':'Помогает проверять положение артефактных формаций.';
  if(advice?.method==='exact'&&t.share!==undefined&&t.share>0)return (t.share*100).toLocaleString('ru-RU',{maximumFractionDigits:1})+'% допустимых раскладок содержат артефакт здесь.';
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
 function record(item:string){setManual(old=>[...old.filter(h=>h.y*10+h.x!==selected),...(item?[{x:selected%10,y:Math.floor(selected/10),item,dugAt:null}]:[])]);}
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
 {tab!=='prices'&&isFarm&&data&&!outdated&&now-date>15*60000&&<div className="gc-dig-notice">{tab==='map'?'Снимку больше 15 минут. Если уже копали после него, обновите карту перед использованием подсказок.':'Снимку больше 15 минут. Итоги могут не включать последние раскопки.'}</div>}
 {outdated&&<div className="gc-dig-notice">Это карта предыдущего дня. Подсказки отключены до получения актуального поля. Откройте локацию в игре и обновите снимок фермы.</div>}
 {data?.invalid&&isFarm&&<div className="gc-dig-notice">Часть данных поля не распознана. Не используйте эту карту как подсказку.</div>}
 {tab==='map'&&<DigEconomyStrip economy={economy} holes={holes} data={data} artifact={artifact} disabled={disabled}/>}
 {tab!=='map'?<DiggingEconomics economy={economy} holes={holes} data={data} artifact={artifact} disabled={disabled} tab={tab} label={label}/>:<div className="gc-dig-layout">
 <div className="gc-dig-card">
 <div className="gc-dig-card-head"><div><h3>Поле 10 × 10</h3><div className="gc-dig-tallies"><span className="gc-dig-dot sure"/> {sure.length} точно <span className="gc-dig-dot possible"/> {possible.length} возможно · {holes.length}/100 открыто</div></div>{isFarm?<button type="button" className="gc-btn-secondary" disabled={!snapshot||ctx?.busy||ctx?.refreshing||cooling} onClick={ctx?.refresh}>{ctx?.refreshing||ctx?.busy?'Обновляем…':cooling?'Через '+refreshWaitLabel(refreshWait):'Обновить'}</button>:<button type="button" className="gc-btn-secondary" onClick={()=>setManual([])}>Очистить</button>}</div>
 {isFarm&&<FarmRefreshStatus notice={ctx?.refreshNotice??null} now={now} className="gc-dig-refresh" digging/>}
 {preferred!==undefined&&!disabled&&<button type="button" className="gc-dig-board-next" onClick={()=>setSelected(preferred)}><Sprite name="Sand Shovel"/><span>Следующий раскоп <strong>{coord(cells[preferred].x,cells[preferred].y)}</strong></span><small>{goal==='profit'?'Выгодная находка':best?.kind==='artifact'?'Точный артефакт':'Разведка'}</small></button>}
 <div className="gc-dig-board" aria-label="Карта раскопок, столбцы A–J, строки 1–10">
 <span/>{Array.from({length:10},(_,i)=><span className="gc-dig-axis" key={'col'+i}>{String.fromCharCode(65+i)}</span>)}
 {Array.from({length:10},(_,y)=><div className="gc-dig-row" key={y}><span className="gc-dig-axis">{y+1}</span>{cells.slice(y*10,y*10+10).map((c,i)=>{
 const index=y*10+i,st=disabled&&!c.item?'unknown':c.status,show=c.item??(!disabled&&(st==='sure'||st==='empty')?c.prediction:undefined),isSelected=selected===index,isRecommended=!disabled&&preferred===index;
 return <button type="button" key={index} aria-label={coord(c.x,c.y)+' — '+(show?label(show)+' · ':'')+statusLabels[st]+(isRecommended?' · Следующий раскоп':'')} aria-pressed={isSelected} title={coord(c.x,c.y)+' · '+(isRecommended?'Следующий раскоп · ':'')+statusLabels[st]+(show&&treasureCoins(show,economy.boosts)!==null?' · '+treasureCoins(show,economy.boosts)?.toLocaleString('ru-RU',{maximumFractionDigits:2})+' монет за 1 шт.':'')} onClick={()=>setSelected(index)} className={'gc-dig-cell '+st+(isSelected?' selected':'')+(filter&&st!=='sure'&&!c.item&&!isRecommended?' muted':'')+(!c.item&&show?' predicted':'')+(isRecommended?' recommended':'')}>{show?<Sprite name={show}/>:st==='sure'?<span className="gc-dig-mark">✓</span>:st==='possible'?<span className="gc-dig-mark">?</span>:st==='empty'?<span className="gc-dig-mark">×</span>:isRecommended?<Sprite name="Sand Shovel" className="gc-dig-next-shovel"/>:null}{isRecommended&&<span className="gc-dig-next-badge" aria-hidden="true">1</span>}</button>;
 })}</div>)}
 </div>
 <div className="gc-dig-controls"><label className="gc-dig-switch"><input type="checkbox" checked={filter} onChange={e=>setFilter(e.target.checked)}/> Выделить точные клетки</label><span>{coord(target.x,target.y)}</span></div>
 {!isFarm&&<div className="gc-dig-edit"><select aria-label="Результат раскопки" value={manualItem} onChange={e=>setManualItem(e.target.value)}>{DIG_ITEMS.map(name=><option key={name} value={name}>{label(name)}</option>)}</select><button className="gc-btn-secondary" onClick={()=>record(manualItem)}>Отметить</button><button className="gc-btn-secondary" onClick={()=>record('')}>Убрать</button></div>}
 <DigFoundSummary economy={economy} holes={holes} data={data} label={label} compact outdated={outdated} unavailable={isFarm&&!data}/>
 </div>
 <aside className="gc-dig-side">
 <div className="gc-dig-card gc-dig-next"><div className="gc-dig-card-head"><h3>Куда копать</h3>{!disabled&&goal==='profit'&&<small>Выгодных: {recommended.profitable.length}</small>}{!disabled&&goal==='artifact'&&advice?.remaining!==null&&advice?.remaining!==undefined&&<small>Осталось: {advice.remaining}</small>}</div>
 <div className="gc-dig-goal" role="group" aria-label="Цель раскопок"><button type="button" aria-pressed={goal==='artifact'} onClick={()=>setGoal('artifact')}><Sprite name={artifact??'Camel Bone'}/>Артефакты главы</button><button type="button" aria-pressed={goal==='profit'} onClick={()=>setGoal('profit')}><Sprite name="Coins"/>Прибыль</button></div>
 {disabled?<p>Нет свежих подсказок.</p>:goal==='artifact'?<>
 {advice?.remaining===0?<p>Все артефакты дня уже открыты. Можно переключиться на прибыль.</p>:targets.length?<>
 {holes.length===0?<p>Поле ещё не открыто. Начинаем с разведки: ищем клетку, которая может дать артефакт или полезную подсказку о его положении.</p>:<p>Ищем артефакты главы и клетки, которые дадут полезные подсказки для следующего хода.</p>}
 <div className="gc-dig-artifact-targets">{targets.map((t,i)=>{
 const c=cells[t.index];return <button key={t.index} type="button" aria-label={'Выбрать '+coord(c.x,c.y)+' · '+adviceLabel(t.kind)} onClick={()=>setSelected(t.index)} className={i===0?'top-target':''}>
 <Sprite name={t.kind==='artifact'?artifact??'Camel Bone':'Sand Shovel'}/><strong>{coord(c.x,c.y)}</strong><span><b>{i===0?'Рекомендуемый ход':equalArtifactRank(t,best!)?'Равноценный вариант':adviceLabel(t.kind)}</b><small>{adviceReason(t)}</small></span></button>;})}</div>
 {best&&best.kind!=='artifact'&&<div className="gc-dig-why"><strong>Почему {coord(cells[best.index].x,cells[best.index].y)}?</strong>
 {best.evidence?<><p>В {best.coverage} из {best.evidence.total} {advice?.basis==='combinations'?'вариантов сочетания формаций':'отдельных размещений формаций'} здесь возможна находка или подсказка:</p><div className="gc-dig-evidence"><span><b>{best.direct}</b> сам артефакт</span><span><b>{best.evidence.bone}</b> кость</span><span><b>{best.evidence.nearby}</b> клад рядом</span></div><small>Кость помогает определить форму клада; краб может указывать и на другой клад. Это не вероятность находки.</small></>:advice?.method==='exact'?<p>{best.direct>0?'Артефакт здесь в '+best.direct+' из '+best.coverage+' допустимых раскладок. ':''}{best.outcomes&&best.outcomes>1?'Есть разные результаты раскопки, которые помогают различать положения артефактов.':''}</p>:<p>{holes.length===0?'Нет известных формаций: выбираем клетку в центре с четырьмя соседями.':'Используем уже открытые подсказки и число ещё неизвестных соседей.'}</p>}
 {tied>1&&<small>Равноценных по оценке клеток: {tied}. Из них выбираем ближайшую к центру поля.</small>}
 {holes.length===0&&<small>Если выпадет песок, исключим клад здесь и у четырёх соседей (если они есть); если краб — узнаем, что клад рядом.</small>}
 </div>}
 {advice?.method==='relaxed'&&<small className="gc-dig-advice-note">Полные раскладки ещё не перебраны: оцениваем {advice.basis==='combinations'?'сочетания артефактных формаций':'отдельные размещения артефактных формаций'}, без процентов вероятности.</small>}
 {advice?.method==='exact'&&<small className="gc-dig-advice-note">Доля допустимых размещений — не вероятность игрового генератора.</small>}
 {advice?.method==='clues'&&<small className="gc-dig-advice-note">Формации дня не подтверждены. Предложена разведка по соседним известным клеткам, артефакт не гарантирован.</small>}
 </>:<p>{solution.analysis==='conflict'?'Подсказки противоречат друг другу. Обновите карту или исправьте отмеченные клетки.':'Нет подтверждённых кандидатов артефакта. Обновите карту.'}</p>}
 </>:<>{recommended.profitable.length?<><p>Чистая оценка лопатой, с учётом стоимости материалов.</p><div className="gc-dig-targets">{recommended.profitable.map(({cell:c,net,coinEquivalent})=><button key={c.y*10+c.x} onClick={()=>setSelected(c.y*10+c.x)}>{c.prediction?<Sprite name={c.prediction}/>:<span className="gc-dig-dot sure"/>}<strong>{coord(c.x,c.y)}</strong><small>{label(c.prediction!)}<br/><b className="gc-dig-target-net">+{(coinEquivalent??net).toLocaleString('ru-RU',{maximumFractionDigits:coinEquivalent===null?4:2})} {coinEquivalent===null?'FLOWER':'монет'}</b></small></button>)}</div></>:sure.length?<p>{recommended.unknown?'Нет подтверждённых прибыльных клеток. Часть находок или инструментов не оценена.':'Среди гарантированных находок нет прибыльных для лопаты.'}</p>:<p>Пока нет гарантированных клеток. Откройте песок или краба, чтобы сузить область поиска.</p>}
 {recommended.unprofitable>0&&<small>Убыточные и нулевые находки скрыты из рекомендаций: {recommended.unprofitable}. Все клетки остаются на карте.</small>}</>}
 <div className="gc-dig-explain">{solution.analysis==='complete'&&!disabled?'Проверены все допустимые размещения формаций: '+solution.boards.toLocaleString('ru-RU')+'.':solution.analysis==='limited'&&!disabled?'Вариантов слишком много для полного перебора. Точные клетки и разведочные рекомендации отмечены отдельно.':solution.analysis==='conflict'&&!disabled?'Формации или подсказки не согласуются. Точные выводы из формаций не используются.':'Подсказки строятся по открытым клеткам.'}</div></div>
 <details className="gc-dig-card gc-dig-selected-detail"><summary><strong>Выбранная клетка: {coord(target.x,target.y)} · {target.item?label(target.item):disabled?'Неизвестно':target.prediction?(target.status==='empty'?'Прогноз: ':'')+label(target.prediction):statusLabels[target.status]}</strong></summary>
 <p>{target.item?'Открыто на карте.':disabled?'Нет актуальных данных для подсказки.':target.reason??'Недостаточно подсказок в соседних клетках.'}</p>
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
 <details className="gc-ref-explainer"><summary>Как рассчитываются подсказки</summary><p>Используются только уже открытые клетки, известные формации дня и правила игры. Цель «Артефакты главы» оценивает прямое обнаружение артефакта и насколько результат следующей раскопки различает возможные положения артефактных формаций. Если перебор не завершён, учитываем отдельные положения или сочетания артефактных формаций: прямое попадание, кости и соседство. Равноценные ходы выбираем ближе к центру. Не выдаём предположения за вероятности или гарантии. Карта отображает сохранение фермы, не выполняет игровые действия и не показывает скрытые серверные данные.</p><p>Правила и формации: <a href="https://github.com/sunflower-land/sunflower-land/blob/32a0a47af83610f2fe7ff142948ac9ec006d7183/src/features/game/types/desert.ts" target="_blank" rel="noreferrer">исходный код Sunflower Land</a>.</p></details>
 </section>;
}
