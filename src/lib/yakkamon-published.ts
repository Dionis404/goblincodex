import { ykData, type YkSpecies } from './yakkamon';
import { monSlug } from './yakkamon-slugs';

export function publishedMons() {
  const spriteManifest=ykData<{sprites:{id:string;ok:boolean}[]}>('world/sprites.json');
  const available=new Set(spriteManifest.sprites.filter(s=>s.ok).map(s=>s.id));
  const species=ykData<YkSpecies[]>('species.json').filter(mon=>mon.name&&available.has(mon.id));
  const slugs=new Set<string>();
  for (const mon of species) {
    const slug=monSlug(mon);
    if (slugs.has(slug)) throw new Error(`Duplicate Yakkamon slug: ${slug}`);
    slugs.add(slug);
  }
  return species;
}
