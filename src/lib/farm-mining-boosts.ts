/** Permanent drop/recovery formulas from SFL chop, stoneMine, ironMine,
 * mineGold and mineCrimstone. Random effects are never guaranteed yield. */
export type MiningName='Wood'|'Stone'|'Iron'|'Gold'|'Crimstone';
export type MiningEffect={name:string;value:string;kind:'yield'|'chance'|'speed'|'streak'|'area'};
export type MiningTier={tier:number;multiplier:number;count:number;normalBase:number;normal:number;expectedBase:number;expected:number;fifth:number|null;areaBonus:number};
export type MiningBreakdown={regular:number;expected:number;baselineExpected:number;normalHours:number;meanHours:number;instantChance:number;fifth:number|null;effects:MiningEffect[];tiers:MiningTier[]};
type Ctx={has:(name:string)=>boolean;owns:(name:string)=>boolean;worn:(name:string)=>boolean;skill:(name:string,field?:'ranks'|'buff'|'debuff')=>number;bud:(name:string)=>number;shieldName:string|null;volcano:boolean};
const baseHours:Record<MiningName,number>={Wood:2,Stone:4,Iron:8,Gold:24,Crimstone:24};
const digit=(v:number)=>Number(v.toFixed(4));
const format=(v:number)=>digit(v).toLocaleString('ru-RU',{maximumFractionDigits:4});
const signed=(v:number)=>(v<0?'−':'+')+format(Math.abs(v));
export function miningBreakdown(name:MiningName,ctx:Ctx,critical?:(name:string,probability:number)=>boolean):MiningBreakdown {
 const {has,owns,worn,skill,bud,shieldName,volcano}=ctx;
 const effects:MiningEffect[]=[];
 let regular=1,extraExpected=0,speed=1,instantChance=0,fifthBonus=0;
 const add=(name:string,value:number)=>{if(!value)return;regular+=value;effects.push({name,value:signed(value),kind:'yield'});};
 const mul=(name:string,value:number)=>{if(value===1)return;regular*=value;effects.push({name,value:'×'+format(value),kind:'yield'});};
 const chance=(name:string,probability:number,value:number,description:string)=>{if(!probability)return;if(critical){if(critical(name,probability)){regular+=value;effects.push({name,value:'Сработало '+description,kind:'chance'});}}else{extraExpected+=value*probability/100;effects.push({name,value:format(probability)+'% · '+description,kind:'chance'});}};
 const reduce=(name:string,value:number)=>{if(!value||value===1)return;speed*=value;effects.push({name,value:format((1-value)*100)+'% меньше времени',kind:'speed'});};
 const instant=(name:string,prob:number)=>{if(!prob)return;instantChance=prob;effects.push({name,value:format(prob)+'% мгновенно',kind:'speed'});};
 const streak=(name:string,value:number)=>{if(!value)return;fifthBonus+=value;effects.push({name,value:signed(value)+' на 5-й сбор',kind:'streak'});};
 if(name==='Wood'){
  const beaver=['Foreman Beaver','Apprentice Beaver','Woody the Beaver'].find(has);
  if(beaver)mul(beaver,1.2);
  if(owns('Discord Mod'))mul('Discord Mod',1.35);
  if(owns('Lumberjack'))mul('Lumberjack',1.1);
  // Tough Tree multiplies only the pre-addition amount.
  chance('Tough Tree',skill('Tough Tree'),regular*2,'×3 до добавок');
  add("Lumberjack's Extra",skill("Lumberjack's Extra"));
  if(has('Wood Nymph Wendy'))add('Wood Nymph Wendy',.2);
  if(has('Tiki Totem'))add('Tiki Totem',.1);
  if(has('Squirrel'))add('Squirrel',.1);
  if(beaver==='Foreman Beaver'||beaver==='Apprentice Beaver')reduce(beaver,.5);
  reduce('Tree Charge',skill('Tree Charge'));instant('Tree Turnaround',skill('Tree Turnaround'));
 }else if(name==='Stone'){
  if(has('Rock Golem'))chance('Rock Golem',10,2,'+2');
  if(owns('Prospector'))add('Prospector',.2);
  if(has('Tunnel Mole'))add('Tunnel Mole',.25);
  if(has('Stone Beetle'))add('Stone Beetle',.1);
  add("Rock'N'Roll",skill("Rock'N'Roll"));
  add('Rocky Favor',skill('Rocky Favor','buff'));
  add('Ferrous Favor',-skill('Ferrous Favor','debuff'));
  reduce('Speed Miner',skill('Speed Miner'));
 }else if(name==='Iron'){
  if(has('Rocky the Mole'))add('Rocky the Mole',.25);
  if(has('Radiant Ray'))add('Radiant Ray',.1);
  if(has('Iron Idol'))add('Iron Idol',1);
  if(has('Iron Beetle'))add('Iron Beetle',.1);
  add('Iron Bumpkin',skill('Iron Bumpkin'));
  add('Rocky Favor',-skill('Rocky Favor','debuff'));
  add('Ferrous Favor',skill('Ferrous Favor','buff'));
  reduce('Iron Hustle',skill('Iron Hustle'));
 }else if(name==='Gold'){
  if(owns('Gold Rush'))add('Gold Rush',.5);
  add('Golden Touch',skill('Golden Touch'));
  if(has('Nugget'))add('Nugget',.25);
  if(has('Gilded Swordfish'))add('Gilded Swordfish',.1);
  if(has('Gold Beetle'))add('Gold Beetle',.1);
  if(worn('Pickaxe Shark')){reduce('Pickaxe Shark',.85);instant('Pickaxe Shark',10);}
  reduce('Midas Sprint',skill('Midas Sprint'));reduce('Midas Rush',skill('Midas Rush'));
 }else{
  if(has('Crimson Carp'))add('Crimson Carp',.05);
  if(has('Crim Peckster'))add('Crim Peckster',.1);
  if(worn('Crimstone Armor'))add('Crimstone Armor',.1);
  streak('Streak Bonus (базовый)',2);
  if(worn('Crimstone Hammer'))streak('Crimstone Hammer',2);
  streak('Fire Kissed',skill('Fire Kissed'));
  if(has('Mushroom Chicken'))streak('Mushroom Chicken',.5);
  if(has('Crimstone Clam')){reduce('Crimstone Clam',.9);instant('Crimstone Clam',10);}
  if(worn('Crimstone Amulet'))reduce('Crimstone Amulet',.8);
  reduce('Fireside Alchemist',skill('Fireside Alchemist'));
 }
 if(name!=='Crimstone'){
  if(shieldName)add(shieldName,.25);
  if(name!=='Wood'&&volcano)add('Volcano Bonus',.1);
  add('Bud',bud(name));
  chance('Native (базовый)',20,1,'+1');
 }else extraExpected+=fifthBonus/5;
 const normalHours=baseHours[name]*speed;
 return {regular:digit(regular),expected:digit(regular+extraExpected),baselineExpected:name==='Crimstone'?1.4:1.2,normalHours,meanHours:normalHours*(1-instantChance/100),instantChance,fifth:name==='Crimstone'?digit(regular+fifthBonus):null,effects,tiers:[]};
}
export function miningTier(profile:MiningBreakdown,name:MiningName,tier:number,multiplier:number,areaBonus=0):MiningTier {
 const tierAddition=name==='Crimstone'?0:tier===2?.5:tier===3?2.5:0;
 const output=(n:number)=>digit(n*multiplier+tierAddition);
 return {tier,multiplier,count:1,normalBase:output(1),normal:output(profile.regular+areaBonus),expectedBase:output(profile.baselineExpected),expected:output(profile.expected+areaBonus),fifth:profile.fifth===null?null:output(profile.fifth),areaBonus};
}
