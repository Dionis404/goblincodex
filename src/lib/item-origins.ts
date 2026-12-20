import archive from '../data/item-origins.json';
import { CHAPTERS } from './chapters';

const labels: Record<string, string> = {
  megastore: 'Магазин главы', auctioneer: 'Аукцион', vipGift: 'VIP-подарок',
  free: 'Chapter Pass · Free', premium: 'Chapter Pass · VIP',
  mutants: 'Редкие существа и растения', craft: 'Крафт', luxury: 'Роскошный сундук',
  jafar: 'Магазин Джафара', stylist: 'Магазин одежды', goblin: 'Кузница гоблинов',
  factionShop: 'Магазин фракции', petShop: 'Магазин питомцев', potionHouse: 'Лавка зелий',
  pirate: 'Пиратская лавка гоблинов', helios: 'Кузница Гелиоса',
  other: 'Способ получения не установлен', ticket: 'Билет главы', 'raffle-ticket': 'Билет розыгрыша',
  artefact: 'Артефакт главы', banner: 'Баннер главы',
  eventShop: 'Магазин события',
  weatherShop: 'Крафт в погодном магазине', holidayGift: 'Праздничный подарок',
  eventTrophy: 'Трофей события', eventReward: 'Награда события',
  oldSmith: 'Старая кузница', oldBarn: 'Старый амбар', oldMarket: 'Старый рынок',
  warTent: 'Военная палатка · Goblin War', mom: 'Событие MOM', oldChicken: 'Мутация курицы',
  salesman: 'Странствующий торговец', oldQuest: 'Старые задания', retreat: 'Goblin Retreat',
  angler: 'Рыболовное достижение', quest: 'Награда за задание', friendship: 'Подарок за дружбу',
  marvel: 'Рыбалка · морские чудеса', upgrade: 'Улучшение ресурсов', expansion: 'Расширение фермы',
  workbench: 'Верстак', landscaping: 'Обустройство фермы', building: 'Строительство',
  compost: 'Компостер', spiceRack: 'Полка для специй', aging: 'Ферментация',
  islandUpgrade: 'Переход на новый остров',
  eventItem: 'Предмет события', decorShop: 'Магазин декора', raffle: 'Розыгрыш',
  bannerGift: 'Подарок за баннер', treasureDig: 'Раскопки сокровищ', mutantCrop: 'Мутация культуры',
  cooking: 'Приготовление еды', agedFish: 'Выдержка рыбы', rarecrows: 'Rarecrows', leaderboard: 'Награда за рейтинг',
};
const kinds: Record<string, string> = {
  Chicken: 'Курица', Sheep: 'Овца', Cow: 'Корова', Flower: 'Цветок', Fish: 'Рыба',
};
const refs: Record<string, string> = archive.refs;
export interface ItemOrigin {
  chapter: string;
  year?: string;
  method: string;
  label: string;
  detail: string;
  url: string;
}
const index = new Map<string, ItemOrigin[]>();
export const chapterFish: string[] = [];
type ArchivedOrigin = { chapter: number; event?: string; method: string; detail: string; ref: string; line: number };
const histories: Record<string, ArchivedOrigin[]> = archive.data;
for (const [id, entries] of Object.entries(histories)) {
  if (entries.some(e => e.method === 'mutants' && e.detail === 'Fish')) chapterFish.push(id.slice('collectible:'.length));
  index.set(id, entries.map(e => {
    const chapter = CHAPTERS.find(c => c.order === e.chapter);
    const event = e.event ?? '';
    const repo = e.ref.endsWith('auctions') ? 'Dionis404/goblincodex' : 'sunflower-land/sunflower-land';
    return {
      chapter: chapter ? 'chapter-' + chapter.slug : event ? 'event-' + event.slice(0,-5) : '',
      year: event ? event.slice(-4) : undefined, method: e.method, label: labels[e.method],
      detail: kinds[e.detail] ?? e.detail,
      url: e.ref === 'dawn-guide' ? refs[e.ref] : `https://github.com/${repo}/blob/${refs[e.ref]}#L${e.line}`,
    };
  }));
}

export function getOrigins(type: string, name: string): ItemOrigin[] {
  // SFL's inventory classifier stores some chapter fish separately.
  if (type === 'fish' && chapterFish.includes(name)) type = 'collectible';
  return index.get(type + ':' + name) ?? [];
}

export function originTags(type: string, name: string): string[] {
  const tags = new Set<string>();
  for (const {chapter, method} of getOrigins(type, name)) {
    if (chapter) tags.add(chapter);
    if (method === 'weatherShop') tags.add('weather');
    if (method === 'eventTrophy') tags.add('trophy');
    if (method === 'helios') tags.add('blacksmith-helios');
    if (['ticket','raffle-ticket','banner','artefact'].includes(method)) tags.add(method);
    else if (method !== 'other') tags.add('source:' + method);
  }
  return [...tags];
}
