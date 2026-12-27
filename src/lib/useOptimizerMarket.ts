import {useEffect,useState,useRef,useCallback} from 'react';
import type {OptimizerMarket} from './farm-optimizer-market';
let request:Promise<OptimizerMarket>|null=null;
let requestedAt=0;
const INTERVAL=5*60_000;
/** Shared price batch. Revalidate every five minutes while visible; never
 * leave a calculator using the quote that was loaded hours ago. */
function loadMarket(force=false){
 if(force||!request||Date.now()-requestedAt>=INTERVAL){
  requestedAt=Date.now();
  const pending=fetch('/api/farm-optimizer-market.json').then(r=>{if(!r.ok)throw Error('prices');return r.json();}).then(r=>{if(!r.quotes||typeof r.quotes!=='object'||!Object.keys(r.quotes).length)throw Error('prices');return r.quotes as OptimizerMarket;});
  request=pending;void pending.catch(()=>{if(request===pending)request=null;});
 }
 return request;
}
export function useOptimizerMarket(){
 const [market,setMarket]=useState<OptimizerMarket|null>(null),[error,setError]=useState(false);
 const active=useRef(false),generation=useRef(0);
 const load=useCallback((force=false)=>{
  const id=++generation.current;
  if(force)setError(false);
  void loadMarket(force).then(value=>{if(active.current&&id===generation.current){setMarket(value);setError(false);}}).catch(()=>{if(active.current&&id===generation.current){setMarket(null);setError(true);}});
 },[]);
 useEffect(()=>{
  active.current=true;
  const refresh=()=>{if(document.visibilityState!=='hidden')load();};
  refresh();const timer=window.setInterval(refresh,INTERVAL);document.addEventListener('visibilitychange',refresh);
  return()=>{active.current=false;generation.current++;window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
 },[load]);
 return {market,error,reload:()=>load(true)};
}
