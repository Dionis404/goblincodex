import type { APIRoute } from 'astro';
import { sitemapHost } from '../lib/seo-sitemap';
export const prerender=false;
export const GET:APIRoute=({request})=>{
  const host=sitemapHost(request.headers.get('host'));
  // Do not block crawling of development pages: robots need to see noindex
  // to remove any URLs previously discovered. No sitemap is advertised there.
  const text=host?`User-agent: *\nAllow: /\n\nSitemap: https://${host}/sitemap-index.xml\n`:'User-agent: *\nAllow: /\n';
  return new Response(text,{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=300'}});
};
