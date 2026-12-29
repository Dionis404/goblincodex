import assert from 'node:assert/strict';
import pg from 'pg';
import {DIGGING_REFRESH_SQL,diggingRefreshParams} from '../src/lib/digging-refresh-queue';

// A fresh isolated PostgreSQL is supplied by the dev test workflow. Temp
// tables are session-local; never touch actual farm data in this fixture.
const connectionString=process.env.TEST_DIGGING_DB;
if(!connectionString)throw Error('TEST_DIGGING_DB must point to an isolated test database');
const client=new pg.Client({connectionString});
await client.connect();
try {
 await client.query('CREATE TEMP TABLE farm_cache(farm_id bigint PRIMARY KEY,data jsonb,updated_at timestamptz NOT NULL); CREATE TEMP TABLE farm_refresh_queue(farm_id bigint PRIMARY KEY,requested_at timestamptz DEFAULT now(),attempts int DEFAULT 0)');
 const refresh=async(id='62559')=>(await client.query(DIGGING_REFRESH_SQL,[...diggingRefreshParams(id)])).rows[0];
 const count=async()=>Number((await client.query('SELECT count(*) FROM farm_refresh_queue')).rows[0].count);
 assert.equal((await refresh()).status,'missing');assert.equal(await count(),0);
 await client.query("INSERT INTO farm_cache VALUES(62559,'{}',now()-interval '80 seconds')");
 assert.equal((await refresh()).status,'fresh');assert.equal(await count(),0);
 await client.query("UPDATE farm_cache SET updated_at=now()-interval '91 seconds'");
 assert.equal((await refresh()).status,'refreshing');assert.equal(await count(),1);
 assert.equal((await refresh()).status,'refreshing');assert.equal(await count(),1);
 await client.query('UPDATE farm_cache SET updated_at=now(); DELETE FROM farm_refresh_queue');
 assert.equal((await refresh()).status,'fresh');assert.equal(await count(),0);
 await client.query("UPDATE farm_cache SET updated_at=now()-interval '91 seconds'; INSERT INTO farm_refresh_queue(farm_id) SELECT generate_series(1,5)");
 assert.equal((await refresh()).status,'limited');assert.equal(await count(),5);
 await client.query('DELETE FROM farm_refresh_queue WHERE farm_id=1');
 assert.equal((await refresh()).status,'refreshing');assert.equal(await count(),5);
 // An already queued farm still receives a pending status at queue capacity.
 assert.equal((await refresh()).status,'refreshing');assert.equal(await count(),5);
 console.log('PostgreSQL: 90s snapshot floor, deduplication, queue pressure and absent snapshot passed');
} finally {await client.end();}
