// Isolated PostgreSQL-WASM regression; never connects to the configured site DB.
// Install @electric-sql/pglite as an optional local test dependency, or set
// PGLITE_MODULE to its absolute ESM entry, then run node scripts/farm-market-median-sql-test.mjs.
const {PGlite}=await import(process.env.PGLITE_MODULE??'@electric-sql/pglite');
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();await db.exec(`CREATE TABLE flower_price_history(captured_at timestamptz NOT NULL); CREATE TABLE sfl_resource_prices(item_key text,captured_at timestamptz,snapshot_date date,floor float8,latest_sale float8,listing_count int,trades int);`);
const now=new Date(),end=now.toISOString();
// 7 days: 2 days observations of high price, 2 days outage, 3 days low price.
// Second item uses the inverse prices.
await db.query(`INSERT INTO flower_price_history SELECT t FROM generate_series($1::timestamptz-interval '7d',$1::timestamptz,interval '5 min') t WHERE NOT (t>$1::timestamptz-interval '5d' AND t<$1::timestamptz-interval '3d')`,[end]);
for(const [id,p] of [['one',10],['two',1]]){
 await db.query(`INSERT INTO sfl_resource_prices SELECT $1,$2::timestamptz-interval '7 days',($2::timestamptz-interval '7 days')::date,$3,$3,1,1`,[id,end,p]);
 await db.query(`INSERT INTO sfl_resource_prices SELECT $1,$2::timestamptz-interval '3 days',($2::timestamptz-interval '3 days')::date,$3,$3,1,2`,[id,end,11-p]);
}
const src=readFileSync('src/lib/db.ts','utf8'),query=src.match(/export async function getFarmPriceHistoryRows[\s\S]*?>\(`([\s\S]*?)`, \[keys\]\)/)[1];
const r=await db.query(query,[['one','two']]);console.log(r.rows);assert.equal(r.rows.length,4);for(const row of r.rows){assert.equal(row.price,row.item_key==='one'?1:10);assert.ok(row.seconds>=5*86400&&row.seconds<5*86400+901);}
// With no outage and 7 days constant price, full coverage remains.
await db.exec('TRUNCATE flower_price_history');await db.query(`INSERT INTO flower_price_history SELECT t FROM generate_series($1::timestamptz-interval '7d',$1::timestamptz,interval '5 min') t`,[end]);const continuous=await db.query(query,[['one','two']]);assert.ok(continuous.rows.every(r=>r.seconds===604800));await db.close();console.log('Real PostgreSQL engine: outage does not bias time-weighted median, continuous coverage unchanged');
