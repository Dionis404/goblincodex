import {useMemo} from 'react';
import {useCalculationConditions} from './useCalculationConditions';
import {FlowerAmount} from '../ResourceIcon';
import SelfUseComparison from './SelfUseComparison';
import {periodOwnUseInput} from '../../lib/farm-own-use';
import {useOptimizerMarket} from '../../lib/useOptimizerMarket';
import {coinRateRows,coinRateSummary,NO_COIN_SELL_BOOSTS} from '../../lib/coinRate';
import {coinsFromFarm} from '../../lib/farm-presets';
import {optimizerBuyPrice,optimizerSalePrice,type OptRow} from '../../lib/farm-optimizer';
import type {OptimizerMarket,OptimizerSaleMode} from '../../lib/farm-optimizer-market';
import type {ReactNode} from 'react';
import './FarmMechanicSections.css';
const fmt=(n:number|null|undefined,d=4)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:d});
const money=(n:number|null|undefined)=>n==null?<>—</>:<FlowerAmount value={n} compact digits={4}/>;
export function useResourceEconomics(){
 const conditions=useCalculationConditions(),s=conditions.snapshot,opts=conditions.options;
 const {market,error,reload}=useOptimizerMarket();
 const fx=conditions.fx;
 const rate=useMemo(()=>market?coinRateSummary(coinRateRows(Object.fromEntries(Object.keys(market).map(n=>[n,optimizerBuyPrice(market,n,opts.saleMode)])),s?coinsFromFarm(s):NO_COIN_SELL_BOOSTS)).rate:null,[market,s,opts.saleMode]);
 const options=useMemo(()=>({...opts,coinRate:opts.coinRate??rate}),[opts,rate]);
 return {market:market??{},loading:market===null&&!error,error,reload,options,update:conditions.update,period:conditions.period,setPeriod:conditions.setPeriod,faction:conditions.faction,fx,snapshot:s};
}
export type ResourceEconomicsState=ReturnType<typeof useResourceEconomics>;
export function DailyEconomics({state,row,resource,label,extra,note}:{state:ResourceEconomicsState;row:OptRow|undefined;resource:string;label?:string;extra?:ReactNode;note?:string}){
 const factor=state.period/24,scaled=(v:number|null|undefined)=>v==null?null:v*factor;
 const price=optimizerSalePrice(state.market,resource,state.options.saleMode),net=scaled(row?.net),gross=scaled(row?.gross),revenue=scaled(row?.revenue),cost=scaled(row?.cost);
 return <section className="gcm-panel gcm-grow-profit gcm-resource-profit">
 <div className="gcm-head"><div><p className="farm-kicker">03 · Доход и расходы</p><h3>{label??'Прогноз'} за {state.period} ч</h3></div><span>Те же цены и формулы, что в калькуляторе фермы</span></div>
 {state.error&&<p className="gcm-warning">Рынок недоступен. <button className="gc-btn-secondary" type="button" onClick={state.reload}>Повторить запрос</button></p>}
 {state.loading&&<p className="gcm-muted">Загружаем цены рынка…</p>}
 {!row?<p className="gcm-muted">Нет активных объектов или выбранная партия недоступна.</p>:<>
 <div className="gcm-profit-layout"><div className={'gcm-profit-main '+(net!==null&&net<0?'gcm-profit-negative':'')}><small>Чистая прибыль</small><strong>{money(net)}</strong><span>{net===null?'Не хватает цены или курса монет':'После комиссии и всех учтённых затрат'}</span>{state.fx&&net!==null&&<span>≈ ${fmt(net*state.fx.usdPerFlower,2)}</span>}</div><div className="gcm-profit-lines">
 <div><span>Средняя добыча за период</span><b>{fmt(scaled(row.perDay))} шт.</b></div>
 <div><span>{state.options.saleMode==='average'?'Медиана продажи за 7 дней':'Цена одной единицы'}</span><b>{money(price)}</b></div>{state.options.saleMode==='average'&&<div><span>Последняя продажа сейчас (для сравнения)</span><b>{money(optimizerSalePrice(state.market,resource,'sale'))}</b></div>}
 {!!row.bonusCoins&&<div><span>Средняя награда Money Tree</span><b>{fmt(scaled(row.bonusCoins),3)} монет</b></div>}{row.toolsUsed!==undefined&&<div><span>Расход инструментов</span><b>{fmt(scaled(row.toolsUsed),3)} шт.</b></div>}
 {row.oil>0&&<div><span>Расход нефти</span><b>{fmt(scaled(row.oil),3)} ед.</b></div>}
 <div><span>Выручка до комиссии</span><b>{money(gross)}</b></div>
 <div><span>Выручка после комиссии</span><b>{money(revenue)}</b></div>
 <div><span>Себестоимость добычи / производства</span><b>{money(cost)}</b></div>{row.restockCost!==undefined&&<div><span>В том числе рестоки</span><b>{money(scaled(row.restockCost))}</b></div>}
 <div><span>Чистая прибыль с 1 {row.group==='mining'||row.group==='salt'?'ноды':row.group==='honey'?'улья':row.group==='machine'?'машины':'объекта'}</span><b>{money(net!==null&&row.count>0?net/row.count:null)}</b></div>
 {extra}</div></div>
 <SelfUseComparison input={periodOwnUseInput(row,state.period,state.options.coinRate)} market={state.market} mode={state.options.saleMode} period={state.period} usdRate={state.fx?.usdPerFlower}/>
 <p className="gcm-muted">{row.note}. {note??'Среднее по выбранному графику, стоимость ресурсов соответствует выбранному режиму исторической или текущей цены. Отсутствие цены обозначено «—», а не нулём. Не учитываются торговые лимиты и временные эффекты.'}</p>
 </>}
 </section>;
}
export function ResourceMoney({value}:{value:number|null|undefined}){return money(value);}
export function MarketPrice({market,resource,mode}:{market:OptimizerMarket;resource:string;mode:OptimizerSaleMode}){return money(optimizerSalePrice(market,resource,mode));}
