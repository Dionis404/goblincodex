/** Reproduce the known forbidden battle skill pairs from verified public assets.
 * node --experimental-vm-modules scripts/yakkamon-team-conflicts.mjs /path/to/assets
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir=resolve(process.argv[2]??'_yakkamon_raw');
const context=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
const elementsName='elements-dkJUwP8Y.js',listingName='yakkamonListings-Bvx5UR-K.js';
function verified(name,hash){const b=readFileSync(join(dir,name));if(createHash('sha256').update(b).digest('hex')!==hash)throw Error('Unverified asset '+name);return b.toString();}
const e=new vm.SourceTextModule(verified(elementsName,'bf7389f2ef96a72c0c208b469cb535fc62b6014848d01bb6241469f04a183960'),{context});
const l=new vm.SourceTextModule(verified(listingName,'ccb1b19c7c54fbda98f5331e308e177129f16c0d4fc2360e944c57a9d6c04bc4')+'\nexport {ct as conflict};',{context});
await l.link(s=>{if(s==='./'+elementsName)return e;throw Error(s)});await l.evaluate({timeout:5000});
const ids=Object.values(e.namespace.r).filter(s=>s.usage==='battle').map(s=>s.id);
const conflicts=Object.fromEntries(ids.map(id=>[id,ids.filter(other=>other!==id&&l.namespace.conflict(id,[other]))]).filter(([,v])=>v.length));
writeFileSync('data/yakkamon/world/team-conflicts.json',JSON.stringify({source:'https://yakkamon.com/assets/'+listingName,verifiedAt:'2026-12-26',conflicts})+'\n');
