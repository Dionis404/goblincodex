import {useEffect,useState} from 'react';
import type {FarmFx} from './farm-fx';
import {currentMarketFx} from './market-fx';

let request:Promise<FarmFx|null>|null=null;
let requestedAt=0;
const INTERVAL=5*60_000;
function loadRate(){
 if(!request||Date.now()-requestedAt>=INTERVAL){
  requestedAt=Date.now();
  request=fetch('/api/prices/market-rate.json').then(r=>{if(!r.ok)throw Error('rate unavailable');return r.json();}).then(r=>currentMarketFx(r.rate)).catch(()=>null);
 }
 return request;
}
/** Shared live exchange-rate request. Snapshot rates are accepted only while
 * fresh, and never preferred over a more recent market observation. */
export function useMarketFx(snapshot?:FarmFx|null){
 const [rate,setRate]=useState<FarmFx|null>(null),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let active=true;
  const refresh=()=>{if(document.visibilityState==='hidden')return;void loadRate().then(r=>{if(active){setRate(r);setLoading(false);}});};
  refresh();const timer=window.setInterval(refresh,INTERVAL);
  document.addEventListener('visibilitychange',refresh);
  return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
 },[]);
 const a=currentMarketFx(rate)?rate:null,b=currentMarketFx(snapshot)?snapshot??null:null;
 return {rate:a&&b?(Date.parse(a.capturedAt)>=Date.parse(b.capturedAt)?a:b):a??b,loading};
}
