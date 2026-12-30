#!/usr/bin/env node
// Historical Polygon secondary sales only. Invoke from repository root.
// OPENSEA_API_KEY=<your key> node scripts/collect-opensea-history.mjs [--ids=wearable:164,collectible:466]
// Or --anonymous once, subject to OpenSea's own daily key quota. Never rotate to evade limits.
// Default: documented chapters 1..8; --include-unknown also checks chapter 0.
// Safe to stop and resume; --max-requests=N allows bounded runs.
// --list --pending shows the next unfinished NFTs; --report is offline and spends no API/key quota.
// Documented auction NFTs (including old lots missing an origin entry) run before cosmetics;
// --auction-only limits a backfill to that group. HTTP 429 stops without spending another request.
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

export const BEFORE = 1734307200; // 2024-12-16 00:00 UTC, in-game marketplace launch day
const API = 'https://api.opensea.io/api/v2';
export const CONTRACTS = {
  collectible: '0x22d5f9b75c524fec1d6619787e582644cd4d7422',
  wearable: '0x4bb5b2461e9ef782152c3a96698b2a4cf55b6162',
};
const HEX_TX = /^0x[0-9a-f]{64}$/i;
const HEX_ADDRESS = /^0x[0-9a-f]{40}$/i;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const saleKey = sale => [sale.t, sale.tx.toLowerCase(), sale.q, sale.p, sale.d, sale.s].join(':');

// API v2 sale event quantity is the total of this ERC1155 token; payment.quantity
// is the raw total payment for the sale. Never round raw values or assume a USD rate.
export function normalizeSale(event, item) {
  if (event?.event_type !== 'sale' || event.bundle || event.is_bundle === true) return null;
  const nft = event.nft;
  if (nft?.identifier != null && String(nft.identifier) !== String(item.id)) return null;
  if (nft?.contract && String(nft.contract).toLowerCase() !== CONTRACTS[item.type]) return null;
  if (nft?.chain && nft.chain !== 'polygon') return null;
  const t = Number(event.event_timestamp);
  const q = Number(event.quantity);
  const d = event.payment?.decimals == null ? NaN : Number(event.payment.decimals);
  const p = String(event.payment?.quantity ?? '');
  const s = String(event.payment?.symbol ?? '');
  const tx = String(event.transaction ?? '').toLowerCase();
  if (!Number.isSafeInteger(t) || t <= 0 || t >= BEFORE || !Number.isSafeInteger(q) || q < 1 ||
      !Number.isSafeInteger(d) || d < 0 || d > 36 || !/^[1-9][0-9]*$/.test(p) ||
      !s || s.length > 30 || !HEX_TX.test(tx)) return null;
  const out = { t, q, d, p, s, tx };
  const address = event.payment?.token_address;
  if (typeof address === 'string' && HEX_ADDRESS.test(address)) out.a = address.toLowerCase();
  if (typeof event.order_hash === 'string' && HEX_TX.test(event.order_hash)) out.o = event.order_hash.toLowerCase();
  return out;
}

export function mergeSales(existing, incoming) {
  const merged = new Map();
  for (const sale of [...existing, ...incoming]) {
    const key = saleKey(sale);
    const old = merged.get(key);
    // Order hash distinguishes separate matching fills if supplied. Seed rows have
    // no hash: replace them with a verified API row when identity fields match.
    if (!old || (!old.o && sale.o)) merged.set(key, sale);
    else if (old.o && sale.o && old.o !== sale.o) merged.set(key + ':' + sale.o, sale);
  }
  return [...merged.values()].sort((a, b) => a.t - b.t || a.tx.localeCompare(b.tx));
}

export function retryDelay(raw, fallback = 60000) {
  if (raw == null) return fallback;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(1000, seconds * 1000);
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? Math.max(1000, timestamp - Date.now()) : fallback;
}

export function buildCandidates(origins, maps, includeUnknown = false, legacy = []) {
  const candidates = new Map();
  const add = item => {
    const prior = candidates.get(item.key);
    candidates.set(item.key, prior ? {...prior, chapter: Math.min(prior.chapter,item.chapter), auction:prior.auction || item.auction} : item);
  };
  for (const [key, entries] of Object.entries(origins.data)) {
    const split = key.indexOf(':');
    const type = key.slice(0, split);
    const name = key.slice(split + 1);
    const id = maps[type]?.[name];
    if (!Number.isSafeInteger(id) || id <= 0 || !CONTRACTS[type]) continue;
    const chapter = Math.min(...entries.filter(e => Number.isInteger(e.chapter) && e.chapter > 0).map(e => e.chapter));
    if (!(chapter <= 8) && !(includeUnknown && entries.some(e => e.chapter === 0))) continue;
    const auction = entries.some(e=>e.method==='auctioneer' && (e.chapter===0 && includeUnknown || e.chapter>0 && e.chapter<=8));
    add({type, name, id, key: type + ':' + id, chapter, auction});
  }
  // Old scheduled auction lots are independent evidence of availability, even
  // when the game's origin catalog lacks the item or tags it chapter 0. Only use
  // exact names/IDs verified against the game mapping; never guess aliases.
  for (const lot of legacy) {
    const {type,name,tokenId:id,chapter,startAt} = lot;
    const t = Date.parse(startAt)/1000;
    if (!CONTRACTS[type] || !Number.isSafeInteger(id) || id <= 0 || maps[type]?.[name]!==id ||
        !Number.isSafeInteger(chapter) || chapter<1 || chapter>8 || !Number.isFinite(t) || t>=BEFORE) continue;
    add({type,name,id,key:type+':'+id,chapter,auction:true});
  }
  return [...candidates.values()].sort((a,b)=>Number(b.auction)-Number(a.auction)||a.chapter-b.chapter||a.name.localeCompare(b.name));
}

// A partially collected NFT always takes precedence, so a one-request budget
// can actually finish its history instead of opening a new item every time.
export function pendingCandidates(items, archive, progress = {}, refresh = false) {
  const finished = item => archive.items[item.key]?.complete || archive.items[item.key]?.unavailable;
  if (refresh) return items;
  const pending = items.filter(item=>!finished(item));
  const score = item => progress[item.key]?.cursor ? 2 : archive.items[item.key]?.sales?.length ? 1 : 0;
  return pending.map((item,index)=>({item,index})).sort((a,b)=>score(b.item)-score(a.item)||a.index-b.index).map(x=>x.item);
}

export function archiveCoverage(items, archive, progress={}) {
  const pending = pendingCandidates(items,archive,progress);
  let complete=0, empty=0, unavailable=0, partial=0, sales=0, excluded=0;
  for (const item of items) {
    const entry = archive.items[item.key];
    if (!entry) continue;
    sales += Array.isArray(entry.sales) ? entry.sales.length : 0;
    excluded += Number.isSafeInteger(entry.excluded) && entry.excluded>=0 ? entry.excluded : 0;
    if (entry.unavailable) unavailable++;
    else if (entry.complete) { complete++; if (!entry.sales?.length) empty++; }
    else partial++;
  }
  return {candidates:items.length,auctionCandidates:items.filter(i=>i.auction).length,complete,empty,unavailable,partial,sales,excluded,
    unattempted:items.length-complete-unavailable-partial,pending:pending.length,next:pending[0]?.key??null};
}

async function readJson(path, fallback) {
  try { return JSON.parse(await fs.readFile(path,'utf8')); }
  catch(e) { if(e.code === 'ENOENT') return fallback; throw e; }
}
async function saveJson(path, data) {
  const temp = path + '.tmp';
  await fs.writeFile(temp, JSON.stringify(data) + '\n');
  await fs.rename(temp, path);
}
async function main() {
  const argv = process.argv.slice(2);
  const arg = name => argv.find(x => x.startsWith('--' + name + '='))?.slice(name.length+3);
  const file = arg('output') ?? 'src/data/opensea-legacy-sales.json';
  const maxRequests = Number(arg('max-requests') ?? 500);
  if (!Number.isSafeInteger(maxRequests) || maxRequests < 1) throw Error('Invalid --max-requests.');
  const origin = JSON.parse(await fs.readFile('src/data/item-origins.json','utf8'));
  const mapping = await fs.readFile('src/lib/farm-market-ids.generated.ts','utf8');
  const readMap = key => JSON.parse(mapping.match(new RegExp('export const FARM_'+key+'_IDS: Record<string, number> = (\\{[^\\n]*\\});'))?.[1] ?? '{}');
  const maps = {collectible:readMap('COLLECTIBLE'),wearable:readMap('WEARABLE')};
  if (!Object.keys(maps.collectible).length || !Object.keys(maps.wearable).length) throw Error('Cannot read NFT mappings.');
  const legacy = await readJson('src/data/legacy-auctions.json',{items:[]});
  let items = buildCandidates(origin, maps, argv.includes('--include-unknown'), legacy.items ?? []);
  if (argv.includes('--auction-only')) items = items.filter(i=>i.auction);
  const wanted = arg('ids')?.split(',').filter(Boolean);
  if (wanted) {
    items = wanted.map(key => {
      const [type,idstr] = key.split(':'); const id = Number(idstr);
      const name = Object.keys(maps[type] ?? {}).find(n=>maps[type][n] === id);
      if (!name || !CONTRACTS[type] || !Number.isSafeInteger(id)) throw Error('Unknown NFT: '+key);
      return items.find(item=>item.key===key) ?? {type,id,name,key,auction:false};
    });
  }
  const data = await readJson(file,{version:1,source:'OpenSea',chain:'polygon',before:BEFORE,items:{}});
  if (data.version!==1 || data.before!==BEFORE || data.chain!=='polygon') throw Error('Incompatible historical archive.');
  const progress = await readJson(file+'.progress.json',{});
  if (!data.items || typeof data.items!=='object') throw Error('Archive items missing.');
  if (argv.includes('--report')) { console.log(JSON.stringify(archiveCoverage(items,data,progress),null,2)); return; }
  const refresh = argv.includes('--refresh');
  items = argv.includes('--list') && !argv.includes('--pending') ? items : pendingCandidates(items,data,progress,refresh);
  if (argv.includes('--list')) { console.log(items.map(i => i.key+' '+i.name).join('\n')); return; }
  if (!items.length) { console.log('No unfinished NFTs in this selection.'); return; }
  let key = process.env.OPENSEA_API_KEY;
  if (!key && argv.includes('--anonymous')) {
    const response = await fetch(API+'/auth/keys',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw Error('OpenSea key request failed: HTTP '+response.status+'. Do not rotate or retry key quota.');
    const body = await response.json(); key = body.api_key;
  }
  if (!key) throw Error('Set OPENSEA_API_KEY, or explicitly pass --anonymous once.');
  let requestCount = 0, last = 0;
  let completed = 0;
  for (const item of items) {

    const entry = data.items[item.key] ?? {name:item.name,complete:false,sales:[]};
    entry.name = item.name; entry.complete = false; delete entry.unavailable;
    data.items[item.key] = entry;
    const state = argv.includes('--refresh') ? {} : (progress[item.key] ?? {});
    let cursor = state.cursor ?? null;
    const visited = new Set(cursor?[cursor]:[]);
    let count = Number(state.excluded ?? 0);
    for (;;) {
      if (requestCount >= maxRequests) { console.log('Request budget reached; resume with same command.'); return; }
      // 7 sec > 600 requests/hour nominal anonymous key budget; honor Retry-After.
      const remaining = 7100-(Date.now()-last); if (remaining>0) await sleep(remaining);
      const url = new URL(API+'/events/chain/polygon/contract/'+CONTRACTS[item.type]+'/nfts/'+item.id);
      url.searchParams.set('event_type','sale'); url.searchParams.set('before',String(BEFORE)); url.searchParams.set('limit','200');
      if(cursor) url.searchParams.set('next',cursor);
      const response = await fetch(url,{headers:{'X-API-KEY':key,Accept:'application/json'},signal:AbortSignal.timeout(45000)});
      last=Date.now(); requestCount++;
      if(response.status===429) {
        const delay = retryDelay(response.headers.get('retry-after'));
        console.warn('OpenSea rate limited. Stopped safely; resume after '+new Date(Date.now()+delay).toISOString()+' (Retry-After or 60s fallback). Existing archive and checkpoint preserved.');
        // A daily quota can outlast the job. Do not retry or obtain a new key.
        process.exitCode = 75;
        return;
      }
      if(response.status===404) {
        // This token may never have been minted on Polygon. Preserve known rows
        // and mark missing separately from a successful empty history.
        entry.unavailable = true;
        await fs.mkdir(join(file,'..'),{recursive:true});
        await saveJson(file,data);
        delete progress[item.key];
        await saveJson(file+'.progress.json',progress);
        console.warn(item.key+' '+item.name+': NFT endpoint not found (HTTP 404).');
        break;
      }
      if(!response.ok) { throw Error('OpenSea '+item.key+': HTTP '+response.status+'; existing snapshot preserved.'); }
      const payload = await response.json();
      if(!Array.isArray(payload.asset_events)) throw Error('Unexpected OpenSea response for '+item.key);
      const normalized = payload.asset_events.map(e=>normalizeSale(e,item)).filter(Boolean);
      count+=payload.asset_events.length-normalized.length;
      entry.sales = mergeSales(entry.sales, normalized);
      const next = payload.next || null;
      if(next && visited.has(next)) throw Error('Repeated cursor for '+item.key+'; stop and inspect.');
      if(next) visited.add(next);
      entry.complete=!next;
      entry.excluded=count;
      await fs.mkdir(join(file,'..'),{recursive:true});
      // Save rows before checkpoint. A restart can re-read the last page, never lose rows.
      await saveJson(file,data);
      if(next) progress[item.key]={cursor:next,excluded:count};
      else delete progress[item.key];
      await saveJson(file+'.progress.json',progress);
      if(!next){ completed++; console.log(item.key+' '+item.name+': '+entry.sales.length+' sales; '+count+' excluded.'); break; }
      cursor=next;
    }
  }
  console.log('Completed '+completed+' NFTs using '+requestCount+' sale requests.');
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e=>{console.error(e.message);process.exitCode=1;});
