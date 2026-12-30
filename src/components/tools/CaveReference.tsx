import {useEffect,useMemo,useState,useRef,type ReactNode} from 'react';
import {useFarmCalculator,FarmRefreshStatus} from '../FarmCalculatorContext';
import {FlowerAmount} from '../ResourceIcon';
import {sflItemIcon} from '../../lib/item-icons';
import {useItemPrices} from '../../lib/useItemPrices';
import {useMarketFx} from '../../lib/useMarketFx';
import {useCoinRate} from '../../lib/useCoinRate';
import {isMarketResource,isCollectibleTradeable,isLimitedTradeResource,LIMITED_MARKETPLACE_FEE} from '../../lib/tradeable';
import {TOOLS,toolUnitPrice,NO_TOOL_BOOSTS} from '../../lib/toolCosts';
import {CAVE_RECIPES,CAVE_TIERS,caveComposition,caveVisitStatus,cavePatchStatus,caveBatchKey,pendingCaveMarks,mergeCaveMarks,makeCaveMark,CAVE_BEETLES,CAVE_MUSHROOMS,solveCave,type CaveSnapshot,type CaveBatch,type CaveRecipe,type CaveDugTile,type CaveOffer} from '../../lib/sfl-cave';
import CaveRecipesEconomics from './CaveRecipesEconomics';
import {availableCaveOffers} from '../../lib/cave-merchant';
import {cooldownSeconds,refreshWaitLabel} from '../../lib/farm-refresh';
import './CaveReference.css';

const LABELS:Record<string,string>={'Mud':'Грязь','Mushroom':'Грибы','Beetle':'Жуки','Wild Mushroom':'Дикий гриб','Magic Mushroom':'Волшебный гриб','Green Beetle':'Зелёный жук','Blue Beetle':'Синий жук','Pink Beetle':'Розовый жук','Amber Beetle':'Янтарный жук','Sand Shovel':'Песчаная лопата','Sand Drill':'Песчаный бур','Wood':'Древесина','Stone':'Камень','Egg':'Яйца','Leather':'Кожа','Oil':'Нефть','Crimstone':'Кримстоун','Pig Bristles':'Свиная щетина','Coins':'Монеты','Cave':'Пещера','Axe':'Топор','Potato':'Картофель','Iron':'Железо','Gold':'Золото','Milk':'Молоко','Obsidian':'Обсидиан','Pepper':'Перец','Carrot':'Морковь','FLOWER':'FLOWER'};
const label=(s:string)=>LABELS[s]??s;
const islandLabels:Record<string,string>={desert:'Пустыня',volcano:'Вулкан',swamp:'Болото',spooky:'Призрачный',crystal:'Кристальный',galaxy:'Галактика',marble:'Мрамор'};
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const probability=(p:number)=>p===0?'0%':p===1?'100%':p<.001?'<0,1%':p>.999?'>99,9%':fmt(p*100)+'%';
const fmtTime=(ms:number)=>{const sec=Math.max(0,Math.ceil(ms/1000)),d=Math.floor(sec/86400),h=Math.floor(sec%86400/3600),m=Math.floor(sec%3600/60);return d?d+' д '+h+' ч':h?h+' ч '+m+' мин':m?m+' мин '+sec%60+' с':sec+' с';};
const asDate=(n:number)=>new Date(n).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC';
const coord=(x:number,y:number)=>String.fromCharCode(65+x)+(y+1);
const patchItems:Record<string,string>={Mud:'Mud',Mushroom:'Wild Mushroom',Beetle:'Green Beetle'};
const markItems=['Mud',...CAVE_MUSHROOMS,...CAVE_BEETLES];
const markKind=(item:string):CaveDugTile['kind']=>item==='Mud'?'Mud':CAVE_MUSHROOMS.some(n=>n===item)?'Mushroom':CAVE_BEETLES.some(n=>n===item)?'Beetle':null;
function Sprite({name,className=''}:{name:string;className?:string}){const src=sflItemIcon(name,'inventory');return src?<img className={'gc-cave-sprite '+className} src={src} alt="" />:<span aria-hidden="true" className={'gc-cave-fallback '+className}>?</span>;}
function Item({name,amount}:{name:string;amount?:number|null}){return <span className="gc-cave-item"><Sprite name={name}/><span>{amount===undefined?'':amount===null?'— ':fmt(amount)+' '}{label(name)}</span></span>;}
function Metric({name,value,item,sub}:{name:string;value:string|number;item?:string;sub?:string}){return <div className="gc-cave-metric">{item&&<Sprite name={item}/>}<div><small>{name}</small><strong>{value}</strong>{sub&&<small>{sub}</small>}</div></div>;}
function rank(skills:Record<string,number>,name:string){return Math.min(3,Math.max(0,Math.floor(skills[name]??0)));}

function BatchMap({batch,manual=false,onChange,pending=[],onClear,now}:{batch:CaveBatch;manual?:boolean;onChange?:(d:CaveDugTile[])=>void;pending?:CaveDugTile[];onClear?:()=>void;now:number}){
 const [selected,setSelected]=useState(0),[choice,setChoice]=useState('Mud'),[drill,setDrill]=useState(false),[editOpen,setEditOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const result=useMemo(()=>solveCave(batch),[batch]);
 const byIndex=new Map(batch.dug.map(t=>[t.y*5+t.x,t]));
 const comp=caveComposition(batch.recipe,batch.extraMushroomTiles,batch.extraBeetleTiles);
 const count=(kind:CaveDugTile['kind'])=>batch.dug.filter(x=>x.kind===kind).length;
 const known=batch.dug.every(t=>t.kind!==null)&&!batch.invalid;
 const remainingBeetles=known?Math.max(0,comp.Beetle-count('Beetle')):null;
 const remainingMushrooms=known?Math.max(0,comp.Mushroom-count('Mushroom')):null;
 const isReady=manual||batch.readyAt!==null&&now>=batch.readyAt;
 const open=batch.dug.length;
 const full=remainingBeetles!==null&&remainingMushrooms!==null?remainingBeetles+remainingMushrooms:0;
 const cells=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),tile:byIndex.get(i),p:result.cells[i]}));
 const actual=cells[selected],prob=actual.p;
 const localIndices=new Set(pending.map(t=>t.y*5+t.x));
 const editable=!!onChange&&isReady;
 const selectedEditable=editable&&(manual||!actual.tile||localIndices.has(selected));
 const choiceKind=markKind(choice);
 useEffect(()=>{
  const el=dialog.current;if(!el)return;
  if(editOpen&&selectedEditable){if(!el.open)el.showModal();}
  else if(el.open)el.close();
  if(editOpen&&!selectedEditable)setEditOpen(false);
 },[editOpen,selectedEditable]);
 function selectCell(i:number,showEditor=false){
  const tile=cells[i]?.tile;
  setSelected(i);setChoice(tile?.item&&markItems.includes(tile.item)?tile.item:'Mud');
  setEditOpen(showEditor&&editable&&(manual||!tile||localIndices.has(i)));
 }
 const topLeft={x:Math.min(actual.x,3),y:Math.min(actual.y,3)};
 const inSquare=(x:number,y:number)=>drill&&x>=topLeft.x&&x<=topLeft.x+1&&y>=topLeft.y&&y<=topLeft.y+1;
 const square=cells.filter(c=>inSquare(c.x,c.y)&&!c.tile);
 const expected= square.every(c=>c.p!==null)?square.reduce((n,c)=>n+(c.p??0),0):null;
 const candidates=cells.filter(c=>!c.tile&&c.p!==null).sort((a,b)=>b.p!-a.p!);
 const best=candidates[0]?.p??0;
 function edit(item:string,clue:number|null){
  if(!onChange||!selectedEditable)return;
  const tile=makeCaveMark(batch,actual.x,actual.y,item,clue);if(!tile)return;
  onChange([...batch.dug.filter(t=>t.y*5+t.x!==selected),tile]);
  setChoice(item);setEditOpen(false);
 }
 function chooseItem(item:string){
  if(markKind(item)==='Beetle')edit(item,null);else setChoice(item);
 }
 return <div className="gc-cave-map-layout">
 <div className="gc-cave-map-block">
 <div className="gc-cave-panel-head"><div><h3>Участок 5 × 5</h3><small>{open} / 25 открыто</small></div><div className="gc-cave-segments" role="group" aria-label="Инструмент"><button type="button" aria-pressed={!drill} onClick={()=>setDrill(false)}><Sprite name="Sand Shovel"/>Лопата</button><button type="button" aria-pressed={drill} onClick={()=>setDrill(true)}><Sprite name="Sand Drill"/>Бур</button></div></div>
 {!isReady&&<div className="gc-cave-note">Участок растёт. {batch.readyAt!==null?'До готовности '+fmtTime(batch.readyAt-now):'Время готовности недоступно.'}</div>}
 <div className="gc-cave-board" role="group" aria-label="Поле пещеры, столбцы A–E, строки 1–5">
 <span/>{Array.from({length:5},(_,i)=><span className="gc-cave-axis" key={'col'+i}>{String.fromCharCode(65+i)}</span>)}
 {Array.from({length:5},(_,y)=><div className="gc-cave-row" key={y}><span className="gc-cave-axis">{y+1}</span>{cells.slice(y*5,y*5+5).map((c)=>{
   const i=c.y*5+c.x,p=c.p;const status=c.tile?'dug':!isReady||p===null?'unknown':p===1?'sure':p===0?'empty':'possible';
   return <button key={i} type="button" className={'gc-cave-cell '+status+(selected===i?' selected':'')+(inSquare(c.x,c.y)?' drill-square':'')+(localIndices.has(i)?' manual-entry':'')} aria-pressed={selected===i} aria-label={coord(c.x,c.y)+' · '+(c.tile?c.tile.item?label(c.tile.item):'раскопано, предмет неизвестен':!isReady||p===null?'неизвестно':probability(p)+' гриб или жук')+(localIndices.has(i)?' · вручную':'')} onClick={()=>selectCell(i,true)}>
    {localIndices.has(i)&&<span className="gc-cave-manual-marker" title="Ручная отметка">✎</span>}{c.tile?.item?<Sprite name={c.tile.item}/>:null}{c.tile?<span className="gc-cave-clue">{c.tile.clue??(c.tile.kind==='Beetle'?'':'?')}</span>:isReady&&p!==null?<strong>{probability(p)}</strong>:<strong>?</strong>}
   </button>;
 })}</div>)}
 </div>
 <div className="gc-cave-legend"><span><i className="sure"/>Точно находка</span><span><i className="possible"/>Шанс находки</span><span><i className="empty"/>Точно грязь</span><span><i className="dug"/>Открыто</span>{!manual&&pending.length>0&&<span><i className="manual-entry"/>Вручную</span>}</div>
 {editable&&!manual&&<div className="gc-cave-local-info"><small>{pending.length?'Ручные отметки: '+pending.length+' · до подтверждения снимком':'Копайте в игре и отмечайте результаты здесь, не дожидаясь снимка.'}</small>{pending.length>0&&<button type="button" className="gc-btn-secondary" onClick={onClear}>Сбросить ручные отметки</button>}</div>}
 {selectedEditable&&<button type="button" className="gc-btn-secondary gc-cave-open-picker" onClick={()=>setEditOpen(true)}>{actual.tile?'Изменить отметку':'Отметить '+coord(actual.x,actual.y)}</button>}
 <dialog ref={dialog} className="gc-cave-mark-dialog" aria-label={'Отметить клетку '+coord(actual.x,actual.y)} onClose={()=>setEditOpen(false)} onCancel={()=>setEditOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setEditOpen(false);}}>
  <div className="gc-cave-mark-panel">
   <div className="gc-cave-mark-head"><div><small>Результат раскопа</small><h3>Клетка {coord(actual.x,actual.y)}</h3></div><button type="button" className="gc-cave-mark-close" aria-label="Закрыть" onClick={()=>setEditOpen(false)}>×</button></div>
   <div className="gc-cave-mark-group" role="group" aria-label="Грязь и грибы">{markItems.slice(0,3).map(item=><button key={item} type="button" aria-label={label(item)} aria-pressed={choice===item} onClick={()=>chooseItem(item)}><Sprite name={item}/><span>{label(item)}</span></button>)}</div>
   <div className="gc-cave-mark-group gc-cave-mark-beetles" role="group" aria-label="Жуки">{CAVE_BEETLES.map(item=><button key={item} type="button" aria-label={label(item)} aria-pressed={choice===item} onClick={()=>chooseItem(item)}><Sprite name={item}/><span>{label(item).replace(' жук','')}</span></button>)}</div>
   <small>Жук отмечается сразу. Для грязи или гриба выбери цифру.</small>
   {choiceKind!=='Beetle'&&<div className="gc-cave-mark-digits" role="group" aria-label="Цифра рядом">{[0,1,2,3,4,null].map(n=><button key={String(n)} type="button" aria-label={n===null?'Без цифры':'Цифра '+n} aria-pressed={actual.tile?.item===choice&&actual.tile.clue===n} onClick={()=>edit(choice,n)}>{n===null?'?':n}</button>)}</div>}
   {actual.tile&&selectedEditable&&<button type="button" className="gc-btn-secondary gc-cave-mark-remove" onClick={()=>{onChange?.(batch.dug.filter(t=>t.y*5+t.x!==selected));setEditOpen(false);}}>Убрать отметку</button>}
  </div>
 </dialog>
 {editable&&!manual&&!selectedEditable&&<small>Клетка {coord(actual.x,actual.y)} уже подтверждена снимком игры.</small>}
 </div>
 <div className="gc-cave-map-side">
 <div className="gc-cave-subcard"><h3>{coord(actual.x,actual.y)} {actual.tile?.item?'· '+label(actual.tile.item):''}</h3>
 {actual.tile?<p>{localIndices.has(selected)?'Отмечено вручную. ':'Уже открыто. '}{actual.tile.clue!==null?'Цифра '+actual.tile.clue+' показывает находки по четырём сторонам.':''}</p>:!isReady?<p>Раскопки начнутся после готовности.</p>:prob===null?<p>Недостаточно достоверных данных.</p>:<><strong className="gc-cave-prob">{probability(prob)}</strong><small>Шанс гриба или жука</small>{full>0&&<div className="gc-cave-share"><span><Sprite name="Green Beetle"/>Жук: {fmt(prob*(remainingBeetles??0)/full*100)}%</span><span><Sprite name="Wild Mushroom"/>Гриб: {fmt(prob*(remainingMushrooms??0)/full*100)}%</span></div>}</>}
 {drill&&<p>Бур: квадрат 2 × 2, новых клеток {square.length}. {expected!==null&&isReady?'Ожидаемо находок: '+fmt(expected)+'.':''}</p>}</div>
 <div className="gc-cave-subcard"><h3>Осталось в участке</h3><div className="gc-cave-counts">{(['Mushroom','Beetle','Mud'] as const).map(kind=><div key={kind}><span className="gc-cave-item"><Sprite name={patchItems[kind]}/>{label(kind)}</span><b>{known?Math.max(0,comp[kind]-count(kind)):'—'} / {comp[kind]}</b></div>)}</div>{remainingBeetles===0&&<p className="gc-cave-success">Все жуки найдены. Можно начать новый замес; оставшиеся находки пропадут.</p>}</div>
 <div className="gc-cave-subcard"><h3>Куда копать</h3>{!isReady?<p>Подождите окончания роста.</p>:result.state==='missing'?<p>В старых записях нет части находок или цифр. Не определяем скрытые клетки.</p>:result.state==='conflict'?<p>Открытые клетки не согласуются с рецептом или указанными подсказками. {pending.length?'Проверьте ручные отметки.':''}</p>:best>0?<><div className="gc-cave-best">{candidates.filter(c=>c.p===best).slice(0,10).map(c=><button type="button" key={c.y*5+c.x} onClick={()=>selectCell(c.y*5+c.x)}>{coord(c.x,c.y)} · {probability(best)}</button>)}</div><small>Подсказки по {fmt(result.boards)} допустимым раскладкам.</small></>:<p>Среди закрытых клеток больше нет грибов или жуков.</p>}</div>
 </div>
 </div>;
}
function Patches({data,now,loading,farmId,refreshPanel}:{data:CaveSnapshot|null;now:number;loading:boolean;farmId?:string;refreshPanel?:ReactNode}){
 const [slot,setSlot]=useState(1),[manualRecipe,setManualRecipe]=useState<CaveRecipe>('Mushroom'),[manualDug,setManualDug]=useState<CaveDugTile[]>([]),[manualExtra,setManualExtra]=useState(0),[manualBeetles,setManualBeetles]=useState(0),[useManual,setUseManual]=useState(false);
 const manualBatch=useMemo<CaveBatch>(()=>({recipe:manualRecipe,startedAt:null,readyAt:null,extraMushroomTiles:manualExtra,extraBeetleTiles:manualRecipe==='Beetle'?manualBeetles:0,dug:manualDug,invalid:false}),[manualRecipe,manualExtra,manualBeetles,manualDug]);
 const current=data?.machines.find(m=>m.slot===slot)??data?.machines[0];
 const storageKey=farmId?'gc-cave-markings:v1:'+farmId:null;
 const [marks,setMarks]=useState<Record<string,CaveDugTile[]>>(()=>{
  if(!storageKey||typeof window==='undefined')return {};
  try{
   const saved:unknown=JSON.parse(sessionStorage.getItem(storageKey)??'{}');
   if(!saved||typeof saved!=='object'||Array.isArray(saved))return {};
   return Object.fromEntries(Object.entries(saved).filter(([k,v])=>k.length<160&&Array.isArray(v)&&v.length<=25).slice(0,8));
  }catch{return {};}
 });
 useEffect(()=>{if(storageKey)try{sessionStorage.setItem(storageKey,JSON.stringify(marks));}catch{/* local storage unavailable */}},[storageKey,marks]);
 const batchKey=current?.batch?caveBatchKey(current.slot,current.batch):null;
 const pending=useMemo(()=>current?.batch&&batchKey?pendingCaveMarks(current.batch,marks[batchKey]??[]):[],[current?.batch,batchKey,marks]);
 // Reconcile all slots against new server data, not only the selected one.
 useEffect(()=>{
  if(!data)return;
  setMarks(prev=>{
   const next:Record<string,CaveDugTile[]>={};
   for(const m of data.machines){
    if(!m.batch||cavePatchStatus(m.batch,now)==='idle')continue;
    const k=caveBatchKey(m.slot,m.batch),local=pendingCaveMarks(m.batch,prev[k]??[]);
    if(local.length)next[k]=local;
   }
   return JSON.stringify(prev)===JSON.stringify(next)?prev:next;
  });
 },[data]);
 const visibleBatch=useMemo(()=>current?.batch?mergeCaveMarks(current.batch,pending):null,[current?.batch,pending]);
 function saveMarks(dug:CaveDugTile[]){
  if(!current?.batch||!batchKey)return;
  const local=pendingCaveMarks(current.batch,dug);
  setMarks(prev=>({...prev,[batchKey]:local}));
 }
 const growing=data?.machines.filter(m=>cavePatchStatus(m.batch,now)==='growing').length??0;
 const ready=data?.machines.filter(m=>cavePatchStatus(m.batch,now)==='ready').length??0;
 const manual=!data||useManual;
 return <div className="gc-cave-panel">
 <div className="gc-cave-panel-head"><div><h2>{manual?'Ручная карта пещеры':'Участки фермы'}</h2><small>{manual?'Укажите открытые клетки и цифры, чтобы рассчитать шансы.':'По сохранённому состоянию фермы'}</small></div>{data&&<button className="gc-btn-secondary" onClick={()=>setUseManual(x=>!x)}>{manual?'Вернуться к ферме':'Ручная карта'}</button>}</div>
 {!data&&<div className="gc-cave-note">{loading?'Загружаем данные фермы…':'Данные пещеры не получены. Можно попробовать ручную карту: она не влияет на состояние игры.'}</div>}
 {manual?<>{refreshPanel}<div className="gc-cave-fields"><label>Рецепт<select value={manualRecipe} onChange={e=>{setManualRecipe(e.target.value as CaveRecipe);setManualDug([]);}}>{Object.keys(CAVE_RECIPES).map(r=><option key={r} value={r}>{label(r)}</option>)}</select></label><label>Mushroom Bloom<select value={manualExtra} onChange={e=>setManualExtra(+e.target.value)}>{[0,1,2,3].map(x=><option key={x} value={x}>Ранг {x}</option>)}</select></label>{manualRecipe==='Beetle'&&<label>Beetle Nest<select value={manualBeetles} onChange={e=>setManualBeetles(+e.target.value)}>{[0,1,2,3].map(x=><option key={x} value={x}>Ранг {x}</option>)}</select></label>}<button type="button" className="gc-btn-secondary" onClick={()=>setManualDug([])}>Очистить карту</button></div><BatchMap key="manual" manual batch={manualBatch} now={now} onChange={setManualDug}/></>:<>
 <div className="gc-cave-metrics"><Metric name="Уровень пещеры" value={data.tier+' / 8'} item="Cave"/><Metric name="Готовы" value={ready} item="Sand Shovel"/><Metric name="Растут" value={growing} item="Wild Mushroom"/><Metric name="Инструменты" value={(data.inventory['Sand Shovel']??'—')+' / '+(data.inventory['Sand Drill']??'—')} item="Sand Drill" sub="Лопаты / буры"/></div>
 {!data.buildingPlaced&&<div className="gc-cave-note">Пещера не размещена на ферме либо данные здания недоступны.</div>}
 {data.buildingReadyAt!==null&&data.buildingReadyAt>now&&<div className="gc-cave-note">Пещера строится · {fmtTime(data.buildingReadyAt-now)}.</div>}
 <div className="gc-cave-machines">{data.machines.map(m=>{const b=m.batch,status=cavePatchStatus(b,now);return <button type="button" key={m.slot} aria-pressed={m.slot===current?.slot} onClick={()=>setSlot(m.slot)}><Sprite name={b&&status!=='idle'?patchItems[b.recipe]:'Cave'}/><span><strong>Участок {m.slot}</strong><small>{status==='idle'?'Не запущен':status==='growing'&&b?.readyAt!=null?'Рост · '+fmtTime(b.readyAt-now):status==='unknown'?'Статус неизвестен':b?label(b.recipe)+' · '+mergeCaveMarks(b,marks[caveBatchKey(m.slot,b)]??[]).dug.length+'/25':'Не запущен'}</small></span></button>;})}</div>
 {refreshPanel}
 {current?.batch&&visibleBatch&&batchKey&&cavePatchStatus(current.batch,now)!=='idle'?<BatchMap key={batchKey} batch={visibleBatch} now={now} pending={pending} onChange={saveMarks} onClear={()=>setMarks(prev=>({...prev,[batchKey]:[]}))}/>:<div className="gc-cave-note">{current?'Участок свободен: активный замес не запущен. Выберите рецепт в игре.':'Данные об участках не получены.'}</div>}</>}
 </div>;
}

function Trader({data,now,skills,artist,fee,usd}:{data:CaveSnapshot|null;now:number;skills:Record<string,number>;artist:boolean;fee:number|null;usd:number|null}){
 const visit=data?.visit??null,status=caveVisitStatus(visit,now),offers=visit?.offers??[];
 const available=availableCaveOffers(data,now);
 const [readyOnly,setReadyOnly]=useState(false);
 const ready=available.filter(x=>x.readiness==='ready').length,missing=available.filter(x=>x.readiness==='missing').length,unknown=available.length-ready-missing;
 const visible=readyOnly?available.filter(x=>x.readiness==='ready'):available;
 const names=[...new Set(available.flatMap(({offer:o})=>[o.cost.item,o.reward.item]).filter(n=>n!=='FLOWER'&&n!=='Coins'))];
 const prices=useItemPrices(names);
 const {rate}=useCoinRate();
 const unit=(name:string)=>name==='FLOWER'||name==='Flower'||name==='SFL'?1:name==='Coins'&&rate&&rate>0?1/rate:isMarketResource(name)||isCollectibleTradeable(name,now)?prices?.[name]??null:null;
 const toolDefs=TOOLS.filter(t=>t.name==='Sand Shovel'||t.name==='Sand Drill');
 const value=(o:CaveOffer)=>{
  const c=unit(o.cost.item),r=unit(o.reward.item),cost=c===null?null:c*o.cost.amount,reward=r===null?null:r*o.reward.amount;
  const rewardCash=['FLOWER','Flower','SFL','Coins'].includes(o.reward.item);
  const rewardFee=rewardCash?0:isLimitedTradeResource(o.reward.item)?LIMITED_MARKETPLACE_FEE:isMarketResource(o.reward.item)?fee:0.1;
  const afterFee=reward===null||rewardFee===null?null:reward*(1-rewardFee);
  return {cost,reward,delta:cost!==null&&reward!==null?reward-cost:null,net:cost!==null&&afterFee!==null?afterFee-cost:null};
 };
 const money=(v:number|null)=>v===null?<span>—</span>:<FlowerAmount value={v} compact digits={4}/>;
 return <div className="gc-cave-panel gc-cave-trader-panel">
 <div className="gc-cave-panel-head"><div><h2>Гоблин-торговец Gloomwick</h2><small>Предложения текущего визита для вашей фермы</small></div></div>
 <div className={'gc-cave-trader-status '+(status==='open'?'open':'')}><Sprite name={status==='open'?'Green Beetle':'Cave'}/><div><strong>{status==='open'?'Торговец в пещере':status==='away'?'Торговец ушёл':status==='refresh'?'Ожидается новый визит':'Расписание неизвестно'}</strong><p>{status==='open'&&visit?'Уйдёт через '+fmtTime(visit.closesAt-now)+' · '+asDate(visit.closesAt):status==='away'&&visit?'Вернётся через '+fmtTime(visit.nextOpensAt-now)+' · '+asDate(visit.nextOpensAt):status==='refresh'?'Время следующего визита наступило. Обновите снимок, чтобы узнать предложения.':'Состояние визита не получено из API. Время и цены не угадываем.'}{status==='open'&&visit?.generous?' · Щедрый визит':''}</p></div>{data&&<span className="gc-cave-tier">Открыто слотов: {data.tier} / 8</span>}</div>
 {status==='open'&&(!visit?.offers||offers.length===0)&&<div className="gc-cave-note">Торговые позиции не переданы в данных фермы. Проверьте торговца в игре.</div>}
 {status==='open'&&offers.length>0&&<>
 <div className="gc-cave-trader-toolbar"><div className="gc-cave-trader-tallies"><span><b>{available.length}</b> предложений</span><span className="gc-cave-ready-count"><b>{ready}</b> можно обменять</span>{missing>0&&<span><b>{missing}</b> не хватает ресурсов</span>}{unknown>0&&<span><b>{unknown}</b> нет полных данных</span>}</div><label className="gc-cave-ready-switch"><input type="checkbox" checked={readyOnly} onChange={e=>setReadyOnly(e.target.checked)}/> Хватает ресурсов</label></div>
 {visible.length?<div className="gc-cave-offers gc-cave-offers-compact">{visible.map(({offer:o,readiness,canBuy,missing})=>{const v=value(o);return <article key={o.slot} className={'gc-cave-offer gc-cave-offer-'+readiness} data-offer-slot={o.slot}>
 <div className="gc-cave-offer-head"><span className="gc-cave-slot-number">Слот {o.slot}</span><span className={'gc-cave-offer-tag '+readiness}>{readiness==='ready'?'Можно обменять':readiness==='missing'?'Не хватает ресурсов':'Проверьте остаток'}</span><small>{o.left===null?'Лимит '+o.limit+' · остаток неизвестен':'Осталось '+o.left+' / '+o.limit}</small></div>
 <div className="gc-cave-exchange"><div><small>Отдаёте</small><Item name={o.cost.item} amount={o.cost.amount}/></div><div><small>Получаете</small><Item name={o.reward.item} amount={o.reward.amount}/></div></div>
 <div className="gc-cave-offer-foot"><span>В наличии <b>{o.owned===null?'—':fmt(o.owned)}</b> <Sprite name={o.cost.item}/></span>{readiness==='missing'&&missing!==null?<strong className="gc-cave-negative">Не хватает {fmt(missing)} <Sprite name={o.cost.item}/></strong>:canBuy!==null?<strong className="gc-cave-success">Обменов: {canBuy}</strong>:<small>Остаток не подтверждён</small>}</div>
 <details className="gc-cave-trade-value"><summary><span>Рыночная оценка</span>{v.net!==null?<strong className={v.net>=0?'gc-cave-success':'gc-cave-negative'}>{v.net>0?'+':''}<FlowerAmount value={v.net} compact digits={4}/></strong>:<small>Неполная оценка</small>}</summary><div className="gc-cave-trade-value-body"><div><span>Стоимость отдаваемого</span><b>{money(v.cost)}</b></div><div><span>Ценность получаемого</span><b>{money(v.reward)}</b></div>{v.delta!==null&&<div><span>Разница до комиссии</span><b className={v.delta>=0?'gc-cave-success':'gc-cave-negative'}><FlowerAmount value={v.delta} compact digits={4}/>{usd&&<small> ≈ {'$'+fmt(v.delta*usd)}</small>}</b></div>}{v.net!==null&&<div><span>После комиссии</span><b className={v.net>=0?'gc-cave-success':'gc-cave-negative'}><FlowerAmount value={v.net} compact digits={4}/></b></div>}{v.cost===null||v.reward===null?<small>Для части предметов нет рыночной цены. Не оцениваем неторгуемые предметы как ноль.</small>:null}</div></details>
 </article>;})}</div>:<div className="gc-cave-note">{readyOnly?'Нет сделок, на которые сейчас подтверждённо хватает ресурсов.': 'В текущем визите нет открытых слотов с остатком обменов.'}</div>}
 <small>Закрытые уровнем и исчерпанные слоты не показываются. Рыночная оценка — не гарантия продажи.</small></>}
 <details className="gc-cave-trader-tools"><summary><span>Инструменты у торговца</span><small><Sprite name="Sand Shovel"/> {data?.inventory['Sand Shovel']??'—'} <Sprite name="Sand Drill"/> {data?.inventory['Sand Drill']??'—'}</small></summary><div className="gc-cave-trade-tools-body"><div className="gc-cave-tools">{toolDefs.map(t=><div key={t.name} className="gc-cave-subcard"><h3><Sprite name={t.name}/>{label(t.name)}</h3><div className="gc-cave-materials"><Item name="Coins" amount={toolUnitPrice(t,{...NO_TOOL_BOOSTS,artist})}/>{Object.entries(t.ingredients).map(([name,n])=><Item name={name} amount={n} key={name}/>)}</div><p>{t.name==='Sand Shovel'?'Открывает одну клетку':'Открывает до четырёх клеток 2 × 2'} · шанс сохранить инструмент: {rank(skills,t.name==='Sand Shovel'?'Sturdy Shovel':'Sturdy Drill')?(rank(skills,t.name==='Sand Shovel'?'Sturdy Shovel':'Sturdy Drill')*10+(t.name==='Sand Drill'?10:0)):0}%</p>{data&&<small>В наличии: {data.inventory[t.name]??'—'}</small>}</div>)}</div><small>Инструменты продаются из общего запаса с магазином Jafar. Торговые сделки Gloomwick обновляются только вместе с игровым визитом.</small></div></details>
 </div>;
}

function Recipes({data,now}:{data:CaveSnapshot|null;now:number}){
 const [start,setStart]=useState<number|null>(null),[end,setEnd]=useState(8);
 const t0=start??data?.tier??1;
 const tiers=CAVE_TIERS.filter(t=>t.tier>t0&&t.tier<=end);
 const aggregate:Record<string,number>={};for(const t of tiers)for(const [n,q] of Object.entries(t.materials))aggregate[n]=(aggregate[n]??0)+q;
 return <div className="gc-cave-panel"><CaveRecipesEconomics now={now}/>
 <details className="gc-cave-expansion"><summary><strong>Развитие пещеры</strong><small>Уровень {t0} · до {Math.max(t0,end)}</small></summary><div className="gc-cave-expansion-body"><small>Каждый уровень открывает ещё один Myco Bin и слот торговца.</small>
 {data?.construction&&<div className="gc-cave-note">Уровень {data.construction.tier} строится · {data.construction.readyAt>now?fmtTime(data.construction.readyAt-now):'готов к завершению в игре'}</div>}
 <div className="gc-cave-fields"><label>Текущий уровень<select value={t0} onChange={e=>{const n=+e.target.value;setStart(n);setEnd(Math.max(end,n))}}>{Array.from({length:8},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></label><label>Целевой уровень<select value={Math.max(t0,end)} onChange={e=>setEnd(+e.target.value)}>{Array.from({length:9-t0},(_,i)=>i+t0).map(n=><option key={n}>{n}</option>)}</select></label></div>
 <div className="gc-cave-subcard"><h3>Для выбранной цели</h3><div className="gc-cave-materials"><Item name="Coins" amount={tiers.reduce((n,t)=>n+t.coins,0)}/>{Object.entries(aggregate).map(([n,q])=><Item name={n} amount={q} key={n}/>)}</div><p>Строительство по очереди: {fmtTime(tiers.reduce((n,t)=>n+t.hours,0)*3600000)}</p>{data&&Object.entries(aggregate).some(([n,q])=>data.inventory[n]!=null&&q>data.inventory[n]!)&&<div className="gc-cave-materials"><small>Не хватает:</small>{Object.entries(aggregate).filter(([n,q])=>data.inventory[n]!=null&&q>data.inventory[n]!).map(([n,q])=><Item name={n} amount={q-data.inventory[n]!} key={n}/>)}</div>}</div>
 <div className="gc-cave-tiers">{tiers.map(t=><div key={t.tier} className="gc-cave-subcard"><strong>Уровень {t.tier} · {islandLabels[t.island]??t.island}</strong><div className="gc-cave-materials"><Item name="Coins" amount={t.coins}/>{Object.entries(t.materials).map(([n,q])=><Item name={n} amount={q} key={n}/>)}</div><small>Время: {fmtTime(t.hours*3600000)}</small></div>)}</div>
 </div></details></div>;
}
export default function CaveReference(){
 const ctx=useFarmCalculator(),farm=ctx?.selection.mode==='farm'&&ctx.snapshot?.id===ctx.selection.id?ctx.snapshot:null;
 // Optional projection on older farm snapshots. No raw game state or seeds in UI.
 const data=farm?.cave??null;
 const [tab,setTab]=useState<'patches'|'trader'|'recipes'>('patches'),[now,setNow]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[]);
 const skills=farm?.skills??{};
 const fee=farm?.resourceFee??null;
 const {rate:fx}=useMarketFx(farm?.flowerRate);
 const usd=fx?.usdPerFlower??null;
 const snapshotWait=farm?cooldownSeconds(farm.capturedAt,now,'digging')??0:0;
 const serverWait=ctx?.refreshNotice?.retryAt?Math.max(0,Math.ceil((ctx.refreshNotice.retryAt-now)/1000)):0;
 const refreshWait=Math.max(snapshotWait,serverWait);
 const refreshPanel=ctx?.selection.mode==='farm'&&<div className="gc-cave-refresh-panel">
  <div className="gc-cave-panel-head"><div className="gc-cave-refresh-info"><strong>Ферма #{ctx.selection.id}</strong><small>{farm?'Снимок: '+asDate(Date.parse(farm.capturedAt))+' · проверка каждые 30 с':'Загружаем снимок…'}</small></div><button type="button" className="gc-btn-secondary gc-cave-refresh-button" disabled={!farm||ctx.busy||ctx.refreshing||refreshWait>0} onClick={ctx.refresh}>{ctx.busy||ctx.refreshing?'Обновляем…':refreshWait>0?'Через '+refreshWaitLabel(refreshWait):'Обновить'}</button></div>
  <FarmRefreshStatus notice={ctx.refreshNotice} now={now} className="gc-cave-refresh" digging={tab==='patches'}/>
  {farm&&tab==='patches'&&now-Date.parse(farm.capturedAt)>15*60_000&&<div className="gc-cave-note">Снимку больше 15 минут. Если уже копали, отметьте результаты вручную или обновите карту.</div>}
 </div>;
 return <section className="gc-cave"><nav className="gc-cave-tabs" aria-label="Пещера">
 {([{id:'patches',label:'Участки',icon:'Cave'},{id:'trader',label:'Торговец',icon:'Green Beetle'},{id:'recipes',label:'Рецепты и развитие',icon:'Mud'}] as const).map(t=><button type="button" key={t.id} aria-pressed={tab===t.id} onClick={()=>setTab(t.id)}><Sprite name={t.icon}/>{t.label}</button>)}
 </nav>

 {tab==='patches'?<Patches key={farm?.id??'manual'} farmId={farm?.id} data={data} now={now} loading={!!ctx?.busy} refreshPanel={refreshPanel}/>:<>{refreshPanel}{tab==='trader'?<Trader data={data} now={now} skills={skills} artist={farm?.badges.includes('Artist')??false} fee={fee} usd={usd}/>:<Recipes data={data} now={now}/>}</>}
 <details className="gc-ref-explainer"><summary>Как это работает</summary><p>В пещере пять на пять клеток на каждый Myco Bin. Число у открытой клетки означает количество грибов и жуков в четырёх соседних клетках. Бур открывает квадрат 2 × 2. Скрытая раскладка пересэмплируется при каждом раскопе; подсказки основаны только на уже известных цифрах и составе замеса, а не на скрытых данных.</p><p>Предложения Gloomwick и его следующее посещение поступают от API игры. При устаревшем снимке новые цены не прогнозируются. Источник: <a href="https://github.com/sunflower-land/sunflower-land/tree/32a0a47af83610f2fe7ff142948ac9ec006d7183/src/features/game/types" target="_blank" rel="noreferrer">официальные исходники Sunflower Land</a>.</p></details>
 </section>;
}
