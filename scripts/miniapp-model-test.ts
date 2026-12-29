import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {ALL_CATEGORIES,NOTIFICATION_GROUPS,MINIAPP_TOPICS,miniappTab,miniappTopicLink,timerTopic,optionCount,defaultSettings,demoProfile,parseTime,sameSettings,shouldRefreshSnapshot,timeText,utcText,validSettings} from '../src/lib/miniapp-model';
import {dashboardSections} from '../src/lib/farm-dashboard-model';
assert.equal(ALL_CATEGORIES.length,33);
assert.equal(new Set(ALL_CATEGORIES).size,33);
for(const g of NOTIFICATION_GROUPS)for(const r of g.rows)assert(existsSync('public/sprites/'+r[2]),r[2]);
assert.equal(parseTime('08:15'),495);
assert.equal(timeText(495),'08:15');
assert.equal(parseTime('24:00'),null);
assert.equal(utcText(-210),'UTC−03:30');
assert(validSettings(defaultSettings));
assert(!validSettings({...defaultSettings,quietStart:0,quietEnd:0}));
assert(validSettings({...defaultSettings,quietStart:1380,quietEnd:480}));
assert(sameSettings(defaultSettings,{...defaultSettings,categories:[...defaultSettings.categories].reverse(),revision:3}));
assert(!sameSettings(defaultSettings,{...defaultSettings,enabled:true}));
const now=Date.now(),demo=demoProfile(now),sections=dashboardSections(demo.readiness,now,4,'all');
assert(!shouldRefreshSnapshot(demo.capturedAt,now,0));
assert(shouldRefreshSnapshot(new Date(now-20*60_000).toISOString(),now,0));
assert(!shouldRefreshSnapshot(new Date(now-20*60_000).toISOString(),now,now-60_000));
assert(!shouldRefreshSnapshot('invalid',now,0));
assert.equal(sections.ready.length,4);assert.equal(sections.soon.length,4);
for(const row of demo.readiness.timers)if(row.icon)assert(existsSync('public'+row.icon),row.icon);
console.log('Mini App settings model, categories, time, demo and sprites verified');

assert.equal(MINIAPP_TOPICS.length,35);
assert.equal(miniappTab('notify'),'notify');
assert.equal(miniappTab('tools'),'tools');
assert.equal(miniappTab('unknown'),'home');
assert.equal(optionCount(1,['объект','объекта','объектов']),'1 объект');
assert.equal(optionCount(22,['объект','объекта','объектов']),'22 объекта');
assert.equal(optionCount(11,['объект','объекта','объектов']),'11 объектов');
for(const t of MINIAPP_TOPICS){
 const u=new URL(miniappTopicLink(t.id,'62559'),'https://dev.goblincodex.fun');
 if(t.id==='weather'){assert.equal(u.pathname,'/codex/pogoda-v-sunflower-land');continue;}
 assert.equal(u.pathname,'/codex');
 assert.equal(u.searchParams.get('tab'),'mechanics');
 assert.equal(u.searchParams.get('article' in t?'mech':'ref'),t.id);
 assert.equal(u.searchParams.get('farm'),t.id==='prices'?null:'62559');
}
assert.equal(timerTopic({group:'mining',name:'Salt'}),'salt');
assert.equal(timerTopic({group:'animals',name:'Pet House',facility:'Pet House'}),'pet-calculator');
assert.equal(timerTopic({group:'production',name:'Trout',facility:'Fish Market'}),'food');
assert.equal(timerTopic({group:'production',name:'Crafting Box',facility:'Crafting Box'}),null);
assert.equal(timerTopic({group:'production',name:'Love Charm',facility:'Love Island'}),null);
console.log('35 topic links, selected farm, direct tabs and action labels verified');

assert(defaultSettings.fastMode);assert(!sameSettings(defaultSettings,{...defaultSettings,fastMode:false}));
assert(!defaultSettings.categories.includes('daily'));assert(!defaultSettings.categories.includes('pet_fetch'));

assert(ALL_CATEGORIES.includes('telegram_quest'));assert(!defaultSettings.categories.includes('telegram_quest'));

assert(ALL_CATEGORIES.includes('smart'));assert(!defaultSettings.categories.includes('smart'));

assert(validSettings({...defaultSettings,socialReminderMinute:1200}));
assert(!validSettings({...defaultSettings,socialReminderMinute:1440}));
assert(!sameSettings(defaultSettings,{...defaultSettings,socialReminderMinute:1200}));

assert(ALL_CATEGORIES.includes('shrines'));assert(!defaultSettings.categories.includes('shrines'));
