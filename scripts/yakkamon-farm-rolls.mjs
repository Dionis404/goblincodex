/** Generate witnessed compatible farmer plans with synthetic identities, no player data.
 * node --experimental-vm-modules scripts/yakkamon-farm-rolls.mjs /path/to/verified/assets
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir=resolve(process.argv[2]??'_yakkamon_raw');
const ctx=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
const asset=(file,hash)=>{
 const bytes=readFileSync(join(dir,file));
 if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Unverified client asset '+file);
 return bytes.toString();
};
const elementsName='elements-dkJUwP8Y.js', listingName='yakkamonListings-Bvx5UR-K.js';
const elements=new vm.SourceTextModule(asset(elementsName,'bf7389f2ef96a72c0c208b469cb535fc62b6014848d01bb6241469f04a183960'),{context:ctx});
const listing=new vm.SourceTextModule(asset(listingName,'ccb1b19c7c54fbda98f5331e308e177129f16c0d4fc2360e944c57a9d6c04bc4')+'\nexport {ct as farmConflict,Gn,Un,Ua,Ep,Ut,_p};',{context:ctx});
await listing.link(s=>{if(s==='./'+elementsName)return elements;throw Error(s)});
await listing.evaluate({timeout:5000});
const {Gn,Un,Ua,Ep,Ut,_p,farmConflict,gJ:fullRoll}=listing.namespace;
const root='data/yakkamon/';
const read=f=>JSON.parse(readFileSync(root+f,'utf8'));
const skills=read('skills.json').filter(s=>s.usage==='work').map(s=>s.id);
const species=read('species.json').filter(s=>s.name);
const samples=512, bySpecies={};
for(const m of species){
 const entries=Object.fromEntries([0,2,3].flatMap(v=>['S','B'].map(t=>[t+':'+v,new Map()])));
 for(let i=0;i<samples;i++){
   // The generator builds Gn once; variants and tiers affect only postprocessing.
   const pool=Un(Gn(m.id,Math.imul(i+1,2654435761)>>>0,'codex-farm-synthetic-'+i),'farmer');
   for(const variant of [0,2,3]){
     const base=Ut(Ep(Ua(pool,'farmer',variant||undefined),m.id),'farmer',m.id);
     for(const tier of ['S','B']){
       const r=tier==='S'?_p(base,'farmer',m.id):base;
       if(i===0){const direct=fullRoll(m.id,Math.imul(i+1,2654435761)>>>0,'codex-farm-synthetic-'+i,[tier],variant||undefined,'farmer');if(JSON.stringify(r.usablePool)!==JSON.stringify(direct.usablePool)||JSON.stringify(r.skillLevels)!==JSON.stringify(direct.skillLevels))throw Error('Optimized generation diverged '+m.id);}
       const p=r.usablePool.map((id,j)=>[id,r.skillLevels[j]]).filter(([,lv])=>lv<=10);
       entries[tier+':'+variant].set(JSON.stringify(p),p);
     }
   }
 }
 const cases=Object.fromEntries(Object.entries(entries).map(([k,p])=>[k,[...p.values()]]));
 bySpecies[m.id]=cases;
 console.log(m.id,Object.values(cases).reduce((n,p)=>n+p.length,0));
}
const conflicts=Object.fromEntries(skills.map(id=>[id,skills.filter(other=>other!==id&&farmConflict(id,[other]))]).filter(([,a])=>a.length));
const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+,-./:;<=>?@[]^_{|}~';
const skillIds=[...new Set(Object.values(bySpecies).flatMap(cs=>Object.values(cs).flatMap(ps=>ps.flatMap(p=>p.map(([id])=>id)))))].sort();
if(skillIds.length>alphabet.length)throw Error('Farm roll alphabet too small');
for(const cs of Object.values(bySpecies)) for(const [key,ps] of Object.entries(cs)) cs[key]=ps.map(p=>p.map(([id,lv])=>{if(![1,4,8].includes(lv))throw Error('Unexpected work unlock '+lv);return alphabet[skillIds.indexOf(id)]+lv}).join(''));
writeFileSync(root+'world/farm-rolls.json',JSON.stringify({source:'https://yakkamon.com/assets/'+listingName,samplesPerCase:samples,bySpecies,conflicts,skillIds})+'\n');
