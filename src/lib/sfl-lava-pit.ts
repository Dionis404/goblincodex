/** Current game startLavaPit.ts and collectLavaPit.ts recipes/effects. */
interface LavaPitIngredient {
  name: string;
  amount: number;
  icon: string;
}

export interface LavaPitRecipe {
  id: 'autumn' | 'winter' | 'spring' | 'summer';
  season: string;
  items: LavaPitIngredient[];
}

export const LAVA_PIT_RECIPES: LavaPitRecipe[] = [
  {
    id: 'autumn',
    season: 'Осень',
    items: [
      { name: 'Artichoke', amount: 30, icon: '/sprites/crops/artichoke/crop.png' },
      { name: 'Broccoli', amount: 750, icon: '/sprites/crops/brocolli/crop.png' },
      { name: 'Yam', amount: 1000, icon: '/sprites/crops/yam/crop.png' },
      { name: 'Gold', amount: 5, icon: '/sprites/resources/gold_ore.png' },
      { name: 'Crimstone', amount: 6, icon: '/sprites/resources/crimstone.png' },
    ],
  },
  {
    id: 'winter',
    season: 'Зима',
    items: [
      { name: 'Merino Wool', amount: 150, icon: '/sprites/resources/animals/merino_wool.webp' },
      { name: 'Onion', amount: 400, icon: '/sprites/crops/onion/crop.png' },
      { name: 'Turnip', amount: 200, icon: '/sprites/crops/turnip/crop.png' },
      { name: 'Crimstone', amount: 5, icon: '/sprites/resources/crimstone.png' },
    ],
  },
  {
    id: 'spring',
    season: 'Весна',
    items: [
      { name: 'Celestine', amount: 2, icon: '/sprites/fruit/celestine/celestine.webp' },
      { name: 'Lunara', amount: 2, icon: '/sprites/fruit/lunara/lunara.webp' },
      { name: 'Duskberry', amount: 2, icon: '/sprites/fruit/duskberry/duskberry.webp' },
      { name: 'Rhubarb', amount: 2000, icon: '/sprites/crops/rhubarb/crop.png' },
      { name: 'Crimstone', amount: 10, icon: '/sprites/resources/crimstone.png' },
    ],
  },
  {
    id: 'summer',
    season: 'Лето',
    items: [
      { name: 'Oil', amount: 70, icon: '/sprites/resources/oil.webp' },
      { name: 'Pepper', amount: 750, icon: '/sprites/crops/pepper/crop.png' },
      { name: 'Zucchini', amount: 1000, icon: '/sprites/crops/zucchini/crop.png' },
      { name: 'Crimstone', amount: 4, icon: '/sprites/resources/crimstone.png' },
    ],
  },
];

export const LAVA_PIT_BOOSTS = [
  { id: 'swimwear', label: 'Lava Swimwear', icon: '/sprites/wearables/481.webp', hint: '−50% ресурсов', cost: 0.5, time: 1, yield: 0 },
  { id: 'necklace', label: 'Obsidian Necklace', icon: '/sprites/wearables/457.webp', hint: '−50% времени', cost: 1, time: 0.5, yield: 0 },
  { id: 'magma', label: 'Magma Stone', icon: '/sprites/sfts/magma_stone.webp', hint: '−15% времени, +0.15 выхода', cost: 1, time: 0.85, yield: 0.15 },
  { id: 'firefly', label: 'Firefly Aura', icon: '/sprites/wearables/607.webp', hint: '−20% времени, 5% мгновенная готовность', cost: 1, time: 0.8, yield: 0 },
  { id: 'macropinna', label: 'Macropinna', icon: '/sprites/sfts/macropinna.webp', hint: '+0.1 выхода', cost: 1, time: 1, yield: 0.1 },
  { id: 'turtle', label: 'Obsidian Turtle', icon: '/sprites/sfts/obsidian_turtle.webp', hint: '+0.5 выхода', cost: 1, time: 1, yield: 0.5 },
] as const;


export function lavaPitModel(season:string,items:string[]){
 const active=LAVA_PIT_BOOSTS.filter(b=>items.includes(b.label)),recipe=LAVA_PIT_RECIPES.find(r=>r.id===season);
 const costMult=active.reduce((a,b)=>a*b.cost,1),hours=72*active.reduce((a,b)=>a*b.time,1),output=1+active.reduce((a,b)=>a+b.yield,0);
 return {active,recipe,costMult,hours,output,instantPct:items.includes('Firefly Aura')?5:0,ingredients:Object.fromEntries((recipe?.items??[]).map(i=>[i.name,i.amount*costMult]))};
}

/** Alternative own-use valuation: the same period's entire output replaces market purchases. */
export function obsidianOwnUse(output:number,cost:number|null,buyPrice:number|null){
 const validOutput=Number.isFinite(output)&&output>=0;
 const validCost=cost!==null&&Number.isFinite(cost)&&cost>=0;
 const validPrice=buyPrice!==null&&Number.isFinite(buyPrice)&&buyPrice>=0;
 return {
   unitCost:validOutput&&output>0&&validCost?cost/output:null,
   buyPrice:validPrice?buyPrice:null,
   savings:validOutput&&output===0&&cost===0?0:validOutput&&validCost&&validPrice?output*buyPrice-cost:null,
 };
}
