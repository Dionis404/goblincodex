import {useState} from 'react';
import type {YkSpecies} from '../../lib/yakkamon';
import {Sprite,TypeIcon,RarityChip} from './ui';
import {YkIcon} from './icons';
import {ykRoleUpgradeCap} from '../../lib/yakkamon-leveling';

type Labels=Record<string,{ru:string|null;en:string}>;
type Listing={species:string;price:string;level:number;tier:string;hp:string;atk:string;def:string;spd:string;rate:string;notes:string};
function initial(species:string):Listing{return {species,price:'',level:1,tier:'B',hp:'',atk:'',def:'',spd:'',rate:'',notes:''}}
const n=(x:string)=>x.trim()===''?null:Number.isFinite(+x)&&+x>=0?+x:null;
const fmt=(x:number)=>x.toLocaleString('ru-RU',{maximumFractionDigits:2});
const costPerRate=(v:Listing)=>{const price=n(v.price),rate=n(v.rate);return price!==null&&rate!==null&&rate>0?price/rate:null};
const statNames={hp:'Здоровье',atk:'Атака',def:'Защита',spd:'Скорость'};
const statKeys=['hp','atk','def','spd'] as const;

export default function PurchaseCompare({species,types}:{species:YkSpecies[];types:Labels}){
 const [role,setRole]=useState<'farmer'|'fighter'>('farmer'),[a,setA]=useState(()=>initial(species[0].id)),[b,setB]=useState(()=>initial(species[0].id));
 const ca=costPerRate(a),cb=costPerRate(b);
 const winner=ca!==null&&cb!==null?(ca<cb?1:ca>cb?2:0):null;
 const compared=ca!==null&&cb!==null;
 const winnerLabel=winner===null?'Нужны данные двух предложений':winner===0?'Одинаковая цена за единицу выработки':`Вариант ${winner} выгоднее по цене за единицу выработки`;
 return <div className="yk-ideal">
 <div className="yk-market-toolbar"><div className="yk-ideal-tabs" role="group" aria-label="Роль сравниваемых Яккамонов"><button type="button" aria-pressed={role==='farmer'} onClick={()=>{setRole('farmer');setA(v=>({...v,level:Math.min(v.level,ykRoleUpgradeCap.farmer)}));setB(v=>({...v,level:Math.min(v.level,ykRoleUpgradeCap.farmer)}))}}><YkIcon name="farm" size={18}/> Фермеры</button><button type="button" aria-pressed={role==='fighter'} onClick={()=>setRole('fighter')}><YkIcon name="battle" size={18}/> Бойцы</button></div><p className="yk-ideal-note yk-tool-caption">Введи реальные данные двух объявлений. Цены не подгружаются с рынка.</p></div>
 <div className="yk-tool-section-title"><h2>Два предложения</h2><span>Заполни характеристики из игры</span></div>
 <div className="yk-ideal-result-grid">{([[a,setA],[b,setB]] as const).map(([v,set],i)=>{
  const mon=species.find(m=>m.id===v.species)??species[0],value=costPerRate(v);
  return <section className={`yk-ideal-card yk-market-listing ${role==='farmer'&&winner===i+1?'yk-best-card':''}`} key={i}>
   <header className="yk-market-head"><div className="yk-market-name"><span className="yk-tool-kicker">Вариант {i+1}</span><h3>{mon.name||mon.id}</h3><span><TypeIcon type={mon.type}/> {types[mon.type]?.ru||mon.type} <RarityChip rarity={mon.rarity} label={mon.rarityRu||mon.rarity}/></span></div><Sprite id={mon.id} has name={mon.name||mon.id} size={72}/></header>
   <label>Яккамон<select className="yk-select" value={v.species} onChange={e=>set(o=>({...o,species:e.target.value}))}>{species.map(m=><option key={m.id} value={m.id}>{m.name||m.id}</option>)}</select></label>
   <label>Цена, FLOWER<input className="yk-select" type="number" min="0" step="any" placeholder="Например, 120" value={v.price} onChange={e=>set(o=>({...o,price:e.target.value}))}/></label>
   <div className="yk-ideal-fields"><label>Уровень<input type="number" className="yk-select" min="1" max={ykRoleUpgradeCap[role]} value={v.level} onChange={e=>set(o=>({...o,level:Math.max(1,Math.min(ykRoleUpgradeCap[role],Math.floor(+e.target.value||1)))}))}/></label>{role==='fighter'&&<label>Тир<select className="yk-select" value={v.tier} onChange={e=>set(o=>({...o,tier:e.target.value}))}>{['S','A','B','C','D','E','F'].map(t=><option key={t}>{t}</option>)}</select></label>}</div>
   {role==='farmer'?<label>Выработка в час (одинаковая задача)<input className="yk-select" type="number" min="0" step="any" placeholder="Например, 35" value={v.rate} onChange={e=>set(o=>({...o,rate:e.target.value}))}/></label>:<div className="yk-ideal-fields">{statKeys.map(k=><label key={k}>{statNames[k]} ({k.toUpperCase()})<input type="number" min="0" className="yk-select" placeholder="Из игры" value={v[k]} onChange={e=>set(o=>({...o,[k]:e.target.value}))}/></label>)}</div>}
   <label>Навыки / заметки<textarea className="yk-select" placeholder="Важные навыки, особенности" value={v.notes} onChange={e=>set(o=>({...o,notes:e.target.value}))}/></label>
   {role==='farmer'&&value!==null&&<div className="yk-market-metric"><small>FLOWER за 1 ед./ч</small><b>{fmt(value)}</b></div>}
   <a className="yk-dex-hunt-link" href={`/yakkamon/ideal?species=${mon.id}`}>Проверить идеальный набор</a>
  </section>
 })}</div>
 <section className="yk-ideal-card yk-market-result" aria-live="polite">
  <div className="yk-tool-section-title"><h2>Сравнение</h2><span>{role==='farmer'?'Цена эффективности':'Фактические боевые статы'}</span></div>
  {role==='farmer'?<><div className={`yk-market-verdict ${compared?'is-ready':''}`}><YkIcon name={compared?'coin':'search'} size={32}/><div><b>{winnerLabel}</b><small>{compared?'Чем ниже стоимость единицы выработки, тем выгоднее по этому показателю.':'Заполни цену и выработку обоих вариантов в одинаковых условиях.'}</small></div></div>{compared&&<div className="yk-ideal-result-grid yk-market-metrics">{[ca!,cb!].map((c,i)=><div className={`yk-market-metric ${winner===i+1?'is-winner':''}`} key={i}><small>Вариант {i+1} · FLOWER за 1 ед./ч</small><b>{fmt(c)}</b></div>)}</div>}</>:<div className="yk-tablewrap"><table className="yk-table yk-market-stat-table"><thead><tr><th>Стат</th><th>Вариант 1</th><th>Вариант 2</th></tr></thead><tbody>{statKeys.map(k=>{const x=n(a[k]),y=n(b[k]);return <tr key={k}><th scope="row">{statNames[k]}</th><td className={x!==null&&y!==null&&x>y?'is-stronger':''}>{x===null?'—':fmt(x)}</td><td className={x!==null&&y!==null&&y>x?'is-stronger':''}>{y===null?'—':fmt(y)}</td></tr>})}</tbody></table></div>}
  <p className="yk-ideal-note">Выработка должна измеряться в одинаковых условиях; боевые статы не определяют итог без навыков и позиции. Сравнение не учитывает ликвидность и не является советом по покупке.</p>
 </section></div>
}
