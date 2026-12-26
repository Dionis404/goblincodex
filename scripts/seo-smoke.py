"""Integration audit of the built Astro server, using the intended public Hosts.
Run: HOST=127.0.0.1 PORT=4185 node dist/server/entry.mjs
     python3 scripts/seo-smoke.py
"""
import concurrent.futures
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

BASE = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4185'
HOSTS = ['goblincodex.fun','sfl.goblincodex.fun','yakk.goblincodex.fun','blog.goblincodex.fun']
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a,**kw):
        return None

def get(host,path):
    request=urllib.request.Request(BASE+path,headers={'Host':host,'User-Agent':'GoblinCodex-SEO-test'})
    try:
        with urllib.request.build_opener(NoRedirect()).open(request,timeout=40) as r:
            return r.status,r.headers,r.read().decode('utf-8','replace')
    except urllib.error.HTTPError as e:
        return e.code,e.headers,e.read().decode('utf-8','replace')

def check(url):
    p=urllib.parse.urlparse(url)
    code,h,s=get(p.hostname,p.path)
    canonical=re.search(r'<link rel="canonical" href="([^"]+)',s)
    robots=re.search(r'<meta name="robots" content="([^"]+)',s)
    if code!=200 or not canonical or canonical.group(1)!=url or (robots and 'noindex' in robots.group(1)) or 'noindex' in h.get('X-Robots-Tag',''):
        return (url,code,canonical.group(1) if canonical else None,robots.group(1) if robots else None)

def main():
    all_urls=[]
    for host in HOSTS:
        code,h,s=get(host,'/robots.txt')
        assert code==200 and f'Sitemap: https://{host}/sitemap-index.xml' in s,(host,code,s)
        code,h,s=get(host,'/sitemap-index.xml')
        assert code==200 and f'https://{host}/sitemap-0.xml' in s,(host,code,s)
        code,h,s=get(host,'/sitemap-0.xml')
        assert code==200 and 'application/xml' in h.get('Content-Type'),(host,code)
        urls=[e.text for e in ET.fromstring(s).iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
        assert len(urls)==len(set(urls)) and all(urllib.parse.urlparse(u).hostname==host for u in urls)
        all_urls.extend(urls)
        print(host,len(urls),flush=True)
        assert not any('/rynok' in u or '/redkie-yakkamony' in u or '/codex/prices' in u for u in urls)
    mon_urls=[u for u in all_urls if '/yakkamon/mon/' in u]
    assert len(mon_urls)>=39
    resource_urls=[u for u in all_urls if '/yakkamon/resursy/' in u]
    assert len(resource_urls)==12
    code,h,s=get('yakk.goblincodex.fun','/yakkamon/resursy/clay')
    assert code==200 and 'Карьер нужно сначала открыть' in s and '9,51' in s
    code,h,s=get('yakk.goblincodex.fun','/yakkamon/resursy/crystalcrop')
    assert code==200 and 'Напарник для мутации' in s and 'Камень' in s
    code,h,s=get('yakk.goblincodex.fun','/yakkamon/ferma')
    assert all(urllib.parse.urlparse(u).path in s for u in resource_urls)
    import json,pathlib
    for host,key in json.loads(pathlib.Path('scripts/seo-indexnow-keys.json').read_text()).items():
        code,h,s=get(host,f'/{key}.txt')
        assert code==200 and s.strip()==key,(host,code)
    for path in ['/','/yakkamon','/codex','/yakkamon/mon/araknit']:
        code,h,s=get('dev.goblincodex.fun',path)
        assert code==200 and 'noindex' in h['X-Robots-Tag'] and 'name="robots" content="noindex' in s,(path,code)
    code,h,s=get('dev.goblincodex.fun','/robots.txt')
    assert 'Sitemap:' not in s
    code,h,s=get('dev.goblincodex.fun','/sitemap-index.xml')
    assert code==404
    code,h,s=get('yakk.goblincodex.fun','/yakkamon/mon/placeholder24')
    assert code==301 and h['Location'].endswith('/yakkamon/mon/araknit'),(code,h['Location'])
    code,h,s=get('yakk.goblincodex.fun','/yakkamon/mon/unknown')
    assert code==404
    code,h,s=get('yakk.goblincodex.fun','/yakkamon/mon/araknit')
    assert 'Раскопать пласт' in s and 'Клеверный луг' in s and 'Araknit' in s
    code,h,s=get('yakk.goblincodex.fun','/yakkamon')
    assert all(urllib.parse.urlparse(u).path in s for u in mon_urls)
    code,h,s=get('yakk.goblincodex.fun','/yakkamon/spawn-i-biomy')
    assert code==200 and 'name="robots" content="noindex' in s,(code,s[:300])
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        errors=[e for e in pool.map(check,all_urls) if e]
    print('Checked',len(all_urls),'canonical, indexable, HTTP 200; errors:',errors,flush=True)
    assert not errors

if __name__=='__main__':
    main()
