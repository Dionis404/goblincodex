import type {APIRoute} from 'astro';
import {clientIp,checkRateLimit} from '../../../lib/rate-limit';
export const prerender=false;
const MAX_BODY=24*1024;
const privateJson=(data:unknown,status=200,extra:Record<string,string>={})=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow',...extra
}});
export async function boundedBody(request:Request):Promise<string|null>{
 if(Number(request.headers.get('content-length'))>MAX_BODY||!request.body)return null;
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,result='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();return null;}result+=decoder.decode(value,{stream:true});}
  return result+decoder.decode();
 }catch{return null;}finally{reader.releaseLock();}
}
export const POST:APIRoute=async context=>{
 const req=context.request,origin=req.headers.get('origin'),site=req.headers.get('sec-fetch-site');
 if(site==='cross-site'||(origin&&origin!==context.url.origin&&site!=='same-origin'))return privateJson({status:'forbidden'},403);
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return privateJson({status:'invalid'},415);
 let addr:string|undefined;try{addr=context.clientAddress;}catch{}
 const limit=checkRateLimit(context.url.pathname,clientIp(req,addr));
 if(limit)return privateJson({status:'limited'},429,{'Retry-After':limit.headers.get('Retry-After')??'60'});
 const raw=await boundedBody(req);
 if(raw===null)return privateJson({status:'invalid'},413);
 let body:unknown;
 try{body=JSON.parse(raw);}catch{return privateJson({status:'invalid'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return privateJson({status:'invalid'},400);
 const input=body as Record<string,unknown>;
 if(Object.keys(input).some(k=>k!=='initData'&&k!=='settings')||typeof input.initData!=='string'||input.initData.length<1||input.initData.length>16000)return privateJson({status:'unauthorized'},401);
 // Only a fixed server-side destination. The Telegram bot owns verification,
 // binding and settings; no bot token or database credentials enter the browser.
 const url=process.env.GOBLIN_MINIAPP_API_URL||'http://goblin-bot:8088/miniapp/account';
 try{
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),redirect:'error',signal:AbortSignal.timeout(6000)});
  if(![200,400,401,404,409,413,415,503].includes(response.status))return privateJson({status:'unavailable'},503);
  const data=await response.json();
  if(!data||typeof data.status!=='string')return privateJson({status:'unavailable'},503);
  return privateJson(data,response.status);
 }catch{return privateJson({status:'unavailable'},503);}
};
