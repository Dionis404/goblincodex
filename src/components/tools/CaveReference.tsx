import {useEffect,useMemo,useState} from 'react';
import {useFarmCalculator} from '../FarmCalculatorContext';
import {FlowerAmount} from '../ResourceIcon';
import {sflItemIcon} from '../../lib/item-icons';
import {useItemPrices} from '../../lib/useItemPrices';
import {useCoinRate} from '../../lib/useCoinRate';
import {isMarketResource,isCollectibleTradeable,isLimitedTradeResource,LIMITED_MARKETPLACE_FEE} from '../../lib/tradeable';
import {TOOLS,toolUnitPrice,NO_TOOL_BOOSTS} from '../../lib/toolCosts';
import {CAVE_RECIPES,CAVE_TIERS,CAVE_MUD_CROPS,caveComposition,caveVisitStatus,solveCave,type CaveSnapshot,type CaveBatch,type CaveRecipe,type CaveDugTile,type CaveOffer} from '../../lib/sfl-cave';
import {availableCaveOffers} from '../../lib/cave-merchant';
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
function Sprite({name,className=''}:{name:string;className?:string}){const src=sflItemIcon(name,'inventory');return src?<img className={'gc-cave-sprite '+className} src={src} alt="" />:<span aria-hidden="true" className={'gc-cave-fallback '+className}>?</span>;}
function Item({name,amount}:{name:string;amount?:number|null}){return <span className="gc-cave-item"><Sprite name={name}/><span>{amount===undefined?'':amount===null?'— ':fmt(amount)+' '}{label(name)}</span></span>;}
function Metric({name,value,item,sub}:{name:string;value:string|number;item?:string;sub?:string}){return <div className="gc-cave-metric">{item&&<Sprite name={item}/>}<div><small>{name}</small><strong>{value}</strong>{sub&&<small>{sub}</small>}</div></div>;}
function rank(skills:Record<string,number>,name:string){return Math.min(3,Math.max(0,Math.floor(skills[name]??0)));}

function BatchMap({batch,manual=false,onChange,now}:{batch:CaveBatch;manual?:boolean;onChange?:(d:CaveDugTile[])=>void;now:number}){
 const [selected,setSelected]=useState(0),[choice,setChoice]=useState<CaveDugTile['kind']>('Mud'),[clue,setClue]=useState('0'),[drill,setDrill]=useState(false);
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
 const topLeft={x:Math.min(actual.x,3),y:Math.min(actual.y,3)};
 const inSquare=(x:number,y:number)=>drill&&x>=topLeft.x&&x<=topLeft.x+1&&y>=topLeft.y&&y<=topLeft.y+1;
 const square=cells.filter(c=>inSquare(c.x,c.y)&&!c.tile);
 const expected= square.every(c=>c.p!==null)?square.reduce((n,c)=>n+(c.p??0),0):null;
 const candidates=cells.filter(c=>!c.tile&&c.p!==null).sort((a,b)=>b.p!-a.p!);
 const best=candidates[0]?.p??0;
 function edit(){
  if(!onChange||!choice)return;
  onChange([...batch.dug.filter(t=>t.y*5+t.x!==selected),{x:actual.x,y:actual.y,kind:choice,item:patchItems[choice],amount:choice==='Mud'?CAVE_RECIPES[batch.recipe].multiplier:1,clue:choice==='Beetle'||clue===''?null:Number(clue)}]);
 }
 return <div className="gc-cave-map-layout">
 <div className="gc-cave-map-block">
 <div className="gc-cave-panel-head"><div><h3>Участок 5 × 5</h3><small>{open} / 25 открыто</small></div><div className="gc-cave-segments" role="group" aria-label="Инструмент"><button type="button" aria-pressed={!drill} onClick={()=>setDrill(false)}><Sprite name="Sand Shovel"/>Лопата</button><button type="button" aria-pressed={drill} onClick={()=>setDrill(true)}><Sprite name="Sand Drill"/>Бур</button></div></div>
 {!isReady&&<div className="gc-cave-note">Участок растёт. {batch.readyAt!==null?'До готовности '+fmtTime(batch.readyAt-now):'Время готовности недоступно.'}</div>}
 <div className="gc-cave-board" role="group" aria-label="Поле пещеры, столбцы A–E, строки 1–5">
 <span/>{Array.from({length:5},(_,i)=><span className="gc-cave-axis" key={'col'+i}>{String.fromCharCode(65+i)}</span>)}
 {Array.from({length:5},(_,y)=><div className="gc-cave-row" key={y}><span className="gc-cave-axis">{y+1}</span>{cells.slice(y*5,y*5+5).map((c)=>{
   const i=c.y*5+c.x,p=c.p;const status=c.tile?'dug':!isReady||p===null?'unknown':p===1?'sure':p===0?'empty':'possible';
   return <button key={i} type="button" className={'gc-cave-cell '+status+(selected===i?' selected':'')+(inSquare(c.x,c.y)?' drill-square':'')} aria-pressed={selected===i} aria-label={coord(c.x,c.y)+' · '+(c.tile?c.tile.item?label(c.tile.item):'раскопано, предмет неизвестен':!isReady||p===null?'неизвестно':probability(p)+' гриб или жук')} onClick={()=>{setSelected(i);setChoice(c.tile?.kind??'Mud');setClue(c.tile?.clue?.toString()??'');}}>
    {c.tile?.item?<Sprite name={c.tile.item}/>:null}{c.tile?<span className="gc-cave-clue">{c.tile.clue??(c.tile.kind==='Beetle'?'':'?')}</span>:isReady&&p!==null?<strong>{probability(p)}</strong>:<strong>?</strong>}
   </button>;
 })}</div>)}
 </div>
 <div className="gc-cave-legend"><span><i className="sure"/>Точно находка</span><span><i className="possible"/>Шанс находки</span><span><i className="empty"/>Точно грязь</span><span><i className="dug"/>Открыто</span></div>
 {manual&&<form className="gc-cave-editor" onSubmit={e=>{e.preventDefault();edit();}}><label>Что открыто в {coord(actual.x,actual.y)}<select value={choice??'Mud'} onChange={e=>setChoice(e.target.value as CaveDugTile['kind'])}>{Object.keys(patchItems).map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label><label>Цифра рядом<select disabled={choice==='Beetle'} value={clue} onChange={e=>setClue(e.target.value)}><option value="">Не указана</option>{[0,1,2,3,4].map(x=><option key={x}>{x}</option>)}</select></label><button className="gc-btn-secondary">Отметить</button><button className="gc-btn-secondary" type="button" onClick={()=>onChange?.(batch.dug.filter(t=>t.y*5+t.x!==selected))}>Убрать</button></form>}
 </div>
 <div className="gc-cave-map-side">
 <div className="gc-cave-subcard"><h3>{coord(actual.x,actual.y)} {actual.tile?.item?'· '+label(actual.tile.item):''}</h3>
 {actual.tile?<p>Уже открыто. {actual.tile.clue!==null?'Цифра '+actual.tile.clue+' показывает находки по четырём сторонам.':''}</p>:!isReady?<p>Раскопки начнутся после готовности.</p>:prob===null?<p>Недостаточно достоверных данных.</p>:<><strong className="gc-cave-prob">{probability(prob)}</strong><small>Шанс гриба или жука</small>{full>0&&<div className="gc-cave-share"><span><Sprite name="Green Beetle"/>Жук: {fmt(prob*(remainingBeetles??0)/full*100)}%</span><span><Sprite name="Wild Mushroom"/>Гриб: {fmt(prob*(remainingMushrooms??0)/full*100)}%</span></div>}</>}
 {drill&&<p>Бур: квадрат 2 × 2, новых клеток {square.length}. {expected!==null&&isReady?'Ожидаемо находок: '+fmt(expected)+'.':''}</p>}</div>
 <div className="gc-cave-subcard"><h3>Осталось в участке</h3><div className="gc-cave-counts">{(['Mushroom','Beetle','Mud'] as const).map(kind=><div key={kind}><span className="gc-cave-item"><Sprite name={patchItems[kind]}/>{label(kind)}</span><b>{known?Math.max(0,comp[kind]-count(kind)):'—'} / {comp[kind]}</b></div>)}</div>{remainingBeetles===0&&<p className="gc-cave-success">Все жуки найдены. Можно начать новый замес; оставшиеся находки пропадут.</p>}</div>
 <div className="gc-cave-subcard"><h3>Куда копать</h3>{!isReady?<p>Подождите окончания роста.</p>:result.state==='missing'?<p>В старых записях нет части находок или цифр. Не определяем скрытые клетки.</p>:result.state==='conflict'?<p>Открытые клетки не согласуются с рецептом или указанными подсказками.</p>:best>0?<><div className="gc-cave-best">{candidates.filter(c=>c.p===best).slice(0,10).map(c=><button type="button" key={c.y*5+c.x} onClick={()=>setSelected(c.y*5+c.x)}>{coord(c.x,c.y)} · {probability(best)}</button>)}</div><small>Подсказки по {fmt(result.boards)} допустимым раскладкам.</small></>:<p>Среди закрытых клеток больше нет грибов или жуков.</p>}</div>
 </div>
 </div>;
}
function Patches({data,now,loading}:{data:CaveSnapshot|null;now:number;loading:boolean}){
 const [slot,setSlot]=useState(1),[manualRecipe,setManualRecipe]=useState<CaveRecipe>('Mushroom'),[manualDug,setManualDug]=useState<CaveDugTile[]>([]),[manualExtra,setManualExtra]=useState(0),[manualBeetles,setManualBeetles]=useState(0),[useManual,setUseManual]=useState(false);
 const manualBatch=useMemo<CaveBatch>(()=>({recipe:manualRecipe,startedAt:null,readyAt:null,extraMushroomTiles:manualExtra,extraBeetleTiles:manualRecipe==='Beetle'?manualBeetles:0,dug:manualDug,invalid:false}),[manualRecipe,manualExtra,manualBeetles,manualDug]);
 const current=data?.machines.find(m=>m.slot===slot)??data?.machines[0];
 const growing=data?.machines.filter(m=>m.batch&&m.batch.readyAt!==null&&m.batch.readyAt>now).length??0;
 const ready=data?.machines.filter(m=>m.batch&&m.batch.readyAt!==null&&m.batch.readyAt<=now&&m.batch.dug.length<25).length??0;
 const manual=!data||useManual;
 return <div className="gc-cave-panel">
 <div className="gc-cave-panel-head"><div><h2>{manual?'Ручная карта пещеры':'Участки фермы'}</h2><small>{manual?'Укажите открытые клетки и цифры, чтобы рассчитать шансы.':'По сохранённому состоянию фермы'}</small></div>{data&&<button className="gc-btn-secondary" onClick={()=>setUseManual(x=>!x)}>{manual?'Вернуться к ферме':'Ручная карта'}</button>}</div>
 {!data&&<div className="gc-cave-note">{loading?'Загружаем данные фермы…':'Данные пещеры не получены. Можно попробовать ручную карту: она не влияет на состояние игры.'}</div>}
 {manual?<><div className="gc-cave-fields"><label>Рецепт<select value={manualRecipe} onChange={e=>{setManualRecipe(e.target.value as CaveRecipe);setManualDug([]);}}>{Object.keys(CAVE_RECIPES).map(r=><option key={r} value={r}>{label(r)}</option>)}</select></label><label>Mushroom Bloom<select value={manualExtra} onChange={e=>setManualExtra(+e.target.value)}>{[0,1,2,3].map(x=><option key={x} value={x}>Ранг {x}</option>)}</select></label>{manualRecipe==='Beetle'&&<label>Beetle Nest<select value={manualBeetles} onChange={e=>setManualBeetles(+e.target.value)}>{[0,1,2,3].map(x=><option key={x} value={x}>Ранг {x}</option>)}</select></label>}<button type="button" className="gc-btn-secondary" onClick={()=>setManualDug([])}>Очистить карту</button></div><BatchMap key="manual" manual batch={manualBatch} now={now} onChange={setManualDug}/></>:<>
 <div className="gc-cave-metrics"><Metric name="Уровень пещеры" value={data.tier+' / 8'} item="Cave"/><Metric name="Готовы" value={ready} item="Sand Shovel"/><Metric name="Растут" value={growing} item="Wild Mushroom"/><Metric name="Инструменты" value={(data.inventory['Sand Shovel']??'—')+' / '+(data.inventory['Sand Drill']??'—')} item="Sand Drill" sub="Лопаты / буры"/></div>
 {!data.buildingPlaced&&<div className="gc-cave-note">Пещера не размещена на ферме либо данные здания недоступны.</div>}
 {data.buildingReadyAt!==null&&data.buildingReadyAt>now&&<div className="gc-cave-note">Пещера строится · {fmtTime(data.buildingReadyAt-now)}.</div>}
 <div className="gc-cave-machines">{data.machines.map(m=>{const b=m.batch;return <button type="button" key={m.slot} aria-pressed={m.slot===current?.slot} onClick={()=>setSlot(m.slot)}><Sprite name={b?patchItems[b.recipe]:'Cave'}/><span><strong>Участок {m.slot}</strong><small>{!b?'Свободен':b.readyAt!==null&&b.readyAt>now?'Рост · '+fmtTime(b.readyAt-now):b.dug.length===25?'Раскопан':label(b.recipe)+' · '+b.dug.length+'/25'}</small></span></button>;})}</div>
 {current?.batch?<BatchMap key={current.slot+':'+current.batch.startedAt} batch={current.batch} now={now}/>:<div className="gc-cave-note">{current?'Участок свободен. Выберите рецепт нового замеса в игре.':'Данные об участках не получены.'}</div>}</>}
 </div>;
}

function Trader({data,now,skills,artist,fee,usd,refresh,refreshing}:{data:CaveSnapshot|null;now:number;skills:Record<string,number>;artist:boolean;fee:number|null;usd:number|null;refresh?:()=>void;refreshing?:boolean}){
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
 <div className="gc-cave-panel-head"><div><h2>Гоблин-торговец Gloomwick</h2><small>Предложения текущего визита для вашей фермы</small></div>{data&&<button className="gc-btn-secondary" onClick={refresh} disabled={!refresh||refreshing}>{refreshing?'Обновляем…':'Обновить снимок'}</button>}</div>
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

function Recipes({data,skills,now}:{data:CaveSnapshot|null;skills:Record<string,number>;now:number}){
 const [crop,setCrop]=useState('Carrot'),[start,setStart]=useState<number|null>(null),[end,setEnd]=useState(8);
 const r=(name:string)=>rank(skills,name),costMultiplier=1-r('Lean Compost')*.05,hrs=12*(1-r('Rapid Mycelium')*.05),t0=start??data?.tier??1;
 const tiers=CAVE_TIERS.filter(t=>t.tier>t0&&t.tier<=end);
 const aggregate:Record<string,number>={};for(const t of tiers)for(const [n,q] of Object.entries(t.materials))aggregate[n]=(aggregate[n]??0)+q;
 const prices=useItemPrices(['Wood','Egg',...Object.keys(CAVE_MUD_CROPS)]);
 const selectedCropPrice=prices?.[crop];
 return <div className="gc-cave-panel"><div className="gc-cave-panel-head"><div><h2>Замесы Myco Bin</h2><small>Один полный участок, без дополнительных NFT и Bud-усилений.</small></div><a className="gc-btn-secondary" href="/codex?tab=mechanics&ref=skills">Навыки пещеры</a></div>
 {data?.firstBatch&&<div className="gc-cave-note">Первый замес этой фермы: только грибы, время 10 минут. Ниже обычные циклы.</div>}
 <label className="gc-cave-field">Культура для замеса грязи<select value={crop} onChange={e=>setCrop(e.target.value)}>{Object.entries(CAVE_MUD_CROPS).map(([n,q])=><option key={n} value={n}>{label(n)} · {q}</option>)}</select></label>
 <div className="gc-cave-recipes">{(Object.keys(CAVE_RECIPES) as CaveRecipe[]).map(recipe=>{const c=caveComposition(recipe,r('Mushroom Bloom'),recipe==='Beetle'?r('Beetle Nest'):0),ing:Record<string,number>=recipe==='Mud'?{[crop]:CAVE_MUD_CROPS[crop]}:CAVE_RECIPES[recipe].ingredients;const price=Object.entries(ing).reduce<number|null>((n,[key,q])=>{const p=prices?.[key];return n===null||p==null?null:n+p*q*costMultiplier;},0);const muddy=c.Mud*CAVE_RECIPES[recipe].multiplier*(1+r('Muddy Bounty')*.1);return <article key={recipe} className="gc-cave-subcard">
 <h3><Sprite name={patchItems[recipe]}/>{label(recipe)}</h3><p>Рост: <strong>{fmtTime(hrs*3600000)}</strong> · 25 клеток</p><div className="gc-cave-materials">{Object.entries(ing).map(([n,q])=><Item key={n} name={n} amount={q*costMultiplier}/>)}</div><small>Сырьё: {price===null?'нет оценки':<FlowerAmount value={price} compact digits={4}/>}</small><div className="gc-cave-counts"><div><span className="gc-cave-item"><Sprite name="Wild Mushroom"/>Грибы</span><b>{c.Mushroom} клеток</b></div><div><span className="gc-cave-item"><Sprite name="Green Beetle"/>Жуки</span><b>{c.Beetle} клеток</b></div><div><Item name="Mud"/><b>{fmt(muddy)} шт.</b></div></div><small>Грибы: базово 1 на клетку{r('Fungal Harvest')?'; +'+[0,.2,.3,.4][r('Fungal Harvest')]+' от Fungal Harvest':''}. Жук: базово 1, возможны бонусы Twin Beetles и VIP.</small></article>;})}</div>
 <p className="gc-cave-muted">{selectedCropPrice==null?'Рыночная цена выбранной культуры отсутствует. ':''}Шанс волшебного гриба 10%; базовые шансы вида жука: 40%, 30%, 20%, 10%. Rare Breeds меняет распределение. Цена замеса не включает инструменты; неторгуемую продукцию не считаем прибылью.</p>
 <div className="gc-cave-panel-head"><div><h2>Развитие пещеры</h2><small>Каждый уровень открывает ещё один Myco Bin и слот торговца.</small></div></div>
 {data?.construction&&<div className="gc-cave-note">Уровень {data.construction.tier} строится · {data.construction.readyAt>now?fmtTime(data.construction.readyAt-now):'готов к завершению в игре'}</div>}
 <div className="gc-cave-fields"><label>Текущий уровень<select value={t0} onChange={e=>{const n=+e.target.value;setStart(n);setEnd(Math.max(end,n))}}>{Array.from({length:8},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></label><label>Целевой уровень<select value={Math.max(t0,end)} onChange={e=>setEnd(+e.target.value)}>{Array.from({length:9-t0},(_,i)=>i+t0).map(n=><option key={n}>{n}</option>)}</select></label></div>
 <div className="gc-cave-subcard"><h3>Для выбранной цели</h3><div className="gc-cave-materials"><Item name="Coins" amount={tiers.reduce((n,t)=>n+t.coins,0)}/>{Object.entries(aggregate).map(([n,q])=><Item name={n} amount={q} key={n}/>)}</div><p>Строительство по очереди: {fmtTime(tiers.reduce((n,t)=>n+t.hours,0)*3600000)}</p>{data&&Object.entries(aggregate).some(([n,q])=>data.inventory[n]!=null&&q>data.inventory[n]!)&&<div className="gc-cave-materials"><small>Не хватает:</small>{Object.entries(aggregate).filter(([n,q])=>data.inventory[n]!=null&&q>data.inventory[n]!).map(([n,q])=><Item name={n} amount={q-data.inventory[n]!} key={n}/>)}</div>}</div>
 <div className="gc-cave-tiers">{tiers.map(t=><div key={t.tier} className="gc-cave-subcard"><strong>Уровень {t.tier} · {islandLabels[t.island]??t.island}</strong><div className="gc-cave-materials"><Item name="Coins" amount={t.coins}/>{Object.entries(t.materials).map(([n,q])=><Item name={n} amount={q} key={n}/>)}</div><small>Время: {fmtTime(t.hours*3600000)}</small></div>)}</div>
 </div>;
}
export default function CaveReference(){
 const ctx=useFarmCalculator(),farm=ctx?.selection.mode==='farm'?ctx.snapshot:null;
 // Optional projection on older farm snapshots. No raw game state or seeds in UI.
 const data=farm?.cave??null;
 const [tab,setTab]=useState<'patches'|'trader'|'recipes'>('patches'),[now,setNow]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[]);
 const skills=farm?.skills??{};
 const fee=farm?.resourceFee??null;
 const usd=farm?.flowerRate&&now-Date.parse(farm.flowerRate.capturedAt)<=30*60000?farm.flowerRate.usdPerFlower:null;
 return <section className="gc-cave"><nav className="gc-cave-tabs" aria-label="Пещера">
 {([{id:'patches',label:'Участки',icon:'Cave'},{id:'trader',label:'Торговец',icon:'Green Beetle'},{id:'recipes',label:'Рецепты и развитие',icon:'Mud'}] as const).map(t=><button type="button" key={t.id} aria-pressed={tab===t.id} onClick={()=>setTab(t.id)}><Sprite name={t.icon}/>{t.label}</button>)}
 </nav>
 {farm&&<div className="gc-cave-subline"><span>Ферма #{farm.id}</span><span>Снимок: {asDate(Date.parse(farm.capturedAt))} · проверка каждые 30 с</span>{!data&&<span>Данные пещеры недоступны</span>}</div>}
 {tab==='patches'?<Patches key={farm?.id??'manual'} data={data} now={now} loading={!!ctx?.busy}/>:tab==='trader'?<Trader data={data} now={now} skills={skills} artist={farm?.badges.includes('Artist')??false} fee={fee} usd={usd} refresh={ctx?.refresh} refreshing={ctx?.refreshing}/>:<Recipes data={data} skills={skills} now={now}/>}
 <details className="gc-ref-explainer"><summary>Как это работает</summary><p>В пещере пять на пять клеток на каждый Myco Bin. Число у открытой клетки означает количество грибов и жуков в четырёх соседних клетках. Бур открывает квадрат 2 × 2. Скрытая раскладка пересэмплируется при каждом раскопе; подсказки основаны только на уже известных цифрах и составе замеса, а не на скрытых данных.</p><p>Предложения Gloomwick и его следующее посещение поступают от API игры. При устаревшем снимке новые цены не прогнозируются. Источник: <a href="https://github.com/sunflower-land/sunflower-land/tree/32a0a47af83610f2fe7ff142948ac9ec006d7183/src/features/game/types" target="_blank" rel="noreferrer">официальные исходники Sunflower Land</a>.</p></details>
 </section>;
}
