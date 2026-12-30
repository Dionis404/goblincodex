import assert from 'node:assert/strict';
import { chapterAscensions } from '../src/lib/chapter-leaderboard-progress';
const at = '2026-12-30T10:00:00Z';
const m = chapterAscensions([
  { farm_id:'62559', ascension:0, experience_known:true, updated_at:at },
  { farm_id:123, ascension:4, experience_known:true, updated_at:at },
  { farm_id:456, ascension:0, experience_known:false, updated_at:at },
  { farm_id:789, ascension:2, experience_known:false, updated_at:new Date(at) },
  { farm_id:111, ascension:null, experience_known:true, updated_at:at },
  { farm_id:112, ascension:-1, experience_known:true, updated_at:at },
  { farm_id:113, ascension:1, experience_known:true, updated_at:'invalid' },
]);
assert.deepEqual(m.get(62559), {ascension:0, ascension_updated_at:new Date(at).toISOString()});
assert.equal(m.get(123)?.ascension, 4);
assert.equal(m.get(456), undefined);
assert.equal(m.get(789)?.ascension, 2);
assert.equal(m.size, 3);
console.log('chapter leaderboard progress regression: OK');
