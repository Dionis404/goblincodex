import { FARM_COLLECTIBLE_IDS, FARM_WEARABLE_IDS } from './farm-market-ids.generated';
import seed from '../data/auction-treasury-snapshot.json';

// Official game treasury and Polygon mainnet ERC-1155 item contracts.
// This is an observed wallet balance, not a future auction allocation.
export const TREASURY = '0x1DB57407EE80709D4d862fe81399FBB35B8B9586';
export const TREASURY_CONTRACTS = {
  collectible: '0x22d5f9B75c524Fec1D6619787e582644CD4D7422',
  wearable: '0x4bb5b2461e9Ef782152c3a96698b2a4cF55B6162',
} as const;
type ItemType = keyof typeof TREASURY_CONTRACTS;
type Item = { type: string; name: string };
type Token = { type: ItemType; id: number; key: string };
export type TreasurySnapshot = { wallet:string; chainId:number; block:number; timestamp:string; balances:Record<string,number>; supplies:Record<string,number> };
// Canonical Multicall3 on Polygon mainnet. Each read is totalSupply(uint256) on
// the same game ERC-1155 contracts and pinned to the same block as balanceOfBatch.
export const POLYGON_MULTICALL3='0xcA11bde05977b3631167028862bE2a173976CA11';
export type TreasurySummary = { block:number; timestamp:string; checked:number; positive:number; copies:number; unknown:number; supplyChecked:number; supplyAtLimit:number; supplyOverLimit:number };
type Rpc = (method:string,params:unknown[])=>Promise<unknown>;
const TTL=6*3600_000, RETRY=30*60_000;

export function treasuryToken(item:Item):Token|null {
  if (item.type !== 'collectible' && item.type !== 'wearable') return null;
  const map=item.type==='collectible'?FARM_COLLECTIBLE_IDS:FARM_WEARABLE_IDS;
  if (!Object.hasOwn(map,item.name)) return null;
  const id=map[item.name];
  return Number.isSafeInteger(id)&&id>=0?{type:item.type,id,key:`${item.type}:${id}`}:null;
}
function word(n:number) { if(!Number.isSafeInteger(n)||n<0) throw Error('Invalid ABI word'); return n.toString(16).padStart(64,'0'); }
export function treasuryBatchData(ids:number[]) {
  const n=ids.length;
  if(!n||n>100) throw Error('Invalid balanceOfBatch size');
  const account=TREASURY.slice(2).toLowerCase().padStart(64,'0');
  return '0x4e1273f4'+word(64)+word(64+32*(n+1))+word(n)+account.repeat(n)+word(n)+ids.map(word).join('');
}
function hexInt(x:unknown) { if(typeof x!=='string'||!/^0x[0-9a-f]+$/i.test(x)) throw Error('Invalid RPC quantity'); const n=Number(BigInt(x));if(!Number.isSafeInteger(n)||n<0)throw Error('RPC quantity overflow');return n; }
export function decodeTreasuryBatch(x:unknown,n:number):number[] {
  if(typeof x!=='string'||!/^0x[0-9a-f]+$/i.test(x))throw Error('Invalid balanceOfBatch result');
  const body=x.slice(2);if(body.length!==(n+2)*64||hexInt('0x'+body.slice(0,64))!==32||hexInt('0x'+body.slice(64,128))!==n)throw Error('Invalid ABI balance array');
  return Array.from({length:n},(_,i)=>hexInt('0x'+body.slice(128+i*64,192+i*64)));
}
// ABI aggregate3((address,bool,bytes)[]) with allowFailure=true; this batches
// dozens of read-only totalSupply calls into one bounded eth_call.
export function supplyBatchData(tokens:readonly Token[]) {
  if(!tokens.length||tokens.length>100)throw Error('Invalid supply batch size');
  const tuples=tokens.map(t=>{const data='bd85b039'+word(t.id);return TREASURY_CONTRACTS[t.type].slice(2).toLowerCase().padStart(64,'0')+word(1)+word(96)+word(data.length/2)+data.padEnd(Math.ceil(data.length/64)*64,'0');});
  let offset=tokens.length*32;const offsets=tuples.map(t=>{const current=word(offset);offset+=t.length/2;return current;});
  return '0x82ad56cb'+word(32)+word(tokens.length)+offsets.join('')+tuples.join('');
}
export function decodeSupplyBatch(x:unknown,n:number):(number|null)[] {
  if(typeof x!=='string'||!/^0x[0-9a-f]+$/i.test(x)||x.length%2!==0)throw Error('Invalid aggregate3 result');
  const body=x.slice(2);const read=(byte:number)=>{if(!Number.isSafeInteger(byte)||byte<0||byte*2+64>body.length)throw Error('Invalid tuple offset');return hexInt('0x'+body.slice(byte*2,byte*2+64));};
  if(read(0)!==32||read(32)!==n)throw Error('Unexpected aggregate3 array');
  return Array.from({length:n},(_,i)=>{
    const offset=read(64+i*32);if(offset<n*32||offset%32!==0)throw Error('Invalid aggregate3 tuple');
    const tuple=64+offset,status=read(tuple),dataOffset=read(tuple+32);
    if((status!==0&&status!==1)||dataOffset!==64)throw Error('Unexpected aggregate3 tuple');
    const size=read(tuple+dataOffset);if(size*2+2*(tuple+dataOffset+32)>body.length)throw Error('Invalid return data size');
    if(status!==1||size!==32)return null;
    try{return read(tuple+dataOffset+32);}catch{return null;}
  });
}
async function polygonRpc(method:string,params:unknown[]) {
  const response=await fetch(process.env.POLYGON_TREASURY_RPC_URL || 'https://polygon-bor-rpc.publicnode.com',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(7000),
  });
  if(!response.ok)throw Error(`Polygon RPC HTTP ${response.status}`);
  const data=await response.json();if(data?.error||data?.id!==1||!Object.hasOwn(data,'result'))throw Error('Polygon RPC returned an invalid response');return data.result;
}
export async function fetchTreasurySnapshot(items:readonly Item[],rpc:Rpc=polygonRpc):Promise<TreasurySnapshot> {
  const tokens=[...new Map(items.map(treasuryToken).filter((t):t is Token=>t!==null).map(t=>[t.key,t])).values()];
  if(!tokens.length)throw Error('No mapped tokens');
  const [chain,blockHex]=await Promise.all([rpc('eth_chainId',[]),rpc('eth_blockNumber',[])]);
  if(hexInt(chain)!==137)throw Error('Wrong treasury chain');
  const block=hexInt(blockHex);
  const blockInfo=await rpc('eth_getBlockByNumber',[blockHex,false]) as {number?:unknown;timestamp?:unknown}|null;
  if(!blockInfo||hexInt(blockInfo.number)!==block)throw Error('Wrong treasury block');
  const timestamp=new Date(hexInt(blockInfo.timestamp)*1000).toISOString();
  if(Date.parse(timestamp)>Date.now()+5*60_000)throw Error('Treasury block timestamp is in future');
  const groups=(Object.keys(TREASURY_CONTRACTS) as ItemType[]).map(type=>({type,tokens:tokens.filter(t=>t.type===type)}));
  const balances:Record<string,number>={},supplies:Record<string,number>={};
  // At most two parallel contract reads, each bounded to 100 IDs per call.
  // All chunks use the same verified block and no game API quota.
  await Promise.all(groups.map(async group=>{
    for(let i=0;i<group.tokens.length;i+=100){
      const batch=group.tokens.slice(i,i+100);
      const result=await rpc('eth_call',[{to:TREASURY_CONTRACTS[group.type],data:treasuryBatchData(batch.map(t=>t.id))},blockHex]);
      decodeTreasuryBatch(result,batch.length).forEach((value,j)=>{balances[batch[j].key]=value;});
    }
  }));
  // One aggregate call per <=100 tokens. The response is per-token and a
  // failed subcall remains unknown. Reject a completely failed refresh rather
  // than discarding an earlier confirmed complete snapshot.
  for(let i=0;i<tokens.length;i+=100){
    const batch=tokens.slice(i,i+100);
    const result=await rpc('eth_call',[{to:POLYGON_MULTICALL3,data:supplyBatchData(batch)},blockHex]);
    decodeSupplyBatch(result,batch.length).forEach((value,j)=>{if(value!==null&&value>=balances[batch[j].key])supplies[batch[j].key]=value;});
  }
  if(!Object.keys(supplies).length)throw Error('No verified token supplies');
  return {wallet:TREASURY,chainId:137,block,timestamp,balances,supplies};
}
export const seededTreasurySnapshot:TreasurySnapshot=seed;
export function treasuryBalance(item:Item,snapshot:TreasurySnapshot):number|null {
  const token=treasuryToken(item);if(!token||!Object.hasOwn(snapshot.balances,token.key))return null;
  const count=snapshot.balances[token.key];return Number.isSafeInteger(count)&&count>=0?count:null;
}
export function polygonSupply(item:Item,snapshot:TreasurySnapshot):number|null {
  const token=treasuryToken(item);if(!token||!Object.hasOwn(snapshot.supplies,token.key))return null;
  const count=snapshot.supplies[token.key];return Number.isSafeInteger(count)&&count>=0&&(treasuryBalance(item,snapshot)??0)<=count?count:null;
}
export function polygonMintHeadroom(item:Item&{total:number},snapshot:TreasurySnapshot):number|null {
  const supply=polygonSupply(item,snapshot);
  return supply!==null&&Number.isSafeInteger(item.total)&&item.total>=supply?item.total-supply:null;
}
export function summarizeTreasury(items:readonly (Item&{total?:number})[],snapshot:TreasurySnapshot):TreasurySummary {
  let checked=0,positive=0,copies=0,supplyChecked=0,supplyAtLimit=0,supplyOverLimit=0;
  for(const item of items){
    const balance=treasuryBalance(item,snapshot);if(balance!==null){checked++;if(balance>0){positive++;copies+=balance;}}
    const supply=polygonSupply(item,snapshot);if(supply!==null){supplyChecked++;if(item.total!==undefined){if(supply===item.total)supplyAtLimit++;else if(supply>item.total)supplyOverLimit++;}}
  }
  return {block:snapshot.block,timestamp:snapshot.timestamp,checked,positive,copies,unknown:items.length-checked,supplyChecked,supplyAtLimit,supplyOverLimit};
}
// Retain the last complete verified block (or shipped evidence on cold start).
// A failed refresh never substitutes zero or overwrites the last good snapshot.
export function createTreasuryReader(fetcher=fetchTreasurySnapshot,initial=seededTreasurySnapshot,now=Date.now) {
  let snapshot=initial,refreshAt=0,pending:Promise<TreasurySnapshot>|null=null;
  return async (items:readonly Item[]):Promise<TreasurySnapshot>=>{
    if(pending)return pending;
    if(now()<refreshAt)return snapshot;
    pending=Promise.resolve().then(()=>fetcher(items)).then(next=>{
      if(next.block<snapshot.block||Date.parse(next.timestamp)<Date.parse(snapshot.timestamp))throw Error('Treasury snapshot went backwards');
      snapshot=next;refreshAt=now()+TTL;return snapshot;
    }).catch(()=>{refreshAt=now()+RETRY;return snapshot;}).finally(()=>{pending=null;});
    return pending;
  };
}
export const getTreasurySnapshot=createTreasuryReader();
