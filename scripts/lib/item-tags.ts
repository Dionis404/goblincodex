/**
 * getItemTags.ts
 * Tags an sfl_items row by what kind of placeable it is.
 *
 * Name lists below are copied from the sunflower-land source (cloned via
 * `npm run sfl:clone`), not derived from any `category` field — none exists
 * for collectibles/wearables there:
 *   - NODE_NAMES   <- RESOURCES keys in src/features/game/types/resources.ts
 *   - MONUMENT_NAMES <- HelpLimitMonumentName | MegastoreMonumentName in
 *                       src/features/game/types/monuments.ts (true permanent
 *                       decorations, no consumable reward)
 *   - VILLAGE_PROJECT_NAMES <- VillageProjectName in monuments.ts (Big
 *                       Orange/Apple/Banana + Cooking Pots: friend-help
 *                       objectives that pay out via REWARD_ITEMS once, not
 *                       monuments despite sharing WorkbenchMonumentName's
 *                       TS union with the two real Help Limit monuments)
 *   - BUILDING_NAMES <- BuildingName union in src/features/game/types/buildings.ts
 *   - SHRINE_NAMES <- PetShrineName in src/features/game/types/pets.ts, plus
 *                     "Obsidian Shrine" (petShop.ts's PetShopItemName treats
 *                     it the same as the named shrines, though it's outside
 *                     the PetShrineName union itself)
 *
 * No tradable/non-tradable tag: the source has no tradability flag for
 * collectibles/wearables (TRADE_LIMITS in actions/tradeLimits.ts only covers
 * fungible commodities like crops/wood/stone, not NFT items), so it's omitted
 * rather than guessed.
 */

import { originTags } from "../../src/lib/item-origins";
import { extractNamedBlock } from "./sprite-map";

// SFL stores these as flat, string-valued records. Ignore undefined releases.
function stringEntries(source: string, key: string) {
  const block = extractNamedBlock(source, key);
  return Array.from(block.matchAll(/^\s*(?:"([^"]+)"|(\w+)):\s*"([^"]+)"/gm),
    ([, quoted, bare, value]) => [quoted ?? bare, value] as const);
}

export function parseCatalogTags(chapters: string, bumpkin: string) {
  const collectibles = new Map<string, Set<string>>();
  for (const [key, category] of [
    ["CHAPTER_TICKET_NAME", "ticket"],
    ["CHAPTER_RAFFLE_TICKET_NAME", "raffle-ticket"],
    ["CHAPTER_ARTEFACT_NAME", "artefact"],
  ]) {
    for (const [chapter, name] of stringEntries(chapters, key)) {
      // The same artefact can appear in several chapters.
      const tags = collectibles.get(name) ?? new Set<string>();
      tags.add(category);
      const tag = CHAPTER_BANNER_NAMES[chapter + " Banner"];
      if (tag) tags.add(tag);
      collectibles.set(name, tags);
    }
  }
  return { collectibles, slots: new Map(stringEntries(bumpkin, "BUMPKIN_ITEM_PART")) };
}

const NODE_NAMES = new Set([
  "Crop Plot",
  "Fruit Patch",
  "Gold Rock",
  "Pure Gold Rock",
  "Prime Gold Rock",
  "Iron Rock",
  "Refined Iron Rock",
  "Tempered Iron Rock",
  "Stone Rock",
  "Fused Stone Rock",
  "Reinforced Stone Rock",
  "Crimstone Rock",
  "Boulder",
  "Tree",
  "Ancient Tree",
  "Sacred Tree",
  "Beehive",
  "Flower Bed",
  "Sunstone Rock",
  "Oil Reserve",
  "Lava Pit",
]);

const MONUMENT_NAMES = new Set([
  // HelpLimitMonumentName
  "Farmer's Monument",
  "Miner's Monument",
  "Woodcutter's Monument",
  // MegastoreMonumentName
  "Teamwork Monument",
  "Cornucopia",
  "Poseidon's Throne",
  "Crystal Altar",
]);

const VILLAGE_PROJECT_NAMES = new Set([
  "Big Orange",
  "Big Apple",
  "Big Banana",
  "Basic Cooking Pot",
  "Expert Cooking Pot",
  "Advanced Cooking Pot",
]);

const BUILDING_NAMES = new Set([
  // Home tiers
  "Tent",
  "House",
  "Manor",
  "Mansion",
  // CookingBuildingName
  "Fire Pit",
  "Kitchen",
  "Bakery",
  "Deli",
  "Smoothie Shack",
  // ProcessingBuildingName + rest of BuildingName
  "Fish Market",
  "Town Center",
  "Market",
  "Workbench",
  "Water Well",
  "Hen House",
  "Toolshed",
  "Warehouse",
  "Compost Bin",
  "Turbo Composter",
  "Premium Composter",
  "Greenhouse",
  "Crop Machine",
  "Barn",
  "Crafting Box",
  "Pet House",
  "Aging Shed",
]);

const SHRINE_NAMES = new Set([
  "Fox Shrine",
  "Hound Shrine",
  "Boar Shrine",
  "Sparrow Shrine",
  "Toucan Shrine",
  "Collie Shrine",
  "Badger Shrine",
  "Stag Shrine",
  "Mole Shrine",
  "Bear Shrine",
  "Tortoise Shrine",
  "Moth Shrine",
  "Legendary Shrine",
  "Bantam Shrine",
  "Trading Shrine",
  "Obsidian Shrine",
]);

/** Chapter banners (`${ChapterName} Banner`) — chapter.ts CHAPTER_BANNERS, one per chapter. */
const CHAPTER_BANNER_NAMES: Record<string, string> = {
  "Solar Flare Banner": "chapter-solar-flare",
  "Dawn Breaker Banner": "chapter-dawn-breaker",
  "Witches' Eve Banner": "chapter-witches-eve",
  "Catch the Kraken Banner": "chapter-catch-the-kraken",
  "Spring Blossom Banner": "chapter-spring-blossom",
  "Clash of Factions Banner": "chapter-clash-of-factions",
  "Pharaoh's Treasure Banner": "chapter-pharaohs-treasure",
  "Bull Run Banner": "chapter-bull-run",
  "Winds of Change Banner": "chapter-winds-of-change",
  "Great Bloom Banner": "chapter-great-bloom",
  "Better Together Banner": "chapter-better-together",
  "Paw Prints Banner": "chapter-paw-prints",
  "Crabs and Traps Banner": "chapter-crabs-and-traps",
  "Salt Awakening Banner": "chapter-salt-awakening",
  "Ascension Age Banner": "chapter-ascension-age",
  "Cave Dwellers Banner": "chapter-cave-dwellers",
};

/**
 * Origin categories for items not tied to one specific chapter: recurring
 * NPC/event features (Blacksmiths, Pirate event, Treasure/Beach Bounty,
 * Potion House, Faction Shop) and one-off pre-chapter-system eras (Legacy,
 * the Goblin War event, the MOM event, the Traveling Salesman, quest
 * rewards). Source: craftables.ts (LegacyItem/BarnItem/MarketItem/
 * WarBanner/WarTentItem/MOMEventItem/TravelingSalesmanItem/QuestItem),
 * collectibles.ts (HeliosBlacksmithItem/GoblinBlacksmithItemName/
 * GoblinPirateItemName/TreasureCollectibleItem/PotionHouseItemName),
 * factionShop.ts (FactionShopCollectibleName/FactionShopWearableName,
 * excluding the shared HourglassType members already handled as
 * temporary-boost removals elsewhere).
 */
const ORIGIN_NAME_SETS: Record<string, Set<string>> = {
  legacy: new Set([
    // LegacyItem
    "Sunflower Statue", "Potato Statue", "Christmas Tree", "Gnome",
    "Sunflower Tombstone", "Sunflower Rock", "Fountain",
    "Woody the Beaver", "Apprentice Beaver", "Foreman Beaver", "Nyon Statue",
    "Homeless Tent", "Egg Basket", "Farmer Bath", "Mysterious Head",
    "Tunnel Mole", "Rocky the Mole", "Nugget", "Rock Golem",
    // BarnItem
    "Farm Cat", "Farm Dog", "Chicken Coop", "Gold Egg", "Easter Bunny", "Rooster",
    // MarketItem
    "Nancy", "Scarecrow", "Kuebiko", "Golden Cauliflower", "Mysterious Parsnip", "Carrot Sword",
  ]),
  "war-event": new Set([
    "Human War Banner", "Goblin War Banner",
    "Sunflower Amulet", "Carrot Amulet", "Beetroot Amulet", "Green Amulet",
    "Warrior Shirt", "Warrior Pants", "Warrior Helmet", "Sunflower Shield",
    "Skull Hat", "War Skull", "War Tombstone", "Undead Rooster",
  ]),
  "mom-event": new Set(["Engine Core", "Observatory"]),
  "traveling-salesman": new Set(["Wicker Man", "Golden Bonsai", "Victoria Sisters", "Christmas Bear"]),
  "quest-item": new Set(["Goblin Key", "Sunflower Key", "Ancient Goblin Sword", "Ancient Human Warhammer"]),
  "blacksmith-goblin": new Set(["Purple Trail", "Obie", "Mushroom House", "Maximus"]),
  "blacksmith-helios": new Set([
    "Immortal Pear", "Basic Scarecrow", "Bale", "Scary Mike", "Laurie the Chuckle Crow",
    "Iron Beetle", "Gold Beetle", "Fairy Circle", "Squirrel", "Macaw", "Butterfly", "Salt Sculpture",
  ]),
  "pirate-event": new Set([
    "Iron Idol", "Heart of Davy Jones", "Karkinos", "Emerald Turtle",
    "Tin Turtle", "Parasaur Skull", "Golden Bear Head",
  ]),
  "treasure": new Set(["Treasure Map", "Adrift Ark", "Castellan", "Sunlit Citadel", "Baobab Tree", "Camel"]),
  "potion-house": new Set(["Lab Grown Carrot", "Lab Grown Radish", "Lab Grown Pumpkin"]),
  "faction-shop": new Set([
    // Bumpkin faction
    "Bumpkin Throne", "Bumpkin Charm Egg", "Sapphire Bumpkin Goblet", "Bumpkin Bunting",
    "Bumpkin Candles", "Bumpkin Left Wall Sconce", "Bumpkin Right Wall Sconce", "Bumpkin Faction Rug",
    "Bumpkin Armor", "Bumpkin Helmet", "Bumpkin Sword", "Bumpkin Pants", "Bumpkin Sabatons",
    "Bumpkin Crown", "Bumpkin Shield", "Bumpkin Quiver", "Bumpkin Medallion",
    // Goblin faction
    "Goblin Throne", "Goblin Mischief Egg", "Emerald Goblin Goblet", "Goblin Bunting",
    "Goblin Candles", "Goblin Left Wall Sconce", "Goblin Right Wall Sconce", "Goblin Faction Rug",
    "Goblin Armor", "Goblin Helmet", "Goblin Pants", "Goblin Sabatons", "Goblin Axe",
    "Goblin Crown", "Goblin Shield", "Goblin Quiver", "Goblin Medallion",
    // Sunflorian faction
    "Sunflorian Throne", "Golden Sunflorian Egg", "Opal Sunflorian Goblet", "Sunflorian Bunting",
    "Sunflorian Candles", "Sunflorian Left Wall Sconce", "Sunflorian Right Wall Sconce", "Sunflorian Faction Rug",
    "Sunflorian Armor", "Sunflorian Sword", "Sunflorian Helmet", "Sunflorian Pants", "Sunflorian Sabatons",
    "Sunflorian Crown", "Sunflorian Shield", "Sunflorian Quiver", "Sunflorian Medallion",
    // Nightshade faction
    "Nightshade Throne", "Nightshade Veil Egg", "Amethyst Nightshade Goblet", "Nightshade Bunting",
    "Nightshade Candles", "Nightshade Left Wall Sconce", "Nightshade Right Wall Sconce", "Nightshade Faction Rug",
    "Nightshade Armor", "Nightshade Helmet", "Nightshade Pants", "Nightshade Sabatons", "Nightshade Sword",
    "Nightshade Crown", "Nightshade Shield", "Nightshade Quiver", "Nightshade Medallion",
    // Shared
    "Golden Faction Goblet", "Ruby Faction Goblet", "Knight Gambit", "Royal Braids",
  ]),
  // Recurring yearly themed shops (halloweenShop.ts / minigameShop.ts) — a
  // different mechanic from numbered Chapters, these repeat every year with
  // (mostly) the same items. Shared reward tokens common to every event
  // (Super Totem, Treasure Key, Rare Key, Luxury Key) are deliberately left
  // untagged here since they aren't specific to any one event.
  "event-easter": new Set([
    "White Tunnel Bunny", "White Bunny Lantern", "Orange Tunnel Bunny", "Orange Bunny Lantern", "Carrot House",
    "Bunny Pants", "Handheld Bunny", "Carrot Pitchfork", "Bunny Mask", "Easter Apron",
  ]),
  "event-festival-of-colors": new Set([
    "Floating Toy", "Paint Buckets", "Rainbow Well", "Rainbow Flower", "Pony Toy",
    "Red Slime Balloon", "Blue Slime Balloon",
    "Paint Splattered Hair", "Paint Splattered Shirt", "Paint Splattered Overalls",
    "Paint Spray Can", "Slime Hat", "Slime Wings", "Slime Aura",
  ]),
  "event-halloween": new Set([
    "Cerberus", "Witch's Cauldron", "Raveyard", "Haunted House", "Mimic Egg", "Haunted Tomb",
    "Guillotine", "Vampire Coffin",
    "Moonseeker Potion", "Frizzy Bob Cut", "Two-toned Layered", "Halloween Deathscythe",
    "Moonseeker Hand Puppet", "Sweet Devil Horns", "Trick and Treat", "Jack O'Sweets",
    "Frank Onesie", "Research Uniform", "Sweet Devil Dress", "Underworld Stimpack",
    "Sweet Devil Wings", "Wisp Aura",
  ]),
  "event-holiday": new Set([
    "Festive Tree", "Holiday Decorative Totem", "Red Holiday Ornament", "Green Holiday Ornament",
    "Gift Turtle", "Red Nose Reindeer", "Tuxedo Claus", "Winter Alpaca", "Penguin Surprise",
    "Frozen Meat", "Ho Ho oh oh…",
    "Comfy Xmas Sweater", "Comfy Xmas Pants", "Candy Halbred", "Xmas Top Hat", "Reindeer Mask",
    "Snowman Mask", "Cool Glasses", "Cookie Shield", "Holiday Feast Background",
    "Cozy Reindeer Onesie", "Diamond Snow Aura",
  ]),
  "event-april-fools": new Set([
    "Teeth Toy", "Fake Treasure", "Fake Mouse", "Pet Tree", "Definitely not a Flower",
    "Neon Noiz Jacket", "404 Chic Top", "Neon Noiz Pants", "404 Chic Skirt", "Admin Fools Tools",
    "Neon Noiz Shoes", "404 Chic Boots", "Aether Specs", "Faulty Barrier Background",
    "Cardboard Wings", "Glitch Aura",
  ]),
};

/** Tag a catalog item by what kind of placeable it is (node / monument / village-project / building / shrine), plus chapter-of-origin / event-origin tags where the source still has that data. */
export function getItemTags(itemName: string, itemType: string, catalog?: ReturnType<typeof parseCatalogTags>): string[] {
  const tags = originTags(itemType, itemName);
  if (itemType === "wearable") {
    const slot = catalog?.slots.get(itemName);
    if (slot) tags.push("slot:" + slot);
  } else if (itemType === "collectible") {
    tags.push(...(catalog?.collectibles.get(itemName) ?? []));
    if (CHAPTER_BANNER_NAMES[itemName]) tags.push("banner");
  }
  if (NODE_NAMES.has(itemName)) tags.push("node");
  if (MONUMENT_NAMES.has(itemName)) tags.push("monument");
  if (VILLAGE_PROJECT_NAMES.has(itemName)) tags.push("village-project");
  if (BUILDING_NAMES.has(itemName)) tags.push("building");
  if (SHRINE_NAMES.has(itemName)) tags.push("shrine");

  for (const [origin, names] of Object.entries(ORIGIN_NAME_SETS)) {
    if (names.has(itemName)) tags.push(origin);
  }

  return [...new Set(tags)];
}
