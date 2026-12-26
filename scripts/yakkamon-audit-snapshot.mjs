/** Offline snapshot from the two public client modules verified on 2026-12-26.
 * Supply an explicit folder containing the three exact assets from /play; unknown
 * fingerprints fail closed. No requests, player identifiers or live account data.
 * The modules run in a context without process, require, fetch or dynamic code.
 * node --experimental-vm-modules scripts/yakkamon-audit-snapshot.mjs /path/to/assets
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
const root = resolve(process.argv[2] ?? '_yakkamon_raw');
const listingName = 'yakkamonListings-Bvx5UR-K.js';
const elementsName = 'elements-dkJUwP8Y.js';
const context = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
const verifiedSource = (name, hash) => {
 const bytes = readFileSync(join(root,name));
 if(createHash('sha256').update(bytes).digest('hex')!==hash) throw Error(`Unverified asset ${name}`);
 return bytes.toString('utf8');
};
const elements = new vm.SourceTextModule(verifiedSource(elementsName,'bf7389f2ef96a72c0c208b469cb535fc62b6014848d01bb6241469f04a183960'), { context, identifier: elementsName });
const listing = new vm.SourceTextModule(verifiedSource(listingName,'ccb1b19c7c54fbda98f5331e308e177129f16c0d4fc2360e944c57a9d6c04bc4'), { context, identifier: listingName });
await listing.link(spec => { if (spec === `./${elementsName}`) return elements; throw new Error(`Unexpected dependency ${spec}`); });
await listing.evaluate({ timeout: 5000 });
const { S: species, a: allGyms, gJ: makeRoll } = listing.namespace;
const out = 'data/yakkamon';
const read = file => JSON.parse(readFileSync(join(out,file),'utf8'));
const write = (file,data,indent=2) => writeFileSync(join(out,file),JSON.stringify(data,null,indent)+'\n');
const regions = ['clover','bramble','mistmere'];
const sections = {3:'west',6:'east',9:'farWest',12:'farEast'};
const normalize = x => JSON.parse(JSON.stringify(x));
if (Object.keys(species).length !== 60 || Object.keys(allGyms).length !== 46) throw new Error('Unexpected game catalog; verify a new fingerprint before updating');
const old = read('world/gyms.json');
const labels = Object.fromEntries(read('species.json').map(s=>[s.id,s.nameRu ?? null]));
for (const [id, g] of Object.entries(old.gyms)) {
 const fresh = normalize(allGyms[id]);
 if (!fresh) throw new Error(`Missing ${id}`);
 // Retain editorial translations/names, use current opponents and rewards.
 g.battles = fresh.battles.map(b=>({...b,team:b.team.map(m=>({...m,speciesRu:labels[m.species] ?? null}))}));
 g.place = fresh.place;
 g.rare = fresh.rare ?? null;
}
old.totals = Object.fromEntries(['coins','trainerXp'].map(k=>[k,Object.values(old.gyms).flatMap(g=>g.battles).reduce((n,b)=>n+b.reward[k],0)]));
write('world/gyms.json',old,1);
const source = `https://yakkamon.com/assets/${listingName}`;
const zones = Object.fromEntries(regions.map(z=>[z,Array.from({length:14},(_,i)=>{
 const floor=i+1; if (sections[floor]) return {floor,gymId:`${z}-${sections[floor]}`};
 const g=allGyms[`${z}-floor${floor}`]; if(!g) throw Error(`Missing ${z}/${floor}`);
 return {floor,battles:normalize(g.battles)};
})]));
write('world/towers.json',{source,verifiedAt:'2026-12-26',zones});
// The feeding constants below were verified against this exact chunk (read only).
verifiedSource('PanelButton-XVQdmlS4.js','3bac0bf3daeff884681d42e8957a268b7b699e4aff1504a593378ad2121ef4d6');
const {hB: rarityStars, ik: starter, jm: special} = listing.namespace;
const encounterIds=Object.keys(read('world/encounters.json').bySpecies);
const catchOdds=Object.fromEntries(encounterIds.map(id=>{const exoticSpecial=special(id);const stars=exoticSpecial?3:rarityStars(id)===1||starter(id)?1:rarityStars(id);return [id,{stars,appetite:({1:18,2:30,3:42})[stars],baseCrit:id==='abab'?.5:({1:.1,2:.06,3:.04})[stars],alwaysCalm:exoticSpecial||stars===1,randomFlee:exoticSpecial,fleeShare:stars===1?.3:1}]}));
write('world/catch-odds.json',{source:'https://yakkamon.com/assets/PanelButton-XVQdmlS4.js',verifiedAt:'2026-12-26',bySpecies:catchOdds});
// Legal examples generated from synthetic inputs only. They are samples, not
// an exhaustive list or probability estimates; never use a player's seed.
if (process.argv.includes('--rolls')) {
 const sprite = read('world/sprites.json');
 const known=new Set(read('skills.json').map(s=>s.id));
 const roles=['farmer','fighter'];
 const samplesPerCase=256;
 const bySpecies={};
 for (const {id,ok} of sprite.sprites) {
  if(!ok||!species[id]) continue;
  const result={};
  for(const role of roles){
   const cases={};
   for(const tier of ['S','B']){
    const rolls=new Map();
    for(let i=0;i<samplesPerCase;i++){
     const roll=makeRoll(id,(Math.imul(i+1,2654435761)>>>0),`codex-synthetic-${i}`,[tier],undefined,role);
     const pairs=roll.usablePool.map((skill,j)=>[skill,roll.skillLevels[j]]);
     if (pairs.some(([skill])=>!known.has(skill))) throw Error(`Unknown skill in ${id}`);
     // Only current early access levels. Later unlocks remain documented in dex.
     const reachable = pairs.filter(([,lv])=>lv<=(role==='farmer'?10:30));
     const key=JSON.stringify(reachable);
     rolls.set(key,reachable);
    }
    cases[tier]=[...rolls.values()];
   }
   result[role]=cases;
  }
  bySpecies[id]=result;
  console.log(id, result.farmer.S.length, result.fighter.S.length);
 }
 write('world/ideal-rolls.json',{source,verifiedAt:'2026-12-26',samplesPerCase,variant:'base',bySpecies},0);
}
