// Current game data: types/crops.ts, fruits.ts, seeds.ts; sampled 2026-12-26.
export type ProduceFamily='crop'|'fruit'|'greenhouse';
export type ProduceDef={name:string;seed:string;family:ProduceFamily;hours:number;seedPrice:number;level:number;season:string[];limited?:'chapter'|'moon'};
export const PRODUCE:ProduceDef[]=[
  {
    "name": "Sunflower",
    "seed": "Sunflower Seed",
    "family": "crop",
    "hours": 0.016666666666666666,
    "seedPrice": 0.01,
    "level": 1,
    "season": [
      "spring",
      "summer"
    ]
  },
  {
    "name": "Potato",
    "seed": "Potato Seed",
    "family": "crop",
    "hours": 0.08333333333333333,
    "seedPrice": 0.1,
    "level": 1,
    "season": [
      "summer",
      "autumn",
      "winter"
    ]
  },
  {
    "name": "Rhubarb",
    "seed": "Rhubarb Seed",
    "family": "crop",
    "hours": 0.16666666666666666,
    "seedPrice": 0.15,
    "level": 1,
    "season": [
      "spring"
    ]
  },
  {
    "name": "Pumpkin",
    "seed": "Pumpkin Seed",
    "family": "crop",
    "hours": 0.5,
    "seedPrice": 0.2,
    "level": 2,
    "season": [
      "autumn"
    ]
  },
  {
    "name": "Zucchini",
    "seed": "Zucchini Seed",
    "family": "crop",
    "hours": 0.5,
    "seedPrice": 0.2,
    "level": 2,
    "season": [
      "summer"
    ]
  },
  {
    "name": "Carrot",
    "seed": "Carrot Seed",
    "family": "crop",
    "hours": 1,
    "seedPrice": 0.5,
    "level": 2,
    "season": [
      "spring",
      "autumn"
    ]
  },
  {
    "name": "Yam",
    "seed": "Yam Seed",
    "family": "crop",
    "hours": 1,
    "seedPrice": 0.5,
    "level": 2,
    "season": [
      "autumn"
    ]
  },
  {
    "name": "Cabbage",
    "seed": "Cabbage Seed",
    "family": "crop",
    "hours": 2,
    "seedPrice": 1,
    "level": 3,
    "season": [
      "spring",
      "winter"
    ]
  },
  {
    "name": "Broccoli",
    "seed": "Broccoli Seed",
    "family": "crop",
    "hours": 2,
    "seedPrice": 1,
    "level": 3,
    "season": [
      "autumn"
    ]
  },
  {
    "name": "Soybean",
    "seed": "Soybean Seed",
    "family": "crop",
    "hours": 3,
    "seedPrice": 1.5,
    "level": 3,
    "season": [
      "spring",
      "autumn"
    ]
  },
  {
    "name": "Beetroot",
    "seed": "Beetroot Seed",
    "family": "crop",
    "hours": 4,
    "seedPrice": 2,
    "level": 3,
    "season": [
      "summer",
      "winter"
    ]
  },
  {
    "name": "Pepper",
    "seed": "Pepper Seed",
    "family": "crop",
    "hours": 4,
    "seedPrice": 2,
    "level": 3,
    "season": [
      "summer"
    ]
  },
  {
    "name": "Cauliflower",
    "seed": "Cauliflower Seed",
    "family": "crop",
    "hours": 8,
    "seedPrice": 3,
    "level": 4,
    "season": [
      "summer",
      "winter"
    ]
  },
  {
    "name": "Parsnip",
    "seed": "Parsnip Seed",
    "family": "crop",
    "hours": 12,
    "seedPrice": 5,
    "level": 4,
    "season": [
      "winter"
    ]
  },
  {
    "name": "Eggplant",
    "seed": "Eggplant Seed",
    "family": "crop",
    "hours": 16,
    "seedPrice": 6,
    "level": 5,
    "season": [
      "summer"
    ]
  },
  {
    "name": "Corn",
    "seed": "Corn Seed",
    "family": "crop",
    "hours": 20,
    "seedPrice": 7,
    "level": 5,
    "season": [
      "spring"
    ]
  },
  {
    "name": "Onion",
    "seed": "Onion Seed",
    "family": "crop",
    "hours": 20,
    "seedPrice": 7,
    "level": 5,
    "season": [
      "winter"
    ]
  },
  {
    "name": "Radish",
    "seed": "Radish Seed",
    "family": "crop",
    "hours": 24,
    "seedPrice": 7,
    "level": 5,
    "season": [
      "summer"
    ]
  },
  {
    "name": "Wheat",
    "seed": "Wheat Seed",
    "family": "crop",
    "hours": 24,
    "seedPrice": 5,
    "level": 5,
    "season": [
      "spring",
      "summer",
      "autumn",
      "winter"
    ]
  },
  {
    "name": "Turnip",
    "seed": "Turnip Seed",
    "family": "crop",
    "hours": 24,
    "seedPrice": 5,
    "level": 6,
    "season": [
      "winter"
    ]
  },
  {
    "name": "Kale",
    "seed": "Kale Seed",
    "family": "crop",
    "hours": 36,
    "seedPrice": 7,
    "level": 7,
    "season": [
      "spring",
      "winter"
    ]
  },
  {
    "name": "Artichoke",
    "seed": "Artichoke Seed",
    "family": "crop",
    "hours": 36,
    "seedPrice": 7,
    "level": 8,
    "season": [
      "autumn"
    ]
  },
  {
    "name": "Barley",
    "seed": "Barley Seed",
    "family": "crop",
    "hours": 48,
    "seedPrice": 10,
    "level": 14,
    "season": [
      "spring",
      "autumn"
    ]
  },
  {
    "name": "Saltwort",
    "seed": "Saltwort Seed",
    "family": "crop",
    "hours": 12,
    "seedPrice": 10,
    "level": 1,
    "season": [],
    "limited": "chapter"
  },
  {
    "name": "Crystal Leaf",
    "seed": "Crystal Leaf Seed",
    "family": "crop",
    "hours": 24,
    "seedPrice": 10,
    "level": 1,
    "season": [],
    "limited": "chapter"
  },
  {
    "name": "Tomato",
    "seed": "Tomato Seed",
    "family": "fruit",
    "hours": 2,
    "seedPrice": 5,
    "level": 13,
    "season": [
      "spring",
      "autumn"
    ]
  },
  {
    "name": "Lemon",
    "seed": "Lemon Seed",
    "family": "fruit",
    "hours": 4,
    "seedPrice": 15,
    "level": 12,
    "season": [
      "summer",
      "winter"
    ]
  },
  {
    "name": "Blueberry",
    "seed": "Blueberry Seed",
    "family": "fruit",
    "hours": 6,
    "seedPrice": 30,
    "level": 13,
    "season": [
      "spring",
      "winter"
    ]
  },
  {
    "name": "Orange",
    "seed": "Orange Seed",
    "family": "fruit",
    "hours": 8,
    "seedPrice": 50,
    "level": 14,
    "season": [
      "spring",
      "summer"
    ]
  },
  {
    "name": "Apple",
    "seed": "Apple Seed",
    "family": "fruit",
    "hours": 12,
    "seedPrice": 70,
    "level": 15,
    "season": [
      "autumn",
      "winter"
    ]
  },
  {
    "name": "Banana",
    "seed": "Banana Plant",
    "family": "fruit",
    "hours": 12,
    "seedPrice": 70,
    "level": 16,
    "season": [
      "summer",
      "autumn"
    ]
  },
  {
    "name": "Celestine",
    "seed": "Celestine Seed",
    "family": "fruit",
    "hours": 6,
    "seedPrice": 300,
    "level": 12,
    "season": [],
    "limited": "moon"
  },
  {
    "name": "Lunara",
    "seed": "Lunara Seed",
    "family": "fruit",
    "hours": 12,
    "seedPrice": 750,
    "level": 12,
    "season": [],
    "limited": "moon"
  },
  {
    "name": "Duskberry",
    "seed": "Duskberry Seed",
    "family": "fruit",
    "hours": 24,
    "seedPrice": 1250,
    "level": 12,
    "season": [],
    "limited": "moon"
  },
  {
    "name": "Rice",
    "seed": "Rice Seed",
    "family": "greenhouse",
    "hours": 32,
    "seedPrice": 240,
    "level": 40,
    "season": [
      "spring",
      "summer",
      "autumn",
      "winter"
    ]
  },
  {
    "name": "Olive",
    "seed": "Olive Seed",
    "family": "greenhouse",
    "hours": 44,
    "seedPrice": 320,
    "level": 40,
    "season": [
      "spring",
      "summer",
      "autumn",
      "winter"
    ]
  },
  {
    "name": "Grape",
    "seed": "Grape Seed",
    "family": "greenhouse",
    "hours": 12,
    "seedPrice": 160,
    "level": 40,
    "season": [
      "spring",
      "summer",
      "autumn",
      "winter"
    ]
  }
];
export const PRODUCE_BY_NAME=new Map(PRODUCE.map(r=>[r.name,r]));
export const baseGrowMs=(name:string)=>{const r=PRODUCE_BY_NAME.get(name);return r?r.hours*3600000:undefined;};
