from pathlib import Path
from bs4 import BeautifulSoup
from urllib.parse import urlsplit, unquote
import json, sys
root=Path(__file__).resolve().parents[1]
problems=[]
routes=json.loads((root/'manus-routes.json').read_text())['routes']
for route in routes:
    name='index.html' if route['path']=='/' else route['path'].lstrip('/')
    p=root/name;soup=BeautifulSoup(p.read_text(),'html.parser')
    if not (root/'public'/name).exists():problems.append(name+': missing public route')
    if len(soup.find_all('h1'))!=1:problems.append(name+': expected one H1')
    for query in ['title','meta[name="description"]','link[rel="canonical"]','meta[property="og:image"]','nav[aria-label="Primary navigation"]','main#main','footer[data-site-footer]','a.skip-link']:
        if not soup.select_one(query):problems.append(name+': missing '+query)
    for tag in soup.find_all(['a','img','script','link']):
        attr='href' if tag.name in ['a','link'] else 'src'
        value=tag.get(attr,'');url=urlsplit(value)
        if url.scheme or url.netloc or not url.path or url.path.startswith('/_vercel/'):continue
        target=root/(unquote(url.path).lstrip('/') if url.path.startswith('/') else str(Path(name).parent/unquote(url.path)))
        if url.path=='/':target=root/'index.html'
        if not target.exists():problems.append(name+': missing target '+value)
        elif not (root/'public'/target.relative_to(root)).exists():problems.append(name+': target excluded from public output '+value)
        if tag.name=='a' and url.fragment and target.exists() and target.suffix=='.html':
            destination=BeautifulSoup(target.read_text(),'html.parser')
            if not destination.find(id=unquote(url.fragment)):problems.append(name+': missing anchor '+value)
        if tag.name=='img' and not tag.has_attr('alt'):problems.append(name+': image missing alt')
print('Audited',len(routes),'routes.')
if problems:
    print('\n'.join(problems));sys.exit(1)
print('PASS: metadata, semantic landmarks, shared navigation, local links, anchors and image alternatives.')
