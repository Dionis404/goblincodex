import type {DashboardReadiness,DashboardTimer} from './farm-dashboard-model';
import type {ProfitableDeliveries} from './profitable-deliveries';
import type {RoutineAlert} from './routine-notifications';
import {topics,topicSprites} from './sfl-reference-topics';
export const MINIAPP_TOPICS=[...topics,{id:'festive-tree',group:'farm',icon:'🎄',label:'Подарки Festive Tree',hint:'Рождественские подарки и шансы выпадения.',article:true},{id:'weather',group:'farm',icon:'🌦️',label:'Погода',hint:'Защита и бонусы погодных событий.',article:true}] as const;
export type MiniAppTab='home'|'notify'|'tools';
export function miniappTab(value:string|null):MiniAppTab{return value==='notify'||value==='tools'?value:'home';}
export function miniappTopicLink(ref:string,farmId?:string){
 const topic=MINIAPP_TOPICS.find(t=>t.id===ref);
 if(ref==='weather')return '/codex/pogoda-v-sunflower-land';
 if(!topic)return '/codex?tab=mechanics';
 const query=new URLSearchParams({tab:'mechanics',['article' in topic?'mech':'ref']:topic.id});
 if(farmId&&ref!=='prices')query.set('farm',farmId);
 return '/codex?'+query.toString();
}
export function timerTopic(row:Pick<DashboardTimer,'group'|'name'|'facility'>):string|null{
 if(row.facility==='Pet House')return 'pet-calculator';
 if(row.facility==='Power Skills')return 'skills';
 if(row.facility==='Beehive')return 'honey';
 if(row.facility==='Bud Box')return 'chests';
 if(row.facility==='Love Island'||row.facility==='Telegram')return null;
 if(row.facility==='Lava Pit')return 'obsidian';
 if(row.facility==='Crop Machine')return 'cropmachine';
 if(row.facility==='Crafting Box')return null; // No dedicated crafting-box reference yet.
 if(row.facility==='Cave')return 'cave';
 if(row.facility==='Crab Traps')return 'crustaceans';
 if(['Fire Pit','Kitchen','Smoothie Shack','Bakery','Deli','Fish Market'].includes(row.facility??''))return 'food';
 if(['Compost Bin','Turbo Composter','Premium Composter'].includes(row.facility??''))return 'compost';
 if(['Aging Shed','Aging Rack','Fermentation Rack','Fermentation Barrel','Spice Rack','Fermentation'].includes(row.facility??''))return 'fermentation';
 if(row.group==='mining'&&row.name==='Salt')return 'salt';
 const groups:Partial<Record<DashboardTimer['group'],string>>={crops:'crops',fruit:'fruits',greenhouse:'greenhouse',mining:'mining',animals:'animals',flowers:'flowers',deliveries:'operations'};
 return groups[row.group]??null;
}
export function timerIcon(row:DashboardTimer){const topic=timerTopic(row);return row.icon??(topic?'/sprites/'+topicSprites[topic]:'/sprites/icons/scroll.webp');}
export function optionCount(n:number,forms:readonly [string,string,string]){
 const x=Math.abs(n)%100,k=x%10;
 return n+' '+forms[x>=11&&x<=14?2:k===1?0:k>=2&&k<=4?1:2];
}
export const NOTIFICATION_GROUPS=[
 {title:'Выращивание и добыча',rows:[
  ['crops','Урожай','crops/sunflower/crop.png','Созревание культур в грядках'],
  ['fruit','Фрукты','resources/blueberry.png','Созревание фруктов и пересадка'],
  ['greenhouse','Теплица','buildings/greenhouse.webp','Созревание риса, винограда и оливок'],
  ['mining','Ресурсы','resources/stone.png','Восстановление дерева, камня, руд и нефти'],
  ['salt','Соль','resources/salt.webp','Когда можно добывать соль'],
  ['flowers','Цветы','flowers/red_lotus.webp','Когда цветы можно собрать'],
 ]},
 {title:'Животные и производство',rows:[
  ['animals','Животные','resources/animals/chicken.png','Продукция, пробуждение, забота и лечение'],
  ['pets','Поглаживание питомцев','buildings/pet_house_red.webp','Когда питомец уснул и его нужно погладить'],
  ['pet_food','Кормление питомцев','food/bumpkin_salad.png','Доступные блюда из запросов питомцев'],
  ['pet_fetch','Добыча питомцев','buildings/pet_house_red.webp','Когда хватает энергии для добычи'],
  ['honey','Мёд','resources/honey.png','Когда улей заполнится'],
  ['cooking','Кухня','food/bumpkin_salad.png','Готовые блюда и переработка'],
  ['compost','Компостеры','composters/composter_basic.webp','Готовый компост и черви'],
  ['machine','Crop Machine','buildings/crop_machine.wep.webp','Готовый урожай машины'],
  ['craft','Крафт','buildings/crafting_table.webp','Готовые предметы'],
  ['ferment','Ферментация','buildings/aging_shed_1.webp','Стойки, специи, выдержка'],
  ['traps','Ловушки','tools/crab_pot.webp','Готовые ловушки'],
  ['cave','Пещера','buildings/cave_entrance.webp','Готовые замесы и расширение пещеры'],
  ['obsidian','Обсидиан','resources/obsidian.webp','Готовые лавовые ямы'],
 ]},
 {title:'Задания и события',rows:[
  ['power','Способности','icons/xp.png','Когда активный навык снова доступен'],
  ['shrines','Святыни','sfts/shrines/moth_shrine.webp','Когда заканчивается срок действия размещённых святынь'],
  ['deliveries','Выгодные доставки','icons/scroll.webp','Доступные заказы с положительной денежной прибылью'],
  ['weather','Погода','icons/codex.webp','Предупреждение за 2 часа и начало погодного события'],
  ['other','Прочее','icons/chest.png','Bud Box и доступные награды Love Island'],
 ]},
 {title:'Ежедневные дела',rows:[
  ['daily','Ежедневный сундук','icons/chest.png','Награда доступна после сброса суток UTC'],
  ['restock','Бесплатная поставка','icons/chest.png','Можно пополнить семена и инструменты'],
  ['merchant','Торговец пещеры','buildings/cave_entrance.webp','Новый визит и открытые предложения'],
  ['chores','Выполненные задания','icons/scroll.webp','Поручение или задание фракции готово к сдаче'],
  ['telegram_quest','Пампкин Пит','icons/scroll.webp','Новое ежедневное задание в официальном Telegram-боте'],
  ['smart','Умные подсказки','icons/scroll.webp','Недостающие предметы, животные для баунти и риск не успеть до сброса'],
  ['bounties','Баунти','icons/scroll.webp','Есть ресурсы для сдачи (без оценки прибыли)'],
  ['fishing','Рыбалка','tools/fishing_rod.png','Остался дневной лимит попыток'],
  ['digging','Раскопки','tools/sand_shovel.png','Есть неиспользованные действия на актуальной карте'],
 ]}
] as const;
export type Category=typeof NOTIFICATION_GROUPS[number]['rows'][number][0];
export const ALL_CATEGORIES=NOTIFICATION_GROUPS.flatMap(g=>g.rows.map(r=>r[0]));
export type Settings={enabled:boolean;fastMode:boolean;categories:Category[];utcOffset:number;quietStart:number|null;quietEnd:number|null;socialReminderMinute?:number|null;revision:number};
export type Account={farmId:string;name:string;ticketsTracked:boolean};
export type Profile={id:string;name:string;level:number|null;capturedAt:string;vip:boolean;readiness:DashboardReadiness;profitableDeliveries?:ProfitableDeliveries;routine?:RoutineAlert[]};
export type NotificationDiagnostics={mode:'active'|'disabled'|'quiet'|'no_categories';quietUntil:string|null;lastCheckAt:string|null;lastCheckStatus:string|null;lastSnapshotAt:string|null;nextCheckAt:string|null;lastDeliveryAt:string|null;lastDeliveryAttemptAt:string|null;lastDeliveryStatus:string|null;lastDeliveryCategories:Category[]};
export type AccountResult={status:'ready';account:Account;available:boolean;settings:Settings;diagnostics?:NotificationDiagnostics}|{status:'unbound'|'unauthorized'|'unavailable'|'invalid'|'limited'|'forbidden'}|{status:'conflict';settings:Settings};
export const defaultSettings:Settings={enabled:false,fastMode:true,categories:ALL_CATEGORIES.filter(k=>!['pets','power','deliveries','other','daily','restock','pet_food','pet_fetch','merchant','chores','bounties','fishing','digging','weather','telegram_quest','smart','shrines'].includes(k)),utcOffset:300,quietStart:null,quietEnd:null,socialReminderMinute:null,revision:0};
export const timeText=(minute:number)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
export const parseTime=(time:string)=>{const [h,m]=time.split(':').map(Number);return Number.isInteger(h)&&Number.isInteger(m)&&h>=0&&h<24&&m>=0&&m<60?h*60+m:null;};
export const utcText=(offset:number)=>'UTC'+(offset>=0?'+':'−')+timeText(Math.abs(offset));
export const sameSettings=(a:Settings,b:Settings)=>a.enabled===b.enabled&&(a.fastMode??true)===(b.fastMode??true)&&a.utcOffset===b.utcOffset&&a.quietStart===b.quietStart&&a.quietEnd===b.quietEnd&&(a.socialReminderMinute??null)===(b.socialReminderMinute??null)&&a.categories.length===b.categories.length&&a.categories.every(x=>b.categories.includes(x));
// Opening an authenticated cabinet should ask the existing collector for a
// stale snapshot, but never repeatedly enqueue while the collector is busy.
export function shouldRefreshSnapshot(capturedAt:string,now:number,lastRequest:number){
 const stamp=Date.parse(capturedAt),interval=15*60_000;
 return Number.isFinite(stamp)&&now-stamp>=interval&&(lastRequest===0||now-lastRequest>=interval);
}
export function validSettings(s:Settings){return typeof s.fastMode==='boolean'&&(s.socialReminderMinute==null||(Number.isInteger(s.socialReminderMinute)&&s.socialReminderMinute>=0&&s.socialReminderMinute<1440))&&Number.isInteger(s.utcOffset)&&s.utcOffset>=-720&&s.utcOffset<=840&&((s.quietStart===null&&s.quietEnd===null)||(s.quietStart!==null&&s.quietEnd!==null&&Number.isInteger(s.quietStart)&&Number.isInteger(s.quietEnd)&&s.quietStart>=0&&s.quietStart<1440&&s.quietEnd>=0&&s.quietEnd<1440&&s.quietStart!==s.quietEnd));}
export function demoProfile(now:number):Profile{
 const t=(group:DashboardTimer['group'],name:string,label:string,icon:string,at:number,count:number,quantity:number,approx=false):DashboardTimer=>({group,name,label,icon:'/sprites/'+icon,at,count,quantity,quantityType:approx?'expected':'exact',approx});
 return {id:'12345',name:'Демо-ферма',level:98,vip:true,capturedAt:new Date(now-2*60000).toISOString(),readiness:{
  timers:[t('crops','Pepper','Перец','crops/pepper/crop.png',0,36,43.2,true),t('mining','Wood','Древесина','resources/wood.png',0,8,16),t('mining','Stone','Камень','resources/stone.png',0,5,9),t('fruit','Apple','Яблоки','resources/apple.png',0,4,8),t('production','Honey','Мёд','resources/honey.png',now+37*60000,3,7.5,true),t('crops','Wheat','Пшеница','crops/wheat/crop.png',now+88*60000,30,39,true),t('mining','Iron','Железо','resources/iron_ore.png',now+110*60000,4,5),t('greenhouse','Rice','Рис','buildings/greenhouse.webp',now+235*60000,2,3,true)],
  emptyPlots:0,emptyFruit:0,emptyPots:1,unavailable:0,idle:[{group:'greenhouse',name:'Greenhouse',label:'Свободный горшок',count:1}]
 }};
}
