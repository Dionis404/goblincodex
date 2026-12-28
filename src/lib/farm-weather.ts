/** Snapshot weather projection, audited against SFL 32a0a47:
 * boostWindows.ts, weatherItemCover.ts, weatherGreatFreeze.ts,
 * weatherTornado.ts, weatherHeavyRains.ts, weather.ts and season.ts.
 * No global forecast assumption: only the farm's own schedule and placements.
 */
type Obj=Record<string,unknown>;
type Period={from:number;to:number};
export type WeatherWindow=Period&{speed:number};
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const arr=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const n=(x:unknown):number|null=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const DAY=86400000,HOUR=3600000,seasonOrigin=Date.UTC(2024,11,16),weatherPublic=Date.UTC(2026,11,7);
const names={
 flood:'Наводнение',tornado:'Торнадо',insectPlague:'Нашествие насекомых',greatFreeze:'Великая заморозка',
 beeMigration:'Миграция пчёл',sunshower:'Солнечный дождь',heavyRains:'Сильные дожди',
 bountifulHarvest:'Обильный урожай',fishFrenzy:'Рыбное безумие',doubleDelivery:'Двойные доставки',fullMoon:'Полнолуние',
} as const;
type Name=keyof typeof names;
type Event={name:Name;startAt:number;endAt:number};
const items:Partial<Record<Name,string>>={flood:'Sandbag',tornado:'Balk',insectPlague:'Pest Smoker',greatFreeze:'Thaw Stone',heavyRains:'Merino Wool Insulation',sunshower:'Shade Cloth',beeMigration:'Wildflower Lure'};
const threats=new Set<Name>(['flood','tornado','insectPlague','greatFreeze']);
const stormBuildings=new Set(['Fire Pit','Kitchen','Bakery','Deli','Smoothie Shack','Hen House','Barn','Pigpen','Compost Bin','Turbo Composter','Premium Composter','Greenhouse','Crop Machine','Fish Market','Crafting Box','Aging Shed','Cave']);
const covers=(xs:Period[],at:number)=>xs.some(x=>x.from<=at&&at<x.to);
const cut=(p:Period,blocks:Period[]):Period[]=>blocks.reduce((parts,b)=>parts.flatMap(a=>[{from:a.from,to:Math.min(a.to,b.from)},{from:Math.max(a.from,b.to),to:a.to}].filter(x=>x.to>x.from)),[p]);
const guardianName=(at:number)=>['Spring','Summer','Autumn','Winter'][Math.max(0,Math.floor((at-seasonOrigin)/(7*DAY)))%4]+' Guardian';
const distinct=(xs:Period[])=>{const out:Period[]=[];for(const x of xs.filter(x=>x.to>x.from).sort((a,b)=>a.from-b.from)){const last=out.at(-1);if(last&&x.from<=last.to)last.to=Math.max(last.to,x.to);else out.push({...x});}return out;};
export function farmWeather(f:Obj){
 const w=obj(f.weather),island=obj(f.island).type,beta=Number(obj(f.inventory)['Beta Pass']??0)>0;
 const enabled=(at:number)=>typeof island==='string'&&island!=='basic'&&(beta||at>=weatherPublic);
 const modern=(at:number)=>at>=Date.UTC(2026,11,beta?21:28);
 const parse=(raw:unknown):Event[]=>arr(raw).flatMap(x=>{
  const e=obj(x),startAt=n(e.startAt),endAt=n(e.endAt),name=e.name as Name;
  return typeof name==='string'&&Object.hasOwn(names,name)&&startAt!==null&&endAt!==null&&endAt>startAt&&endAt-startAt<=7*DAY&&enabled(startAt)?[{name,startAt,endAt}]:[];
 }).sort((a,b)=>a.startAt-b.startAt);
 // Identical duplicate records must not multiply speeds. A conflicting
 // overlapping forecast is not authoritative, so omit the conflicting events.
 const raw=[...new Map(parse(w.forecast).map(e=>[e.name+':'+e.startAt+':'+e.endAt,e])).values()];
 const events=raw.filter(e=>!raw.some(o=>o!==e&&o.startAt<e.endAt&&e.startAt<o.endAt));
 const overlay=parse(w.overlays).filter(e=>e.name==='doubleDelivery'||e.name==='fullMoon');
 const all=[...new Map([...events,...overlay].map(e=>[e.name+':'+e.startAt+':'+e.endAt,e])).values()];
 const history=obj(f.boostHistory),interior=obj(f.interior);
 const surfaces=[f.collectibles,obj(f.home).collectibles,obj(interior.ground).collectibles,obj(interior.level_one).collectibles];
 const copies=(name:string)=>surfaces.flatMap(s=>arr(obj(s)[name]).map(obj)).filter(p=>p.coordinates&&!p.removedAt);
 const recorded=(name:string)=>arr(history[name]).flatMap(raw=>{const p=obj(raw),from=n(p.from),to=n(p.to);return from!==null&&to!==null&&to>from?[{from,to}]:[];});
 const guardianPeriods=(e:Event)=>distinct([...recorded(guardianName(e.startAt)),...copies(guardianName(e.startAt)).map(p=>({from:n(p.placedAt)??0,to:Number.MAX_SAFE_INTEGER}))]);
 const guarded=(e:Event)=>covers(guardianPeriods(e),e.startAt);
 const byGuardian=(e:Event)=>threats.has(e.name)&&guarded(e);
 const active=(name:Name,at:number)=>all.find(e=>e.name===name&&e.startAt<=at&&at<e.endAt);
 const itemCache=new Map<string,Period[]>();
 function itemWindows(name:string):Period[]{
  const cached=itemCache.get(name);if(cached)return cached;
  const matching=events.filter(e=>items[e.name]===name);
  const periods=[...recorded(name)];
  for(const p of copies(name)){
   const from=n(p.placedAt)??0,settled=Math.max(from,n(p.weatherCheckedUntil)??0),used=n(p.usedUntil);
   const event=used!==null?matching.find(e=>e.endAt===used):matching.find(e=>settled<e.endAt&&!byGuardian(e));
   if(event&&from<event.endAt)periods.push({from:Math.max(from,event.startAt),to:event.endAt});
  }
  const result=distinct(periods);itemCache.set(name,result);return result;
 }
 const protectedAt=(e:Event,at:number)=>byGuardian(e)||!!items[e.name]&&covers(itemWindows(items[e.name]!),at);
 const flood:WeatherWindow[]=events.filter(e=>e.name==='flood'&&!byGuardian(e)).flatMap(e=>cut({from:e.startAt,to:e.endAt},itemWindows('Sandbag')).map(p=>({...p,speed:.5})));
 const sun:WeatherWindow[]=events.filter(e=>e.name==='sunshower').flatMap(e=>{
  const cloth=itemWindows('Shade Cloth'),guard=guardianPeriods(e);
  const cuts=[...new Set([e.startAt,e.endAt,...[...cloth,...guard].flatMap(p=>[p.from,p.to]).filter(t=>t>e.startAt&&t<e.endAt)])].sort((a,b)=>a-b);
  return cuts.slice(0,-1).map((from,i)=>{
   const count=Number(covers(cloth,from))+Number(covers(guard,from));
   return {from,to:cuts[i+1],speed:(modern(e.startAt)?[2,3,4]:[1.3,1.6,2])[count]};
  });
 });
 // Legacy calendar sunshower and its guardian must be cut against weather
 // sunshower windows, not stacked with the new event.
 const started=n(obj(obj(f.calendar).sunshower).startedAt);
 const legacy=distinct([...recorded('Sunshower'),...(started!==null?[{from:started,to:(Math.floor(started/DAY)+1)*DAY}]:[])]);
 const oldSun=legacy.flatMap(p=>cut(p,sun).map(x=>({...x,speed:2})));
 const oldGuardian=legacy.flatMap(p=>{
  const e:Event={name:'sunshower',startAt:p.from,endAt:p.to};
  return guardianPeriods(e).flatMap(g=>cut({from:Math.max(g.from,p.from),to:Math.min(g.to,p.to)},sun).filter(x=>x.to>x.from).map(x=>({...x,speed:2})));
 });
 function availableAt(at:number|null,now:number,kind:'plot'|'building',id?:string,name?:string){
  if(at===null)return {at,confirmOnly:false};
  const actual=Math.max(now,at),e=active(kind==='plot'?'greatFreeze':'tornado',actual);
  if(!e||protectedAt(e,actual)||kind==='building'&&!stormBuildings.has(name??''))return {at,confirmOnly:false};
  const pick=obj(w[kind==='plot'?'greatFreeze':'tornado']);
  // Upcoming server-selected targets cannot be inferred. No timer-only alert
  // until a snapshot from within that event confirms the selected targets.
  if(pick.startAt!==e.startAt||!Array.isArray(pick[kind==='plot'?'plotIds':'buildings']))return {at:actual<=now?null:at,confirmOnly:true};
  const blocked=kind==='plot'?arr(pick.plotIds).some(x=>String(x)===id):(()=>{
   const matches=(p:Obj)=>p.name===name&&String(p.id)===id;
   if(id!==undefined)return arr(pick.buildings).map(obj).some(matches);
   const copies=arr(obj(f.buildings)[name??'']).map(obj),placed=copies.filter(p=>p.coordinates);
   const checked=placed.length?placed:copies;
   return checked.length>0&&checked.every(p=>arr(pick.buildings).map(obj).some(b=>b.name===name&&String(b.id)===String(p.id)));
  })();
  if(!blocked)return {at,confirmOnly:false};
  return {at:e.endAt,confirmOnly:true};
 }
 function yieldAt(value:number,family:'crop'|'fruit'|'greenhouse',crop:string,at:number){
  const wind=active('bountifulHarvest',at),rain=active('heavyRains',at),plague=active('insectPlague',at);
  let result=value;
  if(wind)result+=(modern(wind.startAt)?1:.4)*(guarded(wind)?2:1);
  if(rain&&family!=='fruit'&&crop!=='Grape'){
   const guard=covers(guardianPeriods(rain),at),item=covers(itemWindows('Merino Wool Insulation'),at);
   result=Math.max(0,result+(item?(guard?.3:.2):(guard?0:-.2)));
  }
  if(plague&&!protectedAt(plague,at)&&family!=='fruit'&&crop!=='Grape')result*=.5;
  return result;
 }
 function alerts(now:number){
  return all.filter(e=>e.endAt>now&&e.startAt<=now+2*HOUR).map(e=>{
   const upcoming=e.startAt>now,at=Math.max(now,e.startAt),covered=protectedAt(e,at);
   const guard=covers(guardianPeriods(e),at),item=items[e.name],withItem=!!item&&covers(itemWindows(item),at);
   const description:Record<Name,string>={
    flood:'Восстановление ресурсов и производство мёда ×0,5 без защиты',
    tornado:'Торнадо блокирует часть производственных зданий',
    greatFreeze:'Заморозка блокирует часть грядок',
    insectPlague:'Урожай культур ×0,5 без защиты',
    sunshower:'Скорость роста грядок ×'+(modern(e.startAt)?[2,3,4]:[1.3,1.6,2])[Number(guard)+Number(withItem)],
    heavyRains:'Изменение урожая культуры: '+(withItem?(guard?'+0,3':'+0,2'):(guard?'0':'−0,2')),
    beeMigration:'Ускоряется производство мёда; бонус зависит от Guardian и Wildflower Lure',
    bountifulHarvest:'Дополнительный урожай: +'+((modern(e.startAt)?1:.4)*(guarded(e)?2:1)),
    fishFrenzy:modern(e.startAt)?'Дополнительная рыба за улов':'Шанс дополнительной рыбы за улов',
    doubleDelivery:'Удвоенная награда за первую доставку каждому NPC за UTC-день',
    fullMoon:'Доступны события полнолуния',
   };
   const protect=threats.has(e.name)?(covered?' · Защита действует':' · Нужна защита: '+item):'';
   const label=names[e.name],end=new Date(e.endAt).toISOString().slice(5,16).replace('T',' ');
   return {key:'weather:'+e.name+':'+e.startAt+(upcoming?':soon':':active'),label,action:upcoming?'Начнётся в ближайшие 2 часа':'Событие действует',detail:description[e.name]+protect+' · до '+end+' UTC',at:upcoming?Math.max(0,e.startAt-2*HOUR):e.startAt,validUntil:upcoming?e.startAt:e.endAt};
  });
 }
 return {events,active,flood,sun:[...oldSun,...oldGuardian,...sun],availableAt,yieldAt,alerts};
}
