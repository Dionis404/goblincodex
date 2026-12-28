import type {APIRoute} from 'astro';
import {clientIp,checkRateLimit} from '../../../lib/rate-limit';
export const prerender=false;
const result=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'
}});
export const GET:APIRoute=async context=>{
 // This endpoint is only for the dev pilot smoke test. Never expose user,
 // farm, Telegram identifiers or settings; production gets a 404.
 if(process.env.DEV_STAND!=='true'&&!import.meta.env.DEV)return result({status:'not_found'},404);
 let addr:string|undefined;try{addr=context.clientAddress;}catch{}
 if(checkRateLimit(context.url.pathname,clientIp(context.request,addr)))return result({status:'limited'},429);
 try{
  const account=process.env.GOBLIN_MINIAPP_API_URL||'http://goblin-bot:8088/miniapp/account';
  const url=new URL('health',account);
  const response=await fetch(url,{signal:AbortSignal.timeout(6000),redirect:'error',cache:'no-store'});
  if(!response.ok)return result({status:'unavailable'},503);
  const data=await response.json();
  if(data.status!=='ready'||data.pilot!==true)return result({status:'unavailable'},503);
  return result({status:'ready',pilot:true,menuReady:data.menuReady===true,notificationsAvailable:data.notificationsAvailable===true,profitableDeliveriesOnly:data.profitableDeliveriesOnly===true,fastTimers:data.fastTimers===true,socialReminders:data.socialReminders===true,notificationCategories:Number.isSafeInteger(data.notificationCategories)?data.notificationCategories:null});
 }catch{return result({status:'unavailable'},503);}
};
