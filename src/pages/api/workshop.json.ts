import type {APIRoute} from 'astro';
import {workshopResult} from '../../lib/workshop-server';
import {cachedJsonResponse,withTtlCache,errorJsonResponse} from '../../lib/cache';
export const prerender=false;
export const GET:APIRoute=async()=>{try{const {data,cached}=await withTtlCache('workshop:public:v2',5*60_000,()=>workshopResult(),{swr:true});return cachedJsonResponse(data,cached,60);}catch(e){return errorJsonResponse(e,'[workshop]');}};
