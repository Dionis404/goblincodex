/** Generate the shared SFL icon registry from the game's ITEM_DETAILS, crop
 * lifecycle and wearable IDs. Only include real files checked into public.
 * Usage: node --import tsx scripts/sync-item-icons.ts /path/to/sunflower-land
 */
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseSpriteMap,parseCdnSpriteMap,parseWearableIds,extractNamedBlock} from './lib/sprite-map';
const source=process.argv[2]??'_sfl_temp';
const items=new Map([...parseSpriteMap(source),...parseCdnSpriteMap(source)]);
const wearables=new Map([...parseWearableIds(source)].map(([name,id])=>[name,`wearables/${id}.webp`]));
// The quoted Crystal Leaf key and seed stage are not returned by the crop parser.
const cropSource=readFileSync(join(source,'src/features/island/plots/lib/plant.ts'),'utf8');
for(const m of extractNamedBlock(cropSource,'IMAGES').matchAll(/(?:"([^"]+)"|(\w+)):\s*"([^"]+)"/g)){
 const name=m[1]??m[2],folder=m[3];
 items.set(name,`crops/${folder}/crop.png`);
 items.set(name+' Seed',`crops/${folder}/seed.png`);
}
const valid=(p:string)=>!p.startsWith('wearables/')&&p!=='icons/expression_confused.png'&&existsSync(join('public/sprites',p));
const sorted=(m:Map<string,string>,filter:(p:string)=>boolean)=>Object.fromEntries([...m].filter(([,p])=>filter(p)).sort(([a],[b])=>a.localeCompare(b,'en')));
const inventory=sorted(items,valid);
const clothing=sorted(wearables,p=>existsSync(join('public/sprites',p)));
writeFileSync('src/lib/item-icons.generated.json',JSON.stringify({inventory,clothing,missingWearables:[...wearables].filter(([,p])=>!existsSync(join('public/sprites',p))).map(([n])=>n).sort()},null,2)+'\n');
console.log(`${Object.keys(inventory).length} item icons; ${Object.keys(clothing).length} wearable icons`);
