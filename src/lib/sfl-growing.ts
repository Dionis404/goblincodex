import { SKILLS } from './skills';
import { BUD_BOOST_CATEGORIES,computeBudCategoryValue,budAuraMultiplier,type BudBoostTraits } from './budBoosts';
import { PRODUCE_BY_NAME,type ProduceDef } from './sfl-produce-data';
import type { FarmCalculatorSnapshot } from './farm-calculator-data';
export type MechanicSetup={items:string[];skills:Record<string,number>;badges:string[];buds:BudBoostTraits[];season:string;faction:string;sculpture:number;vip:boolean};
export const EMPTY_SETUP:MechanicSetup={items:[],skills:{},badges:[],buds:[],season:'winter',faction:'',sculpture:0,vip:false};
export const setupFromFarm=(s:FarmCalculatorSnapshot):MechanicSetup=>({items:[...new Set([...s.placed,...s.equipped])],skills:s.skills,badges:s.badges,buds:s.buds,season:s.season.toLowerCase(),faction:s.faction,sculpture:s.saltSculptureLevel,vip:s.vip});
const skills=new Map(SKILLS.map(s=>[s.name,s]));
export function mechanicRank(s:MechanicSetup,name:string):number{return Math.max(0,Math.min(skills.get(name)?.upgrade?.maxLevel??1,Math.floor(s.skills[name]??0)));}
export function mechanicSkill(s:MechanicSetup,name:string,field='ranks'):number {const r=mechanicRank(s,name);if(!r)return 0;const def=skills.get(name)?.upgrade?.effect as unknown as Record<string,unknown>|undefined;const vals=def?.[field];return Array.isArray(vals)&&typeof vals[r-1]==='number'?vals[r-1]:0;}
const has=(s:MechanicSetup,name:string)=>s.items.includes(name);
const fixed=(n:number)=>Number(n.toFixed(5));
const quiver:Record<string,string>={bumpkins:'Bumpkin Quiver',goblins:'Goblin Quiver',nightshades:'Nightshade Quiver',sunflorians:'Sunflorian Quiver'};
export type Effect={name:string;value:string;kind:'yield'|'chance'|'time'|'cost'|'oil'|'harvests'};
export const CROP_ITEMS=['Green Amulet','Golden Cauliflower','Easter Bunny','Victoria Sisters','Parsnip','Beetroot Amulet','Sunflower Amulet','Scarecrow','Kuebiko','Nancy','Lunar Calendar','Peeled Potato','Potent Potato','Stellar Sunflower','Radical Radish','Cabbage Boy','Cabbage Girl','Karkinos','Pablo The Bunny','Foliant','Purple Trail','Maximus','Eggplant Onesie','Giant Artichoke','Giant Yam','Tofu Mask','Corn Onesie','Corn Silk Hair','Sickle','Sheaf of Plenty','Giant Kale','Knowledge Crab','Blossom Ward','Frozen Heart','Infernal Pitchfork','Hoot','Poppy','Freya Fox','Lab Grown Carrot','Lab Grown Pumpkin','Lab Grown Radish','Soybliss','Giant Onion','Solflare Aegis',"Autumn's Embrace",'Duende Hat','Mysterious Parsnip','Carrot Amulet','Obie','Kernaldo','Red Pepper Onesie','Broccoli Hat','Giant Zucchini','Giant Turnip','Sunflower Shield','Ladybug Suit',...Object.values(quiver)];
export const CROP_SKILLS=['Strong Roots','Green Thumb','Young Farmer','Experienced Farmer','Old Farmer','Acre Farm','Hectare Farm','Golden Sunflower'];
export const FRUIT_ITEMS=['Lady Bug','Black Bearry','Moon Hair','Macaw','Camel Onesie','Fruit Picker Apron','Banana Amulet','Banana Chicken','Lemon Shark','Lemon Shield','Reveling Lemon','Tomato Bombard','Squirrel Monkey','Nana','Banana Onesie','Fruit Tune Box','Duende Hat','Lemon Tea Bath','Lemon Frog','Tomato Clown','Cannonball','Immortal Pear','Kuebiko',...Object.values(quiver)];
export const FRUIT_SKILLS=['Generous Orchard','Loyal Macaw','Fruitful Fumble','Fruitful Bounty','Zesty Vibes','Catchup','Long Pickings','Short Pickings','Pear Turbocharge','Fruity Heaven'];
export const GREENHOUSE_ITEMS=['Vinny','Grape Granny','Grape Pants','Olive Royalty Shirt','Olive Shield','Non La Hat','Rice Panda','Rice Shirt','Pharaoh Gnome','Antique Dress','Turbo Sprout',...CROP_ITEMS];
export const GREENHOUSE_SKILLS=['Greenhouse Gamble','Glass Room','Seeded Bounty','Greasy Plants','Slick Saver','Rice and Shine','Olive Express','Rice Rocket','Vine Velocity','Seedy Business',...CROP_SKILLS];
export type GrowScenario={fertiliser:string;localYield:number;localTimeFactor:number;extraCostFlower:number;manualBudYield:number|null;manualBudSpeed:number|null};
export const EMPTY_SCENARIO:GrowScenario={fertiliser:'none',localYield:0,localTimeFactor:1,extraCostFlower:0,manualBudYield:null,manualBudSpeed:null};
export type GrowModel={normal:number;expected:number;hours:number;seedPrice:number;seedsPerPlant:number;oil:number;harvestMin:number;harvestMax:number;harvestMean:number;goldPerHarvest:number;effects:Effect[]};
const category=(d:ProduceDef)=>d.family!=='crop'?'none':d.hours<=PRODUCE_BY_NAME.get('Pumpkin')!.hours?'basic':d.hours>=PRODUCE_BY_NAME.get('Eggplant')!.hours?'advanced':'medium';
const overnight=(d:ProduceDef)=>d.family==='crop'?d.hours>=PRODUCE_BY_NAME.get('Radish')!.hours:d.family==='greenhouse'&&d.name!=='Grape'&&d.hours>=24&&d.hours<=36;
const moon=(d:ProduceDef)=>d.limited==='moon';
function budYield(s:MechanicSetup,d:ProduceDef){
 if(d.family==='greenhouse'&&d.name!=='Grape')return Math.max(0,...s.buds.map(b=>b.stem==='3 Leaf Clover'?.5*budAuraMultiplier(b.aura):0));
 if(d.name==='Carrot') // Carrot is MEDIUM crop (1 hour), not basic!
  return Math.max(0,...s.buds.map(b=>budAuraMultiplier(b.aura)*((b.type==='Castle'?.3:0)+(b.stem==='3 Leaf Clover'?.5:b.stem==='Carrot Head'?.3:0))));
 const key=d.family==='fruit'||d.name==='Grape'?'fruit':d.name==='Sunflower'?'sunflower':category(d)+'-crop';
 const cat=BUD_BOOST_CATEGORIES.find(c=>c.key===key);return cat?Math.max(0,...s.buds.map(b=>computeBudCategoryValue(b,cat))):0;
}
function budSpeed(s:MechanicSetup){const cat=BUD_BOOST_CATEGORIES.find(c=>c.key==='crop-speed')!;return Math.min(1,...s.buds.map(b=>computeBudCategoryValue(b,cat)));}
export function growModel(d:ProduceDef,s:MechanicSetup,scenario:GrowScenario=EMPTY_SCENARIO,critical?:(name:string,probability:number)=>boolean):GrowModel{
 const effects:Effect[]=[];let normal=1,extra=0,hours=d.hours,price=d.seedPrice,seeds=1,oil=0,minHarvest=1,maxHarvest=1;
 const r=(name:string,field='ranks')=>mechanicSkill(s,name,field),a=(name:string)=>has(s,name),c=category(d),fruit=d.family==='fruit',green=d.family==='greenhouse',isGrape=d.name==='Grape',crop=!fruit&&!isGrape;
 const effect=(name:string,value:string,kind:Effect['kind'])=>effects.push({name,value,kind});
 const add=(name:string,v:number)=>{if(v){normal+=v;effect(name,(v>0?'+':'')+fixed(v),'yield');}};
 const mul=(name:string,v:number)=>{normal*=v;effect(name,'×'+v,'yield');};
 const chance=(name:string,p:number,amount:number,txt:string)=>{if(p){if(critical){if(critical(name,p)){normal+=amount;effect(name,'Сработало '+txt,'chance');}}else{extra+=p*amount/100;effect(name,fixed(p)+'% · '+txt,'chance');}}};
 const time=(name:string,m:number)=>{if(m&&m!==1){hours*=m;effect(name,'×'+fixed(m),'time');}};
 const cost=(name:string,m:number)=>{if(m!==1){price*=m;effect(name,m===0?'Бесплатно':'×'+fixed(m),'cost');}};
 const condAdd=(name:string,v:number)=>{if(a(name))add(name,v);};
 const condTime=(name:string,m:number)=>{if(a(name))time(name,m);};
 if(crop){
  const multipliers:Record<string,[string,number]>={Cauliflower:['Golden Cauliflower',2],Carrot:['Easter Bunny',1.2],Pumpkin:['Victoria Sisters',1.2],Parsnip:['Parsnip',1.2],Beetroot:['Beetroot Amulet',1.2],Sunflower:['Sunflower Amulet',1.1]};
  const m=multipliers[d.name];if(m&&a(m[0]))mul(...m);
  const scare=a('Kuebiko')?'Kuebiko':a('Scarecrow')?'Scarecrow':null;if(scare)mul(scare,1.2);
  if(s.badges.includes('Coder'))mul('Coder',1.2);
  if(a('Green Amulet'))chance('Green Amulet',10,normal*9,'×10 до добавок');
  const adds:Record<string,[string,number][]>={
   Carrot:[['Pablo The Bunny',.1],['Lab Grown Carrot',.2]],Kale:[['Foliant',.2],['Giant Kale',2]],Eggplant:[['Purple Trail',.2],['Maximus',1],['Eggplant Onesie',.1]],
   Artichoke:[['Giant Artichoke',2]],Yam:[['Giant Yam',.5]],Soybean:[['Tofu Mask',.1],['Soybliss',1]],Corn:[['Corn Onesie',.1],['Corn Silk Hair',2],['Poppy',.1]],
   Wheat:[['Sickle',2]],Barley:[['Sheaf of Plenty',2]],Pumpkin:[['Freya Fox',.5],['Lab Grown Pumpkin',.3]],Radish:[['Lab Grown Radish',.4]],Onion:[['Giant Onion',3]]
  };
  for(const [name,v] of adds[d.name]??[])condAdd(name,v);
  if(d.name==='Potato'){if(a('Peeled Potato'))chance('Peeled Potato',20,1,'+1');if(a('Potent Potato'))chance('Potent Potato',10/3,10,'+10');}
  if(d.name==='Sunflower'&&a('Stellar Sunflower'))chance('Stellar Sunflower',10/3,10,'+10');
  if(d.name==='Radish'&&a('Radical Radish'))chance('Radical Radish',10/3,10,'+10');
  if(d.name==='Cabbage'){if(a('Cabbage Boy')){add('Cabbage Boy',.25);condAdd('Cabbage Girl',.25);}else condAdd('Karkinos',.1);}
  if(!green){
   if(s.season==='spring'&&d.season.includes('spring'))condAdd('Blossom Ward',1);
   if(s.season==='winter'&&d.season.includes('winter'))condAdd('Frozen Heart',1);
   if(['Sprout Mix','Sproutroot Surprise'].includes(scenario.fertiliser)){add(scenario.fertiliser,.2);condAdd('Knowledge Crab',.2);}
  }
  condAdd('Infernal Pitchfork',3);
  if(overnight(d))condAdd('Hoot',.5);
  if(c==='basic')add('Young Farmer',r('Young Farmer'));
  if(c==='medium')add('Experienced Farmer',r('Experienced Farmer'));
  if(c==='advanced')add('Old Farmer',r('Old Farmer'));
  if(c==='advanced'){add('Acre Farm',r('Acre Farm','buff'));add('Hectare Farm',-r('Hectare Farm','debuff'));}
  if(c==='basic'||c==='medium'){add('Acre Farm',-r('Acre Farm','debuff'));add('Hectare Farm',r('Hectare Farm','buff'));}
  if(s.badges.includes('Seed Specialist'))time('Seed Specialist',.9);
  const crow=['Kuebiko','Scarecrow','Nancy'].find(a);if(crow)time(crow,.85);
  condTime('Lunar Calendar',.9);if(c==='advanced')time('Strong Roots',r('Strong Roots'));
  time('Bud (скорость)',scenario.manualBudSpeed??budSpeed(s));
  if(!green){
   if(s.season==='summer'&&d.season.includes('summer'))condTime('Solflare Aegis',.5);
   if(s.season==='autumn'&&d.season.includes('autumn'))condTime("Autumn's Embrace",.5);
   condTime('Duende Hat',.9);time('Green Thumb',r('Green Thumb'));
   const tm:Record<string,[string,number]>={Parsnip:['Mysterious Parsnip',.5],Carrot:['Carrot Amulet',.8],Cabbage:['Cabbage Girl',.5],Eggplant:['Obie',.75],Corn:['Kernaldo',.75],Pepper:['Red Pepper Onesie',.75],Broccoli:['Broccoli Hat',.5],Zucchini:['Giant Zucchini',.5],Turnip:['Giant Turnip',.5]};
   const t=tm[d.name];if(t)condTime(...t);
   if(['Rapid Root','Sproutroot Surprise'].includes(scenario.fertiliser))time(scenario.fertiliser,.5);
  }
 }else{
  if(fruit){
   chance('Generous Orchard',r('Generous Orchard'),1,'+1');
   if(a('Macaw'))add('Macaw / Loyal Macaw',r('Loyal Macaw')||.1);
   if(moon(d))condAdd('Moon Hair',.5);
   condAdd('Camel Onesie',.1);if(['Apple','Orange','Blueberry','Banana'].includes(d.name))condAdd('Fruit Picker Apron',.1);
   add('Fruitful Fumble',r('Fruitful Fumble'));
   add('Zesty Vibes',['Tomato','Lemon'].includes(d.name)?r('Zesty Vibes','buff'):-r('Zesty Vibes','debuff'));
   if(['Fruitful Blend','Turbofruit Mix'].includes(scenario.fertiliser))add(scenario.fertiliser,.1*(r('Fruitful Bounty')||1));
   const adds:Record<string,[string,number][]>= {Apple:[['Lady Bug',.25]],Blueberry:[['Black Bearry',1]],Banana:[['Banana Amulet',.5],['Banana Chicken',.1]],Lemon:[['Lemon Shark',.2],['Lemon Shield',1],['Reveling Lemon',.25]],Tomato:[['Tomato Bombard',1]]};
   for(const [name,v] of adds[d.name]??[])condAdd(name,v);
   const times:Record<string,[string,number][]>= {Orange:[['Squirrel Monkey',.5]],Banana:[['Nana',.9],['Banana Onesie',.8]],Lemon:[['Lemon Tea Bath',.5],['Lemon Frog',.75]],Tomato:[['Tomato Clown',.5],['Cannonball',.75]]};
   for(const [name,v] of times[d.name]??[])condTime(name,v);
   condTime('Fruit Tune Box',.8);condTime('Duende Hat',.9);time('Catchup',r('Catchup'));
   time('Long Pickings',r('Long Pickings',['Apple','Banana'].includes(d.name)?'buff':'debuff'));
   time('Short Pickings',r('Short Pickings',['Blueberry','Orange'].includes(d.name)?'buff':'debuff'));
   if(scenario.fertiliser==='Turbofruit Mix')time('Turbofruit Mix',.8);
   minHarvest=moon(d)?4:3;maxHarvest=moon(d)?4:5;
   if(a('Immortal Pear')){const v=r('Pear Turbocharge')||1;minHarvest+=v;maxHarvest+=v;effect('Immortal Pear','+'+v,'harvests');}
  }else{
   condAdd('Vinny',.25);condAdd('Grape Granny',1);condAdd('Grape Pants',.2);
  }
 }
 if(quiver[s.faction]&&a(quiver[s.faction]))add(quiver[s.faction],.25);
 add('Bud',scenario.manualBudYield??budYield(s,d));
 if(green){
  if(d.name==='Olive'){condAdd('Olive Royalty Shirt',.25);condAdd('Olive Shield',1);}
  if(d.name==='Rice'){condAdd('Non La Hat',1);condAdd('Rice Panda',.25);condAdd('Rice Shirt',1);}
  chance('Greenhouse Gamble',r('Greenhouse Gamble'),1,'+1');
  condAdd('Pharaoh Gnome',2);
  if(isGrape&&a('Antique Dress'))chance('Antique Dress',10,10,'+10');
  add('Glass Room',r('Glass Room'));add('Seeded Bounty',r('Seeded Bounty'));add('Greasy Plants',r('Greasy Plants','yield'));
  if(scenario.fertiliser==='Greenhouse Goodie')add('Greenhouse Goodie',.2);
  condTime('Turbo Sprout',.5);time('Rice and Shine',r('Rice and Shine'));
  time(d.name==='Rice'?'Rice Rocket':d.name==='Olive'?'Olive Express':'Vine Velocity',r(d.name==='Rice'?'Rice Rocket':d.name==='Olive'?'Olive Express':'Vine Velocity'));
  if(isGrape)condTime('Antique Dress',.7);
  if(scenario.fertiliser==='Greenhouse Glow')time('Greenhouse Glow',.8);
  oil=d.name==='Grape'?3:d.name==='Rice'?4:6;
  const g=r('Greasy Plants','oilMultiplier');if(g){oil*=g;effect('Greasy Plants','×'+g,'oil');}
  const saver=r('Slick Saver');if(saver){oil-=saver;effect('Slick Saver','−'+saver,'oil');}
  if(d.name==='Rice'&&a('Rice Shirt')){oil*=.5;effect('Rice Shirt','×0.5','oil');}
  if(mechanicRank(s,'Seeded Bounty'))seeds=2;
 }
 if(a('Kuebiko'))cost('Kuebiko',0);
 else if(d.name==='Sunflower'&&a('Sunflower Shield'))cost('Sunflower Shield',0);
 else{
  if(d.name==='Onion'&&a('Ladybug Suit'))cost('Ladybug Suit',.75);
  if(s.badges.includes('Artist'))cost('Artist',.9);
  if(fruit)cost('Fruity Heaven',r('Fruity Heaven')||1);
  if(green)cost('Seedy Business',r('Seedy Business')||1);
 }
 add('Локальные прибавки (вручную)',scenario.localYield);
 time('Локальное время (вручную)',scenario.localTimeFactor);
 const goldPerHarvest=d.family==='crop'&&d.name==='Sunflower'?r('Golden Sunflower')*.35/100:0;
 if(goldPerHarvest>0)effect('Golden Sunflower',fixed(r('Golden Sunflower'))+'% · +0.35 Gold (отдельная награда)','chance');
 return {goldPerHarvest,normal:fixed(Math.max(0,normal)),expected:fixed(Math.max(0,normal+extra)),hours:Math.max(1/3600,hours),seedPrice:fixed(price),seedsPerPlant:seeds,oil:fixed(Math.max(0,oil)),harvestMin:minHarvest,harvestMax:maxHarvest,harvestMean:(minHarvest+maxHarvest)/2,effects};
}
export function growPlan(_d:ProduceDef,m:GrowModel,count:number,periodHours:number,tax:number|null,market:number|null,coinRate:number|null,oilPrice:number|null,extraCost:number,goldPrice:number|null=null){
 const collections=count*periodHours/m.hours,output=collections*m.expected,seedPlanted=collections*m.seedsPerPlant/m.harvestMean,seedRefund=_d.family==='crop'?collections*.125:0,seedCount=Math.max(0,seedPlanted-seedRefund),coins=seedCount*m.seedPrice,oil=collections*m.oil;
 const bonusGold=collections*m.goldPerHarvest;
 const cropGross=market==null||market<=0?null:output*market;
 const goldGross=bonusGold===0?0:goldPrice!==null&&goldPrice>0?bonusGold*goldPrice:null;
 const gross=cropGross===null||goldGross===null?null:cropGross+goldGross;
 const afterFee=gross===null||tax===null?null:gross*(1-tax);
 const cost=(coins===0?0:coinRate&&coinRate>0?coins/coinRate:null);
 const oilCost=oil===0?0:oilPrice===null?null:oil*oilPrice;
 const margin=afterFee===null||cost===null||oilCost===null?null:afterFee-cost-oilCost-extraCost*(collections/m.harvestMean);
 return {collections,output,bonusGold,seedPlanted,seedRefund,seedCount,coins,oil,gross,afterFee,margin};
}

/** Recompute the same scenario with/without one bonus. Selected but unrelated
 * buffs must not bypass this filter; conditions such as nonstacking scarecrows,
 * active faction and fertiliser are part of the current scenario. */
export function growEffectApplies(d:ProduceDef,setup:MechanicSetup,scenario:GrowScenario,n:string,kind:'item'|'skill'|'badge'):boolean{
 const source=kind==='item'?{items:[...new Set([...setup.items.filter(x=>x!==n),n])]}:kind==='skill'?{skills:{...setup.skills,[n]:Math.max(1,mechanicRank(setup,n))}}:{badges:[...new Set([...setup.badges,n])]};
 const neutral=kind==='item'?{items:setup.items.filter(x=>x!==n)}:kind==='skill'?{skills:{...setup.skills,[n]:0}}:{badges:setup.badges.filter(x=>x!==n)};
 const a=growModel(d,{...setup,...source},scenario),b=growModel(d,{...setup,...neutral},scenario);
 return (['normal','expected','hours','seedPrice','seedsPerPlant','oil','harvestMean','goldPerHarvest'] as const).some(k=>a[k]!==b[k]);
}
