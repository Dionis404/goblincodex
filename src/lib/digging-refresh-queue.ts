import {DIGGING_REFRESH_COOLDOWN_MS} from './farm-refresh';

// The interactive map feeds the same collector queue used by Goblin Bot.
// This query never calls the game API or changes the collector's rate limiter.
// A nonblocking advisory lock serializes fast producers (across site workers),
// and the existing queue primary key deduplicates other producers as well.
export const DIGGING_QUEUE_MAX=5;
export const DIGGING_REFRESH_SQL=`
 WITH gate AS MATERIALIZED (
   SELECT pg_try_advisory_xact_lock(175902, 91) AS allowed
 ), snapshot AS MATERIALIZED (
   SELECT updated_at FROM farm_cache WHERE farm_id=$1::bigint AND data IS NOT NULL
 ), pending AS MATERIALIZED (
   SELECT 1 FROM farm_refresh_queue WHERE farm_id=$1::bigint
 ), pressure AS MATERIALIZED (
   SELECT count(*)::int AS depth FROM farm_refresh_queue
 ), inserted AS (
   INSERT INTO farm_refresh_queue(farm_id)
   SELECT $1::bigint FROM gate,snapshot,pressure
   WHERE gate.allowed AND snapshot.updated_at <= now()-make_interval(secs=>$2::double precision)
     AND pressure.depth < $3::int AND NOT EXISTS (SELECT 1 FROM pending)
   ON CONFLICT(farm_id) DO NOTHING RETURNING farm_id
 )
 SELECT CASE
   WHEN NOT EXISTS(SELECT 1 FROM snapshot) THEN 'missing'
   WHEN (SELECT updated_at FROM snapshot)>now()-make_interval(secs=>$2::double precision) THEN 'fresh'
   WHEN EXISTS(SELECT 1 FROM pending) OR EXISTS(SELECT 1 FROM inserted) THEN 'refreshing'
   WHEN NOT (SELECT allowed FROM gate) OR (SELECT depth FROM pressure)>=$3::int THEN 'limited'
   ELSE 'refreshing' END AS status,
   (SELECT updated_at FROM snapshot) AS captured_at`;

export const diggingRefreshParams=(id:string)=>[id,DIGGING_REFRESH_COOLDOWN_MS/1000,DIGGING_QUEUE_MAX] as const;
export type DiggingQueueRow={status:'missing'|'fresh'|'refreshing'|'limited';captured_at:Date|string|null};
