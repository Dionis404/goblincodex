import {createHash} from 'node:crypto';
import {getPool,getTicketDeliveryRows} from './db';
import {getCurrentChapter} from './chapters';
import {countTicketOrders,deduplicateTicketOrders,mergeTicketVariants,ticketOrdersFromSnapshot,type TicketOrderSeen,type TicketVariantCount,type TicketVariantStats} from './delivery-variants';

const WINDOW=30,INTERVAL=5*60_000,DEV=process.env.DEV_STAND==='true';
type Sample={rows:TicketOrderSeen[];stored:boolean;at:number};
let cached:Sample|null=null,inFlight:Promise<Sample>|null=null,timer:ReturnType<typeof setInterval>|null=null,schema:Promise<void>|null=null,lastPrune=0;
function ensureSchema(){
 if(!schema)schema=(async()=>{
  await getPool().query(`CREATE TABLE IF NOT EXISTS gc_dev_ticket_order_variants (
   order_key text PRIMARY KEY, npc text NOT NULL, items jsonb NOT NULL,
   base double precision NOT NULL, ticket text NOT NULL,
   first_seen timestamptz NOT NULL,last_seen timestamptz NOT NULL,
   completed boolean NOT NULL,skipped boolean NOT NULL
  )`);
  await getPool().query('CREATE INDEX IF NOT EXISTS gc_dev_ticket_variant_period ON gc_dev_ticket_order_variants(ticket,last_seen)');
 })().catch(e=>{schema=null;throw e;});
 return schema;
}
async function collectSample():Promise<Sample>{
 const {rows}=await getPool().query<{farm_id:string;at:Date;delivery:unknown}>(`
  SELECT farm_id::text,updated_at AS at,data->'farm'->'delivery' AS delivery
  FROM farm_cache WHERE updated_at>=now()-interval '24 hours'
   AND jsonb_typeof(data->'farm'->'delivery'->'orders')='array'
  ORDER BY updated_at DESC LIMIT 500
 `);
 const parsed=deduplicateTicketOrders(rows.flatMap(r=>ticketOrdersFromSnapshot(r.delivery,r.at.toISOString(),order=>createHash('sha256').update(r.farm_id+'\\0'+order).digest('hex'))));
 let stored=false;
 if(DEV)try{
  await ensureSchema();
  for(let i=0;i<parsed.length;i+=1000){
   const batch=parsed.slice(i,i+1000);
   await getPool().query(`INSERT INTO gc_dev_ticket_order_variants(order_key,npc,items,base,ticket,first_seen,last_seen,completed,skipped)
    SELECT key,npc,items,base,ticket,"firstSeen","lastSeen",completed,skipped
    FROM jsonb_to_recordset($1::jsonb) AS a(key text,npc text,items jsonb,base float8,ticket text,"firstSeen" timestamptz,"lastSeen" timestamptz,completed boolean,skipped boolean)
    ON CONFLICT(order_key) DO UPDATE SET
     npc=EXCLUDED.npc,items=EXCLUDED.items,base=EXCLUDED.base,ticket=EXCLUDED.ticket,
     first_seen=LEAST(gc_dev_ticket_order_variants.first_seen,EXCLUDED.first_seen),
     last_seen=GREATEST(gc_dev_ticket_order_variants.last_seen,EXCLUDED.last_seen),
     completed=gc_dev_ticket_order_variants.completed OR EXCLUDED.completed,
     skipped=gc_dev_ticket_order_variants.skipped OR EXCLUDED.skipped
    WHERE EXCLUDED.last_seen>gc_dev_ticket_order_variants.last_seen`,[JSON.stringify(batch)]);
  }
  if(Date.now()-lastPrune>86400000){await getPool().query("DELETE FROM gc_dev_ticket_order_variants WHERE last_seen<now()-interval '45 days'");lastPrune=Date.now();}
  stored=true;
 }catch(e){console.warn('[ticket-variant-archive]',e instanceof Error?e.message:'unavailable');}
 return {rows:parsed,stored,at:Date.now()};
}
function sample(){
 if(inFlight)return inFlight;
 if(cached&&Date.now()-cached.at<INTERVAL)return Promise.resolve(cached);
 inFlight=collectSample().then(r=>cached=r).finally(()=>{inFlight=null;});
 return inFlight;
}
export function startTicketVariantArchive(){
 if(!DEV||timer)return;
 const tick=()=>void sample().catch(e=>console.warn('[ticket-variant-sample]',e instanceof Error?e.message:'unavailable'));
 tick();timer=setInterval(tick,INTERVAL);timer.unref?.();
}
async function archivedCounts(ticket:string):Promise<TicketVariantCount[]>{
 const {rows}=await getPool().query<{npc:string;items:TicketVariantCount['items'];base:number;count:number;completed:number;firstSeen:Date;lastSeen:Date}>(`
  SELECT npc,items,base,count(*)::integer AS count,
   count(*) FILTER(WHERE completed AND NOT skipped)::integer AS completed,
   min(first_seen) AS "firstSeen",max(last_seen) AS "lastSeen"
  FROM gc_dev_ticket_order_variants
  WHERE ticket=$1 AND last_seen>=now()-interval '30 days'
  GROUP BY npc,items,base
 `,[ticket]);
 return rows.map(r=>({...r,firstSeen:r.firstSeen.toISOString(),lastSeen:r.lastSeen.toISOString()}));
}
export async function ticketVariantStats():Promise<TicketVariantStats>{
 const chapter=getCurrentChapter(),ticket=chapter?.ticket??null;
 if(!ticket)return {ticket:null,source:'snapshot',days:WINDOW,since:null,latest:null,total:0,variants:[]};
 startTicketVariantArchive();
 const [s,old]=await Promise.all([sample(),getTicketDeliveryRows()]);
 let counts=countTicketOrders(s.rows,ticket),source:TicketVariantStats['source']='snapshot';
 if(s.stored)try{counts=await archivedCounts(ticket);source='archive';}catch(e){console.warn('[ticket-variant-read]',e instanceof Error?e.message:'unavailable');}
 const consensus=old.filter(r=>!chapter||r.at.getTime()>=Date.parse(chapter.startDate));
 const variants=mergeTicketVariants(counts,consensus);
 const sorted=counts.map(r=>r.firstSeen).sort(),last=counts.map(r=>r.lastSeen).sort();
 return {ticket,source,days:WINDOW,since:sorted[0]??null,latest:last.at(-1)??null,total:counts.reduce((sum,r)=>sum+r.count,0),variants};
}
