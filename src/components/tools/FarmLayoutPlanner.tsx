import {useState,useRef,type KeyboardEvent} from 'react';
import {useFarmCalculator,useFarmSetting} from '../FarmCalculatorContext';
import {sflItemIcon} from '../../lib/item-icons';
import {SELLABLES} from '../../lib/coinRate';
import {AOE_SOURCES,DEFAULT_RANKS,RANK_SKILLS,TARGET_ROCKS,LAYOUT_CROPS,LAYOUT_SIZE,autoFillZone,canPlace,cropClass,dimensions,effectFor,eligible,extent,gnomeReady,initialLayout,isAoeSource,isTarget,pieceAt,sourceRank,targetEffects,totals,zoneCells,zoneContains,type AoeSource,type LayoutPiece,type Point,type RankSource,type Ranks} from '../../lib/sfl-layout-aoe';
import './FarmLayoutPlanner.css';

type Mode='source'|'target'|'move'|'remove';
const LABELS:Record<AoeSource,string>={'Basic Scarecrow':'Базовые культуры','Scary Mike':'Средние культуры','Laurie the Chuckle Crow':'Продвинутые культуры','Sir Goldensnout':'Все обычные культуры','Queen Cornelia':'Только кукуруза','Emerald Turtle':'Камень, железо, золото','Tin Turtle':'Только камень','Gnome':'Средние и продвинутые культуры'};
const DEFAULT_TARGET:Record<AoeSource,string>={'Basic Scarecrow':'Sunflower','Scary Mike':'Carrot','Laurie the Chuckle Crow':'Eggplant','Sir Goldensnout':'Sunflower','Queen Cornelia':'Corn','Emerald Turtle':'Stone','Tin Turtle':'Stone','Gnome':'Carrot'};
const CLASS_LABELS={basic:'Базовые',medium:'Средние',advanced:'Продвинутые',other:'Другие'};
const RU:Record<string,string>={...Object.fromEntries(SELLABLES.map(s=>[s.name,s.labelRu])),Stone:'Камень',Iron:'Железо',Gold:'Золото','Crop Plot':'Грядка'};
const label=(name:string)=>RU[name]??name;
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const coord=(p:Point)=>String.fromCharCode(65+p.x)+(p.y+1);
const defaultPieces=initialLayout();
const targetFor=(name:string):Pick<LayoutPiece,'name'|'crop'>=>(TARGET_ROCKS as readonly string[]).includes(name)?{name:name as LayoutPiece['name']}:{name:'Crop Plot',crop:name};
function Art({name}:{name:string}){const art=sflItemIcon(name,'inventory');return art?<img src={art} alt="" draggable={false}/>:null}
function effectText(name:AoeSource,ranks:Ranks){const e=effectFor(name,ranks);return [e.time<1?`−${Math.round((1-e.time)*100)}% времени`:'',e.yield?`+${fmt(e.yield)} за цикл`:''].filter(Boolean).join(' · ')}
function addGnomePair(pieces:readonly LayoutPiece[],source:LayoutPiece):LayoutPiece[]|null{
 const old=pieces.filter(p=>p.name!=='Cobalt'&&p.name!=='Clementine');let id=Math.max(0,...pieces.map(p=>p.id))+1;const l:LayoutPiece={id:id++,name:'Cobalt',x:source.x-1,y:source.y},r:LayoutPiece={id,name:'Clementine',x:source.x+1,y:source.y};
 return canPlace(old,l)&&canPlace([...old,l],r)?[...old,l,r]:null;
}
function example(name:AoeSource,ranks:Ranks):LayoutPiece[]{const p:LayoutPiece={id:1,name,x:5,y:1};const base=name==='Gnome'?(addGnomePair([p],p)??[p]):[p];return autoFillZone(base,p,targetFor(DEFAULT_TARGET[name]),ranks)}

export default function FarmLayoutPlanner(){
 const farm=useFarmCalculator(),snapshot=farm?.selection.mode==='farm'?farm.snapshot:null;
 const [ranks,setRanks]=useFarmSetting<Ranks>('layout-ranks',DEFAULT_RANKS,s=>Object.fromEntries(Object.entries(RANK_SKILLS).map(([name,skill])=>[name,Math.max(0,Math.min(3,Number(s.skills[skill])||0))])) as Ranks);
 const [pieces,setPieces]=useFarmSetting<LayoutPiece[]>('layout-pieces',defaultPieces,()=>defaultPieces);
 const [sourceName,setSourceName]=useState<AoeSource>('Basic Scarecrow'),[targetName,setTargetName]=useState('Sunflower'),[mode,setMode]=useState<Mode>('source');
 const [moving,setMoving]=useState<number|null>(null),[message,setMessage]=useState('Выберите предмет, затем клетку. Начальная схема — пример.');
 const [focus,setFocus]=useState(0),cells=useRef<Array<HTMLButtonElement|null>>([]);
 const active=pieces.find(p=>p.name===sourceName),rank=sourceRank(sourceName,ranks),target=targetFor(targetName),zone=active?zoneCells(active,ranks):[],rows=totals(pieces,ranks),targets=pieces.filter(isTarget);
 const activeTargets=active?targets.filter(t=>targetEffects(t,pieces,ranks).some(e=>e.source===sourceName)):[];
 const boosted=targets.filter(t=>targetEffects(t,pieces,ranks).length).length;
 const placedInFarm=snapshot?.placed??[];
 const selectSource=(name:AoeSource)=>{setSourceName(name);setTargetName(DEFAULT_TARGET[name]);setMode('source');setMoving(null);setMessage(pieces.some(p=>p.name===name)?'Нажмите свободную клетку, чтобы переместить выбранный буст.':'Нажмите свободную клетку для размещения буста.');};
 const changeMode=(next:Mode)=>{setMode(next);setMoving(null);setMessage(next==='move'?'Сначала выберите предмет, затем клетку назначения.':next==='remove'?'Нажмите предмет, который нужно убрать.':next==='source'?'Нажмите свободную клетку для размещения или переноса буста.':'Нажмите свободную клетку для добавления ресурса.');};
 const onCell=(point:Point)=>{
  const hit=pieceAt(pieces,point),nextId=Math.max(0,...pieces.map(p=>p.id))+1;
  if(mode==='remove'){if(!hit){setMessage('Клетка свободна.');return}setPieces(pieces.filter(p=>p.id!==hit.id));setMessage('Предмет убран из виртуальной схемы.');return}
  if(mode==='move'&&moving===null){if(!hit){setMessage('Сначала выберите размещённый предмет.');return}setMoving(hit.id);setMessage(`Выбран ${label(hit.crop??hit.name)}. Нажмите клетку назначения.`);return}
  const old=mode==='move'?pieces.find(p=>p.id===moving):mode==='source'?active:null;
  const next:LayoutPiece={...(old??{id:nextId,...(mode==='source'?{name:sourceName}:target)}),...point};
  if(!canPlace(pieces,next)){setMessage(`Клетка ${coord(point)}: предмет пересекает соседний объект или выходит за сетку.`);return}
  setPieces(old?pieces.map(p=>p.id===old.id?next:p):[...pieces,next]);setMoving(null);setMessage(`${label(next.crop??next.name)} · ${coord(point)}. Схема изменена только здесь.`);
 };
 const onKey=(e:KeyboardEvent<HTMLButtonElement>,i:number)=>{let next=i;switch(e.key){case 'ArrowRight':next=i%LAYOUT_SIZE<LAYOUT_SIZE-1?i+1:i;break;case 'ArrowLeft':next=i%LAYOUT_SIZE>0?i-1:i;break;case 'ArrowDown':next=Math.min(i+LAYOUT_SIZE,LAYOUT_SIZE**2-1);break;case 'ArrowUp':next=Math.max(i-LAYOUT_SIZE,0);break;case 'Home':next=i-i%LAYOUT_SIZE;break;case 'End':next=i-i%LAYOUT_SIZE+LAYOUT_SIZE-1;break;default:return}e.preventDefault();setFocus(next);cells.current[next]?.focus();};
 const fill=()=>{if(!active)return;const next=autoFillZone(pieces,active,target,ranks);setPieces(next);setMessage(`Добавлено объектов: ${next.length-pieces.length}. Занятые клетки сохранены.`);};
 const pair=()=>{if(!active)return;const next=addGnomePair(pieces,active);if(next){setPieces(next);setMessage('Cobalt слева и Clementine справа от Gnome.')}else setMessage('Слева и справа от Gnome должны быть свободные клетки.');};
 const sourceFootprint=dimensions(sourceName),e=extent(sourceName,rank),rankSource=sourceName as RankSource;
 const geometry=sourceName in RANK_SKILLS?`${e.xLeft+e.xRight+1} × ${e.depth}, перед предметом`:sourceName==='Gnome'?'1 клетка перед Gnome':sourceName==='Sir Goldensnout'?'12 клеток по периметру':sourceName==='Queen Cornelia'?'10 клеток по периметру':'8 соседних клеток';
 return <div className="gc-layout-planner">
  <div className="gc-layout-notice"><strong>Виртуальная схема, не карта вашей фермы</strong><small>Проверяем расположение известных объектов на условном поле 11 × 11. Не учитываем реальные границы острова, постройки и другие предметы.{snapshot?' Ранги навыков взяты из снимка; предметы можно моделировать независимо от наличия.':''}</small></div>
  <section className="gc-layout-card"><div className="gc-layout-head"><h3>Зоны действия</h3><span>8 предметов</span></div><div className="gc-layout-sources" role="group" aria-label="Предметы с зоной действия">{AOE_SOURCES.map(name=><button type="button" className={sourceName===name?'active':''} aria-pressed={sourceName===name} key={name} onClick={()=>selectSource(name)}><Art name={name}/><span><b>{name}</b><small>{LABELS[name]}</small>{snapshot&&placedInFarm.includes(name)&&<small className="gc-layout-owned">Размещён на ферме</small>}</span></button>)}</div></section>
  <div className="gc-layout-workspace">
   <section className="gc-layout-card gc-layout-board-card"><div className="gc-layout-head"><h3>Схема размещения</h3><span>{pieces.length} объектов</span></div>
    <div className="gc-layout-modes" role="group" aria-label="Режим редактора">{([['source','Буст'],['target','Ресурс'],['move','Переместить'],['remove','Удалить']] as const).map(([id,l])=><button key={id} type="button" aria-pressed={mode===id} onClick={()=>changeMode(id)}>{l}</button>)}</div>
    <div className="gc-layout-actions"><label><span>Ресурс для размещения</span><select value={targetName} onChange={event=>{setTargetName(event.target.value);changeMode('target')}}><optgroup label="Минералы, тир 1">{TARGET_ROCKS.map(n=><option key={n} value={n}>{label(n)}</option>)}</optgroup>{(['basic','medium','advanced'] as const).map(c=><optgroup key={c} label={CLASS_LABELS[c]}>{LAYOUT_CROPS.filter(n=>cropClass(n)===c).map(n=><option key={n} value={n}>{label(n)} · {n}</option>)}</optgroup>)}</select></label><div><button className="gc-btn-secondary" type="button" onClick={()=>{setPieces(example(sourceName,ranks));setMoving(null);setMessage('Готовый пример для выбранного предмета.')}}>Показать пример</button><button className="gc-btn-secondary" type="button" onClick={()=>{setPieces([]);setMoving(null);setMessage('Сетка очищена.')}}>Очистить</button></div></div>
    <div className="gc-layout-board" role="group" aria-label="Виртуальная карта 11 на 11">
     <span/>{Array.from({length:LAYOUT_SIZE},(_,i)=><span className="gc-layout-axis" key={'col'+i}>{String.fromCharCode(65+i)}</span>)}
     {Array.from({length:LAYOUT_SIZE},(_,y)=><div className="gc-layout-row" key={y}><span className="gc-layout-axis">{y+1}</span>{Array.from({length:LAYOUT_SIZE},(_,x)=>{const point={x,y},p=pieceAt(pieces,point),anchor=p?.x===x&&p?.y===y,within=!!active&&zoneContains(active,point,ranks),effects=p&&isTarget(p)?targetEffects(p,pieces,ranks):[],i=y*LAYOUT_SIZE+x,detail=`${coord(point)}: ${p?label(p.crop??p.name):'свободно'}${within?' · зона '+sourceName:''}${effects.length?' · бусты '+effects.map(e=>e.source).join(', '):''}`;return <button key={x} ref={el=>{cells.current[i]=el}} type="button" className={['gc-layout-cell',within?'zone':'',p?'occupied':'',p&&isAoeSource(p.name)?'source':'',effects.length?'boosted':'',p?.id===moving?'moving':'',p?.name===sourceName?'selected-source':''].filter(Boolean).join(' ')} aria-label={detail} title={detail} tabIndex={focus===i?0:-1} onFocus={()=>setFocus(i)} onClick={()=>{setFocus(i);onCell(point)}} onKeyDown={event=>onKey(event,i)}>{p&&anchor?<Art name={p.crop??p.name}/>:null}{p&&!anchor&&<span className="gc-layout-part" aria-hidden="true"/>}{effects.length>1&&<small>{effects.length}</small>}</button>})}</div>)}
    </div><div className="gc-layout-legend"><span><i className="zone"/>Зона выбранного буста</span><span><i className="boosted"/>Ресурс получает бонус</span><span><i className="occupied"/>Занято предметом</span></div>
    <p className="gc-layout-message" role="status">{message}</p>
   </section>
   <aside className="gc-layout-side">
    <section className="gc-layout-card gc-layout-source-detail"><div className="gc-layout-source-title"><Art name={sourceName}/><div><h3>{sourceName}</h3><span>{LABELS[sourceName]}</span></div></div><div className="gc-layout-stat"><small>Эффект на подходящий ресурс</small><strong>{effectText(sourceName,ranks)}</strong><span>Площадь предмета: {sourceFootprint.width} × {sourceFootprint.height}</span><span>Зона: {geometry}</span></div>
    {sourceName in RANK_SKILLS&&<label className="gc-layout-rank"><span>{RANK_SKILLS[rankSource]}</span><select aria-label={'Ранг '+RANK_SKILLS[rankSource]} value={rank} onChange={event=>setRanks({...ranks,[rankSource]:Number(event.target.value)})}>{[0,1,2,3].map(n=><option value={n} key={n}>{n===0?'Без навыка':`Ранг ${n}`}</option>)}</select></label>}
    {sourceName==='Gnome'&&<div className="gc-layout-gnome"><b>{active&&gnomeReady(active,pieces)?'Комбинация собрана':'Нужна комбинация'}</b><div><Art name="Cobalt"/><Art name="Gnome"/><Art name="Clementine"/></div><small>Cobalt строго слева, Clementine строго справа; культура на клетке прямо перед Gnome.</small><button className="gc-btn-secondary" type="button" disabled={!active} onClick={pair}>Поставить соседей</button></div>}
    <div className="gc-layout-mini-stats"><div><small>Клеток в поле</small><b>{zone.length}</b></div><div><small>Подходящих ресурсов</small><b>{activeTargets.length}</b></div></div><button className="gc-btn-secondary gc-layout-fill" type="button" disabled={!active||!eligible(sourceName,target)||(sourceName==='Gnome'&&!gnomeReady(active,pieces))} onClick={fill}>Заполнить свободную зону</button>{!eligible(sourceName,target)&&<small>Выбранный ресурс не получает этот бонус.</small>}{!active&&<small>Сначала разместите выбранный предмет.</small>}
    </section>
    <section className="gc-layout-card"><div className="gc-layout-head"><h3>Итог схемы</h3><span>{boosted} из {targets.length} ресурсов с бонусом</span></div>{rows.length?<div className="gc-layout-results">{rows.map(r=><div key={r.name}><Art name={r.name}/><span><b>{label(r.name)}</b><small>{r.boosted}/{r.count} объектов с бонусом{r.faster?` · ускорено ${r.faster}`:''}</small></span><strong>{r.yield>0?`+${fmt(r.yield)}`:'—'}<small>за цикл</small></strong></div>)}</div>:<p className="gc-layout-note">Добавьте грядки или минералы, чтобы посчитать локальные бонусы.</p>}<small>Только дополнительные эффекты AOE. Минеральные ноды первого тира; базовая добыча, другие бусты, цены и длительность цикла не суммируются.</small></section>
   </aside>
  </div>
  <details className="gc-ref-explainer"><summary>Ограничения симуляции</summary><p>Зона проверяется по якорной клетке объекта, как в исходном коде игры. Пугала действуют только на соответствующий класс культуры, Queen Cornelia — на кукурузу, черепахи — на подходящие соседние минералы. Gnome работает только с Cobalt и Clementine. Добавки урожая складываются на одной клетке, но предмет одного вида участвует только один раз.</p><p>На реальной ферме AOE-бонус добычи действует не чаще одного раза на клетку за цикл, а ускорение пугала зависит от момента посадки. Здесь показан потенциальный эффект следующего цикла при готовом бонусе. Перенос предметов в редакторе не обновляет таймеры игры, не проверяет неизвестные постройки и не означает, что исходная ферма может принять такую расстановку.</p></details>
 </div>
}
