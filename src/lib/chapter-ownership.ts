export interface OwnershipRow {
 chapter:string;item:string;item_type:'collectible'|'wearable';origin?:string|null;
 holders:number;total:number|string;
}
export interface OwnershipSnapshot {date:string|null;chapter:string|null;rows:OwnershipRow[]}
type WatchItem={name:string;type:string;origin?:string};
export type DatedOwnership=OwnershipRow&{copies:number;date:string};
const keyOf=(type:string,name:string)=>type+':'+name;
/** Each count is from one actual snapshot; a manually verified fallback can
 * fill a missing collector row but must never override a newer observation. */
export function mergeChapterOwnership(chapter:string|null,watch:readonly WatchItem[]|undefined,snapshots:readonly (OwnershipSnapshot|null)[]){
 if(!chapter)return [];
 const wanted=watch?new Map(watch.map(w=>[keyOf(w.type,w.name),w])):null;
 const rows=new Map<string,DatedOwnership>();
 for(const snap of snapshots){
  if(!snap||snap.chapter!==chapter||typeof snap.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(snap.date)||!Number.isFinite(Date.parse(snap.date+'T00:00:00Z'))||!Array.isArray(snap.rows))continue;
  const seen=new Set<string>();
  for(const row of snap.rows){
   if(!row||row.chapter!==chapter||typeof row.item!=='string'||!row.item.trim()||!['collectible','wearable'].includes(row.item_type)||!Number.isSafeInteger(row.holders)||row.holders<0||!(typeof row.total==='number'||typeof row.total==='string'&&row.total.trim()))continue;
   const copies=Number(row.total),key=keyOf(row.item_type,row.item);
   if(!Number.isSafeInteger(copies)||copies<row.holders||seen.has(key)||(wanted&&!wanted.has(key)))continue;
   seen.add(key);
   const prior=rows.get(key);if(prior&&prior.date>=snap.date)continue;
   rows.set(key,{...row,origin:wanted?.get(key)?.origin??row.origin,copies,date:snap.date});
  }
 }
 return wanted?[...wanted.keys()].flatMap(k=>{const r=rows.get(k);return r?[r]:[]}):[...rows.values()];
}
