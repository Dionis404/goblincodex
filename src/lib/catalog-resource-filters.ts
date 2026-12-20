export type ResourceGroup = 'Добыча' | 'Урожай' | 'Фрукты' | 'Ферма и рыбалка' | 'Прочее';
export interface ResourceFilter {
  id: string;
  name: string;
  english: string;
  aliases?: string;
  group: ResourceGroup;
  sprite?: string;
  effect: RegExp;
  stat?: string;
  exclude?: RegExp;
}

const mining = 'Добыча';
const crops = 'Урожай';
const fruits = 'Фрукты';
const farm = 'Ферма и рыбалка';
const other = 'Прочее';
export const RESOURCE_FILTERS: ResourceFilter[] = [
  { id: 'wood', name: 'Древесина', english: 'Wood', aliases: 'дерево деревья лес брёвна', group: mining, sprite: 'resources/wood.png', effect: /\b(?:wood|trees?|woodcutting)\b/i, stat: 'wood' },
  { id: 'stone', name: 'Камень', english: 'Stone', aliases: 'камни каменная руда', group: mining, sprite: 'resources/stone.png', effect: /\bstones?\b/i, stat: 'stone' },
  { id: 'iron', name: 'Железо', english: 'Iron', aliases: 'железная руда', group: mining, sprite: 'resources/iron_ore.png', effect: /\biron\b/i, stat: 'iron' },
  { id: 'gold', name: 'Золото', english: 'Gold', aliases: 'золотая руда', group: mining, sprite: 'resources/gold_ore.png', effect: /\bgold\b/i, stat: 'gold' },
  { id: 'crimstone', name: 'Кримстоун', english: 'Crimstone', aliases: 'багровый камень', group: mining, sprite: 'resources/crimstone.png', effect: /\bcrimstones?\b/i, stat: 'crimstone' },
  { id: 'sunstone', name: 'Солнечный камень', english: 'Sunstone', aliases: 'санстоун', group: mining, sprite: 'resources/sunstone/sunstone.png', effect: /\bsunstones?\b/i },
  { id: 'oil', name: 'Нефть', english: 'Oil', group: mining, sprite: 'resources/oil.webp', effect: /\boil\b/i, stat: 'oil' },
  { id: 'salt', name: 'Соль', english: 'Salt', group: mining, sprite: 'resources/salt.webp', effect: /\bsalt\b/i, exclude: /\brefined salt\b/i },
  { id: 'obsidian', name: 'Обсидиан', english: 'Obsidian', group: mining, sprite: 'resources/obsidian.webp', effect: /\bobsidian\b/i },
  { id: 'minerals', name: 'Минералы · общие эффекты', english: 'Minerals', aliases: 'руда добыча', group: mining, sprite: 'tools/pickaxe.png', effect: /\b(?:minerals?|mining)\b/i },
  { id: 'crop', name: 'Культуры · общие эффекты', english: 'Crops', aliases: 'урожай растения посадки', group: crops, sprite: 'resources/plot.png', effect: /\bcrops?\b/i, stat: 'crop' },
  { id: 'sunflower', name: 'Подсолнух', english: 'Sunflower', aliases: 'подсолнечник', group: crops, sprite: 'crops/sunflower/crop.png', effect: /\bsunflowers?\b/i },
  { id: 'potato', name: 'Картофель', english: 'Potato', aliases: 'картошка', group: crops, sprite: 'crops/potato/crop.png', effect: /\bpotato(?:es)?\b/i },
  { id: 'pumpkin', name: 'Тыква', english: 'Pumpkin', group: crops, sprite: 'crops/pumpkin/crop.png', effect: /\bpumpkins?\b/i },
  { id: 'carrot', name: 'Морковь', english: 'Carrot', group: crops, sprite: 'crops/carrot/crop.png', effect: /\bcarrots?\b/i },
  { id: 'wheat', name: 'Пшеница', english: 'Wheat', group: crops, sprite: 'crops/wheat/crop.png', effect: /\bwheat\b/i },
  { id: 'beetroot', name: 'Свёкла', english: 'Beetroot', group: crops, sprite: 'crops/beetroot/crop.png', effect: /\bbeetroots?\b/i },
  { id: 'cabbage', name: 'Капуста', english: 'Cabbage', group: crops, sprite: 'crops/cabbage/crop.png', effect: /\bcabbages?\b/i },
  { id: 'corn', name: 'Кукуруза', english: 'Corn', group: crops, sprite: 'crops/corn/crop.png', effect: /\bcorn\b/i },
  { id: 'eggplant', name: 'Баклажан', english: 'Eggplant', group: crops, sprite: 'crops/eggplant/crop.png', effect: /\beggplants?\b/i },
  { id: 'fruit', name: 'Фрукты · общие эффекты', english: 'Fruit', group: fruits, sprite: 'resources/fruit_patch.png', effect: /\bfruits?\b/i },
  { id: 'apple', name: 'Яблоко', english: 'Apple', group: fruits, sprite: 'resources/apple.png', effect: /\bapples?\b/i },
  { id: 'lemon', name: 'Лимон', english: 'Lemon', group: fruits, sprite: 'resources/lemon.webp', effect: /\blemons?\b/i },
  { id: 'orange', name: 'Апельсин', english: 'Orange', group: fruits, sprite: 'resources/orange.png', effect: /\boranges?\b/i },
  { id: 'banana', name: 'Банан', english: 'Banana', group: fruits, sprite: 'resources/banana.png', effect: /\bbananas?\b/i },
  { id: 'flower', name: 'Цветы', english: 'Flowers', aliases: 'цветок семена', group: crops, sprite: 'icons/tulip_bulb.png', effect: /\bflowers?\b/i, exclude: /\bFLOWER\b/ },
  { id: 'fish', name: 'Рыба и рыбалка', english: 'Fish', aliases: 'улов удочка fishing', group: farm, sprite: 'icons/fish.png', effect: /\b(?:fish|fishing)\b/i, exclude: /\bnon[- ]fish\b/i },
  { id: 'egg', name: 'Яйца', english: 'Eggs', aliases: 'яйцо', group: farm, sprite: 'resources/animals/egg.png', effect: /\beggs?\b/i },
  { id: 'milk', name: 'Молоко', english: 'Milk', group: farm, sprite: 'resources/animals/milk.webp', effect: /\bmilk\b/i },
  { id: 'wool', name: 'Шерсть', english: 'Wool', group: farm, sprite: 'resources/animals/wool.webp', effect: /\bwool\b/i },
  { id: 'feather', name: 'Перья', english: 'Feathers', aliases: 'перо', group: farm, sprite: 'resources/animals/feather.webp', effect: /\bfeathers?\b/i },
  { id: 'leather', name: 'Кожа', english: 'Leather', group: farm, sprite: 'resources/animals/leather.webp', effect: /\bleather\b/i },
  { id: 'honey', name: 'Мёд', english: 'Honey', aliases: 'пасека', group: farm, sprite: 'resources/honey.png', effect: /\bhoney\b/i },
  { id: 'wax', name: 'Воск', english: 'Wax', group: farm, effect: /\bwax\b/i },
  { id: 'coins', name: 'Монеты', english: 'Coins', group: other, sprite: 'ui/coins.png', effect: /\bcoins?\b/i, stat: 'coins' },
  { id: 'flower-token', name: 'Токен FLOWER', english: 'FLOWER token', group: other, sprite: 'icons/flower_token.webp', effect: /\bFLOWER\b/ },
  { id: 'xp', name: 'Опыт', english: 'XP', group: other, sprite: 'icons/xp.png', effect: /\bxp\b/i, stat: 'xp' },
];

type ResourceEffect = { affectedStat: string | null; shortDescription: string; shortDescriptionRu: string };

export function matchesResourceBoost(boost: ResourceEffect, resource: ResourceFilter): boolean {
  // Часть старых бонусов не размечена, а часть затрагивает больше одного
  // материала. Ищем явные упоминания в исходном описании дополнительно к тегу.
  const source = boost.shortDescription || boost.shortDescriptionRu || '';
  if (resource.exclude?.test(source)) return false;
  return (resource.stat != null && boost.affectedStat === resource.stat) || resource.effect.test(source);
}
