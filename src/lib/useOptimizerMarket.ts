import {useEffect,useState} from 'react';
import type {OptimizerMarket} from './farm-optimizer-market';
let request:Promise<OptimizerMarket>|null=null;
let requestedAt=0;
/** Shared price batch for the optimizer and each detailed resource calculator.
 * Refresh on re-entry after 5 minutes; no name-by-name price requests. */
export function useOptimizerMarket(){
 const [market,setMarket]=useState<OptimizerMarket|null>(null),[error,setError]=useState(false);
 const load=()=>{setError(false);
  if(!request||Date.now()-requestedAt>5*60_000){
   requestedAt=Date.now();request=fetch('/api/farm-optimizer-market.json').then(r=>{if(!r.ok)throw Error('prices');return r.json();}).then(r=>r.quotes as OptimizerMarket).catch(e=>{request=null;throw e;});
  }
  request.then(setMarket).catch(()=>setError(true));};
 useEffect(load,[]);return {market,error,reload:()=>{request=null;load();}};
}
