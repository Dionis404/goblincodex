/**
 * npx tsx scripts/sync-item-origins.ts
 * Rebuild the catalogue from SFL TypeScript literals, without running game code.
 * The early shops were removed. Keep their audited snapshot on shallow clones.
 */
import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { CHAPTERS } from '../src/lib/chapters';
import { parseSpriteMap } from './lib/sprite-map';

const root = '_sfl_temp';
const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
const head = git('rev-parse', 'HEAD').trim();
const output = 'src/data/item-origins.json';
type Entry = { chapter: number; event?: string; method: string; detail: string; ref: string; line: number };
const data: Record<string, Entry[]> = {};
const refs: Record<string,string> = {};
const files = new Map<ts.SourceFile,string>();
function source(file: string, revision = head) {
  const path = 'src/features/game/' + (file.includes('/') ? file : 'types/' + file) + '.ts';
  const text = revision === head ? readFileSync(root + '/' + path, 'utf8') : git('show', revision + ':' + path);
  const ref = file.split('/').pop() + '-' + revision.slice(0,10);
  refs[ref] = git('rev-parse', revision).trim() + '/' + path;
  const ast = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  files.set(ast, ref);
  return ast;
}
function walk(n: ts.Node, visit: (node: ts.Node) => void) {
  visit(n);
  ts.forEachChild(n, child => walk(child, visit));
}
function props(node?: ts.Node) {
  return node && ts.isObjectLiteralExpression(node) ? node.properties.filter(ts.isPropertyAssignment) : [];
}
const key = (n: ts.PropertyAssignment) => n.name.getText().replace(/^"|"$/g,'');
const field = (n: ts.Node | undefined, k: string) => props(n).find(p => key(p) === k)?.initializer;
function variable(ast: ts.SourceFile, id: string) {
  let result: ts.Node | undefined;
  walk(ast, n => { if (ts.isVariableDeclaration(n) && n.name.getText() === id) result = n.initializer; });
  if (!result) throw new Error('Missing ' + id);
  return result;
}
function add(chapter: number, type: string, name: string, method: string, node: ts.Node, detail = '', event?: string) {
  const file = node.getSourceFile();
  const line = file.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const entries = data[type + ':' + name] ??= [];
  if (!entries.some(e => e.chapter === chapter && e.event === event && e.method === method && e.detail === detail))
    entries.push({chapter, event, method, detail, ref: files.get(file)!, line});
}
function cost(n?: ts.Node) {
  const ingredients = field(n,'ingredients') ?? field(n,'items');
  const amounts = props(ingredients).map(p => [key(p),p.initializer.getText().replace(/^new Decimal\((\d+)\)$/, '$1')]);
  for (const k of ['coins','sfl']) {
    const value = field(n,k)?.getText();
    if (value) amounts.push([k === 'coins' ? 'монет' : 'SFL / FLOWER',value]);
  }
  return amounts.filter(([,v]) => /^\d+$/.test(v) && +v > 0).map(([k,v]) => v + ' ' + k).join(' + ');
}

if (process.argv.includes('--history')) {
  for (const [chapter,revision] of [[1,'f4175a17d2'],[2,'98fdb66800'],[3,'7730ede3eb'],[4,'af31b1da49']] as const) {
    for (const file of chapter < 3 ? ['collectibles'] : ['collectibles','stylist']) {
      const ast = source(file, revision);
      walk(ast,n => {
        if (!ts.isPropertyAssignment(n) || !field(field(n.initializer,'ingredients'), CHAPTERS[chapter-1].ticket)) return;
        let parent: ts.Node = n;
        while (parent.parent && !ts.isVariableDeclaration(parent)) parent = parent.parent;
        if (!ts.isVariableDeclaration(parent)) return;
        const methods: Record<string,string> = { GOBLIN_PIRATE_ITEMS:'pirate', GOBLIN_BLACKSMITH_ITEMS:'goblin',
          HELIOS_BLACKSMITH_ITEMS:'helios', LIMITED_WEARABLES:'stylist' };
        const method = methods[parent.name.getText()];
        if (!method) return;
        const dates = ['from','to'].map(k => field(n.initializer,k)?.getText().match(/\d{4}-\d{2}-\d{2}/)?.[0]);
        const price = cost(n.initializer);
        const sfl = field(n.initializer,'sfl')?.getText().match(/new Decimal\((\d+)\)/)?.[1];
        const dynamic = field(n.initializer,'sfl')?.getText().includes('marketRate');
        const detail = [price, dynamic ? 'доплата SFL по курсу' : sfl && +sfl ? sfl + ' SFL до скидок' : '', dates.every(Boolean) ? dates.join(' — ') : ''].filter(Boolean).join(' · ');
        add(chapter, file==='stylist'?'wearable':'collectible',key(n),method,n,detail);
      });
    }
  }
  // The July list retains the Spring shop. Compare it with the April snapshot.
  const spring = new Set<string>();
  for (const revision of ['f93809fb32','64922d1bd3']) {
    const ast = source('collectibles',revision);
    for (const n of ast.statements) if (ts.isTypeAliasDeclaration(n) && n.name.text === 'MegaStoreCollectibleName') {
      walk(n, t => {
        if (!ts.isStringLiteral(t) || spring.has(t.text)) return;
        add(revision === 'f93809fb32'?5:6, 'collectible', t.text, 'megastore', t);
        spring.add(t.text);
      });
    }
  }
} else {
  const previous: {refs:typeof refs;data:typeof data} = JSON.parse(readFileSync(output,'utf8'));
  for (const [id,entries] of Object.entries(previous.data)) for (const e of entries) {
    if (!e.chapter || e.chapter > 6 || !['collectibles','stylist'].includes(e.ref.split('-')[0])) continue;
    refs[e.ref] = previous.refs[e.ref];
    (data[id] ??= []).push(e);
  }
}

const collections = source('collections');
const collectibles = source('collectibles');
// Expand named spreads (including imported recipe tables) without executing game code.
function shopRows(ast: ts.SourceFile, id: string, imports: Record<string, ts.SourceFile> = {}): ts.PropertyAssignment[] {
  const table = variable(ast, id);
  if (!ts.isObjectLiteralExpression(table)) throw Error('Expected shop table ' + id);
  return table.properties.flatMap(p => {
    if (ts.isPropertyAssignment(p)) return [p];
    if (ts.isSpreadAssignment(p) && ts.isIdentifier(p.expression)) {
      const name = p.expression.text;
      return shopRows(imports[name] ?? ast, name, imports);
    }
    throw Error('Unsupported shop entry in ' + id);
  });
}
const recipeShops = [
  ['jafar', 'collectible', shopRows(collectibles, 'TREASURE_COLLECTIBLE_ITEM')],
  ['jafar', 'wearable', shopRows(source('artefactShop'), 'ARTEFACT_SHOP_WEARABLES')],
  ['helios', 'collectible', shopRows(collectibles, 'HELIOS_BLACKSMITH_ITEMS')],
  ['potionHouse', 'collectible', shopRows(collectibles, 'POTION_HOUSE_ITEMS')],
  ['stylist', 'wearable', shopRows(source('stylist'), 'STYLIST_WEARABLES')],
  ['petShop', 'collectible', shopRows(source('petShop'), 'PET_SHOP_ITEMS', { PET_SHRINES: source('pets') })],
] as const;
for (const [method, type, recipes] of recipeShops) for (const recipe of recipes) {
  if (field(recipe.initializer, 'disabled')?.getText() === 'true') continue;
  const from = field(recipe.initializer, 'from')?.getText();
  const to = field(recipe.initializer, 'to')?.getText();
  const chapter = CHAPTERS.find(c => {
    const ref = `CHAPTERS[${JSON.stringify(c.name)}]`;
    return from === ref + '.startDate' && to === ref + '.endDate';
  });
  if ((from || to) && !chapter) throw Error('Unknown shop dates for ' + key(recipe));
  const price = cost(recipe.initializer);
  if (!price) throw Error('Missing shop price for ' + key(recipe));
  const parts = [price];
  const limit = field(recipe.initializer, 'limit')?.getText();
  const inventoryLimit = field(recipe.initializer, 'inventoryLimit')?.getText();
  if (limit) parts.push('Лимит покупок: ' + limit);
  if (inventoryLimit) parts.push('Лимит в инвентаре: ' + inventoryLimit);
  if (method === 'jafar' && key(recipe).endsWith(' Key')) parts.push('Раз в день (UTC)');
  if (key(recipe) === 'Community Bin') parts.push('Требуется доступ к Buddies');
  add(chapter?.order ?? 0, type, key(recipe), method, recipe, parts.join(' · '));
}
for (const row of shopRows(source('factionShop'), 'FACTION_SHOP_ITEMS')) {
  const read = (name: string) => {
    const value = field(row.initializer, name);
    return value && ts.isStringLiteral(value) ? value.text : undefined;
  };
  const type = read('type');
  const currency = read('currency');
  const price = field(row.initializer, 'price')?.getText().match(/^new Decimal\((\d+)\)$/)?.[1];
  if (!type || !['collectible','wearable','food','keys'].includes(type) || !currency || !price)
    throw Error('Invalid faction price or type for ' + key(row));
  const faction = read('faction');
  const requires = read('requires');
  const parts = [price + ' ' + currency];
  if (requires) parts.push('Снимите ' + requires + ' перед обменом. Предмет расходуется');
  parts.push(faction ? 'Фракция ' + faction[0].toUpperCase() + faction.slice(1) : 'Любая фракция');
  if (type === 'keys') parts.push('Раз в день (UTC)');
  // The catalogue stores food and keys in the collectible inventory.
  add(0, type === 'wearable' ? type : 'collectible', key(row), 'factionShop', row, parts.join(' · '));
}
const stores = source('megastore');
const tracks = source('tracks');
const sprites = parseSpriteMap(root);
const passes: Record<string, PassLevel[]> = {};
const rewardSprites: Record<string,string> = { 'Монеты': 'ui/coins.png', FLOWER: 'icons/flower_token.webp' };
type PassLevel = { points: number; free: Record<string, number>; premium: Record<string, number> };
function readRewards(lane: ts.Node | undefined) {
  const rewards: Record<string,number> = {};
  for (const p of props(lane)) {
    const kind = key(p);
    if (kind === 'coins' || kind === 'flower') {
      rewards[kind === 'coins' ? 'Монеты' : 'FLOWER'] = Number(p.initializer.getText());
    } else if (kind === 'items' || kind === 'wearables') {
      for (const item of props(p.initializer)) {
        const name = key(item);
        rewards[name] = Number(item.initializer.getText());
        const sprite = sprites.get(name);
        if (sprite) rewardSprites[name] = sprite;
      }
    } else throw new Error('Unknown chapter reward: ' + kind);
  }
  if (!Object.keys(rewards).length || Object.values(rewards).some(v => !Number.isFinite(v) || v <= 0))
    throw new Error('Invalid rewards: ' + lane?.getText());
  return rewards;
}
const mutants = source('chapterMutants');
const crafts = source('lib/crafting');
const chapters = source('chapters');
for (const {order, name, slug} of CHAPTERS) {
  const code = slug.replaceAll('-','_').toUpperCase();
  const banner = props(variable(chapters,'CHAPTER_BANNERS')).find(p => key(p) === name+' Banner');
  if (banner) add(order,'collectible',key(banner),'banner',banner);
  for (const [k,method] of [['CHAPTER_TICKET_NAME','ticket'],['CHAPTER_RAFFLE_TICKET_NAME','raffle-ticket'],['CHAPTER_ARTEFACT_NAME','artefact']]) {
    const n = field(variable(chapters,k),name);
    if (n && ts.isStringLiteral(n)) add(order,'collectible',n.text,method,n);
  }
  if (order < 7) continue;
  const entry = field(variable(collections,'CHAPTER_COLLECTIONS'),name);
  if (!entry || !ts.isCallExpression(entry)) throw new Error('Missing chapter '+name);
  for (const group of props(field(entry.arguments[0],'overrides'))) {
    for (const list of props(group.initializer)) {
      if (!ts.isArrayLiteralExpression(list.initializer)) continue;
      for (const item of list.initializer.elements) {
        if (!ts.isStringLiteral(item) || item.text.endsWith(' Banner')) continue;
        let method = key(group);
        if (method === 'other' && data[key(list).slice(0,-1) + ':' + item.text]
          ?.some(e => e.chapter === order && e.method === 'jafar')) continue;
        if (method === 'other' && order === 16 && item.text === 'Fish Trap') method = 'luxury';
        add(order,key(list).slice(0,-1),item.text,method,item);
      }
    }
  }
  for (const p of props(field(variable(mutants,'CHAPTER_MUTANTS'),name))) {
    if (key(p)==='banner') continue;
    walk(p.initializer, n=>{ if(ts.isStringLiteral(n)) add(order,'collectible',n.text,'mutants',n,key(p)); });
  }
  for (const p of props(variable(crafts,'CHAPTER_CRAFTING_ITEMS'))) {
    if (ts.isStringLiteral(p.initializer) && p.initializer.text === name) add(order,'collectible',key(p),'craft',p);
  }
  // Chapter 7's current store is test-only. Its actual items are in overrides.
  if (order >= 8) for (const prefix of order <= 9 ? ['','RARE_','EPIC_','MEGA_'] : ['']) {
    walk(variable(stores,prefix+code+'_ITEMS'),n=>{
      for (const type of ['wearable','collectible']) {
        const item = field(n,type);
        if (!item || !ts.isStringLiteral(item) || / Hourglass$| Flower Box$|^(Treasure Key|Rare Key|Luxury Key|Pet Egg)$/.test(item.text)) continue;
        add(order,type,item.text,'megastore',item,cost(field(n,'cost')));
      }
    });
  }
  if (order < 13) continue;
  const levels = field(variable(tracks,code+'_CHAPTER_TRACKS'),'milestones');
  if (!levels || !ts.isArrayLiteralExpression(levels)) throw new Error(name);
  passes[slug] = [];
  levels.elements.forEach((level,i)=>{
    const points = Number(field(level,'points')?.getText());
    if (!(points > (passes[slug][i-1]?.points ?? 0))) throw new Error('Invalid points: ' + name);
    passes[slug].push({points, free: readRewards(field(level,'free')), premium: readRewards(field(level,'premium'))});
    for (const lane of ['free','premium']) for (const kind of ['items','wearables']) {
      for (const p of props(field(field(level,lane),kind))) {
        const item = key(p);
        if (/ Key$| Box$| Hourglass$| Raffle Ticket$/.test(item) || item===CHAPTERS[order-1].ticket) continue;
        add(order,kind==='items'?'collectible':'wearable',item,lane,p,`Уровень ${i+1} · ${points.toLocaleString('ru-RU')} очк.`);
      }
    }
  });
}
// Permanent recipes have neither a chapter nor a seasonal event.
const weather = source('weatherItems');
const weatherEvents = variable(weather, 'WEATHER_ITEM_EVENTS');
const ru = JSON.parse(readFileSync(root + '/src/lib/i18n/dictionaries/ru.json', 'utf8'));
for (const recipe of props(variable(weather, 'WEATHER_ITEM_RECIPES'))) {
  const condition = field(weatherEvents, key(recipe));
  if (!condition || !ts.isStringLiteral(condition)) throw Error('Missing weather event for ' + key(recipe));
  const choice = field(recipe.initializer, 'choice')?.getText();
  const parts = [ru['weather.events.' + condition.text] ?? condition.text, cost(recipe.initializer)];
  if (choice === 'LURE_FLOWERS') parts.push('Ещё 1 цветок на выбор');
  else if (choice) {
    const options = props(variable(weather, choice)).map(p => p.initializer.getText() + ' ' + key(p));
    parts.push('Дополнительно на выбор ' + options.join(' / '));
  }
  if (['Sandbag', 'Balk'].includes(key(recipe))) parts.push('Предварительный рецепт');
  add(0, 'collectible', key(recipe), 'weatherShop', recipe, parts.join(' · '));
}

// Holiday gifts and trophies are explicitly excluded from the event shop.
const holiday = field(variable(source('eventCollections'), 'EVENT_COLLECTIONS'), 'Holiday 2026');
const extras = field(field(holiday, 'extras'), 'collectibles');
const gift = field(variable(source('bonuses'), 'BONUSES'), 'holiday-2026-gift');
const inventory = field(field(gift, 'reward'), 'inventory');
if (extras && ts.isArrayLiteralExpression(extras)) {
  for (const item of extras.elements) {
    if (!ts.isStringLiteral(item)) continue;
    const bonus = props(inventory).find(p => key(p) === item.text);
    const trophy = item.text.endsWith(' Penguin Trophy');
    const method = bonus ? 'holidayGift' : trophy ? 'eventTrophy' : 'eventReward';
    const detail = bonus ? '' : trophy ? 'Награда за призовое место' : 'Вне магазина. Условие выдачи не указано.';
    add(0, 'collectible', item.text, method, bonus ?? item, detail, 'holiday-2026');
  }
}
// Seasonal events are independent of chapters, even if the dates overlap.
const shops = source('minigameShop');
for (const [shop, event] of Object.entries({
  FESTIVAL_OF_COLORS_STORE: 'festival-of-colors-2025', HALLOWEEN_STORE: 'halloween-2025',
  HOLIDAY_STORE: 'holiday-2025', APRIL_FOOLS_STORE: 'april-fools-2026',
  COLORS_2026_STORE: 'festival-of-colors-2026', HALLOWEEN_2026_STORE: 'halloween-2026',
  HOLIDAY_2026_STORE: 'holiday-2026',
})) {
  for (const p of props(variable(shops, shop))) {
    const type = field(p.initializer, 'type');
    if (!type || !ts.isStringLiteral(type)) continue;
    add(0, type.text, key(p), 'eventShop', p, cost(field(p.initializer, 'cost')), event);
  }
}
// The game's collection lists omit returning auction lots. Use the dated
// schedules from this project, not the date when a sprite was committed.
for (const file of ['chapter-auctions', 'next-chapter-auctions']) {
  const path = 'src/data/' + file + '.json';
  const text = readFileSync(path, 'utf8');
  refs[file] = '9933553fbee87819dbbc783f28f604d47e5031b6/' + path;
  for (const lot of JSON.parse(text).auctions.auctions) {
    const name = lot.collectible ?? lot.wearable;
    if (!name) continue;
    const chapter = CHAPTERS.find(c => Date.parse(c.startDate) <= lot.startAt && lot.startAt < Date.parse(c.endDate));
    if (!chapter) continue;
    const entries = data[lot.type + ':' + name] ??= [];
    if (entries.some(e => e.chapter === chapter.order && e.method === 'auctioneer')) continue;
    const line = text.slice(0,text.indexOf(JSON.stringify(lot.auctionId))).split('\n').length;
    entries.push({chapter:chapter.order,method:'auctioneer',detail:'В расписании с ' + new Date(lot.startAt).toISOString().slice(0,10),ref:file,line});
  }
}
for (const entries of Object.values(data)) entries.sort((a,b) => a.chapter-b.chapter);
for (const c of CHAPTERS) {
  const ids = Object.keys(data).filter(id=>data[id].some(e=>e.chapter===c.order));
  if (ids.length < 5) throw Error('Incomplete '+c.name);
  console.log(c.name,ids.length);
}
const rows = Object.entries(data).sort(([a],[b])=>a.localeCompare(b,'en')).map(([id,e])=>'    '+JSON.stringify(id)+': '+JSON.stringify(e));
const sortedRefs = Object.fromEntries(Object.keys(refs).sort().map(key => [key, refs[key]]));
writeFileSync('src/data/chapter-passes.json', JSON.stringify({sprites: rewardSprites, passes}, null, 2)+'\n');
writeFileSync(output,'{\n  "refs": '+JSON.stringify(sortedRefs,null,2).replaceAll('\n','\n  ')+',\n  "data": {\n'+rows.join(',\n')+'\n  }\n}\n');
