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
  const path = (file.startsWith('src/') ? file : 'src/features/game/' + (file.includes('/') ? file : 'types/' + file)) + '.ts';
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
  while (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))) node = node.expression;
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

const clothing = new Set(props(variable(source('bumpkin'), 'ITEM_IDS')).map(key));
const itemType = (name: string) => clothing.has(name) ? 'wearable' : 'collectible';
const legacySnapshots = ['craftables-64b03f5a0', 'craftables-5679c2d49', 'collectibles-68ccf5794',
  'decorations-98fdb66800','decorations-7730ede3eb','decorations-af31b1da49','index-9089f5c69',
  'craftables-05b3c7633','fishing-05b3c7633','collectibles-376ff107c','withdrawables-397c4d59b',
  'withdrawables-64b03f5a0','withdrawables-3bf09195b',
  'collectibles-583320b98', 'collectibles-b5f395138', 'withdrawables-435e392d44', 'englishDictionary-726cbdbc7d'];
if (process.argv.includes('--history')) {
  const legacy = source('craftables', '64b03f5a0');
  for (const [table, method] of Object.entries({
    BLACKSMITH_ITEMS:'oldSmith', MARKET_ITEMS:'oldMarket', BARN_ITEMS:'oldBarn',
    WAR_TENT_ITEMS:'warTent', MOM_EVENT_ITEMS:'mom', MUTANT_CHICKENS:'oldChicken',
    SALESMAN_ITEMS:'salesman', QUEST_ITEMS:'oldQuest',
  })) {
    for (const row of props(variable(legacy, table))) {
      add(0,itemType(key(row)),key(row),method,row,'По архиву игры за январь 2024 года');
    }
  }
  for (const row of props(variable(source('craftables','5679c2d49'), 'GOBLIN_RETREAT_ITEMS'))) {
    add(0,itemType(key(row)),key(row),'retreat',row,'По архиву игры за декабрь 2022 года');
  }
  // These recipes were sold without chapter tickets and are absent from modern shops.
  for (const [revision,table,method,names] of [
    ['376ff107c','GOBLIN_BLACKSMITH_ITEMS','goblin',['Maneki Neko']],
    ['68ccf5794','GOBLIN_BLACKSMITH_ITEMS','goblin',['Lady Bug','Squirrel Monkey','Black Bearry','Pablo The Bunny']],
    ['583320b98','GOBLIN_PIRATE_ITEMS','pirate',['Iron Idol','Heart of Davy Jones','Emerald Turtle','Tin Turtle']],
    ['583320b98','GOBLIN_BLACKSMITH_ITEMS','goblin',['Mushroom House']],
    ['b5f395138','HELIOS_BLACKSMITH_ITEMS','helios',['Stone Beetle']],
  ] as const) {
    const tableNode = variable(source('collectibles',revision),table);
    for (const name of names) {
      let found = false;
      walk(tableNode,row=>{
        if (!ts.isPropertyAssignment(row) || key(row)!==name || !field(row.initializer,'ingredients')) return;
        const sfl = field(row.initializer,'sfl')?.getText().match(/new Decimal\((\d+)\)/)?.[1];
        const price = [cost(row.initializer), sfl && sfl+' SFL до скидок'].filter(Boolean).join(' + ');
        add(0,'collectible',name,method,row,'Архивный рецепт · '+price);
        found = true;
      });
      if (!found) throw Error('Missing archived recipe for '+name);
    }
  }
  for (const [chapter,revision] of [[1,'f4175a17d2'],[2,'98fdb66800'],[3,'7730ede3eb'],[4,'af31b1da49']] as const) {
    const sources = ['collectibles'];
    if (chapter >= 2) sources.push('decorations');
    if (chapter >= 3) sources.push('stylist');
    for (const file of sources) {
      const ast = source(file, revision);
      walk(ast,n => {
        if (!ts.isPropertyAssignment(n) || !field(field(n.initializer,'ingredients'), CHAPTERS[chapter-1].ticket)) return;
        let parent: ts.Node = n;
        while (parent.parent && !ts.isVariableDeclaration(parent)) parent = parent.parent;
        if (!ts.isVariableDeclaration(parent)) return;
        const methods: Record<string,string> = { GOBLIN_PIRATE_ITEMS:'pirate', GOBLIN_BLACKSMITH_ITEMS:'goblin',
          HELIOS_BLACKSMITH_ITEMS:'helios', LIMITED_WEARABLES:'stylist', SEASONAL_DECORATIONS:'decorShop' };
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
  // Only the comments identify auctions. The dates inside the functions
  // are withdrawal unlocks, usually one day later.
  for (const revision of ['397c4d59b','64b03f5a0','3bf09195b','435e392d44']) {
    const withdrawals = source('withdrawables', revision);
    for (const [table, type] of [['soldOut', 'collectible'], ['BUMPKIN_WITHDRAWABLES', 'wearable']]) {
      let inStore = false;
      let springClothing = false;
      for (const row of props(variable(withdrawals, table))) {
        const leading = withdrawals.text.slice(row.getFullStart(), row.getStart());
        if (revision === '3bf09195b' && leading.includes('// Spring Blossom')) springClothing = true;
        if (key(row) === 'Lucky Red Hat') springClothing = false;
        if (leading.includes('// Clash of Factions Megastore')) inStore = true;
        if (leading.includes('// Faction Items')) inStore = false;
        if (inStore) add(6, type, key(row), 'megastore', row);
        const tail = withdrawals.text.slice(row.end).split('\n', 1)[0];
        if (revision === '397c4d59b' && /\/\/ Auction(ed)?\s*$/i.test(tail)) {
          const witch = ['Infernal Pitchfork','Infernal Horns','Cattlegrim','Crumple Crown','Kama','Infected Potion'].includes(key(row));
          add(witch ? 3 : 0,type,key(row),'auctioneer',row,'Аукцион 2023 года');
        }
        const date = tail.match(/\/\/ Last Auction (\d{4})\/(\d{2})\/(\d{2})/);
        // The collection is known, but these rows contain no sale or reward rules.
        if (springClothing && !date) add(5,type,key(row),'other',row);
        if (revision === '397c4d59b' && ['Queen Cornelia',"Luna's Hat"].includes(key(row))) {
          add(3,type,key(row),'other',row);
        }
        if (!date) continue;
        const [,year,month,day] = date;
        const time = Date.parse(`${year}-${month}-${day}T00:00:00Z`);
        const chapter = CHAPTERS.find(c => Date.parse(c.startDate) <= time && time < Date.parse(c.endDate));
        if (!chapter) throw Error('Unknown auction chapter for ' + key(row));
        add(chapter.order, type, key(row), 'auctioneer', row, `Последний аукцион главы — ${day}.${month}.${year}`);
      }
    }
  }
  const earlyChickens = variable(source('craftables','05b3c7633'),'MUTANT_CHICKENS');
  const earlyFish = source('fishing','05b3c7633');
  for (const [chapter,chicken,fish] of [[5,'Crim Peckster','Crimson Carp'],[6,'Knight Chicken','Battle Fish']] as const) {
    const bird = field(earlyChickens,chicken);
    if (!bird) throw Error('Missing chicken '+chicken);
    add(chapter,'collectible',chicken,'mutants',bird,'Chicken');
    walk(earlyFish,row=>{
      if (!ts.isPropertyAssignment(row) || key(row)!==fish) return;
      const baits = field(row.initializer,'baits');
      if (!baits || !ts.isArrayLiteralExpression(baits)) return;
      add(chapter,'collectible',fish,'marvel',row,'Наживка — '+baits.elements.filter(ts.isStringLiteral).map(b=>b.text).join(' / '));
    });
  }
  const easter = source('src/lib/i18n/dictionaries/englishDictionary', '726cbdbc7d');
  const king = field(variable(source('index','9089f5c69'),'KNOWN_IDS'),'King of Bears');
  if (king) add(0,'collectible','King of Bears','eventItem',king,'Предмет события. Условия выдачи не подтверждены.', 'halloween-2024');
  walk(easter, n => {
    if (ts.isPropertyAssignment(n) && key(n) === 'description.hungryHare' &&
        n.initializer.getText().includes('Easter 2024')) {
      add(0, 'collectible', 'Hungry Hare', 'eventReward', n,
        'Чтобы открыть событие у Hopper, нужно было поймать 6 сверкающих кроликов на площади.', 'easter-2024');
    }
  });
} else {
  const previous: {refs:typeof refs;data:typeof data} = JSON.parse(readFileSync(output,'utf8'));
  for (const [id,entries] of Object.entries(previous.data)) for (const e of entries) {
    const earlyShop = e.chapter > 0 && e.chapter <= 6 && ['collectibles','stylist'].includes(e.ref.split('-')[0]);
    if (!earlyShop && !legacySnapshots.includes(e.ref)) continue;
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
// The Dawn Breaker guide records rewards that were distributed server-side.
refs['dawn-guide'] = 'https://docs.sunflower-land.com/player-guides/seasons/dawn-breaker';
for (const [id,method,detail,line] of [
  ['collectible:Hoot','raffle','Еженедельный розыгрыш. Каждый изготовленный фонарь давал одну заявку. Приз за 1–5-е места.',531],
  ['wearable:Eggplant Onesie','bannerGift','Бесплатная раздача владельцам Dawn Breaker Banner.',696],
  ['collectible:Genie Lamp','treasureDig','Можно было найти при раскопках на Treasure Island.',660],
  ['collectible:Ayam Cemani','mutants','Редкая находка при сборе яиц.',684],
] as const) {
  (data[id] ??= []).push({chapter:2,method,detail,ref:'dawn-guide',line});
}
for (const [file,groups,method] of [
  ['treasure',['DecorationTreasure','BoostTreasure'],'treasureDig'],
  ['beans',['MutantCropName'],'mutantCrop'],
] as const) {
  for (const node of source(file).statements) {
    if (!ts.isTypeAliasDeclaration(node) || !groups.some(g=>g===node.name.text)) continue;
    walk(node.type, item=>{
      if (!ts.isStringLiteral(item) || item.text==='Genie Lamp') return;
      add(0,'collectible',item.text,method,item,method==='mutantCrop'
        ? 'Редкая мутация культуры. Точный шанс не указан.'
        : 'В архиве сокровищ игры. Доступность в текущих раскопках не подтверждена.');
    });
  }
}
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

// Current crafting and reward tables. Only read data literals, never run upstream code.
function taskText(node: ts.Node | undefined) {
  const id = node?.getText().match(/translate\("([^"]+)"\)/)?.[1];
  if (!id || !ru[id]) throw Error('Missing translation: '+id);
  return id === 'quest.marine.marvel' ? 'Поймать все постоянные морские чудеса' : ru[id];
}
for (const row of props(variable(source('milestones'),'FISH_MILESTONES'))) {
  for (const reward of props(field(row.initializer,'reward'))) {
    add(0,itemType(key(reward)),key(reward),'angler',reward,key(row)+' · '+taskText(field(row.initializer,'task')));
  }
}
for (const row of props(variable(source('quests'),'QUESTS'))) {
  const name = field(row.initializer,'wearable');
  if (name && ts.isStringLiteral(name)) add(0,'wearable',name.text,'quest',row,key(row)+' · '+taskText(field(row.initializer,'description')));
}
for (const npc of props(variable(source('gifts'),'BUMPKIN_GIFTS'))) {
  const list = field(npc.initializer,'planned');
  if (!list || !ts.isArrayLiteralExpression(list)) continue;
  for (const gift of list.elements) {
    const points = field(gift,'friendshipPoints')?.getText();
    if (!points) throw Error('Missing friendship points');
    const detail = key(npc).replace(/\b[a-z]/g, c => c.toUpperCase())+' · '+points+' очк. дружбы';
    for (const reward of props(field(gift,'wearables'))) add(0,'wearable',key(reward),'friendship',reward,detail);
    const recipe = field(gift,'recipe');
    if (recipe && ts.isStringLiteral(recipe)) add(0,'collectible',recipe.text,'friendship',gift,'Рецепт · '+detail);
  }
}
for (const row of props(variable(source('fishing'),'FISH'))) {
  if (field(row.initializer,'type')?.getText() !== '"marine marvel"') continue;
  const values = (k: string) => {
    const arr = field(row.initializer,k);
    if (!arr || !ts.isArrayLiteralExpression(arr)) throw Error('Missing '+k);
    return arr.elements.filter(ts.isStringLiteral).map(e=>e.text).join(' / ');
  };
  add(0,'collectible',key(row),'marvel',row,'Наживка — '+values('baits')+' · Любит '+values('likes'));
}
for (const row of props(variable(source('resources'),'ADVANCED_RESOURCES'))) {
  const fn = field(row.initializer,'ingredients');
  if (!fn || !ts.isArrowFunction(fn)) throw Error('Missing upgrade ingredients');
  const parts = props(fn.body).map(p=>p.initializer.getText().replace(/^new Decimal\((\d+)\)$/,'$1')+' '+key(p));
  const price = field(row.initializer,'price')?.getText().replaceAll('_','');
  if (!parts.length || !price) throw Error('Missing upgrade price for '+key(row));
  add(0,'collectible',key(row),'upgrade',row,[...parts,price+' монет'].join(' + '));
}
const food = source('consumables');
for (const table of ['FIRE_PIT_COOKABLES','KITCHEN_COOKABLES','BAKERY_COOKABLES','DELI_COOKABLES','JUICE_COOKABLES']) {
  for (const row of props(variable(food,table))) {
    const building = field(row.initializer,'building');
    const price = cost(row.initializer);
    if (!building || !ts.isStringLiteral(building) || !price) continue;
    add(0,'collectible',key(row),'cooking',row,building.text+' · '+price);
  }
}
const aged = source('events/landExpansion/collectAgedFish');
for (const fish of props(variable(food,'FISH'))) {
  for (const [prefix,id] of [['Aged ','agedName'],['Prime Aged ','primeAgedName']]) {
    add(0,'collectible',prefix+key(fish),'agedFish',variable(aged,id),
      'Aging Shed · '+key(fish)+(prefix==='Prime Aged ' ? ' · Возможный редкий результат' : ''));
  }
}
const templates = variable(source('decorations'),'DECORATION_TEMPLATES');
for (const row of props(templates)) {
  if (['Champion Rarecrow','OG Rarecrow','Loyal Rarecrow'].includes(key(row))) {
    add(0,'collectible',key(row),'rarecrows',row,'Награда при закрытии игры Rarecrows');
  }
  if (key(row)==='Crystal Cookie Champion') add(0,'collectible',key(row),'leaderboard',row,'Chapter Crop Week 2 · Рейтинг поваров Crystal Cookie');
}
const layouts = source('expansions');
add(0,'collectible','Beehive','expansion',variable(layouts,'TOTAL_EXPANSION_NODES'),'Ульи появляются на отдельных участках при расширении фермы.');
for (const [file,table,method] of [
  ['buildings','BUILDINGS','building'], ['monuments','WORKBENCH_MONUMENTS','workbench'],
  ['decorations','LANDSCAPING_DECORATIONS','landscaping'], ['decorations','POTION_HOUSE_DECORATIONS','potionHouse'],
] as const) {
  for (const row of shopRows(source(file),table)) {
    const level = field(row.initializer,'unlocksAtLevel') ?? field(row.initializer,'level');
    const threshold = field(level,'level')?.getText();
    const ascension = field(level,'ascension')?.getText();
    if (threshold === 'Infinity' || !cost(row.initializer)) continue;
    const detail = [cost(row.initializer), threshold && 'Уровень '+threshold,
      ascension && +ascension ? 'Вознесение '+ascension : ''].filter(Boolean).join(' · ');
    add(0,'collectible',key(row),method,row,detail);
  }
}
const islandRewards = new Map([
  ['spring-upgrade-reward','Spring Island (Petal Paradise)'],
  ['desert-island-upgrade-reward','Desert Island'],
  ['volcano-island-upgrade-reward','Volcano Island'],
]);
walk(source('events/landExpansion/upgradeFarm'), row => {
  if (!ts.isObjectLiteralExpression(row)) return;
  const id = field(row,'id');
  const island = id && ts.isStringLiteral(id) && islandRewards.get(id.text);
  if (!island) return;
  for (const reward of props(field(row,'items'))) add(0,'collectible',key(reward),'islandUpgrade',reward,'Награда за переезд на '+island);
});
for (const row of props(variable(source('composters'),'composterDetails'))) {
  const product = field(row.initializer,'produce');
  if (product && ts.isStringLiteral(product)) add(0,'collectible',product.text,'compost',row,key(row)+' · Базовый выход '+field(row.initializer,'produceAmount')?.getText()+' шт.');
}
for (const [file,table,method] of [['spiceRack','SPICE_RACK_RECIPES_STATIC','spiceRack'],['fermentation','STATIC_FERMENTATION_RECIPES','aging']] as const) {
  for (const row of props(variable(source(file),table))) {
    for (const output of props(field(row.initializer,'outputs'))) {
      if (['Salt','Refined Salt'].includes(key(output))) continue;
      const amount = output.initializer.getText().match(/^new Decimal\((\d+)\)$/)?.[1];
      if (!amount || !cost(row.initializer)) continue;
      add(0,'collectible',key(output),method,row,cost(row.initializer)+' → '+amount+' шт.');
    }
  }
}
for (const row of [...props(variable(crafts,'DOLLS')), ...props(variable(crafts,'CRAFTABLE_BEARS')), ...props(variable(crafts,'RECIPES'))]) {
  const recipeType = field(row.initializer,'type')?.getText();
  if (recipeType && recipeType !== '"collectible"') continue;
  if (!data['collectible:'+key(row)]?.some(e=>e.method==='craft')) add(0,'collectible',key(row),'craft',row,'Изготовление по рецепту');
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
type ScheduledLot = {
  auctionId: string; type: string; collectible?: string; wearable?: string;
  startAt: number; sfl?: number; ingredients?: Record<string, number>;
};
const auctionSchedules = new Map<string, {id: string; chapter: number; lots: {startAt: number; currency: string; ref: string; line: number}[]}>();
for (const file of ['chapter-auctions', 'next-chapter-auctions']) {
  const path = 'src/data/' + file + '.json';
  const text = readFileSync(path, 'utf8');
  refs[file] = '9933553fbee87819dbbc783f28f604d47e5031b6/' + path;
  for (const lot of JSON.parse(text).auctions.auctions as ScheduledLot[]) {
    const name = lot.collectible ?? lot.wearable;
    if (!name) continue;
    const chapter = CHAPTERS.find(c => Date.parse(c.startDate) <= lot.startAt && lot.startAt < Date.parse(c.endDate));
    if (!chapter) continue;
    const id = lot.type + ':' + name;
    const scheduleKey = chapter.order + ':' + id;
    const schedule = auctionSchedules.get(scheduleKey) ?? {id, chapter: chapter.order, lots: []};
    const currencies = Object.entries(lot.ingredients ?? {}).filter(([, amount]) => amount > 0).map(([currency]) => currency);
    if ((lot.sfl ?? 0) > 0) currencies.unshift('FLOWER');
    const line = text.slice(0,text.indexOf(JSON.stringify(lot.auctionId))).split('\n').length;
    schedule.lots.push({startAt: lot.startAt, currency: currencies.join(' + '), ref: file, line});
    auctionSchedules.set(scheduleKey, schedule);
  }
}
const dateLabel = (time: number) => new Date(time).toISOString().slice(0,10).split('-').reverse().join('.');
for (const {id,chapter,lots} of auctionSchedules.values()) {
  const entries = data[id] ??= [];
  const known = entries.find(e => e.chapter === chapter && e.method === 'auctioneer');
  if (known?.detail) continue;
  lots.sort((a,b) => a.startAt-b.startAt);
  const first = lots[0];
  const dates = [...new Set(lots.map(lot => dateLabel(lot.startAt)))];
  const currencies = [...new Set(lots.map(lot => lot.currency).filter(Boolean))];
  const detail = [
    'По расписанию (UTC) · ' + (dates.length === 1 ? dates[0] : dates[0] + ' — ' + dates[dates.length - 1]),
    currencies.length ? 'Валюты ставок · ' + currencies.join(', ') : '',
  ].filter(Boolean).join(' · ');
  const origin = {chapter,method:'auctioneer',detail,ref:first.ref,line:first.line};
  if (known) Object.assign(known,origin);
  else entries.push(origin);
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
