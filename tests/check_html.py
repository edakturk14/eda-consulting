"""Verify the static experience, crawlability, and all local proof/asset links."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ['/', '/work/', '/work/release-brief/', '/work/docs-readiness/', '/writing/', '/work-with-us/']
NAV_ROUTES = ['/work/', '/work-with-us/', '/writing/', '/#about', '/work-with-us/#project-enquiry']


class Page(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.ids = set()
        self.links = []
        self.headings = 0
        self.current = []
        self.navigation = []
        self.canonical = None
        self.cards = 0
        self.noindex = False
        self.refresh = None
        self.file = file
        self.feed(file.read_text())

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            assert attrs['id'] not in self.ids, f'Duplicate ID: {self.file}: {attrs["id"]}'
            self.ids.add(attrs['id'])
        if tag == 'h1':
            self.headings += 1
        if tag == 'article':
            self.cards += 'card' in attrs.get('class', '').split()
            assert 'hidden' not in attrs, f'Hidden content in {self.file}'
        if tag == 'meta' and attrs.get('name') == 'robots':
            self.noindex = 'noindex' in attrs['content']
        if tag == 'meta' and attrs.get('http-equiv', '').lower() == 'refresh':
            self.refresh = attrs['content'].replace(' ', '')
        if tag in ('a', 'link') and 'href' in attrs:
            self.links.append(attrs['href'])
        if 'src' in attrs:
            self.links.append(attrs['src'])
        if attrs.get('rel') == 'canonical':
            self.canonical = attrs['href']
        if attrs.get('aria-current') == 'page':
            self.current.append(attrs.get('href'))
        if tag == 'a' and 'nav-link' in attrs.get('class', '').split():
            self.navigation.append(attrs['href'])
        if tag == 'img':
            assert attrs.get('alt') or (attrs.get('alt') == '' and attrs.get('aria-hidden') == 'true'), f'Missing image description in {self.file}'
        if attrs.get('target') == '_blank':
            assert 'noopener' in attrs.get('rel', '')


pages = {route: Page(ROOT / route.lstrip('/') / 'index.html') for route in ROUTES}
site_origin = pages['/'].canonical.rstrip('/')
assert {'about', 'about-heading', 'about-teams-title'} <= pages['/'].ids
for route, page in pages.items():
    assert page.headings == 1, f'Expected one main heading: {route}'
    assert not page.noindex and page.refresh is None, f'Unexpected noindex or redirect: {route}'
    active = '/work/' if route in ('/work/release-brief/', '/work/docs-readiness/') else route
    assert page.current == ([active] if active in NAV_ROUTES else []), f'Incorrect active navigation: {route}'
    assert page.canonical == site_origin + route
    assert page.navigation == NAV_ROUTES, f'Incorrect navigation: {route}'
    assert {link for link in page.links if link.startswith('mailto:')} == {'mailto:hello@pushtoprod.studio'}, f'Incorrect email: {route}'
    assert '{{' not in page.file.read_text(), f'Unrendered template: {route}'
    for link in page.links:
        url = urlsplit(link)
        if url.scheme or url.netloc:
            continue
        target_route = url.path or route
        if target_route in pages:
            if url.fragment:
                assert unquote(url.fragment) in pages[target_route].ids, f'Broken anchor: {route} → {link}'
        else:
            file = ROOT / target_route.lstrip('/')
            assert file.is_file(), f'Missing asset: {route} → {link}'

assert pages['/work/'].cards == 16
assert '/work/release-brief/' in pages['/work/'].links
assert '/work/docs-readiness/' in pages['/work/'].links
assert '/work/#work-tools' in pages['/work/release-brief/'].links
assert '/work/#work-tools' in pages['/work/docs-readiness/'].links
assert pages['/writing/'].cards == 3
experience = Page(ROOT / 'experience/index.html')
assert experience.noindex and experience.refresh == '0;url=/#about', 'Redirect old experience bookmarks to About'
assert '/#about' in experience.links and not experience.headings
sitemap = ET.parse(ROOT / 'sitemap.xml')
urls = [node.text for node in sitemap.findall('.//{*}loc')]
assert sorted(urls) == sorted(page.canonical for page in pages.values())
print(f'Checked {len(pages)} static pages, {sum(page.cards for page in pages.values())} portfolio cards, the Experience redirect, navigation, metadata, sitemap, and all local links/assets.')
