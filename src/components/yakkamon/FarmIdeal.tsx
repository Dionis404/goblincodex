import type {FarmOptimal,FarmRecommendation} from '../../lib/yakkamon-farm-optimal';
import {formatFarmTime} from './farm-work';
import {yk,type YkLang} from './useYkLang';

type Labels=Record<string,{name:string;nameRu?:string|null}>;
const roleNames={gather:['Сборщик','Gatherer'],regen:['Восстановление','Regenerator'],dig:['Копатель','Digger'],farm:['Садовод / напарник','Grower / partner'],irrigate:['Полив','Irrigator']};
const rarities:Record<string,string[]>={common:['Обычный','Common'],uncommon:['Необычный','Uncommon'],exotic:['Экзотический','Exotic'],rare:['Редкий','Rare'],legendary:['Легендарный','Legendary']};
const variants:Record<number,string[]>={0:['Обычная','Usual'],2:['Особая','Special'],3:['Суперособая','Super special']};
export default function FarmIdeal({result,labels,lang}:{result?:FarmOptimal;labels:Labels;lang:YkLang}){
 if(!result)return null;
 const ru=lang==='ru', fmt=(n:number)=>n.toLocaleString(lang,{maximumFractionDigits:2});
 const groupWorkers=(workers:FarmRecommendation['workers'])=>{
  const groups=new Map<string,{worker:FarmRecommendation['workers'][number];count:number}>();
  for(const worker of workers){const key=JSON.stringify(worker);const group=groups.get(key);if(group)group.count++;else groups.set(key,{worker,count:1});}
  return [...groups.values()];
 };
 const render=(r:FarmRecommendation,heading:string)=><div className="yk-ideal-result">
  <h5>{heading}</h5>
  <div className="yk-ideal-metrics"><span><small>{ru?'Цикл':'Cycle'}</small><strong>{formatFarmTime(r.cycleMs,lang)}</strong></span><span><small>{ru?'Среднее в час':'Avg per hour'}</small><strong>{fmt(r.perHour)}</strong></span><span><small>{ru?'Фаза':'Phase'}</small><strong>{r.phase==='day'?(ru?'День':'Day'):(ru?'Ночь':'Night')}</strong></span></div>
  {r.digMs!==undefined&&<p className="yk-production-effect">{ru?'Раскопка':'Excavation'}: {formatFarmTime(r.digMs,lang)} · {ru?'Сбор':'Gather'}: {formatFarmTime(r.collectMs??0,lang)}</p>}
  {r.refillMs!==undefined&&r.refillMs>0&&<p className="yk-production-effect">{ru?'Сбор':'Gather'}: {formatFarmTime(r.collectMs??0,lang)} · {ru?'Восстановление':'Refill'}: {formatFarmTime(r.refillMs,lang)}</p>}
  <div className="yk-ideal-workers">{groupWorkers(r.workers).map(({worker:{candidate:c,job},count},i)=><div className="yk-ideal-worker" key={i}>
    <img src={`/sprites/yakkamon/species/${c.mon.id}.webp`} alt="" loading="lazy" width={44} height={44}/>
    <div><small>{roleNames[job][ru?0:1]}</small><b>{count>1?count+'× ':''}{c.mon.name} · {ru?'Шустрый':'Speedy'} · 10 {ru?'ур.':'Lv'}</b><small>{rarities[c.mon.rarity]?.[ru?0:1]} · {variants[c.variant]?.[ru?0:1]} · {ru?'Сытость':'Fed'} ×{c.fed}</small><div className="yk-ideal-skill-list">{c.skills.map(([id,lv])=><span key={id}>{yk(lang,labels[id]?.nameRu,labels[id]?.name??id)} · {lv} {ru?'ур.':'Lv'}</span>)}</div></div>
  </div>)}</div>
 </div>;
 const same=JSON.stringify(result.fastest)===JSON.stringify(result.productive);
 return <details className="yk-work-ideal"><summary><span>✦ {ru?'Идеальный вариант':'Ideal setup'}</span><b>{fmt(result.productive.perHour)} / {ru?'ч':'h'}</b></summary>
  {render(result.fastest,ru?'Минимальное время':'Fastest cycle')}
  {!same&&render(result.productive,ru?'Максимальная средняя добыча':'Highest average yield')}
  {result.catalogue&&<details className="yk-ideal-catalogue"><summary>{ru?'Предел по каталогу (редкие виды)':'Catalogue upper benchmark (rare species)'}</summary>
    {render(result.catalogue.fastest,ru?'Минимальное время':'Fastest cycle')}
    {JSON.stringify(result.catalogue.fastest)!==JSON.stringify(result.catalogue.productive)&&render(result.catalogue.productive,ru?'Максимальная средняя добыча':'Highest average yield')}
    <p className="yk-production-effect">{ru?'Включены виды без подтверждённого места ловли, только обычная расцветка для таких видов. Это расчёт по игровому каталогу, не обещание, что этих монов можно получить сейчас.':'Includes species without a confirmed encounter location, usual colour only for those species. A catalogue projection, not a promise of availability.'}</p>
  </details>}
  <p className="yk-production-effect">{ru?'Лучший найденный комплект из подтверждённых генератором игры наборов навыков для видов с местами ловли. Уровень 10, верхняя граница темпа «Шустрый», подходящая расцветка, сытость и постоянная фаза. Сбор и восстановление считаются последовательными; полив начинается вместе с циклом. Поиск по выборке и командам, не доказанный абсолютный максимум. Без временных навыков (например Glutton), сторонних аур, зелий, смены фазы, дороги, перерывов и расхода корма; данные не гарантируют доступность редкой расцветки прямо сейчас.':'Best found setup from game-generator-witnessed rolls of species with encounter locations. Lv 10, upper end of Speedy pace, colour, food and constant phase. Collection and regeneration are sequential; irrigation begins with the cycle. Sampled team search, not a proven absolute maximum. No temporary skills (e.g. Glutton), outside auras, potions, phase changes, travel, breaks or feeding costs; rare colours may not be immediately available.'}</p>
 </details>;
}
