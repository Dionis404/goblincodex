import type {APIRoute} from 'astro';
import {cachedJsonResponse,errorJsonResponse,withTtlCache} from '../../../lib/cache';
import {ticketVariantStats} from '../../../lib/delivery-variants-server';
export const prerender=false;
export const GET:APIRoute=async()=>{
 try{const {data,cached}=await withTtlCache('ticket-variants:v4',5*60_000,ticketVariantStats,{swr:true});return cachedJsonResponse(data,cached,120);}
 catch(e){return errorJsonResponse(e,'[ticket-variants]');}
};
