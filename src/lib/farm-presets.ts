/** Adapt the sanitized snapshot into the EXISTING calculator parameter types.
 * Never infer a boost from ownership of a wearable. Only permanent placed
 * collectibles, equipped wearables (including helpers), and ranked skills.
 * Conditions such as full moon, oil in one building, charged monuments,
 * consumables and hypothetical targets are left for the player's controls.
 */
import type { FarmCalculatorSnapshot } from './farm-calculator-data';
import { NO_TOOL_BOOSTS,NO_OIL_BOOSTS,type ToolBoosts,type OilBoosts,type SkillRank } from './toolCosts';
import { NO_ANIMAL_BOOSTS,ITEM_BOOSTS,BUD_AURA,type AnimalBoosts,type BudAura,type SkillName } from './animals';
import { ANIMAL_SKILL_EFFECTS } from './animalData.generated';
import { NO_COMPOSTER_BOOSTS,type ComposterBoosts } from './composter';
import { NO_AGING_BOOSTS,type AgingBoosts } from './fermentation';
import { NO_FISHING_BOOSTS,type FishingBoosts } from './fishYield';
import { NO_TIME_BOOSTS,NO_XP_BOOSTS,type TimeBoosts,type XpBoosts } from './food';
import { NO_EXPANSION_BOOSTS,type ExpansionBoosts } from './expansions';
import { NO_COIN_SELL_BOOSTS,type CoinSellBoosts } from './coinRate';
import { NO_CRUSTACEAN_BOOSTS,type CrustaceanBoosts } from './crustaceans';
import { NO_FLOWER_BOOSTS,type FlowerBoosts } from './flowers';
export function farmRank(s:FarmCalculatorSnapshot,name:string):SkillRank {
 const n=s.skills[name];return n===1||n===2||n===3?n:0;
}
const active=(s:FarmCalculatorSnapshot,name:string)=>s.placed.includes(name)||s.equipped.includes(name);
const rank=(s:FarmCalculatorSnapshot)=>(name:string)=>farmRank(s,name);
const has=(s:FarmCalculatorSnapshot)=>(name:string)=>active(s,name);
const badge=(s:FarmCalculatorSnapshot,name:string)=>s.badges.includes(name);
export function toolsFromFarm(s:FarmCalculatorSnapshot):ToolBoosts{
 const r=rank(s);
 return {...NO_TOOL_BOOSTS,fellersDiscount:r("Feller's Discount"),frugalMiner:r('Frugal Miner'),reelDeal:r('Reel Deal'),cheapRakes:r('Cheap Rakes'),oilRig:r('Oil Rig'),artist:badge(s,'Artist'),saltSculpture:s.saltSculptureLevel>=4};
}
export function oilFromFarm(s:FarmCalculatorSnapshot):OilBoosts{
 const a=has(s);
 return {...NO_OIL_BOOSTS,oilCan:a('Oil Can'),oilOveralls:a('Oil Overalls'),oilGallon:a('Oil Gallon'),knightChicken:a('Knight Chicken'),battleFish:a('Battle Fish'),oilExtraction:farmRank(s,'Oil Extraction'),infernalDrill:a('Infernal Drill')};
}
export function coinsFromFarm(s:FarmCalculatorSnapshot):CoinSellBoosts{return {...NO_COIN_SELL_BOOSTS,coinSwindler:farmRank(s,'Coin Swindler'),greenThumbLegacy:badge(s,'Green Thumb')};}
export function animalsFromFarm(s:FarmCalculatorSnapshot):AnimalBoosts{
 const items=Object.fromEntries(ITEM_BOOSTS.filter(b=>!b.temporary&&(['Barn Manager','Wrangler'].includes(b.name)?badge(s,b.name):active(s,b.name))).map(b=>[b.name,true]));
 const skills=Object.fromEntries(Object.keys(ANIMAL_SKILL_EFFECTS).filter(n=>farmRank(s,n)>0).map(n=>[n,farmRank(s,n)])) as Partial<Record<SkillName,SkillRank>>;
 const budCandidates=s.buds.map(b=>({retreat:b.type==='Retreat',eggHead:b.stem==='Egg Head',aura:(Object.hasOwn(BUD_AURA,b.aura)?b.aura:'none') as BudAura}));
 const yieldFor=(b:typeof budCandidates[number],egg:boolean)=>BUD_AURA[b.aura]*((b.retreat?.2:0)+(egg&&b.eggHead?.2:0));
 const best=budCandidates.slice().sort((a,b)=>yieldFor(b,true)-yieldFor(a,true))[0];
 const importedBudYields={egg:Math.max(0,...budCandidates.map(b=>yieldFor(b,true))),other:Math.max(0,...budCandidates.map(b=>yieldFor(b,false)))};
 return {...NO_ANIMAL_BOOSTS,items,skills,baleEconomy:farmRank(s,'Bale Economy')>0,bud:best??NO_ANIMAL_BOOSTS.bud,importedBudYields:best?importedBudYields:undefined};
}
export function compostFromFarm(s:FarmCalculatorSnapshot):ComposterBoosts{
 const a=has(s),r=rank(s);
 return {...NO_COMPOSTER_BOOSTS,turdTopper:a('Turd Topper'),bucketOWorms:a("Bucket O' Worms"),sawFish:a('Saw Fish'),deepSeaSlug:a('Deep Sea Slug'),soilKrabby:a('Soil Krabby'),strawHouse:a('Straw House'),efficientBin:r('Efficient Bin'),turboCharged:r('Turbo Charged'),premiumWorms:r('Premium Worms'),compostingRevamp:r('Composting Revamp'),wormyTreat:r('Wormy Treat'),compostingOverhaul:r('Composting Overhaul'),swiftDecomposer:r('Swift Decomposer'),featheryBusiness:r('Feathery Business'),compostingBonanza:r('Composting Bonanza')};
}
export function agingFromFarm(s:FarmCalculatorSnapshot):AgingBoosts{
 const a=has(s),r=rank(s);
 return {...NO_AGING_BOOSTS,ager:r('Ager'),refiner:r('Refiner'),bacalhau:r('Bacalhau'),astrolabe:a('Astrolabe'),saltBottleOnesie:a('Salt Bottle Onesie')};
}
export function fishingFromFarm(s:FarmCalculatorSnapshot):FishingBoosts{
 const a=has(s),r=rank(s);
 return {...NO_FISHING_BOOSTS,ancientRod:a('Ancient Rod'),artist:badge(s,'Artist'),reelDeal:r('Reel Deal'),walrus:a('Walrus'),alba:a('Alba'),sunflowerRod:a('Sunflower Rod'),trident:a('Trident'),otty:a('Otty the Otter'),fishyChance:r('Fishy Chance'),fishyRoll:r('Fishy Roll'),fishyGamble:r('Fishy Gamble'),pinkDolphin:a('Pink Dolphin'),jellyfish:a('Jellyfish'),poseidon:a('Poseidon'),superStar:a('Super Star')};
}
export function crustaceansFromFarm(s:FarmCalculatorSnapshot):CrustaceanBoosts{
 const a=has(s);
 return {...NO_CRUSTACEAN_BOOSTS,royalCrabPot:a('Royal Crab Pot'),artist:badge(s,'Artist'),speedTrap:a('Speed Trap'),crabHouse:a('Crab House'),pistolShrimp:a('Pistol Shrimp')};
}
export function flowersFromFarm(s:FarmCalculatorSnapshot):FlowerBoosts{
 const a=has(s),r=rank(s);
 return {...NO_FLOWER_BOOSTS,butterfly:a('Butterfly'),hummingBird:a('Humming Bird'),chicory:a('Chicory'),desertRose:a('Desert Rose'),saltCrystalFlower:a('Salt Crystal Flower'),petalledPerk:r('Petalled Perk'),hungryCaterpillar:a('Hungry Caterpillar'),kuebiko:a('Kuebiko'),artist:badge(s,'Artist'),flowerSale:r('Flower Sale'),flowerFox:a('Flower Fox'),bloomingBoost:r('Blooming Boost'),flowerPower:r('Flower Power'),floweryAbode:r('Flowery Abode')};
}
export function cookingFromFarm(s:FarmCalculatorSnapshot):TimeBoosts{
 const a=has(s),r=rank(s);
 const faction:Record<string,string>={bumpkins:'Bumpkin',goblins:'Goblin',nightshades:'Nightshade',sunflorians:'Sunflorian'};
 return {...NO_TIME_BOOSTS,fastFeastsRank:r('Fast Feasts'),frostedCakesRank:r('Frosted Cakes'),swiftSizzleRank:r('Swift Sizzle'),turboFryRank:r('Turbo Fry'),fryFrenzyRank:r('Fry Frenzy'),lunasHat:a("Luna's Hat"),chefsCleaver:a("Master Chef's Cleaver"),factionMedallion:!!faction[s.faction]&&a(faction[s.faction]+' Medallion'),desertGnome:a('Desert Gnome')};
}
export function xpBoostsFromFarm(s:FarmCalculatorSnapshot):XpBoosts{
 const a=has(s),r=rank(s);
 return {...NO_XP_BOOSTS,munchingMasteryRank:r('Munching Mastery'),juicyBoostRank:r('Juicy Boost'),driveThroughDeliRank:r('Drive-Through Deli'),buzzworthyTreatsRank:r('Buzzworthy Treats'),fishyFeastRank:r('Fishy Feast'),goldenSpatula:a('Golden Spatula'),pan:a('Pan'),vip:s.vip,observatory:a('Observatory'),blossombeard:a('Blossombeard'),luminousAnglerfishTopper:a('Luminous Anglerfish Topper'),skillShrimpy:a('Skill Shrimpy'),grainGrinder:a('Grain Grinder'),swissWhiskers:a('Swiss Whiskers'),giantTruffle:a('Giant Truffle'),hungryHare:a('Hungry Hare')};
}
export function expansionFromFarm(s:FarmCalculatorSnapshot):ExpansionBoosts{
 const a=has(s);
 return {...NO_EXPANSION_BOOSTS,vip:s.vip,hammer:a("Grinx's Hammer"),brickHouse:a('Brick House'),stickHouse:a('Stick House'),herculesHat:a('Hercules Beetle Hat')};
}
export const skillsFromFarm=(s:FarmCalculatorSnapshot)=>({...s.skills});
export const blossomFromFarm=(s:FarmCalculatorSnapshot)=>farmRank(s,'Blossom Bonding');
export const marvelsFromFarm=(s:FarmCalculatorSnapshot)=>({navigationTable:active(s,'Navigation Table'),deepSeaHelm:active(s,'Deep Sea Helm'),fullMoon:false,guardian:false});
export const fishAgingFromFarm=(s:FarmCalculatorSnapshot)=>({speedy:farmRank(s,'Speedy Aging'),smoking:farmRank(s,'Fish Smoking'),sculpture:s.saltSculptureLevel>=5?5:s.saltSculptureLevel>=2?2:0,trap:active(s,'Fish Trap'),vase:active(s,'Winged Vase')});
export const primeChanceFromFarm=(s:FarmCalculatorSnapshot)=>({fishSmokingRank:farmRank(s,'Fish Smoking'),saltSculpture:s.saltSculptureLevel>=2,wingedVase:active(s,'Winged Vase')});
export function seasonFromFarm(s:FarmCalculatorSnapshot){const season=s.season.toLowerCase();return season==='spring'||season==='summer'||season==='autumn'||season==='winter'?season:null;}
