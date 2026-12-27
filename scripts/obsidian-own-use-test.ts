import assert from 'node:assert/strict';
import {obsidianOwnUse} from '../src/lib/sfl-lava-pit';
assert.deepEqual(obsidianOwnUse(3,30,15),{unitCost:10,buyPrice:15,savings:15});
assert.deepEqual(obsidianOwnUse(1,20,15),{unitCost:20,buyPrice:15,savings:-5});
assert.deepEqual(obsidianOwnUse(0,0,null),{unitCost:null,buyPrice:null,savings:0});
assert.deepEqual(obsidianOwnUse(3,null,15),{unitCost:null,buyPrice:15,savings:null});
assert.deepEqual(obsidianOwnUse(3,30,null),{unitCost:10,buyPrice:null,savings:null});
assert.deepEqual(obsidianOwnUse(3,NaN,15),{unitCost:null,buyPrice:15,savings:null});
console.log('obsidian-own-use: all tests passed');
