import assert from 'node:assert/strict';
import {asFarmIdentity,resolveFarmSelection,farmContextUrl} from '../src/lib/farm-calculator-data';
const manual={id:'62559',mode:'manual' as const};
const selected={id:'62559',mode:'farm' as const};
assert.deepEqual(resolveFarmSelection(manual,null),manual);
assert.deepEqual(resolveFarmSelection(manual,'48588'),{id:'48588',mode:'farm'});
assert.deepEqual(resolveFarmSelection(manual,'xyz'),manual);
assert.deepEqual(resolveFarmSelection({id:'invalid',mode:'farm'},null),{id:'',mode:'manual'});
const url=new URL('https://dev.goblincodex.fun/codex?tab=nft&nftSub=items');
assert.equal(farmContextUrl(url,selected).href,'https://dev.goblincodex.fun/codex?tab=nft&nftSub=items&farm=62559');
assert.equal(farmContextUrl(farmContextUrl(url,selected),manual).href,url.href);
assert.equal(farmContextUrl(new URL('https://dev.goblincodex.fun/codex/farms?id=48588'),selected,true).searchParams.get('id'),'62559');
const id={id:'62559',name:'Dionis',level:147,capturedAt:'2026-12-29T14:30:00Z'};
assert.deepEqual(asFarmIdentity({...id,wallet:'must not leak'}),id);
assert.equal(asFarmIdentity({...id,id:'bad'}),null);
assert.equal(asFarmIdentity({...id,capturedAt:'bad'}),null);
assert.deepEqual(asFarmIdentity({...id,level:'bad'}),{...id,level:null});
console.log('Shared chapter/farm header selection tests passed');

import {bumpkinAvatarToken} from '../src/lib/bumpkin-avatar';
import {bumpkinAvatarImage,isBumpkinAvatarToken} from '../src/lib/bumpkin-avatar-token';
const token=bumpkinAvatarToken({body:'Beige Farmer Potion',hair:'Basic Hair',shirt:'Red Farmer Shirt',pants:'Farmer Pants',shoes:'Black Farmer Boots',hat:'Farmer Hat',tool:'Farmer Pitchfork',necklace:'Carrot Amulet',aura:'Bubble Aura',background:'Farm Background',farmId:'12345',wallet:'private'});
assert.equal(token,'0_1_5_13_20_22_23_24_28_0_0_0_0_0_0_0_559');
assert.equal(bumpkinAvatarToken({hat:'Infernal Horns'}),null);
assert.equal(bumpkinAvatarToken({body:'Goblin Potion',hat:'Unknown Hat'}),null);
assert.equal(bumpkinAvatarToken({body:'Goblin Potion'}),'0_4');
assert.equal(bumpkinAvatarImage(token),'https://animations.sunflower-land.com/bumpkin_image/0_v1_0_1_5_13_20_22_23_24_28_0_0_0_0_0_0_0_559/100');
for(const invalid of ['https://evil.example/0_4','0_4?farm=1','0_0','0_4/100','1_4', '0_4_'+Array(18).fill(1).join('_')]) {
 assert.equal(isBumpkinAvatarToken(invalid),false);
 assert.equal(bumpkinAvatarImage(invalid),null);
}
assert.deepEqual(asFarmIdentity({...id,avatarToken:token,wallet:'must not leak'}),{...id,avatarToken:token});
assert.deepEqual(asFarmIdentity({...id,avatarToken:'https://evil.example'}),id);
console.log('Anonymous Bumpkin outfit rendering tests passed');

import {chapterNavigation,chapterGroupKey,chapterPanelId,chapterHref} from '../src/lib/chapter-navigation';
const groups=chapterNavigation(true);
assert.deepEqual(groups.map(g=>g.key),['overview','tasks','auctions','rewards','ranking']);
assert.deepEqual(groups.find(g=>g.key==='tasks')?.children?.map(c=>c.id),['chapter-deliveries','chapter-poppy','chapter-chores']);
assert.deepEqual(groups.find(g=>g.key==='rewards')?.children?.map(c=>c.id),['chapter-rewards','chapter-pass']);
assert.deepEqual(chapterNavigation(false).find(g=>g.key==='rewards')?.children?.map(c=>c.id),['chapter-rewards']);
for(const g of groups){
 for(const child of g.children??[g]) {
  assert.equal(chapterGroupKey(child.id),g.key);
  const direct=new URL(chapterHref(child.id),'https://dev.goblincodex.fun');
  assert.equal(direct.searchParams.get('tab'),'chapter');
  assert.equal(farmContextUrl(direct,selected).hash,direct.hash);
  assert.equal(farmContextUrl(direct,selected).searchParams.get('farm'),'62559');
 }
}
assert.equal(chapterGroupKey('chapter-holdings'),'rewards');
assert.equal(chapterPanelId('chapter-holdings'),'chapter-rewards');
assert.equal(chapterGroupKey('chapter-unknown'),undefined);
assert.equal(chapterHref('chapter-overview'),'/codex?tab=chapter');
console.log('Chapter navigation groups, legacy deep links and farm context passed');
