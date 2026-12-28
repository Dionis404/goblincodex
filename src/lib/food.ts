/**
 * Еда и готовка: рецепты, время приготовления, опыт, бусты и цена блюд.
 * Чистая логика без React — общая для таблицы блюд и калькулятора опыта.
 *
 * Рецепты и формулы сверены с исходниками sunflower-land (см. scripts/README.md):
 * - features/game/types/consumables.ts — FIRE_PIT_COOKABLES / KITCHEN_COOKABLES /
 *   BAKERY_COOKABLES / DELI_COOKABLES / JUICE_COOKABLES (name/experience/
 *   cookingSeconds/ingredients/building).
 * - features/game/expansion/lib/boosts.ts — getCookingTime (бусты времени) и
 *   getFoodExpBoost (бусты опыта).
 * - features/game/events/landExpansion/cook.ts — BUILDING_OIL_BOOSTS (буст от
 *   масла, зависит от здания и от ранга Swift Sizzle/Turbo Fry/Fry Frenzy).
 * - features/game/expansion/lib/boosts.ts — getFoodExpBoost: Giant Truffle
 *   (×1.3 еда, ×1.6 Smoothie Shack/Deli, не для рыбы) и Hungry Hare (×2 к
 *   Fermented Carrots).
 * - src/lib/skills.ts — ранги скиллов дерева Cooking (уже нормализованы в проекте).
 * Синхронизировано с кодом игры на 2026-11-15 (включая ребаланс трюфельных
 * рецептов от 2026-10-30: 1 000 / 2 000 / 4 000 XP за трюфель).
 *
 * НЕ ДОБАВЛЯТЬ, хотя лежат в записях игры: Gumbo, Chowder, Fish Burger,
 * Fried Calamari, Fish Omelette, Seafood Basket — записи в consumables.ts
 * остались (мертвые), но из игры блюда убраны. Saltbite и Crystal Cookie —
 * ивентовые блюда (ограниченное событие), из игры убраны. При сверке с кодом
 * игры пропускать их.
 */
import { BAITS, averageBaitCost, baitCosts } from './baitCosts';
import { CHUM_PRICE_NAMES } from './crustaceans';
import { TOOL_PRICE_NAMES } from './toolCosts';
import { NO_FISHING_BOOSTS } from './fishYield';

export type Building = 'Fire Pit' | 'Kitchen' | 'Bakery' | 'Deli' | 'Smoothie Shack';

export interface Recipe {
  name: string;
  building: Building;
  experience: number;
  cookingSeconds: number;
  ingredients: [string, number][];
  isCake?: boolean;
  isHoney?: boolean;
  /** Входит в FISH_CONSUMABLES игры — получает бусты типа Luminous Anglerfish Topper. */
  isFish?: boolean;
}

export const FIRE_PIT: Recipe[] = [
  { name: 'Rhubarb Tart', building: 'Fire Pit', experience: 5, cookingSeconds: 60, ingredients: [['Rhubarb', 3]] },
  { name: 'Mashed Potato', building: 'Fire Pit', experience: 3, cookingSeconds: 30, ingredients: [['Potato', 8]] },
  { name: 'Pumpkin Soup', building: 'Fire Pit', experience: 24, cookingSeconds: 180, ingredients: [['Pumpkin', 10]] },
  { name: 'Reindeer Carrot', building: 'Fire Pit', experience: 36, cookingSeconds: 300, ingredients: [['Carrot', 5]] },
  { name: 'Mushroom Soup', building: 'Fire Pit', experience: 56, cookingSeconds: 600, ingredients: [['Wild Mushroom', 5]] },
  { name: 'Bumpkin Broth', building: 'Fire Pit', experience: 96, cookingSeconds: 1200, ingredients: [['Carrot', 10], ['Cabbage', 5]] },
  { name: 'Boiled Eggs', building: 'Fire Pit', experience: 90, cookingSeconds: 3600, ingredients: [['Egg', 10]] },
  { name: 'Popcorn', building: 'Fire Pit', experience: 200, cookingSeconds: 720, ingredients: [['Sunflower', 100], ['Corn', 5]] },
  { name: 'Rapid Roast', building: 'Fire Pit', experience: 300, cookingSeconds: 10, ingredients: [['Magic Mushroom', 1], ['Pumpkin', 40]] },
  { name: 'Cabbers n Mash', building: 'Fire Pit', experience: 250, cookingSeconds: 2400, ingredients: [['Mashed Potato', 10], ['Cabbage', 20]] },
  { name: 'Kale Stew', building: 'Fire Pit', experience: 400, cookingSeconds: 7200, ingredients: [['Kale', 10]] },
  { name: 'Fried Tofu', building: 'Fire Pit', experience: 400, cookingSeconds: 5400, ingredients: [['Soybean', 15], ['Sunflower', 200]] },
  { name: 'Kale Omelette', building: 'Fire Pit', experience: 1250, cookingSeconds: 12600, ingredients: [['Egg', 40], ['Kale', 5]] },
  { name: 'Rice Bun', building: 'Fire Pit', experience: 2600, cookingSeconds: 18000, ingredients: [['Rice', 2], ['Wheat', 50]] },
  { name: 'Antipasto', building: 'Fire Pit', experience: 3000, cookingSeconds: 10800, ingredients: [['Olive', 2], ['Grape', 2]] },
  { name: 'Pizza Margherita', building: 'Fire Pit', experience: 25000, cookingSeconds: 72000, ingredients: [['Tomato', 30], ['Cheese', 5], ['Wheat', 20]] },
  { name: 'Furikake Sprinkle', building: 'Fire Pit', experience: 1000, cookingSeconds: 0, ingredients: [['Fish Flake', 1], ['Seaweed', 1]], isFish: true },
  // Трюфельная лестница Главы 16 (баланс от 2026-10-30): 1 000 / 2 000 / 4 000 XP за трюфель.
  { name: 'Ember-Roasted Truffle Potatoes', building: 'Fire Pit', experience: 1000, cookingSeconds: 1 * 3600, ingredients: [['Truffle', 1], ['Potato', 30]] },
];

export const KITCHEN: Recipe[] = [
  { name: 'Sunflower Crunch', building: 'Kitchen', experience: 50, cookingSeconds: 600, ingredients: [['Sunflower', 300]] },
  { name: 'Mushroom Jacket Potatoes', building: 'Kitchen', experience: 240, cookingSeconds: 600, ingredients: [['Wild Mushroom', 10], ['Potato', 5]] },
  { name: 'Beetroot Blaze', building: 'Kitchen', experience: 2000, cookingSeconds: 30, ingredients: [['Magic Mushroom', 2], ['Beetroot', 50]] },
  { name: 'Roast Veggies', building: 'Kitchen', experience: 170, cookingSeconds: 7200, ingredients: [['Cauliflower', 15], ['Carrot', 10]] },
  { name: 'Club Sandwich', building: 'Kitchen', experience: 170, cookingSeconds: 10800, ingredients: [['Sunflower', 100], ['Carrot', 25], ['Wheat', 5]] },
  { name: 'Cauliflower Burger', building: 'Kitchen', experience: 255, cookingSeconds: 10800, ingredients: [['Cauliflower', 15], ['Wheat', 5]] },
  { name: 'Fruit Salad', building: 'Kitchen', experience: 225, cookingSeconds: 1800, ingredients: [['Apple', 1], ['Orange', 1], ['Blueberry', 1]] },
  { name: 'Bumpkin Salad', building: 'Kitchen', experience: 290, cookingSeconds: 12600, ingredients: [['Beetroot', 20], ['Parsnip', 10]] },
  { name: 'Goblin’s Treat', building: 'Kitchen', experience: 500, cookingSeconds: 21600, ingredients: [['Pumpkin', 10], ['Radish', 20], ['Cabbage', 10]] },
  { name: 'Pancakes', building: 'Kitchen', experience: 1000, cookingSeconds: 3600, ingredients: [['Wheat', 10], ['Egg', 10], ['Honey', 6]], isHoney: true },
  { name: 'Bumpkin ganoush', building: 'Kitchen', experience: 1000, cookingSeconds: 18000, ingredients: [['Eggplant', 30], ['Potato', 50], ['Parsnip', 10]] },
  { name: 'Bumpkin Roast', building: 'Kitchen', experience: 2500, cookingSeconds: 43200, ingredients: [['Mashed Potato', 20], ['Roast Veggies', 5]] },
  { name: 'Goblin Brunch', building: 'Kitchen', experience: 2500, cookingSeconds: 43200, ingredients: [['Boiled Eggs', 5], ['Goblin’s Treat', 1]] },
  { name: 'Tofu Scramble', building: 'Kitchen', experience: 1000, cookingSeconds: 10800, ingredients: [['Soybean', 20], ['Egg', 20], ['Cauliflower', 10]] },
  { name: 'Caprese Salad', building: 'Kitchen', experience: 6000, cookingSeconds: 10800, ingredients: [['Cheese', 1], ['Tomato', 25], ['Kale', 20]] },
  { name: 'Steamed Red Rice', building: 'Kitchen', experience: 3000, cookingSeconds: 14400, ingredients: [['Rice', 3], ['Beetroot', 50]] },
  { name: 'Spaghetti al Limone', building: 'Kitchen', experience: 15000, cookingSeconds: 54000, ingredients: [['Wheat', 10], ['Lemon', 15], ['Cheese', 3]] },
  { name: 'Surimi Rice Bowl', building: 'Kitchen', experience: 3000, cookingSeconds: 0, ingredients: [['Fish Stick', 1], ['Rice', 1], ['Onion', 1]], isFish: true },
  { name: 'Creamy Crab Bite', building: 'Kitchen', experience: 10000, cookingSeconds: 0, ingredients: [['Crab Stick', 1], ['Cheese', 3]], isFish: true },
  { name: 'Crimstone Infused Fish Oil', building: 'Kitchen', experience: 18000, cookingSeconds: 0, ingredients: [['Fish Oil', 1], ['Crimstone', 1]], isFish: true },
  { name: 'Ocean’s Olive', building: 'Kitchen', experience: 2000, cookingSeconds: 7200, ingredients: [['Olive Flounder', 1], ['Olive', 2]], isFish: true },
  { name: 'Fish n Chips', building: 'Kitchen', experience: 2000, cookingSeconds: 14400, ingredients: [['Fancy Fries', 1], ['Halibut', 1]], isFish: true },
  { name: 'Sushi Roll', building: 'Kitchen', experience: 2000, cookingSeconds: 3600, ingredients: [['Angelfish', 1], ['Seaweed', 1], ['Rice', 2]], isFish: true },
  { name: 'Creamy Truffle Risotto', building: 'Kitchen', experience: 32000, cookingSeconds: 48 * 3600, ingredients: [['Truffle', 8], ['Rice', 3], ['Wild Mushroom', 5]] },
];

export const BAKERY: Recipe[] = [
  { name: 'Apple Pie', building: 'Bakery', experience: 720, cookingSeconds: 14400, ingredients: [['Apple', 5], ['Wheat', 10], ['Egg', 20]] },
  { name: 'Kale & Mushroom Pie', building: 'Bakery', experience: 720, cookingSeconds: 14400, ingredients: [['Wild Mushroom', 10], ['Kale', 5], ['Wheat', 5]] },
  { name: 'Cornbread', building: 'Bakery', experience: 600, cookingSeconds: 43200, ingredients: [['Corn', 15], ['Wheat', 5], ['Egg', 10]] },
  { name: 'Sunflower Cake', building: 'Bakery', experience: 525, cookingSeconds: 23400, ingredients: [['Sunflower', 1000], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Potato Cake', building: 'Bakery', experience: 650, cookingSeconds: 37800, ingredients: [['Potato', 500], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Pumpkin Cake', building: 'Bakery', experience: 625, cookingSeconds: 37800, ingredients: [['Pumpkin', 130], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Carrot Cake', building: 'Bakery', experience: 750, cookingSeconds: 46800, ingredients: [['Carrot', 120], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Cabbage Cake', building: 'Bakery', experience: 860, cookingSeconds: 54000, ingredients: [['Cabbage', 90], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Orange Cake', building: 'Bakery', experience: 730, cookingSeconds: 14400, ingredients: [['Orange', 5], ['Egg', 30], ['Wheat', 10]], isCake: true },
  { name: 'Beetroot Cake', building: 'Bakery', experience: 1250, cookingSeconds: 79200, ingredients: [['Beetroot', 100], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Cauliflower Cake', building: 'Bakery', experience: 1190, cookingSeconds: 79200, ingredients: [['Cauliflower', 60], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Parsnip Cake', building: 'Bakery', experience: 1300, cookingSeconds: 86400, ingredients: [['Parsnip', 45], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Radish Cake', building: 'Bakery', experience: 1200, cookingSeconds: 86400, ingredients: [['Radish', 25], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Eggplant Cake', building: 'Bakery', experience: 1400, cookingSeconds: 86400, ingredients: [['Eggplant', 30], ['Wheat', 10], ['Egg', 30]], isCake: true },
  { name: 'Wheat Cake', building: 'Bakery', experience: 1100, cookingSeconds: 86400, ingredients: [['Wheat', 35], ['Egg', 30]], isCake: true },
  { name: 'Honey Cake', building: 'Bakery', experience: 4000, cookingSeconds: 28800, ingredients: [['Honey', 10], ['Wheat', 10], ['Egg', 20]], isCake: true, isHoney: true },
  { name: 'Lemon Cheesecake', building: 'Bakery', experience: 30000, cookingSeconds: 108000, ingredients: [['Lemon', 20], ['Cheese', 5], ['Egg', 40]], isCake: true },
  { name: 'Truffle Cake', building: 'Bakery', experience: 30000, cookingSeconds: 26 * 3600, ingredients: [['Truffle', 15], ['Wheat', 30], ['Egg', 30], ['Honey', 5]], isCake: true, isHoney: true },
];

export const DELI: Recipe[] = [
  { name: 'Cheese', building: 'Deli', experience: 1, cookingSeconds: 1200, ingredients: [['Milk', 3]] },
  { name: 'Shroom Syrup', building: 'Deli', experience: 10000, cookingSeconds: 10, ingredients: [['Magic Mushroom', 3], ['Honey', 20]], isHoney: true },
  { name: 'Fermented Carrots', building: 'Deli', experience: 250, cookingSeconds: 86400, ingredients: [['Carrot', 20]] },
  { name: 'Blueberry Jam', building: 'Deli', experience: 500, cookingSeconds: 43200, ingredients: [['Blueberry', 5]] },
  { name: 'Sauerkraut', building: 'Deli', experience: 500, cookingSeconds: 86400, ingredients: [['Cabbage', 20]] },
  { name: 'Fancy Fries', building: 'Deli', experience: 1000, cookingSeconds: 86400, ingredients: [['Sunflower', 500], ['Potato', 500]] },
  { name: 'Blue Cheese', building: 'Deli', experience: 6000, cookingSeconds: 10800, ingredients: [['Cheese', 2], ['Blueberry', 10]] },
  { name: 'Honey Cheddar', building: 'Deli', experience: 15000, cookingSeconds: 43200, ingredients: [['Cheese', 3], ['Honey', 5]], isHoney: true },
  { name: 'Fermented Fish', building: 'Deli', experience: 3000, cookingSeconds: 86400, ingredients: [['Tuna', 6]], isFish: true },
];

export const SMOOTHIE_SHACK: Recipe[] = [
  { name: 'Quick Juice', building: 'Smoothie Shack', experience: 100, cookingSeconds: 1800, ingredients: [['Sunflower', 50], ['Pumpkin', 40]] },
  { name: 'Carrot Juice', building: 'Smoothie Shack', experience: 200, cookingSeconds: 3600, ingredients: [['Carrot', 30]] },
  { name: 'Purple Smoothie', building: 'Smoothie Shack', experience: 310, cookingSeconds: 1800, ingredients: [['Blueberry', 5], ['Cabbage', 10]] },
  { name: 'Orange Juice', building: 'Smoothie Shack', experience: 375, cookingSeconds: 2700, ingredients: [['Orange', 5]] },
  { name: 'Apple Juice', building: 'Smoothie Shack', experience: 500, cookingSeconds: 3600, ingredients: [['Apple', 5]] },
  { name: 'Sour Shake', building: 'Smoothie Shack', experience: 1000, cookingSeconds: 3600, ingredients: [['Lemon', 20]] },
  { name: 'Power Smoothie', building: 'Smoothie Shack', experience: 775, cookingSeconds: 5400, ingredients: [['Blueberry', 10], ['Kale', 5]] },
  { name: 'Bumpkin Detox', building: 'Smoothie Shack', experience: 975, cookingSeconds: 7200, ingredients: [['Apple', 5], ['Orange', 5], ['Carrot', 10]] },
  { name: 'Banana Blast', building: 'Smoothie Shack', experience: 1200, cookingSeconds: 10800, ingredients: [['Banana', 10], ['Egg', 10]] },
  { name: 'The Lot', building: 'Smoothie Shack', experience: 1500, cookingSeconds: 12600, ingredients: [['Blueberry', 1], ['Orange', 1], ['Grape', 1], ['Apple', 1], ['Banana', 1]] },
  { name: 'Grape Juice', building: 'Smoothie Shack', experience: 3300, cookingSeconds: 10800, ingredients: [['Grape', 5], ['Radish', 20]] },
  { name: 'Slow Juice', building: 'Smoothie Shack', experience: 7500, cookingSeconds: 86400, ingredients: [['Grape', 10], ['Kale', 100]] },
];

export const BUILDINGS: { key: Building; label: string; icon: string; recipes: Recipe[] }[] = [
  { key: 'Fire Pit', label: 'Fire Pit', icon: '\u{1F525}', recipes: FIRE_PIT },
  { key: 'Kitchen', label: 'Kitchen', icon: '\u{1F373}', recipes: KITCHEN },
  { key: 'Bakery', label: 'Bakery', icon: '\u{1F370}', recipes: BAKERY },
  { key: 'Deli', label: 'Deli', icon: '\u{1F9C0}', recipes: DELI },
  { key: 'Smoothie Shack', label: 'Smoothie Shack', icon: '\u{1F964}', recipes: SMOOTHIE_SHACK },
];

// ── Цены блюд ────────────────────────────────────────────────────────────
// Цена блюда = сумма floor-цен ингредиентов. Промежуточные блюда (Mashed Potato
// и т.п.) раскрываются рекурсивно до сырых ингредиентов — на маркете их цены
// нет. Ингредиенты без цены (не продаются, напр. Magic Mushroom) не обнуляют
// блюдо: считаем по тем, что продаются, а недостающие имена возвращаем в
// missing — UI показывает значок «i» с пояснением. Если цены нет вообще ни у
// одного ингредиента — cost = null.
export const RECIPE_BY_NAME = new Map<string, Recipe>(BUILDINGS.flatMap((b) => b.recipes).map((r) => [r.name, r]));

export const FOOD_PRICE_NAMES: string[] = (() => {
  const raw = new Set<string>();
  for (const recipe of RECIPE_BY_NAME.values()) {
    for (const [name] of recipe.ingredients) if (!RECIPE_BY_NAME.has(name)) raw.add(name);
  }
  return [...raw];
})();

// Блюда, у которых цену не показываем: в БД цен для их ингредиентов неверные
// данные — лучше «—», чем вводящее в заблуждение число.
export const NO_PRICE_RECIPES = new Set(['Mushroom Jacket Potatoes']);

// Рыбные наживки (Fish Flake, Fish Stick, Fish Oil, Crab Stick) на маркете не
// торгуются — их цену подставляем по рецепту (себестоимость, среднее по сезонам).
export const BAIT_PRICE_NAMES = [...new Set([...CHUM_PRICE_NAMES, ...TOOL_PRICE_NAMES])];

export interface RecipeCost {
  /** Сумма по ингредиентам с ценой; null — не оценён ни один ингредиент. */
  cost: number | null;
  /** Сырые ингредиенты без цены — не вошли в cost. */
  missing: string[];
}

export function recipeCost(name: string, prices: Record<string, number | null>, seen: string[] = []): RecipeCost {
  const recipe = RECIPE_BY_NAME.get(name);
  if (!recipe || seen.includes(name) || NO_PRICE_RECIPES.has(name)) return { cost: null, missing: [name] };
  let sum = 0;
  let priced = false;
  const missing: string[] = [];
  for (const [ing, amount] of recipe.ingredients) {
    if (RECIPE_BY_NAME.has(ing)) {
      const sub = recipeCost(ing, prices, [...seen, name]);
      if (sub.cost != null) {
        sum += sub.cost * amount;
        priced = true;
      }
      if(sub.cost==null&&!sub.missing.length)missing.push(ing);
      for (const m of sub.missing) if (!missing.includes(m)) missing.push(m);
    } else {
      const unit = prices[ing] ?? null;
      if (unit == null) {
        if (!missing.includes(ing)) missing.push(ing);
      } else {
        sum += unit * amount;
        priced = true;
      }
    }
  }
  return { cost: priced ? sum : null, missing };
}


// ── Бусты времени готовки (ранги — src/lib/skills.ts, сверено с boosts.ts) ──

export interface TimeBoosts {
  fastFeastsRank: 0 | 1 | 2 | 3; // Fire Pit + Kitchen: x0.9/0.85/0.8
  frostedCakesRank: 0 | 1 | 2 | 3; // Cakes: x0.9/0.8/0.7
  oilFilled: boolean; // масло залито в конкретное здание прямо сейчас
  swiftSizzleRank: 0 | 1 | 2 | 3; // ранг Swift Sizzle (масло, Fire Pit)
  turboFryRank: 0 | 1 | 2 | 3; // ранг Turbo Fry (масло, Kitchen)
  fryFrenzyRank: 0 | 1 | 2 | 3; // ранг Fry Frenzy (масло, Deli)
  lunasHat: boolean; // x0.5, все здания
  chefsCleaver: boolean; // x0.85, все здания
  factionMedallion: boolean; // x0.75, все здания
  totem: boolean; // Super Totem / Time Warp Totem, x0.5, все здания
  desertGnome: boolean; // x0.9, все здания
  legendaryShrine: boolean; // x0.5, временный, стакается с Boar Shrine
  boarShrine: boolean; // x0.8, временный, стакается с Legendary Shrine
  gourmetHourglass: boolean; // x0.5, временный
}

export const FAST_FEASTS_RANKS = [0.1, 0.15, 0.2];
export const FROSTED_CAKES_RANKS = [0.1, 0.2, 0.3];
// Базовый % (без скилла) + ранги по зданию — src/lib/skills.ts / cook.ts BUILDING_OIL_BOOSTS
export const OIL_BOOSTS: Record<Building, number[]> = {
  'Fire Pit': [0.2, 0.4, 0.45, 0.5], // Swift Sizzle
  Kitchen: [0.25, 0.5, 0.55, 0.6], // Turbo Fry
  Deli: [0.4, 0.6, 0.65, 0.7], // Fry Frenzy
  'Smoothie Shack': [0.3], // фиксированный, скилла нет
  Bakery: [0.35], // фиксированный, скилла нет
};

// Каждое здание с масляным скиллом читает свой отдельный ранг — Swift Sizzle,
// Turbo Fry и Fry Frenzy прокачиваются независимо друг от друга.
export function oilSkillRankFor(building: Building, b: TimeBoosts): number {
  if (building === 'Fire Pit') return b.swiftSizzleRank;
  if (building === 'Kitchen') return b.turboFryRank;
  if (building === 'Deli') return b.fryFrenzyRank;
  return 0;
}

export function timeMultiplier(recipe: Recipe, b: TimeBoosts): number {
  let mult = 1;
  if ((recipe.building === 'Fire Pit' || recipe.building === 'Kitchen') && b.fastFeastsRank > 0) {
    mult *= 1 - FAST_FEASTS_RANKS[b.fastFeastsRank - 1];
  }
  if (recipe.isCake && b.frostedCakesRank > 0) {
    mult *= 1 - FROSTED_CAKES_RANKS[b.frostedCakesRank - 1];
  }
  if (b.oilFilled) {
    const ranks = OIL_BOOSTS[recipe.building];
    const skillRank = oilSkillRankFor(recipe.building, b);
    const idx = ranks.length > 1 ? Math.min(skillRank, ranks.length - 1) : 0;
    mult *= 1 - ranks[idx];
  }
  if (b.lunasHat) mult *= 0.5;
  if (b.chefsCleaver) mult *= 0.85;
  if (b.factionMedallion) mult *= 0.75;
  if (b.totem) mult *= 0.5;
  if (b.desertGnome) mult *= 0.9;
  if (b.legendaryShrine) mult *= 0.5;
  if (b.boarShrine) mult *= 0.8;
  if (b.gourmetHourglass) mult *= 0.5;
  return mult;
}

// ── Бусты опыта (ранги — src/lib/skills.ts, сверено с boosts.ts) ──

export interface XpBoosts {
  munchingMasteryRank: 0 | 1 | 2 | 3; // все блюда: +5/+7.5/+10%
  juicyBoostRank: 0 | 1 | 2 | 3; // Smoothie Shack: +10/+20/+30%
  driveThroughDeliRank: 0 | 1 | 2 | 3; // Deli: +15/+20/+25%
  buzzworthyTreatsRank: 0 | 1 | 2 | 3; // блюда с мёдом: +10/+20/+30%
  fishyFeastRank: 0 | 1 | 2 | 3; // рыба (сырая/выдержанная): +20/+30/+40%
  goldenSpatula: boolean; // +10%, все блюда
  pan: boolean; // +25%, все блюда
  vip: boolean; // +10%, все блюда
  observatory: boolean; // +5%, все блюда
  blossombeard: boolean; // +10%, все блюда
  luminousAnglerfishTopper: boolean; // +50%, только рыба
  skillShrimpy: boolean; // +20%, только рыба
  factionPetRank: 0 | 1 | 2 | 3 | 4; // Faction Pet: ×1.1/1.2/1.3/1.5 (недели подряд 2–3 / 4–5 / 6–7 / 8+), все блюда и рыба
  grainGrinder: boolean; // +20%, торты
  swissWhiskers: boolean; // +500 к блюдам с Cheese
  giantTruffle: boolean; // ×1.3 не-рыбным блюдам, ×1.6 Smoothie Shack/Deli (не стакается между собой)
  hungryHare: boolean; // ×2 к Fermented Carrots
}

export const FACTION_PET_MULTIPLIERS = [1.1, 1.2, 1.3, 1.5];
export const MUNCHING_MASTERY_RANKS = [0.05, 0.075, 0.1];
export const JUICY_BOOST_RANKS = [0.1, 0.2, 0.3];
export const DRIVE_THROUGH_DELI_RANKS = [0.15, 0.2, 0.25];
export const BUZZWORTHY_TREATS_RANKS = [0.1, 0.2, 0.3];
export const FISHY_FEAST_RANKS = [0.2, 0.3, 0.4];

// Бусты, общие для всех блюд и рыбы (Golden Spatula/Pan/VIP/Observatory/Blossombeard).
export function universalXpMultiplier(b: XpBoosts): number {
  let mult = 1;
  if (b.munchingMasteryRank > 0) mult *= 1 + MUNCHING_MASTERY_RANKS[b.munchingMasteryRank - 1];
  if (b.goldenSpatula) mult *= 1.1;
  if (b.pan) mult *= 1.25;
  if (b.vip) mult *= 1.1;
  if (b.observatory) mult *= 1.05;
  if (b.blossombeard) mult *= 1.1;
  if (b.factionPetRank > 0) mult *= FACTION_PET_MULTIPLIERS[b.factionPetRank - 1];
  return mult;
}

export function xpMultiplier(recipe: Recipe, b: XpBoosts): number {
  let mult = universalXpMultiplier(b);
  if (recipe.building === 'Smoothie Shack' && b.juicyBoostRank > 0) {
    mult *= 1 + JUICY_BOOST_RANKS[b.juicyBoostRank - 1];
  }
  if (recipe.building === 'Deli' && b.driveThroughDeliRank > 0) {
    mult *= 1 + DRIVE_THROUGH_DELI_RANKS[b.driveThroughDeliRank - 1];
  }
  if (recipe.isCake && b.grainGrinder) mult *= 1.2;
  if (recipe.isHoney && b.buzzworthyTreatsRank > 0) {
    mult *= 1 + BUZZWORTHY_TREATS_RANKS[b.buzzworthyTreatsRank - 1];
  }
  // Furikake Sprinkle/Surimi Rice Bowl/Creamy Crab Bite/Crimstone Infused Fish
  // Oil входят в FISH_CONSUMABLES в игре — получают те же бусты, что рыба.
  if (recipe.isFish) {
    if (b.fishyFeastRank > 0) mult *= 1 + FISHY_FEAST_RANKS[b.fishyFeastRank - 1];
    if (b.luminousAnglerfishTopper) mult *= 1.5;
    if (b.skillShrimpy) mult *= 1.2;
  } else if (b.giantTruffle) {
    // Giant Truffle: ×1.6 на еду Smoothie Shack и Deli, ×1.3 на прочую не-рыбную.
    mult *= recipe.building === 'Smoothie Shack' || recipe.building === 'Deli' ? 1.6 : 1.3;
  }
  if (b.hungryHare && recipe.name === 'Fermented Carrots') mult *= 2;
  return mult;
}

/** Блюдо с Cheese среди ингредиентов (игра: isFoodMadeWithCheese). */
export function isCheeseDish(recipe: Recipe): boolean {
  return recipe.ingredients.some(([name]) => name === 'Cheese');
}

/**
 * Опыт блюда с бустами (игра: getFoodExpBoost). Swiss Whiskers добавляет +500 к
 * блюдам с сыром после множителей, а Faction Pet умножает уже сумму.
 */
export function foodXp(recipe: Recipe, b: XpBoosts): number {
  const faction = b.factionPetRank > 0 ? FACTION_PET_MULTIPLIERS[b.factionPetRank - 1] : 1;
  const flat = b.swissWhiskers && isCheeseDish(recipe) ? 500 * faction : 0;
  return recipe.experience * xpMultiplier(recipe, b) + flat;
}

// Рыба (сырая и выдержанная) получает универсальные бусты + Fishy Feast +
// Luminous Anglerfish Topper + Skill Shrimpy (все — специфичны для FISH_CONSUMABLES).
export function fishXpMultiplier(b: XpBoosts): number {
  let mult = universalXpMultiplier(b);
  if (b.fishyFeastRank > 0) mult *= 1 + FISHY_FEAST_RANKS[b.fishyFeastRank - 1];
  if (b.luminousAnglerfishTopper) mult *= 1.5;
  if (b.skillShrimpy) mult *= 1.2;
  return mult;
}


export const NO_TIME_BOOSTS: TimeBoosts = {
  fastFeastsRank: 0,
  frostedCakesRank: 0,
  oilFilled: false,
  swiftSizzleRank: 0,
  turboFryRank: 0,
  fryFrenzyRank: 0,
  lunasHat: false,
  chefsCleaver: false,
  factionMedallion: false,
  totem: false,
  desertGnome: false,
  legendaryShrine: false,
  boarShrine: false,
  gourmetHourglass: false,
};

export const NO_XP_BOOSTS: XpBoosts = {
  munchingMasteryRank: 0,
  juicyBoostRank: 0,
  driveThroughDeliRank: 0,
  buzzworthyTreatsRank: 0,
  fishyFeastRank: 0,
  goldenSpatula: false,
  pan: false,
  vip: false,
  observatory: false,
  blossombeard: false,
  luminousAnglerfishTopper: false,
  skillShrimpy: false,
  factionPetRank: 0,
  grainGrinder: false,
  swissWhiskers: false,
  giantTruffle: false,
  hungryHare: false,
};

/**
 * Цены для расчёта блюд: floor маркета плюс рыбные наживки (Fish Flake, Fish
 * Stick, Fish Oil, Crab Stick), которых на маркете нет — по себестоимости из
 * рецепта (среднее по сезонам, без бустов рыбалки).
 */
export function withBaitPrices(
  marketPrices: Record<string, number | null>,
  coinRate: number | null | undefined,
): Record<string, number | null> {
  const merged = { ...marketPrices };
  const costs = baitCosts(marketPrices, coinRate, NO_FISHING_BOOSTS);
  for (const bait of BAITS) merged[bait] = averageBaitCost(costs[bait]);
  return merged;
}

/** Все названия предметов, чьи цены нужны для расчёта блюд (сырьё и инструменты наживок). */
export const FOOD_ALL_PRICE_NAMES: string[] = [...new Set([...FOOD_PRICE_NAMES, ...BAIT_PRICE_NAMES])];

/** Опыт сырой рыбы (базовый, без бустов). Выдержанная рыба и расчёт соления — в FoodCatalogTable. */
export const FISH_BASE_XP: Record<string, number> = {
  Anchovy: 80, 'Red Snapper': 100, Butterflyfish: 110, 'Sea Bass': 140, Blowfish: 170,
  'Olive Flounder': 180, Napoleanfish: 180, Tilapia: 190, Tuna: 200, 'Mahi Mahi': 200,
  'Blue Marlin': 200, 'Football fish': 200, Sunfish: 200, 'Sea Horse': 240, Halibut: 220,
  'Moray Eel': 220, 'Zebra Turkeyfish': 220, Oarfish: 220, Clownfish: 210, Surgeonfish: 210,
  Walleye: 210, Weakfish: 210, 'Horse Mackerel': 250, Squid: 250, Angelfish: 250, Porgy: 250,
  Muskellunge: 250, Cobia: 310, 'Rock Blackfish': 320, Trout: 330, Coelacanth: 410, Ray: 430,
  Parrotfish: 440, 'Barred Knifejaw': 580, 'Hammerhead shark': 750, 'Whale Shark': 1370,
  'Saw Shark': 1920, 'White Shark': 2000,
};

/** cook.ts getOilConsumption: base cooking seconds, not boosted duration. */
export const COOKING_DAILY_OIL:Record<Building,number>={'Fire Pit':1,Kitchen:5,'Smoothie Shack':8,Bakery:10,Deli:12};
export function cookingCostWithOil(base:RecipeCost,recipe:Recipe,oilFilled:boolean,oilPrice:number|null):RecipeCost{
 const amount=oilFilled?COOKING_DAILY_OIL[recipe.building]*recipe.cookingSeconds/86400:0;
 if(amount===0)return base;
 if(oilPrice===null)return {cost:base.cost,missing:[...new Set([...base.missing,'Oil'])]};
 return {cost:(base.cost??0)+amount*oilPrice,missing:base.missing};
}
