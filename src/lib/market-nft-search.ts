import { FARM_COLLECTIBLE_IDS } from './farm-market-ids.generated';
import { WEARABLE_NAMES } from './wearableNames';
import { tradeableCollectibleNames,isMarketResource,isWearableTradeable } from './tradeable';
import { RESOURCE_FILTERS,matchesResourceBoost } from './catalog-resource-filters';

export type NftKind='all'|'collectibles'|'wearables';
export type NftBoostFilter='all'|'with'|'without';
export type NftBoostStatus='with'|'without'|'unknown';
export type NftEffect={text:string;negative:boolean};
type CatalogEffect={shortDescription:string;shortDescriptionRu:string;boostType:string|null;affectedStat:string|null;isDebuff:boolean};
export type MarketCatalogInput={name:string;type:string;boosts:CatalogEffect[]};
export type MarketNftItem={
  key:string;name:string;kind:Exclude<NftKind,'all'>;bonus:NftBoostStatus;
  effects:NftEffect[];
};
type IndexedItem=MarketNftItem&{normalizedName:string;effectText:string[]};
export type MarketNftPage={items:MarketNftItem[];page:number;pages:number;total:number;start:number;catalogAvailable:boolean;counts:Record<NftBoostStatus,number>};
export const NFT_PAGE_SIZE=8;
const normalize=(value:string)=>value.toLowerCase().replace(/ё/g,'е').normalize('NFKC').replace(/[^\p{L}\p{N}%+.-]+/gu,' ').trim();
const typeWords:Record<string,string>={speed:'скорость ускорение ускоряет speed',yield:'количество yield',xp:'опыт xp experience'};
function effectWords(b:CatalogEffect){
  const identified=RESOURCE_FILTERS.filter(r=>matchesResourceBoost(b,r));
  const resources=identified.map(r=>[r.name,r.english,r.aliases??''].join(' ')).join(' ');
  // Generic 'yield' is used for many non-crop bonuses in the catalog.
  // Never label those as crop yield merely because the parser says yield.
  const groups=[identified.some(r=>r.group==='Урожай')?'урожай':'',identified.some(r=>r.group==='Добыча')?'добыча':''].join(' ');
  return normalize([b.shortDescription,b.shortDescriptionRu,resources,groups,b.boostType?typeWords[b.boostType]??'':'',b.affectedStat??''].join(' '));
}
function termMatches(text:string,term:string){
  if(/^[а-я]+$/.test(term)){
    const words=text.match(/[а-я]+/g)??[];
    if(words.some(w=>w.startsWith(term)))return true;
    // Match common Russian inflections without matching the middle of
    // unrelated words (e.g. 'рост' inside 'скорость').
    if(term.length>=5){
      const stem=term.replace(/(?:иями|ями|ами|ого|ому|ыми|ими|ая|яя|ое|ее|ые|ие|ов|ей|ом|ем|ам|ям|ах|ях|а|я|ы|и|у|ю|е|о)$/,'');
      if(stem.length>=4&&stem!==term)return words.some(w=>w.startsWith(stem));
    }
    return false;
  }
  return text.includes(term);
}
export function buildMarketNftIndex(catalog:MarketCatalogInput[],now=Date.now()):IndexedItem[]{
  const map=new Map(catalog.map(x=>[x.type+'|'+x.name.toLowerCase(),x]));
  const entries:IndexedItem[]=[];
  const add=(name:string,key:string,kind:Exclude<NftKind,'all'>)=>{
    const source=map.get((kind==='wearables'?'wearable':'collectible')+'|'+name.toLowerCase());
    const effects=(source?.boosts??[]).filter(b=>b.shortDescriptionRu?.trim()||b.shortDescription?.trim());
    entries.push({name,key,kind,normalizedName:normalize(name),
      bonus:source==null?'unknown':effects.length>0?'with':source.boosts.length>0?'unknown':'without',
      effects:effects.map(b=>({text:(b.shortDescriptionRu||b.shortDescription).trim(),negative:b.isDebuff})),
      effectText:effects.map(effectWords)});
  };
  for(const name of tradeableCollectibleNames(now)){
    if(isMarketResource(name))continue;
    const id=FARM_COLLECTIBLE_IDS[name];
    if(Number.isSafeInteger(id)&&id>0)add(name,'collectibles-'+id,'collectibles');
  }
  for(const [id,name] of Object.entries(WEARABLE_NAMES)){
    if(isWearableTradeable(name,now))add(name,'wearables-'+id,'wearables');
  }
  return entries.sort((a,b)=>a.name.localeCompare(b.name,'ru')||a.key.localeCompare(b.key));
}
export function searchMarketNfts(index:IndexedItem[],{kind='all',bonus='all',query='',page=0,reveal='',catalogAvailable=true}:{
  kind?:NftKind;bonus?:NftBoostFilter;query?:string;page?:number;reveal?:string;catalogAvailable?:boolean;
}={}):MarketNftPage{
  const q=normalize(query),terms=q.split(/\s+/).filter(Boolean);
  const counts:Record<NftBoostStatus,number>={with:0,without:0,unknown:0};
  const found:{item:MarketNftItem;rank:number}[]=[];
  for(const row of index){
    if(kind!=='all'&&row.kind!==kind)continue;
    const missing=terms.filter(t=>!termMatches(row.normalizedName,t));
    const matches=row.effectText.map((text,i)=>({i,score:missing.filter(t=>termMatches(text,t)).length})).filter(x=>x.score===missing.length);
    // One effect must satisfy all terms not already present in the name.
    // Avoid claiming an unrelated bonus applies to a queried resource.
    if(missing.length&&!matches.length)continue;
    counts[row.bonus]++;
    if(bonus!=='all'&&row.bonus!==bonus)continue;
    const first=matches[0]?.i??0;
    const effects=row.effects.length>0?[row.effects[first],...row.effects.filter((_,i)=>i!==first)]:[];
    const rank=q&&row.normalizedName===q?3:q&&row.normalizedName.startsWith(q)?2:terms.length&&!missing.length?1:0;
    found.push({item:{key:row.key,name:row.name,kind:row.kind,bonus:row.bonus,effects},rank});
  }
  found.sort((a,b)=>b.rank-a.rank||a.item.name.localeCompare(b.item.name,'ru')||a.item.key.localeCompare(b.item.key));
  const total=found.length,pages=Math.max(1,Math.ceil(total/NFT_PAGE_SIZE));
  const revealIndex=reveal?found.findIndex(x=>x.item.key===reveal):-1;
  const current=revealIndex>=0?Math.floor(revealIndex/NFT_PAGE_SIZE):Math.max(0,Math.min(pages-1,Number.isFinite(page)?Math.trunc(page):0));
  const start=current*NFT_PAGE_SIZE;
  return {items:found.slice(start,start+NFT_PAGE_SIZE).map(x=>x.item),page:current,pages,total,start,catalogAvailable,counts};
}
