import type { APIRoute } from 'astro';
import { sitemapHost, xmlResponse } from '../lib/seo-sitemap';
export const prerender=false;
export const GET:APIRoute=({request})=>{
  const host=sitemapHost(request.headers.get('host'));
  if(!host)return new Response('Not found',{status:404});
  return xmlResponse(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://${host}/sitemap-0.xml</loc></sitemap></sitemapindex>`);
};
