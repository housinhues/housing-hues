from pathlib import Path
from bs4 import BeautifulSoup
from urllib.parse import quote, urlsplit
import json, shutil, html

ROOT=Path(__file__).resolve().parents[1]
ORIGIN='https://www.housinghues.co.za'
PAGES={
'index.html':('Housing Hues — Creative and operational agency','Creative and operations under one roof. Housing Hues is a creative and operational agency in Klerksdorp, South Africa.'),
'about.html':('About the agency · Housing Hues','Housing Hues is a creative and operational agency in Klerksdorp. Creative direction and operational delivery under one roof.'),
'services.html':('Services · Create, build and run · Housing Hues','Create, build and run with Housing Hues: branding, photography, production, social media, websites, SEO and software, events, talent and operational support.'),
'work.html':('Selected work · Housing Hues','Selected Housing Hues work: websites, identities, campaigns, events and collaborations, with the role and the people involved.'),
'branding.html':('Branding & visual identity · Housing Hues','Explore Housing Hues visual identity, brand direction and campaign creative. See the agency’s role and discuss your next branding project.'),
'collabs.html':('Collaborations & partners · Housing Hues','Explore credited collaborations and partner work with Housing Hues. Propose a creative partnership or a collaborative campaign.'),
'talent.html':('Talent & booking enquiries · Housing Hues','Discover the existing Housing Hues talent roster and enquire about a booking for a shoot, event or campaign. Availability is confirmed individually.'),
'summerblow.html':('Klerksdorp Summer Blow · Housing Hues','Klerksdorp Summer Blow, 19 December 2026, New Axis at Thys Joint. Event listing, poster and artist credits, plus event production enquiries.'),
'request.html':('Start a project · Housing Hues','Tell Housing Hues what you need. Send a service-specific enquiry for creative work, talent, events, proposals or operational project support.'),
'privacy.html':('Privacy & enquiry information · Housing Hues','How Housing Hues handles your project enquiry, contact details, supporting links and website analytics, and how to ask about your information.')
}

def header(name):
    current='services.html' if name in ['branding.html','collabs.html','talent.html','summerblow.html'] else name
    links=[]
    for path,label in [('work.html','Work'),('services.html','Services'),('about.html','About'),('request.html','Start a project')]:
        cls=' class="nav-cta"' if path=='request.html' else ''
        aria=' aria-current="page"' if path==current else ''
        links.append(f'<a href="/{path}"{cls}{aria}>{label}</a>')
    return '<header class="site-header" data-site-header><a class="wordmark" href="/" aria-label="Housing Hues home">Housing Hues<small>Creative &amp; operational agency</small></a><nav class="primary-nav" aria-label="Primary navigation">'+''.join(links)+'</nav></header>'

FOOTER='''<footer class="site-footer" data-site-footer><div><p class="footer-brand">Housing Hues</p><p>Klerksdorp, South Africa<br>Creative direction. Practical delivery.</p><p class="footer-note">© 2026 Housing Hues</p></div><nav class="footer-links" aria-label="Explore and contact"><a href="/work.html">Selected work</a><a href="/services.html">Services</a><a href="/summerblow.html">Events</a><a href="/talent.html">Talent</a><a href="/branding.html">Branding</a><a href="/collabs.html">Collaborations</a><a href="/privacy.html">Privacy</a><a href="mailto:info@housinghues.co.za">info@housinghues.co.za</a><a href="tel:+27604561732" aria-label="Call Housing Hues" title="Call us"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg></a><a href="https://wa.me/27726440592" target="_blank" rel="noopener">WhatsApp ↗</a></nav></footer>'''

for file in sorted(ROOT.glob('*.html')):
    if file.name in ['index (1).html','motion.html']:continue
    soup=BeautifulSoup(file.read_text(), 'html.parser')
    if not soup.head or not soup.body:continue
    title,description=PAGES.get(file.name,(soup.title.get_text() if soup.title else 'Project · Housing Hues','Housing Hues is a creative and operational agency in Klerksdorp, South Africa.'))
    if soup.title:soup.title.string=title
    else:t=soup.new_tag('title');t.string=title;soup.head.append(t)
    for tag in list(soup.head.select('meta[name="description"],meta[property^="og:"],meta[name^="twitter:"],link[rel="canonical"],link[rel="icon"]')):tag.decompose()
    url=ORIGIN+('/' if file.name=='index.html' else '/'+file.name)
    tags=[('name','description',description),('property','og:title',title),('property','og:description',description),('property','og:type','website'),('property','og:site_name','Housing Hues'),('property','og:url',url),('property','og:image',ORIGIN+'/index-home-gallery.webp'),('property','og:image:alt','Housing Hues Marble Muse visual direction'),('name','twitter:card','summary_large_image'),('name','twitter:title',title),('name','twitter:description',description),('name','twitter:image',ORIGIN+'/index-home-gallery.webp')]
    for attr,key,val in tags:
        tag=soup.new_tag('meta');tag[attr]=key;tag['content']=val;soup.head.append(tag)
    if file.name!='404.html':
        tag=soup.new_tag('link',rel='canonical',href=url);soup.head.append(tag)
    soup.head.append(soup.new_tag('link',rel='icon',href='/img/hh-icon.webp',type='image/webp'))
    for link in list(soup.select('link[href*="fonts.googleapis.com"]')):link.decompose()
    for el in list(soup.select('[data-site-header]')):el.replace_with(BeautifulSoup(header(file.name),'html.parser'))
    for el in list(soup.select('[data-site-footer]')):el.replace_with(BeautifulSoup(FOOTER,'html.parser'))
    if not soup.select_one('.skip-link'):
        tag=soup.new_tag('a',href='#main',attrs={'class':'skip-link'});tag.string='Skip to main content';soup.body.insert(0,tag)
    main=soup.find('main')
    if main:main['id']='main'
    if not soup.select_one('script[src="/_vercel/insights/script.js"]'):
        soup.body.append(soup.new_tag('script',src='/_vercel/insights/script.js',defer=''))
    for a in soup.select('a[target="_blank"]'):a['rel']=['noopener','noreferrer']
    for image in soup.find_all('img'):
        if not image.has_attr('alt'):image['alt']=''
        image['decoding']='async'
    file.write_text(str(soup).rstrip()+'\n')

routes=[{'path':'/' if name=='index.html' else '/'+name,'title':value[0]} for name,value in PAGES.items() if (ROOT/name).exists()]
for p in ROOT.glob('project-*.html'):
    if not any(x['path']=='/'+p.name for x in routes):routes.append({'path':'/'+p.name,'title':BeautifulSoup(p.read_text(),'html.parser').title.get_text()})
(ROOT/'manus-routes.json').write_text(json.dumps({'routes':routes},indent=2)+'\n')
urls=[ORIGIN+r['path'] for r in routes]
(ROOT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join('<url><loc>'+html.escape(u)+'</loc><lastmod>2026-12-23</lastmod></url>\n' for u in urls)+'</urlset>\n')
(ROOT/'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+ORIGIN+'/sitemap.xml\n')

out=ROOT/'public';out.mkdir(exist_ok=True)
for p in list(out.iterdir()):
    if p.is_dir():shutil.rmtree(p)
    else:p.unlink()
allowed={'.html','.css','.js','.webp','.png','.jpeg','.jpg','.svg','.xml','.txt','.json'}
excluded={'package.json','package-lock.json','vercel.json','index (1).html','motion.html','hero3d.js','home-theme.css','index-home-marble-muse-cutout.png','index-home-hh-cube-selected-clean.png','index-home-gallery.jpeg'}
used_scripts=set()
for page in ROOT.glob('*.html'):
    for tag in BeautifulSoup(page.read_text(),'html.parser').select('script[src]'):
        url=urlsplit(tag['src'])
        if not url.scheme and not url.netloc:used_scripts.add(Path(url.path).name)
for p in ROOT.iterdir():
    if p.is_file() and p.suffix in allowed and p.name not in excluded and not p.name.startswith('.'):
        if p.suffix=='.js' and p.name not in used_scripts:continue
        if p.suffix=='.json' and p.name!='manus-routes.json':continue
        if p.name.startswith('index-home-concept-') or p.name in ['index-home-marble-muse.png','hh-homepage-statue-mockup.webp','housing-hues-hero-background.jpg']:continue
        shutil.copy2(p,out/p.name)
if (ROOT/'img').exists():shutil.copytree(ROOT/'img',out/'img',dirs_exist_ok=True)
for required in ('index-home-marble-muse-closeup.webp','index-home-gallery.webp'):
    if not (out/required).exists():raise SystemExit('Missing public asset: '+required)
print('Prepared',len(routes),'public routes with shared navigation and metadata.')
