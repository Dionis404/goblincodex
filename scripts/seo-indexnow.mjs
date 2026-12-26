/** IndexNow is a notification, not a guarantee of placement or indexing.
 * Run only after production deployment. Dry run by default.
 * node scripts/seo-indexnow.mjs --from=<previous-release-or-content-commit> [--submit]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const keys=JSON.parse(fs.readFileSync(new URL('./seo-indexnow-keys.json',import.meta.url),'utf8'));
const from=process.argv.find(a=>a.startsWith('--from='))?.slice(7);
const submit=process.argv.includes('--submit');
const workingTree=process.argv.includes('--working-tree');
if(workingTree&&submit)throw new Error('Working tree is only valid for a local dry run');
if(!from||from.startsWith('-'))throw new Error('Specify --from=<verified git ref> (dry-run; add --submit after production deploy)');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const changes=git('diff','--name-only','--diff-filter=AMDR',from,...(workingTree?[]:['HEAD'])).split('\n').filter(Boolean);
const exact=new Set(),prefixes=new Set(),deleted=new Set();
const main='https://goblincodex.fun',sfl='https://sfl.goblincodex.fun',yakk='https://yakk.goblincodex.fun',blog='https://blog.goblincodex.fun';
function published(file,old=false){
 try{let raw=old?git('show',`${from}:${file}`):fs.readFileSync(file,'utf8');
 const fm=raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1]??'';
 if(!fm||/^draft:\s*true\s*$/m.test(fm)||/^archived:\s*true\s*$/m.test(fm))return null;
 const matches=file.match(/^src\/content\/(news|guides|yakkamon)\/(.+)\.md$/);
 if(!matches)return null;
 const [,section,id]=matches;
 if(section==='news'){const num=fm.match(/^shortId:\s*(\d+)/m)?.[1];return num?`${blog}/news/${num}`:null}
 return section==='guides'?`${sfl}/codex/${id}`:`${yakk}/yakkamon/${id}`;
 }catch{return null}
}
for(const file of changes){
 if(/^src\/content\/(news|guides|yakkamon)\/.+\.md$/.test(file)){
   const current=published(file),previous=published(file,true);
   if(current)exact.add(current);
   if(previous&&previous!==current)deleted.add(previous);
 }
 if(file.startsWith('src/pages/yakkamon/mon/'))prefixes.add(`${yakk}/yakkamon/mon/`);
 else if(file.startsWith('src/pages/yakkamon/resursy/'))prefixes.add(`${yakk}/yakkamon/resursy/`);
 else if(file.startsWith('data/yakkamon/')){prefixes.add(`${yakk}/yakkamon/mon/`);prefixes.add(`${yakk}/yakkamon/resursy/`);exact.add(`${yakk}/yakkamon`);exact.add(`${yakk}/yakkamon/ferma`)}
 else if(/^src\/pages\/(?:codex|yakkamon|tools|news)\/.+\.astro$/.test(file)&&!file.includes('[')){
   const path=file.replace(/^src\/pages/,'').replace(/\/index\.astro$/,'').replace(/\.astro$/,'');
   const host=path.startsWith('/codex')?sfl:path.startsWith('/yakkamon')?yakk:path.startsWith('/news')?blog:main;
   exact.add(host+path);
 }else if(/^src\/pages\/(index|about|donate|tools|news)\.astro$/.test(file)){
   const path=file.replace(/^src\/pages/,'').replace(/\.astro$/,'').replace(/^\/index$/,'/');
   exact.add((path==='/news'?blog:main)+path);
 }
}
console.log(JSON.stringify({exact:[...exact],prefixes:[...prefixes],deleted:[...deleted]},null,2));
if(!submit)process.exit(0);
if(!exact.size&&!prefixes.size&&!deleted.size)process.exit(0);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function get(url){return fetch(url,{headers:{'User-Agent':'GoblinCodex-IndexNow/1.0','Cache-Control':'no-cache'},signal:AbortSignal.timeout(20000),redirect:'manual'});}
for(const [host,key] of Object.entries(keys)){
 const all=[...exact,...prefixes,...deleted].filter(url=>new URL(url).hostname===host);
 if(!all.length)continue;
 const keyLocation=`https://${host}/${key}.txt`;
 let verified=false;
 for(let attempt=0;attempt<6;attempt++){
   try{const response=await get(keyLocation);verified=response.ok&&(await response.text()).trim()===key}catch{}
   if(verified)break;
   await delay(5000);
 }
 if(!verified)throw new Error(`Production key not available: ${host}`);
 const res=await get(`https://${host}/sitemap-0.xml`);
 if(!res.ok)throw new Error(`Production sitemap unavailable: ${host}`);
 const xml=await res.text();
 const locs=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1].replace(/&amp;/g,'&'));
 const urls=locs.filter(url=>new URL(url).hostname===host&&(exact.has(url)||[...prefixes].some(prefix=>url.startsWith(prefix))));
 for(const url of deleted){
   if(new URL(url).hostname!==host)continue;
   const r=await get(url);
   if(r.status===404||r.status===410)urls.push(url);
 }
 const urlList=[...new Set(urls)];
 if(!urlList.length)continue;
 const response=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify({host,key,keyLocation,urlList}),signal:AbortSignal.timeout(20000)});
 console.log(`IndexNow ${host}: ${response.status}, ${urlList.length} changed URLs`);
 if(![200,202].includes(response.status))throw new Error(`IndexNow rejected notification: ${response.status}`);
}
