// Game constants checked against SFL 42fd202dab6393b59f44de6591e7e77efa107cd7
// features/game/types/pets.ts: PET_REQUEST_FOOD_XP, PET_CATEGORIES, PET_RESOURCES.
export type PetFoodTier='easy'|'medium'|'hard';
export const PET_FOOD_XP:Record<PetFoodTier,Record<string,number>>={
  "easy": {
    "Mashed Potato": 10,
    "Rhubarb Tart": 10,
    "Pumpkin Soup": 10,
    "Reindeer Carrot": 15,
    "Bumpkin Broth": 20,
    "Popcorn": 30,
    "Sunflower Crunch": 15,
    "Roast Veggies": 25,
    "Club Sandwich": 25,
    "Fruit Salad": 30,
    "Cheese": 10,
    "Quick Juice": 20,
    "Carrot Juice": 30,
    "Purple Smoothie": 30
  },
  "medium": {
    "Boiled Eggs": 50,
    "Cabbers n Mash": 65,
    "Fried Tofu": 85,
    "Kale Stew": 85,
    "Cauliflower Burger": 65,
    "Bumpkin Salad": 70,
    "Goblin's Treat": 95,
    "Pancakes": 135,
    "Bumpkin ganoush": 135,
    "Tofu Scramble": 130,
    "Sunflower Cake": 95,
    "Cornbread": 105,
    "Pumpkin Cake": 105,
    "Potato Cake": 105,
    "Apple Pie": 110,
    "Orange Cake": 115,
    "Carrot Cake": 115,
    "Fermented Carrots": 65,
    "Blueberry Jam": 95,
    "Sauerkraut": 95,
    "Fancy Fries": 130,
    "Orange Juice": 80,
    "Apple Juice": 95,
    "Power Smoothie": 115,
    "Bumpkin Detox": 130,
    "Sour Shake": 130
  },
  "hard": {
    "Kale Omelette": 175,
    "Rice Bun": 255,
    "Antipasto": 275,
    "Pizza Margherita": 515,
    "Bumpkin Roast": 250,
    "Goblin Brunch": 250,
    "Steamed Red Rice": 275,
    "Caprese Salad": 385,
    "Spaghetti al Limone": 515,
    "Cabbage Cake": 150,
    "Wheat Cake": 165,
    "Cauliflower Cake": 170,
    "Radish Cake": 175,
    "Beetroot Cake": 175,
    "Parsnip Cake": 180,
    "Eggplant Cake": 185,
    "Honey Cake": 315,
    "Lemon Cheesecake": 515,
    "Blue Cheese": 385,
    "Honey Cheddar": 515,
    "Banana Blast": 175,
    "Grape Juice": 285,
    "Slow Juice": 430,
    "The Lot": 195,
    "Ember-Roasted Truffle Potatoes": 160,
    "Truffle Cake": 515,
    "Creamy Truffle Risotto": 515
  }
};
export const PET_FETCH_COSTS={'Acorn':100,'Ruffroot':200,'Chewed Bone':200,'Heart leaf':200,'Frost Pebble':200,'Wild Grass':200,'Ribbon':200,'Dewberry':200,'Fossil Shell':300,'Moonfur':1000} as const;
export type PetResource=keyof typeof PET_FETCH_COSTS;
export const PET_BREEDS:Record<string,PetResource[]>={Dog:['Chewed Bone','Ribbon'],Cat:['Ribbon','Heart leaf'],Owl:['Heart leaf','Dewberry'],Horse:['Ruffroot','Wild Grass'],Bull:['Wild Grass','Frost Pebble'],Hamster:['Dewberry','Chewed Bone'],Penguin:['Frost Pebble','Ruffroot'],Dragon:['Frost Pebble','Chewed Bone','Ruffroot'],Ram:['Ribbon','Ruffroot','Heart leaf'],Phoenix:['Heart leaf','Wild Grass','Chewed Bone'],Griffin:['Ruffroot','Dewberry','Wild Grass'],Warthog:['Wild Grass','Frost Pebble','Ribbon'],Wolf:['Chewed Bone','Ribbon','Dewberry'],Bear:['Dewberry','Heart leaf','Frost Pebble']};
export const COMMON_PET_BREED:Record<string,string>={Barkley:'Dog',Biscuit:'Dog',Cloudy:'Dog',Meowchi:'Cat',Butters:'Cat',Smokey:'Cat',Twizzle:'Owl',Flicker:'Owl',Pippin:'Owl',Burro:'Horse',Pinto:'Horse',Roan:'Horse',Stallion:'Horse',Mudhorn:'Bull',Bison:'Bull',Oxen:'Bull',Nibbles:'Hamster',Peanuts:'Hamster',Waddles:'Penguin',Pip:'Penguin',Skipper:'Penguin',Ramsey:'Ram'};
