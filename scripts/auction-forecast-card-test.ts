import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AuctionForecastCard, { type AuctionForecastRow } from '../src/components/AuctionForecastCard';
const blossom:AuctionForecastRow={
  name:'Blossom Ward',type:'wearable',total:400,ended:250,upcoming:0,remaining:150,
  likelyAvailable:{min:140,max:145},possibleTeamReserve:false,lowReturnLikelihood:false,
  chapters:[{order:10,name:'Great Bloom',lots:10,supply:150,upcoming:0},{order:13,name:'Crabs and Traps',lots:5,supply:100,upcoming:0}],
  pastChapters:[10,13],lastChapter:13,gaps:[3],window:{from:13,to:13},legacyOnly:false,knownLots:15,
  sprite:'wearables/432.webp',boosts:['+1 к урожаю весенних растений на грядках весной'],treasuryBalance:29,polygonSupply:300,mintHeadroom:100,outsideTreasury:271,raffleHistory:null,
};
const render=(row:AuctionForecastRow)=>renderToStaticMarkup(createElement(AuctionForecastCard,{row}));
const html=render(blossom),[compact,details]=html.split('<details');
assert.match(compact,/До лимита выпуска<\/span><strong>100<\/strong>/);
assert.match(compact,/В казне игры<\/span><strong>29<\/strong>/);
assert.match(compact,/Уже возвращался/);
assert.doesNotMatch(compact,/140–145|Остаток по лотам|Выставлено раньше|Выпущено в Polygon|Историческое окно/);
assert.match(details,/^ class="af-card-details"><summary>Тираж и история/);
assert.match(details,/Выпущено в Polygon<\/dt><dd>300 \/ 400<\/dd>/);
assert.match(details,/Вне казны<\/dt><dd>271<\/dd>/);
assert.doesNotMatch(details,/Остаток по лотам/);
assert.match(details,/Выставлено раньше<\/dt><dd>250 шт.<\/dd>/);
assert.match(details,/В доступной истории розыгрышей не найден/);
assert.doesNotMatch(html,/Оценка после резерва|140–145/);
assert.match(details,/Между прошлыми появлениями: 3 гл./);
assert.match(details,/Аукционы по главам/);
const noMint=render({...blossom,lowReturnLikelihood:true,polygonSupply:400,mintHeadroom:0,treasuryBalance:0}).split('<details')[0];
assert.match(noMint,/До лимита выпуска<\/span><strong>0<\/strong>/);assert.match(noMint,/В казне игры<\/span><strong>0<\/strong>/);assert.match(noMint,/Уже возвращался/);assert.doesNotMatch(noMint,/маловероятен|Низкая вероятность/);
const unknown=render({...blossom,polygonSupply:null,mintHeadroom:null,treasuryBalance:null}).split('<details')[0];assert.match(unknown,/До лимита выпуска<\/span><strong>—<\/strong>/);assert.match(unknown,/В казне игры<\/span><strong>—<\/strong>/);
const conflict=render({...blossom,polygonSupply:401,mintHeadroom:null}).split('<details')[0];assert.match(conflict,/Выше лимита/);
const withRaffle=render({...blossom,raffleHistory:{ended:16,upcoming:5,events:[{id:'sample1',chapter:14,chapterName:'Salt Awakening',endAt:Date.parse('2026-07-20T00:00:00Z'),count:16,ended:true},{id:'sample2',chapter:16,chapterName:'Cave Dwellers',endAt:Date.parse('2027-01-05T00:00:00Z'),count:5,ended:false}]}});
assert.match(withRaffle,/Есть в розыгрышах/);
assert.match(withRaffle,/Призы в завершившихся<\/dt><dd>16 шт.<\/dd>/);
assert.match(withRaffle,/Призы в предстоящих<\/dt><dd>5 шт.<\/dd>/);
assert.match(withRaffle,/Объявленные призы, не подтверждение получения/);
const noHistory=render({...blossom,gaps:[],pastChapters:[13],lowReturnLikelihood:true,window:null});
assert.match(noHistory,/В доступной истории повторных появлений нет/);
assert.doesNotMatch(noHistory,/Возврат маловероятен|Низкая вероятность|Историческое окно/);
assert.match(html,/Это не срок следующего появления/);
console.log('auction forecast compact card regression: OK');
