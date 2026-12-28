import {PRODUCE,PRODUCE_BY_NAME} from './sfl-produce-data';
import {SKILLS} from './skills';

// A virtual grid, not actual farm coordinates. y is row number (increases down).
// Official sources at SFL commit 32a0a47af83610f2fe7ff142948ac9ec006d7183:
// collisionDetection.ts (getAOEExtent, isWithinAOE, isOverlapping), craftables.ts,
// resources.ts, decorations.ts, crops.ts, plant.ts, harvest.ts, stoneMine.ts,
// ironMine.ts, mineGold.ts, aoe.ts. We model future cycles, not AOE timestamps.
export const LAYOUT_SIZE=11;
export const AOE_SOURCES=['Basic Scarecrow','Scary Mike','Laurie the Chuckle Crow','Sir Goldensnout','Queen Cornelia','Emerald Turtle','Tin Turtle','Gnome'] as const;
export type AoeSource=typeof AOE_SOURCES[number];
export const RANK_SKILLS={'Basic Scarecrow':'Chonky Scarecrow','Scary Mike':'Horror Mike','Laurie the Chuckle Crow':"Laurie's Gains"} as const;
export type RankSource=keyof typeof RANK_SKILLS;
export type Ranks=Record<RankSource,number>;
export const DEFAULT_RANKS:Ranks={'Basic Scarecrow':0,'Scary Mike':0,'Laurie the Chuckle Crow':0};
export const TARGET_ROCKS=['Stone','Iron','Gold'] as const;
export type RockTarget=typeof TARGET_ROCKS[number];
export type LayoutName=AoeSource|'Cobalt'|'Clementine'|'Crop Plot'|RockTarget;
export type Point={x:number;y:number};
export type LayoutPiece=Point&{id:number;name:LayoutName;crop?:string};
export type AoeEffect={source:AoeSource;yield:number;time:number};
export type AoeExtent={xLeft:number;xRight:number;depth:number};
export type CropClass='basic'|'medium'|'advanced'|'other';
const regularCrops=PRODUCE.filter(p=>p.family==='crop'&&!p.limited);
export const LAYOUT_CROPS=regularCrops.map(p=>p.name);
const pumpkinHours=PRODUCE_BY_NAME.get('Pumpkin')!.hours,eggplantHours=PRODUCE_BY_NAME.get('Eggplant')!.hours;
export function cropClass(crop:string):CropClass{
 const p=PRODUCE_BY_NAME.get(crop);if(!p||p.family!=='crop'||p.limited)return 'other';
 return p.hours<=pumpkinHours?'basic':p.hours>=eggplantHours?'advanced':'medium';
}
export function isAoeSource(name:LayoutName):name is AoeSource{return (AOE_SOURCES as readonly string[]).includes(name)}
export function dimensions(name:LayoutName){return name==='Sir Goldensnout'?{width:2,height:2}:name==='Queen Cornelia'?{width:1,height:2}:{width:1,height:1}}
export function occupied(p:LayoutPiece):Point[]{const {width,height}=dimensions(p.name);return Array.from({length:width*height},(_,i)=>({x:p.x+i%width,y:p.y+Math.floor(i/width)}));}
const same=(a:Point,b:Point)=>a.x===b.x&&a.y===b.y;
export function pieceAt(pieces:readonly LayoutPiece[],point:Point){return pieces.find(p=>occupied(p).some(c=>same(c,point)))}
export function canPlace(pieces:readonly LayoutPiece[],p:LayoutPiece,size=LAYOUT_SIZE){return occupied(p).every(c=>Number.isInteger(c.x)&&Number.isInteger(c.y)&&c.x>=0&&c.y>=0&&c.x<size&&c.y<size&&!pieceAt(pieces.filter(q=>q.id!==p.id),c))}
const rankValue=(value:number)=>Math.max(0,Math.min(3,Math.floor(value)||0));
function skillEffect(name:AoeSource){if(!(name in RANK_SKILLS))return null;const effect=SKILLS.find(s=>s.name===RANK_SKILLS[name as RankSource])?.upgrade?.effect;return effect?.kind==='aoe'?effect:null;}
export function extent(name:AoeSource,rank:number):AoeExtent{const effect=skillEffect(name);const i=rankValue(rank);return i>0&&effect?effect.ranks[i-1]:{xLeft:1,xRight:1,depth:3};}
export function sourceRank(name:AoeSource,ranks:Ranks){return name in ranks?rankValue(ranks[name as RankSource]):0;}
export function zoneContains(source:LayoutPiece,point:Point,ranks:Ranks){if(!isAoeSource(source.name))return false;
 const dx=point.x-source.x,dy=point.y-source.y,{width,height}=dimensions(source.name);
 // The game's y axis points up; virtual rows point down. Exclude own footprint.
 if(dx>=0&&dx<width&&dy>=0&&dy<height)return false;
 switch(source.name){
  case 'Basic Scarecrow':case 'Scary Mike':case 'Laurie the Chuckle Crow':{const e=extent(source.name,sourceRank(source.name,ranks));return dx>=-e.xLeft&&dx<=e.xRight&&dy>=height&&dy<height+e.depth;}
  case 'Emerald Turtle':case 'Tin Turtle':return Math.abs(dx)<=1&&Math.abs(dy)<=1;
  case 'Sir Goldensnout':case 'Queen Cornelia':return dx>=-1&&dx<=width&&dy>=-1&&dy<=height;
  case 'Gnome':return dx===0&&dy===1;
 }
}
export function zoneCells(source:LayoutPiece,ranks:Ranks,size=LAYOUT_SIZE):Point[]{return Array.from({length:size*size},(_,i)=>({x:i%size,y:Math.floor(i/size)})).filter(p=>zoneContains(source,p,ranks));}
export function gnomeReady(gnome:LayoutPiece,pieces:readonly LayoutPiece[]){return gnome.name==='Gnome'&&pieces.some(p=>p.name==='Cobalt'&&p.x===gnome.x-1&&p.y===gnome.y)&&pieces.some(p=>p.name==='Clementine'&&p.x===gnome.x+1&&p.y===gnome.y)}
export function eligible(source:AoeSource,target:Pick<LayoutPiece,'name'|'crop'>){const c=target.crop??'',cat=cropClass(c),crop=target.name==='Crop Plot'&&LAYOUT_CROPS.includes(c);
 switch(source){
  case 'Basic Scarecrow':return crop&&cat==='basic';case 'Scary Mike':return crop&&cat==='medium';case 'Laurie the Chuckle Crow':return crop&&cat==='advanced';case 'Sir Goldensnout':return crop;case 'Queen Cornelia':return crop&&c==='Corn';case 'Gnome':return crop&&(cat==='medium'||cat==='advanced');case 'Emerald Turtle':return (TARGET_ROCKS as readonly string[]).includes(target.name);case 'Tin Turtle':return target.name==='Stone';
 }
}
export function effectFor(source:AoeSource,ranks:Ranks):AoeEffect{const rank=sourceRank(source,ranks),marginal=rank?skillEffect(source)?.aoeYield[rank-1]??0:0;let y=0,time=1;
 switch(source){case 'Basic Scarecrow':time=rank?0.7:0.8;y=marginal;break;case 'Scary Mike':case 'Laurie the Chuckle Crow':y=.2+marginal;break;case 'Emerald Turtle':case 'Sir Goldensnout':y=.5;break;case 'Tin Turtle':y=.1;break;case 'Queen Cornelia':y=1;break;case 'Gnome':y=10;break;}
 return {source,yield:Math.round(y*100)/100,time};
}
export function targetEffects(target:LayoutPiece,pieces:readonly LayoutPiece[],ranks:Ranks):AoeEffect[]{const seen=new Set<AoeSource>();return pieces.flatMap(s=>{if(!isAoeSource(s.name)||seen.has(s.name))return [];seen.add(s.name);return eligible(s.name,target)&&zoneContains(s,target,ranks)&&(s.name!=='Gnome'||gnomeReady(s,pieces))?[effectFor(s.name,ranks)]:[]});}
export function isTarget(p:LayoutPiece){return p.name==='Crop Plot'||(TARGET_ROCKS as readonly string[]).includes(p.name)}
export function totals(pieces:readonly LayoutPiece[],ranks:Ranks){const result=new Map<string,{name:string;count:number;boosted:number;yield:number;faster:number}>();for(const p of pieces.filter(isTarget)){const name=p.name==='Crop Plot'?p.crop??'':p.name;const effects=targetEffects(p,pieces,ranks);const row=result.get(name)??{name,count:0,boosted:0,yield:0,faster:0};row.count++;if(effects.length)row.boosted++;row.yield+=effects.reduce((n,e)=>n+e.yield,0);if(effects.some(e=>e.time<1))row.faster++;result.set(name,row);}return [...result.values()].map(row=>({...row,yield:Math.round(row.yield*100)/100}));}
export function autoFillZone(pieces:readonly LayoutPiece[],source:LayoutPiece,target:Pick<LayoutPiece,'name'|'crop'>,ranks:Ranks):LayoutPiece[]{if(!isAoeSource(source.name)||!eligible(source.name,target)||source.name==='Gnome'&&!gnomeReady(source,pieces))return [...pieces];let next=[...pieces],id=Math.max(0,...pieces.map(p=>p.id))+1;for(const point of zoneCells(source,ranks)){const p={id:id++,...target,...point};if(canPlace(next,p))next.push(p)}return next;}
export function initialLayout():LayoutPiece[]{const source:LayoutPiece={id:1,name:'Basic Scarecrow',x:5,y:1};return autoFillZone([source],source,{name:'Crop Plot',crop:'Sunflower'},DEFAULT_RANKS)}
