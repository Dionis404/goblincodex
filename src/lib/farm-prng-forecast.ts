import {forecastRestockBudget,type ForecastRestock} from './farm-restock';
import {prngChance} from './prng';
import {GROW_PRNG_IDS,nodeStream, type PrngNode} from './farm-prng-data';
import {PRODUCE_BY_NAME} from './sfl-produce-data';
import {growModel,EMPTY_SCENARIO,mechanicSkill,type GrowScenario,type MechanicSetup} from './sfl-growing';
import {miningScenario,MINING_TOOLS,miningToolsPerHarvest} from './mechanic-relevance';
import {miningTier,type MiningName} from './farm-mining-boosts';
import {saltModel,machineModel} from './sfl-production';
import {READY_VISITS,nextReadyCollection,normalizeSchedule,scheduledVisits,nextVisitAt,scheduledMachineRuntime,DEFAULT_SCHEDULE} from './farm-schedule';
import {optimizerSalePrice,optimizerToolCost,optimizerOilCost,optimizerOilUnit,type PlanEntry,type OptimizerOptions} from './farm-optimizer';
import type {OptimizerMarket} from './farm-optimizer-market';
import type {FarmCalculatorSnapshot} from './farm-calculator-data';
const H=3600000,MAX_ACTIONS=20000;
export type ForecastAction={at:number;amount:number;stream:string;counter:number;hits:string[];seeds:number;gold:number;coins:number;instant:boolean;stored:boolean};
export type PrngForecast={actions:number;amount:number;average:number;first:ForecastAction[];returnedSeeds:number;bonusGold:number;bonusCoins:number;tools:number;oil:number;seedCostCoins:number;net:number|null;actualNodes:boolean;truncated:boolean;unknownCounters:string[];notes:string[];nextAt:number|null;streamKeys:string[];restock?:ForecastRestock|null};
type RuntimeNode=PrngNode&{first:boolean;next:number;synthetic:boolean};
type Totals={actions:number;amount:number;returnedSeeds:number;bonusGold:number;bonusCoins:number;tools:number;oil:number;seedCostCoins:number;first:ForecastAction[];truncated:boolean;nextAt:number|null};
function emptyNode(e:PlanEntry,tier=1,multiplier=1,areaBonus=0):PrngNode{
 return {group:e.group as PrngNode['group'],name:e.name,readyAt:null,storedAmount:null,storedReward:false,rewardSeeds:0,rewardGold:0,rewardCoins:0,fertiliser:null,beeSwarm:0,harvestsLeft:null,tier,multiplier,streamName:null,areaBonus,minesLeft:5,resetAt:null};
}
const sum=(values:(number|null)[])=>values.every(x=>x!==null)?values.reduce<number>((a,x)=>a+x!,0):null;
const cost=(q:number,p:number|null)=>q===0?0:p===null?null:q*p;
function getPrice(m:OptimizerMarket,n:string,o:OptimizerOptions){return optimizerSalePrice(m,n,o.saleMode);}
export function prngForecast(e:PlanEntry,s:MechanicSetup,market:OptimizerMarket,o:OptimizerOptions,snapshot:FarmCalculatorSnapshot|null,period:number,now=Date.now(),scenario:GrowScenario=EMPTY_SCENARIO):PrngForecast|null{
 if(!snapshot?.prngCounters||!Number.isSafeInteger(Number(snapshot.id))||e.count<=0||period<=0||!['crop','fruit','greenhouse','mining','salt','machine'].includes(e.group))return null;
 const farmId=Number(snapshot.id),counters={...snapshot.prngCounters},start=now,end=start+period*H,sc=normalizeSchedule(o.schedule??DEFAULT_SCHEDULE),visits=o.visits>0?scheduledVisits(start,end-1,o.visits,sc).filter(t=>t<end):[],delay=o.visits!==0?sc.delayMinutes*60000:0,readyMode=o.visits===READY_VISITS;
 const schedule=(t:number)=>readyMode?nextReadyCollection(Math.max(start,t),sc,0):o.visits===0?Math.max(start,t):visits[nextVisitAt(Math.max(start,t),visits)]??Infinity;
 const unknown=new Set<string>(),streams=new Set<string>(),notes:string[]=[];
 const tot:Totals={actions:0,amount:0,returnedSeeds:0,bonusGold:0,bonusCoins:0,tools:0,oil:0,seedCostCoins:0,first:[],truncated:false,nextAt:null};
 function keyCounter(key:string){streams.add(key);const n=counters[key];if(!Number.isSafeInteger(n)||n<0){unknown.add(key);return null;}return n;}
 function hit(id:number,c:number,n:string,p:number,stream:string){if(n==='Native (базовый)')n='Native';if(stream==='Basic Tree Chopped'&&n==='Native'&&c<8)return c>=6;return prngChance({farmId,itemId:id,counter:c,chance:p,criticalHitName:n});}
 function record(a:ForecastAction){tot.actions++;tot.amount+=a.amount;tot.returnedSeeds+=a.seeds;tot.bonusGold+=a.gold;tot.bonusCoins+=a.coins;if(tot.first.length<10)tot.first.push(a);}
 function checkCap(){if(tot.actions>=MAX_ACTIONS){tot.truncated=true;return true;}return false;}
 function finalize(actualNodes:boolean):PrngForecast{
  const primary=cost(tot.amount,getPrice(market,e.name,o)),gold=cost(tot.bonusGold,getPrice(market,'Gold',o)),money=tot.bonusCoins===0?0:o.coinRate&&o.coinRate>0?tot.bonusCoins/o.coinRate:null;
  const gross=sum([primary,gold]),revenue=gross!==null&&o.fee!==null?gross*(1-o.fee):null;
  const coinCost=tot.seedCostCoins===0?0:o.coinRate&&o.coinRate>0?tot.seedCostCoins/o.coinRate:null;
  const tool=e.group==='mining'?optimizerToolCost(MINING_TOOLS[e.name as MiningName],s,market,o):e.group==='salt'?optimizerToolCost('Salt Rake',s,market,o):0;
  const oil=optimizerOilCost(s,market,o),demand:Record<string,number>={};
  if(e.group==='mining')demand[MINING_TOOLS[e.name as MiningName]]=tot.tools;
  else if(e.group==='salt')demand['Salt Rake']=tot.tools;
  else {const d=PRODUCE_BY_NAME.get(e.name);if(d){const model=growModel(d,s,scenario);
   demand[d.seed]=e.group==='machine'?tot.actions:Math.max(0,tot.actions*model.seedsPerPlant/model.harvestMean-(e.group==='crop'?tot.returnedSeeds:0));
  }}
  const unit=optimizerOilUnit(s);if(tot.oil>0&&!unit.free&&unit.perDrill>0)demand['Oil Drill']=Math.ceil(Math.max(0,tot.oil-(snapshot?.stocks?.Oil??0))/unit.perDrill);
  const restock=o.restock?forecastRestockBudget(demand,s,o.restock,snapshot!,start,end):null;
  if(restock){notes.push('Проверка запаса по снимку и дневным пополнениям относится к этой строке отдельно; общий лимит всех механик в плане.');if(restock.short.length||restock.unknown.length)notes.push('Условная последовательность: не хватает или неизвестен запас '+[...restock.short,...restock.unknown].join(', ')+'. Денежный результат не подтверждён.');}
  const expenses=sum([coinCost,cost(tot.tools,tool),cost(tot.oil,oil),scenario.extraCostFlower*tot.actions/(e.group==='fruit'?4:1),restock?restock.cost:0]);
  return {...tot,average:tot.actions?tot.amount/tot.actions:0,net:tot.truncated||unknown.size||restock?.short.length||restock?.unknown.length?null:tot.actions===0?0:revenue===null||money===null||expenses===null?null:revenue+money-expenses,actualNodes,unknownCounters:[...unknown],notes,streamKeys:[...streams],restock};
 }
 if(e.group==='salt'){
  const counterKey='Salt Harvested',sm=saltModel(s,o.saltLevel),source=snapshot.mechanics.salts,actual=source.length===e.count&&source.every(x=>x.stored!==null&&x.nextAt!==null);
  if(!actual)notes.push('Плановые ноды: стартуем с полным запасом зарядов.');
  const nodes=Array.from({length:e.count},(_,i)=>({stored:actual?Math.min(sm.maxCharges,source[i].stored!):sm.maxCharges,next:actual?source[i].nextAt!:start+sm.hours*H}));
  const interval=sm.hours*H;function sync(n:typeof nodes[number],t:number){if(n.stored<sm.maxCharges&&t>=n.next){const k=1+Math.floor((t-n.next)/interval);n.stored=Math.min(sm.maxCharges,n.stored+k);n.next+=k*interval;}}
  let t=readyMode?(nodes.some(n=>n.stored>0)?nextReadyCollection(start,sc,0):schedule(Math.min(...nodes.map(n=>n.next))+delay)):start;const times=visits.length?visits:[];let cursor=0;
  while(t<end){if(o.visits>0){t=times[cursor++]??Infinity;if(t>=end)break;}else {for(const n of nodes)sync(n,t);}
   for(const n of nodes)sync(n,t);
   // Stable snapshot order; repeated charge collection follows game action.
   let progress=true;
   while(progress&&!tot.truncated){progress=false;for(const n of nodes){if(n.stored<=0)continue;progress=true;if(checkCap())break;const c=keyCounter(counterKey);if(c===null)return finalize(actual);
     if(n.stored===sm.maxCharges)n.next=t+interval;n.stored--;const proc=sm.seaBlessedChance>0&&hit(665,c,'Sea Blessed',sm.seaBlessedChance,counterKey);
     const hits:string[]=[];if(proc){let restored=0;for(const candidate of nodes.filter(v=>v.stored<sm.maxCharges).slice(0,4)){candidate.stored++;restored++;if(candidate.stored===sm.maxCharges)candidate.next=t+interval;}hits.push('Sea Blessed: +'+restored+' зар.');}
     counters[counterKey]=c+1;tot.tools++;record({at:t,amount:sm.perRake,stream:counterKey,counter:c,hits,seeds:0,gold:0,coins:0,instant:false,stored:false});
   }}
   if(tot.truncated)break;if(readyMode){const next=Math.min(...nodes.map(n=>n.next));t=nextReadyCollection(Math.max(t+1,next),sc);}else if(o.visits===0){const next=Math.min(...nodes.map(n=>n.next));t=next>t?next:t+interval;}else if(cursor>=times.length)break;
  }
  tot.nextAt=tot.first[0]?.at??null;notes.push('Sea Blessed рассчитан по порядку нод снимка; иной порядок сбора изменит распределение зарядов.');
  return finalize(actual);
 }
 if(e.group==='machine'){
  const d=PRODUCE_BY_NAME.get(e.name),seedCount=e.batchSize??100;if(!d||!GROW_PRNG_IDS[d.name])return null;
  const model=machineModel(s,d,seedCount);if(!model.allowed)return null;
  // The actual queued completion requires live oil windows; model the selected
  // production run under enough fuel, with integer full batches.
  const runtime=o.visits===0?period:scheduledMachineRuntime(model.tankHours,o.visits,sc)*period/24;
  const batches=Math.floor(runtime/model.hours)*e.count,key=e.name+' Harvested';
  const n=Math.min(MAX_ACTIONS,batches*seedCount);tot.truncated=batches*seedCount>MAX_ACTIONS;
  for(let i=0;i<n;i++){const c=keyCounter(key);if(c===null)return finalize(false);const hits:string[]=[];
   const crit=(name:string,p:number)=>{const b=hit(GROW_PRNG_IDS[e.name],c,name,p,key);if(b)hits.push(name);return b;};
   const g=growModel(d,s,EMPTY_SCENARIO,crit);counters[key]=c+1;record({at:start+model.hours*H*Math.floor(i/seedCount+1),amount:g.normal,stream:key,counter:c,hits,seeds:0,gold:0,coins:0,instant:false,stored:false});
  }
  tot.seedCostCoins=n*model.seedCoins/seedCount;tot.oil=n*model.totalOil/seedCount;tot.nextAt=tot.first[0]?.at??null;notes.push('План целых партий при достаточной очереди и нефти; не прогноз текущей очереди. Счётчик общий с грядками той же культуры.');return finalize(false);
 }
 const grow=e.group!=='mining',d=grow?PRODUCE_BY_NAME.get(e.name):undefined;
 if(grow&&(!d||!GROW_PRNG_IDS[e.name]))return null;
 const baseModel=d?growModel(d,s,scenario):null,baseMining=grow?null:miningScenario(s,e.name as MiningName,o.volcano,e.budOverride??null);
 const duration=(baseModel?.hours??baseMining?.normalHours??24)*H;
 const fromSnapshot=snapshot.readiness?.prngNodes?.filter(n=>n.group===e.group&&n.name===e.name)??[];
 const sameTiers=e.group!=='mining'||(e.tiers??[]).every(t=>fromSnapshot.filter(n=>n.tier===t.tier&&n.multiplier===t.multiplier&&Math.abs(n.areaBonus-t.areaBonus)<1e-8).length===t.count);
 const actual=fromSnapshot.length===e.count&&sameTiers;
 const planned=grow?Array.from({length:e.count},()=>emptyNode(e)):((e.tiers?.length?e.tiers:[{tier:1,multiplier:1,areaBonus:0,count:e.count}]).flatMap(t=>Array.from({length:t.count},()=>emptyNode(e,t.tier,t.multiplier,t.areaBonus))));
 const source=actual?fromSnapshot:planned;if(source.length>1000)return null;
 if(!actual)notes.push('Плановые объекты: ноды готовы на старте, культуры высажены в начале периода.');
 if(source.some(x=>x.readyAt===null)&&actual)notes.push('У части объектов неизвестен точный таймер. Для них взято время следующего полного цикла.');
 const nodes:RuntimeNode[]=source.map(n=>({...n,first:true,synthetic:!actual,next:n.readyAt!==null?n.readyAt:grow?start+duration:actual?start+duration:start}));
 function harvest(n:RuntimeNode,t:number):boolean{
  let id:number,key:string,amount=0,seeds=0,gold=0,coins=0,instant=false;const hits:string[]=[];
  if(grow){id=GROW_PRNG_IDS[e.name];key=e.name+' Harvested';}
  else {const st=nodeStream(e.name as MiningName,n.tier,n.streamName,actual);id=st.id;key=st.counter;}
  const c=keyCounter(key);if(c===null)return false;
  const crit=(name:string,p:number)=>{const b=hit(id,c,name,p,key);if(b)hits.push(name);return b;};
  let nextDuration=duration,stored=n.first&&n.storedAmount!==null;
  if(grow&&d&&baseModel){
    const firstScenario=actual&&(n.first||e.group==='fruit')?{...scenario,fertiliser:n.fertiliser??scenario.fertiliser,localYield:scenario.localYield+(n.first&&e.group==='crop'?(.2+mechanicSkill(s,'Pollen Power Up'))*n.beeSwarm:0)}:scenario;
    const g=growModel(d,s,firstScenario,crit);
    amount=stored?n.storedAmount!:g.normal;
    if(stored&&e.group==='greenhouse'&&n.fertiliser==='Greenhouse Goodie')amount+=.2;
    if(e.group==='crop'){
      if(n.first&&n.storedReward){seeds=n.rewardSeeds;gold=n.rewardGold;coins=n.rewardCoins;}
      else {if(crit(e.name,5))seeds=crit(e.name+' Seed',50)?2:3;const golden=mechanicSkill(s,'Golden Sunflower');if(e.name==='Sunflower'&&golden&&crit('Golden Sunflower',golden))gold=.35;}
    }
    const replants=e.group==='fruit'?1/baseModel.harvestMean:1;
    tot.seedCostCoins+=baseModel.seedPrice*baseModel.seedsPerPlant*replants;tot.oil+=baseModel.oil;
    nextDuration=baseModel.hours*H;
    if(e.group==='fruit'){n.harvestsLeft=(n.harvestsLeft??Math.round(baseModel.harvestMean))-1;if(n.harvestsLeft<=0){n.harvestsLeft=Math.round(baseModel.harvestMean);n.fertiliser=scenario.fertiliser;}else nextDuration=g.hours*H;}
  }else if(baseMining){
    const mine=miningScenario(s,e.name as MiningName,o.volcano,e.budOverride??null,crit),tier=miningTier(mine,e.name as MiningName,n.tier,n.multiplier,n.areaBonus);
    if(e.name==='Crimstone'&&n.resetAt!==null&&t>n.resetAt)n.minesLeft=5;
    amount=stored?n.storedAmount!:e.name==='Crimstone'&&n.minesLeft===1?tier.fifth??tier.normal:tier.normal;
    const instantName=e.name==='Wood'?'Tree Turnaround':e.name==='Gold'?'Pickaxe Shark':e.name==='Crimstone'?'Crimstone Clam':'';
    if(mine.instantChance>0&&instantName)instant=crit(instantName,mine.instantChance);
    if(e.name==='Wood'){const chance=mechanicSkill(s,'Money Tree');coins=n.first&&n.storedReward?n.rewardCoins*n.multiplier:chance&&crit('Money Tree',chance)?200*n.multiplier:0;}
    tot.tools+=miningToolsPerHarvest(s,e.name as MiningName,n.multiplier);
    nextDuration=instant?0:mine.normalHours*H;
    if(e.name==='Crimstone'){n.minesLeft=(n.minesLeft??5)-1;if(n.minesLeft<=0)n.minesLeft=5;n.resetAt=t+Math.max(24*H,nextDuration)+24*H;}
  }
  counters[key]=c+1;record({at:t,amount,stream:key,counter:c,hits:stored?['Сохранённый выход',...hits.filter(h=>['Tree Turnaround','Pickaxe Shark','Crimstone Clam','Money Tree'].includes(h))]:hits,seeds,gold,coins,instant,stored});
  n.first=false;n.next=t+nextDuration;
  // An immediate repeat is possible only when the user explicitly enables it.
  if(instant&&!sc.repeatInstant&&readyMode)n.next=t+Math.max(0,60000-delay);
  else if(instant&&!sc.repeatInstant&&o.visits>0)n.next=t+Math.max(delay,1000);
  else if(instant&&sc.repeatInstant)n.next=t-delay;
  return true;
 }
 if(o.visits>0){
  for(const t of visits){if(checkCap())break;for(const n of nodes){while(n.next+delay<=t+1){if(checkCap()||!harvest(n,t))break;if(n.next>t-delay||!sc.repeatInstant)break;}if(tot.truncated||unknown.size)break;}if(unknown.size)break;}
 }else{
  while(!checkCap()){let next=Infinity,index=-1;for(let i=0;i<nodes.length;i++){const at=readyMode?schedule(nodes[i].next+delay):nodes[i].next;if(at<next){index=i;next=at;}}
   const t=Math.max(start,next);if(index<0||t>=end)break;if(!harvest(nodes[index],t))break;
  }
 }
 if(grow&&d?.family==='crop')tot.seedCostCoins=Math.max(0,tot.seedCostCoins-tot.returnedSeeds*(baseModel?.seedPrice??0));
 if(grow&&d?.family==='fruit')notes.push('Длина будущей серии плодов случайна отдельно; после пересадки используем среднее число сборов. Цена семян распределена на среднюю серию, а не только на момент пересадки.');
 if(actual&&source.some(n=>!!n.fertiliser||n.beeSwarm>0))notes.push('Учтены известное удобрение и прибавка роя у первой посадки; фруктовое удобрение сохраняется до пересадки. Окончание временных эффектов и локальные зоны могут менять результат.');
 if(e.group==='mining'&&e.name==='Crimstone')notes.push('Серия кримстоуна сбрасывается, если после восстановления прошло ещё 24 часа.');
 if(readyMode)notes.push('Сбор по готовности ресурса, после задержки и только во время бодрствования. При одинаковом времени применяется порядок нод снимка.');
 notes.push('Снимок фиксирует счётчики; новые действия в игре, порядок сбора и временные эффекты могут изменить прогноз.');
 const earliest=Math.min(...nodes.map(n=>n.next+delay));const nextAt=schedule(earliest);tot.nextAt=tot.first[0]?.at??(Number.isFinite(nextAt)?nextAt:null);
 return finalize(actual);
}
