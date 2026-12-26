import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {MECHANIC_BOOST_FALLBACK,LEGACY_BOOST_TEXT} from '../src/lib/mechanic-boost-catalog';
import {CROP_ITEMS,FRUIT_ITEMS,GREENHOUSE_ITEMS,CROP_SKILLS,FRUIT_SKILLS,GREENHOUSE_SKILLS} from '../src/lib/sfl-growing';
import {SKILLS,SKILL_ICONS,describeSkillRank} from '../src/lib/skills';
const entries=new Map(MECHANIC_BOOST_FALLBACK.map(x=>[x.name,x]));
assert.equal(entries.size,MECHANIC_BOOST_FALLBACK.length);
for(const item of entries.values()){
 assert.ok(item.sprite&&existsSync('public/sprites/'+item.sprite),item.name+' sprite');
 assert.ok(item.boosts.some(b=>b.ru||b.en)||LEGACY_BOOST_TEXT[item.name],item.name+' description');
}
for(const name of [...CROP_ITEMS,...FRUIT_ITEMS,...GREENHOUSE_ITEMS])assert.ok(entries.has(name),name);
for(const name of [...CROP_SKILLS,...FRUIT_SKILLS,...GREENHOUSE_SKILLS,'Sea Blessed','Flowery Abode','Rapid Rig','Field Expansion Module']){
 const skill=SKILLS.find(x=>x.name===name);assert.ok(skill,name);assert.ok(skill.description,name);
 assert.ok(SKILL_ICONS[name]&&existsSync('public'+SKILL_ICONS[name]),name+' sprite');
 if(skill.upgrade)for(let rank=0;rank<skill.upgrade.maxLevel;rank++)assert.ok(describeSkillRank(skill.upgrade.effect,rank as 0|1|2).text,name+' rank');
}
console.log('Reference boost catalogue: '+entries.size+' verified images and effect labels; rank metadata OK');
