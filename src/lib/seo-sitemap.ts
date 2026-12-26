import { getCollection } from 'astro:content';
import { getCurrentChapter, getPastChapters } from './chapters';
import { SECTIONS as YAKKAMON_SECTIONS } from './yakkamon-nav';
import { publishedMons } from './yakkamon-published';
import { resourcePages, resourcePath } from './yakkamon-resource-pages';
import { monPath } from './yakkamon-slugs';
import { isDevHost, isLocalHost, isTestHost, sectionForHost } from './subdomains';

const MAIN='goblincodex.fun';
type SitemapEntry={path:string;lastmod?:string};
export function sitemapHost(host:string|null) {
  if(isDevHost(host)||isTestHost(host)||isLocalHost(host)) return null;
  const section=sectionForHost(host);
  if(section) return `${section.prefix}.${MAIN}`;
  if(host?.split(':')[0]===MAIN||host?.split(':')[0]==='goblincodex.ru')return MAIN;
  return null;
}
export function escapeXml(value:string) {
  return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
}
function date(value?:string) {
  return value && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) && Number.isFinite(Date.parse(value)) ? value.slice(0,10) : undefined;
}
export async function entriesFor(host:string):Promise<SitemapEntry[]> {
  const section=sectionForHost(host)?.id;
  let entries:SitemapEntry[];
  if(section==='blog') {
    const news=await getCollection('news',({data})=>!data.draft);
    entries=[{path:'/news'},...news.map(({data})=>({path:`/news/${data.shortId}`,lastmod:date(data.date)}))];
  } else if(section==='sfl') {
    const guides=await getCollection('guides',({data})=>!data.draft);
    entries=[
      ...['/codex','/codex/farms','/codex/chapter/past','/codex/chapter/auctions-history','/codex/community/lp-leaderboard','/codex/community/tickets-leaderboard'].map(path=>({path})),
      ...(getCurrentChapter()?[{path:'/codex/chapter/auction-tiers'}]:[]),
      ...getPastChapters().map(c=>({path:`/codex/chapter/${c.slug}`})),
      ...guides.map(({id,data})=>({path:`/codex/${id}`,lastmod:date(data.updatedDate??data.publishDate)})),
    ];
  } else if(section==='yakk') {
    const guides=await getCollection('yakkamon',({data})=>!data.draft&&!data.archived);
    entries=[
      {path:'/yakkamon'}, {path:'/yakkamon/kalkulyator-ochkov'},
      ...YAKKAMON_SECTIONS.map(s=>({path:`/yakkamon/${s.slug}`})),
      ...guides.map(({id,data})=>({path:`/yakkamon/${id}`,lastmod:date(data.updatedDate??data.publishDate)})),
      ...publishedMons().map(mon=>({path:monPath(mon)})),
      ...resourcePages().map(resource=>({path:resourcePath(resource.id)})),
    ];
  } else {
    entries=['/','/about','/donate','/tools','/tools/expansion-calculator','/tools/xp-calculator'].map(path=>({path}));
  }
  // Prevent duplicate entries if a content slug is also a reference page.
  return [...new Map(entries.map(e=>[e.path,e])).values()].sort((a,b)=>a.path.localeCompare(b.path));
}
export function xmlResponse(body:string) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`,{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
}
