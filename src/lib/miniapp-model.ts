import type {DashboardReadiness,DashboardTimer} from './farm-dashboard-model';
export const NOTIFICATION_GROUPS=[
 {title:'Выращивание и добыча',rows:[
  ['crops','Урожай','crops/sunflower/crop.png','Грядки и посадки'],
  ['fruit','Фрукты','resources/blueberry.png','Фруктовые участки'],
  ['greenhouse','Теплица','buildings/greenhouse.webp','Рис, виноград, оливки'],
  ['mining','Ресурсы','resources/stone.png','Дерево, камень, руды, нефть'],
  ['salt','Соль','resources/salt.webp','Готовые заряды нод'],
  ['flowers','Цветы','flowers/red_lotus.webp','Готовые цветы'],
 ]},
 {title:'Животные и производство',rows:[
  ['animals','Животные','resources/animals/chicken.png','Продукция, кормление, лечение'],
  ['pets','Питомцы','buildings/pet_house_red.webp','Когда можно погладить'],
  ['honey','Мёд','resources/honey.png','Полные ульи'],
  ['cooking','Кухня','food/bumpkin_salad.png','Готовка и переработка'],
  ['compost','Компостеры','composters/composter_basic.webp','Удобрения и черви'],
  ['machine','Crop Machine','buildings/crop_machine.wep.webp','Готовый урожай машины'],
  ['craft','Крафт','buildings/crafting_table.webp','Готовые предметы'],
  ['ferment','Ферментация','buildings/aging_shed_1.webp','Стойки, специи, выдержка'],
  ['traps','Ловушки','tools/crab_pot.webp','Готовые ловушки'],
  ['cave','Пещера','buildings/cave_entrance.webp','Замесы и постройки'],
  ['obsidian','Обсидиан','resources/obsidian.webp','Готовые лавовые ямы'],
 ]},
 {title:'Задания и события',rows:[
  ['power','Способности','icons/xp.png','Кулдауны активных навыков'],
  ['deliveries','Доставки','icons/scroll.webp','Заказы с нужными ресурсами'],
  ['other','Прочее','icons/chest.png','Сундуки и прочие награды'],
 ]}
] as const;
export type Category=typeof NOTIFICATION_GROUPS[number]['rows'][number][0];
export const ALL_CATEGORIES=NOTIFICATION_GROUPS.flatMap(g=>g.rows.map(r=>r[0]));
export type Settings={enabled:boolean;categories:Category[];utcOffset:number;quietStart:number|null;quietEnd:number|null;revision:number};
export type Account={farmId:string;name:string;ticketsTracked:boolean};
export type Profile={id:string;name:string;level:number|null;capturedAt:string;vip:boolean;readiness:DashboardReadiness};
export type AccountResult={status:'ready';account:Account;available:boolean;settings:Settings}|{status:'unbound'|'unauthorized'|'unavailable'|'invalid'|'limited'|'forbidden'}|{status:'conflict';settings:Settings};
export const defaultSettings:Settings={enabled:false,categories:ALL_CATEGORIES.filter(k=>!['pets','power','deliveries','other'].includes(k)),utcOffset:300,quietStart:null,quietEnd:null,revision:0};
export const timeText=(minute:number)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
export const parseTime=(time:string)=>{const [h,m]=time.split(':').map(Number);return Number.isInteger(h)&&Number.isInteger(m)&&h>=0&&h<24&&m>=0&&m<60?h*60+m:null;};
export const utcText=(offset:number)=>'UTC'+(offset>=0?'+':'−')+timeText(Math.abs(offset));
export const sameSettings=(a:Settings,b:Settings)=>a.enabled===b.enabled&&a.utcOffset===b.utcOffset&&a.quietStart===b.quietStart&&a.quietEnd===b.quietEnd&&a.categories.length===b.categories.length&&a.categories.every(x=>b.categories.includes(x));
// Opening an authenticated cabinet should ask the existing collector for a
// stale snapshot, but never repeatedly enqueue while the collector is busy.
export function shouldRefreshSnapshot(capturedAt:string,now:number,lastRequest:number){
 const stamp=Date.parse(capturedAt),interval=15*60_000;
 return Number.isFinite(stamp)&&now-stamp>=interval&&(lastRequest===0||now-lastRequest>=interval);
}
export function validSettings(s:Settings){return Number.isInteger(s.utcOffset)&&s.utcOffset>=-720&&s.utcOffset<=840&&((s.quietStart===null&&s.quietEnd===null)||(s.quietStart!==null&&s.quietEnd!==null&&Number.isInteger(s.quietStart)&&Number.isInteger(s.quietEnd)&&s.quietStart>=0&&s.quietStart<1440&&s.quietEnd>=0&&s.quietEnd<1440&&s.quietStart!==s.quietEnd));}
export function demoProfile(now:number):Profile{
 const t=(group:DashboardTimer['group'],name:string,label:string,icon:string,at:number,count:number,quantity:number,approx=false):DashboardTimer=>({group,name,label,icon:'/sprites/'+icon,at,count,quantity,quantityType:approx?'expected':'exact',approx});
 return {id:'12345',name:'Демо-ферма',level:98,vip:true,capturedAt:new Date(now-2*60000).toISOString(),readiness:{
  timers:[t('crops','Pepper','Перец','crops/pepper/crop.png',0,36,43.2,true),t('mining','Wood','Древесина','resources/wood.png',0,8,16),t('mining','Stone','Камень','resources/stone.png',0,5,9),t('fruit','Apple','Яблоки','resources/apple.png',0,4,8),t('production','Honey','Мёд','resources/honey.png',now+37*60000,3,7.5,true),t('crops','Wheat','Пшеница','crops/wheat/crop.png',now+88*60000,30,39,true),t('mining','Iron','Железо','resources/iron_ore.png',now+110*60000,4,5),t('greenhouse','Rice','Рис','buildings/greenhouse.webp',now+235*60000,2,3,true)],
  emptyPlots:0,emptyFruit:0,emptyPots:1,unavailable:0,idle:[{group:'greenhouse',name:'Greenhouse',label:'Свободный горшок',count:1}]
 }};
}
