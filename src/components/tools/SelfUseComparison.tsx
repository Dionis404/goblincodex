import {compareOwnUse,type OwnUseInput} from '../../lib/farm-own-use';
import type {OptimizerMarket,OptimizerSaleMode} from '../../lib/farm-optimizer-market';
import {FlowerAmount} from '../ResourceIcon';
import './SelfUseComparison.css';

const money=(n:number|null)=>n===null?<>—</>:<FlowerAmount value={n} compact digits={4}/>;
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
export default function SelfUseComparison({input,market,mode,period,label='Для своей фермы',conditional=false,usdRate}:{input:OwnUseInput;market:OptimizerMarket;mode:OptimizerSaleMode;period?:number;label?:string;conditional?:boolean;usdRate?:number|null}){
 const c=compareOwnUse(input,market,mode);
 if(!c.amounts.length)return null;
 const single=c.amounts.length===1;
 const decision=c.savings===null?'Нужны полные цены и расходы':c.savings>1e-8?'Выгоднее получить самостоятельно':c.savings<-1e-8?'Выгоднее купить': 'Стоимость примерно одинаковая';
 return <div className="gcm-own-use" role="group" aria-label="Себестоимость для себя и покупка на рынке">
  <div className="gcm-own-use-head"><div><h4>{label}</h4><small>{conditional?'При наличии особых семян · ':''}{period===undefined?"Одинаковый объём за цикл":"Одинаковый объём за "+period+" ч"}</small></div><b className={c.savings===null?'':c.savings>=0?'gcm-own-positive':'gcm-own-negative'}>{decision}</b></div>
  <div className="gcm-own-use-grid">
   <div><small>Своя себестоимость</small><strong>{money(c.effectiveCost)}</strong>{single&&c.unitCost!==null&&<span>{money(c.unitCost)} / ед.{c.coinCredit?' с наградой':''}</span>}</div>
   <div><small>Купить столько же</small><strong>{money(c.buyTotal)}</strong>{single&&<span>{money(c.unitBuy)} / ед.</span>}</div>
   <div className="gcm-own-result"><small>{c.savings!==null&&c.savings<0?'Переплата за своё':'Экономия на покупках'}</small><strong className={c.savings===null?'':c.savings>=0?'gcm-own-positive':'gcm-own-negative'}>{money(c.savings===null?null:Math.abs(c.savings))}</strong>{usdRate&&c.savings!==null&&<span>≈ ${fmt(Math.abs(c.savings)*usdRate)}</span>}</div>
  </div>
  {!single&&<div className="gcm-own-basket">{c.amounts.map(a=><span key={a.name}>{a.name} ×{fmt(a.quantity)} · {money(a.value)}</span>)}</div>}
  {!!input.bonusCoins&&<p className="gcm-own-note">Затраты до награды Money Tree: {money(c.cost)}. Доп. монеты: {fmt(input.bonusCoins)} · {money(c.coinCredit)}.</p>}
  {c.nontradeable.length>0&&<p className="gcm-own-note">Нельзя сопоставить полный набор с рынком: {c.nontradeable.join(', ')} не торгуется.</p>}
  {c.missing.length>0&&<p className="gcm-own-note">Нет {mode==='average'?'надёжной истории цен покупки':'цены покупки'}: {c.missing.join(', ')}.</p>}
  <p className="gcm-own-note">{mode==='average'?'Покупка по медиане минимальной цены предложения за 7 дней.':'Покупка по минимальному текущему предложению.'} Комиссия применяется при продаже, но не здесь. Экономия предполагает, что весь объём нужен ферме; это не прибыль. Наличие нужного объёма по указанной цене не гарантировано, время игрока не оценено.</p>
 </div>;
}
