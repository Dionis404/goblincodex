import type { APIRoute } from 'astro';
import { entriesFor, escapeXml, sitemapHost, xmlResponse } from '../lib/seo-sitemap';
export const prerender=false;
export const GET:APIRoute=async({request})=>{
  const host=sitemapHost(request.headers.get('host'));
  if(!host)return new Response('Not found',{status:404});
  const entries=await entriesFor(host);
  return xmlResponse(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map(entry=>`<url><loc>${escapeXml(new URL(entry.path,`https://${host}`).href)}</loc>${entry.lastmod?`<lastmod>${entry.lastmod}</lastmod>`:''}</url>`).join('\n')}</urlset>`);
};
