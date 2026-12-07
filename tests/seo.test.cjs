const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const decode = text => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) => ({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[key]));
const graph = html => JSON.parse(html.match(/<script type="application\/ld\+json" id="site-structured-data">([\s\S]*?)<\/script>/)[1])['@graph'];
const meta = (html, field) => decode(html.match(new RegExp(`<meta (?:name|property)="${field}" content="([^"]*)"`))[1]);

test('each route has aligned search, sharing, canonical and linked page metadata', async () => {
  const {origin, pages} = await import('../content/site.mjs');
  const {social} = await import('../content/seo.mjs');
  const titles = new Set();
  const descriptions = new Set();
  for (const page of pages) {
    const html = read(`.${page.path}index.html`);
    const canonical = `${origin}${page.path}`;
    const title = decode(html.match(/<title>(.*?)<\/title>/)[1]);
    assert.equal(title, page.title);
    assert.match(title, /Eda Akturk/);
    titles.add(title);
    descriptions.add(meta(html, 'description'));
    assert.equal(meta(html, 'description'), page.description);
    assert.equal(meta(html, 'og:title'), title);
    assert.equal(meta(html, 'twitter:title'), title);
    assert.equal(meta(html, 'og:description'), page.description);
    assert.equal(meta(html, 'twitter:description'), page.description);
    assert.equal(meta(html, 'og:url'), canonical);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`));
    assert.equal(meta(html, 'og:site_name'), 'Eda Akturk');
    assert.equal(meta(html, 'twitter:card'), 'summary_large_image');
    assert.equal(meta(html, 'og:image'), `${origin}${social.image}`);
    assert.equal(meta(html, 'twitter:image'), `${origin}${social.image}`);
    assert.equal(meta(html, 'og:image:alt'), social.alt);
    assert.equal(meta(html, 'twitter:image:alt'), social.alt);
    assert.ok(!html.includes('{{'));
    assert.ok(!html.includes('name="robots" content="noindex"'));
    const webpage = graph(html)[0];
    assert.equal(webpage.url, canonical);
    assert.equal(webpage['@id'], `${canonical}#webpage`);
    assert.equal(webpage.name, title);
    assert.equal(webpage.isPartOf['@id'], `${origin}/#website`);
  }
  assert.equal(titles.size, pages.length);
  assert.equal(descriptions.size, pages.length);
});

test('identity and service data describe the visible person and existing service cards', async () => {
  const {services, questions} = await import('../content/services.mjs');
  const home = read('index.html');
  const html = read('work-with-me/index.html');
  const visible = decode(html.slice(html.indexOf('<main')));
  const person = graph(home).find(node => node['@type'] === 'Person');
  const business = graph(html).find(node => node['@type'] === 'ProfessionalService');
  assert.equal(person.name, 'Eda Akturk');
  assert.ok(person.sameAs.every(url => home.includes(url)));
  assert.ok(!('worksFor' in person));
  assert.ok(!('aggregateRating' in business));
  assert.ok(!('address' in business));
  const offers = business.hasOfferCatalog.itemListElement;
  assert.equal(offers.length, 4);
  for (const [index, {itemOffered:service}] of offers.entries()) {
    assert.equal(service.name, services[index].name);
    assert.ok(visible.includes(`<h3>${service.name}</h3>`));
    assert.ok(visible.includes(service.description));
    assert.equal(service.provider['@id'], person['@id']);
    assert.ok(!('price' in offers[index]));
    for (const example of services[index].examples) assert.ok(visible.includes(`<li>${example}</li>`));
  }
  const faq = visible.match(/<section class="services-faq"[\s\S]*?<\/section>/)[0];
  assert.match(faq, /<h2[^>]*>FAQ<\/h2>/);
  const disclosures = [...faq.matchAll(/<details class="service-question"([^>]*)>([\s\S]*?)<\/details>/g)];
  assert.equal(disclosures.length, questions.length);
  for (const [index, question] of questions.entries()) {
    const [, attributes, content] = disclosures[index];
    assert.doesNotMatch(attributes, /\bopen(?:\s|=|$)/, 'Each answer starts collapsed');
    const summary = content.match(/^<summary>([\s\S]*?)<\/summary>/)[1].replace(/<[^>]*>/g, '');
    assert.equal(summary, question.question);
    assert.ok(content.replace(/<[^>]*>/g, '').includes(question.answer), 'Answers remain in static HTML without JavaScript');
  }
  assert.ok(faq.includes('href="mailto:edakturk19@gmail.com"'));
  assert.match(faq, /href="#project-enquiry" data-native-link>Fill out the form below<\/a>/);
  assert.match(faq, /href="mailto:edakturk19@gmail.com">send me an email<\/a>/);
});

test('sharing asset is a real 1200 by 630 PNG', () => {
  const image = fs.readFileSync(path.join(root, 'assets/social/eda-akturk.png'));
  assert.equal(image.subarray(1, 4).toString(), 'PNG');
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
  assert.ok(image.length < 1024 * 1024);
});

test('one origin edit changes generated URLs without changing live hosting settings', () => {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'eda-seo-'));
  const hosting = read('vercel.json');
  const cname = fs.existsSync(path.join(root, 'CNAME')) ? read('CNAME') : null;
  const originalConfig = read('content/site.mjs');
  try {
    // Isolate all writes; only assets are shared read-only with the real checkout.
    for (const directory of ['content', 'scripts']) fs.cpSync(path.join(root, directory), path.join(sandbox, directory), {recursive:true});
    for (const entry of fs.readdirSync(root, {withFileTypes:true})) {
      if (entry.isFile() && /\.(?:css|js|png|svg|ico|jpeg)$/.test(entry.name)) fs.copyFileSync(path.join(root, entry.name), path.join(sandbox, entry.name));
    }
    fs.symlinkSync(path.join(root, 'assets'), path.join(sandbox, 'assets'), process.platform === 'win32' ? 'junction' : 'dir');
    fs.writeFileSync(path.join(sandbox, 'vercel.json'), hosting);
    if (cname !== null) fs.writeFileSync(path.join(sandbox, 'CNAME'), cname);
    fs.writeFileSync(path.join(sandbox, 'content/site.mjs'), originalConfig.replace(/export const origin = '[^']+';/, "export const origin = 'https://edaakturk.com';"));
    execFileSync(process.execPath, ['scripts/build.mjs'], {cwd:sandbox, stdio:'pipe'});
    for (const route of ['', 'experience/', 'work/', 'writing/', 'work-with-me/', 'events/']) {
      const html = fs.readFileSync(path.join(sandbox, route, 'index.html'), 'utf8');
      assert.ok(html.includes('https://edaakturk.com/'));
      assert.ok(!html.includes('https://www.edatweets.com'));
    }
    assert.match(fs.readFileSync(path.join(sandbox, 'robots.txt'), 'utf8'), /Sitemap: https:\/\/edaakturk\.com\/sitemap\.xml/);
    const sitemap = fs.readFileSync(path.join(sandbox, 'sitemap.xml'), 'utf8');
    assert.equal((sitemap.match(/<loc>https:\/\/edaakturk\.com/g) || []).length, 5);
    assert.ok(!sitemap.includes('www.edatweets.com'));
    assert.equal(fs.readFileSync(path.join(sandbox, 'vercel.json'), 'utf8'), hosting);
    assert.equal(fs.existsSync(path.join(sandbox, 'CNAME')) ? fs.readFileSync(path.join(sandbox, 'CNAME'), 'utf8') : null, cname);
    assert.match(read('robots.txt'), /User-agent: \*\nAllow: \/\n/);
  } finally {
    fs.rmSync(sandbox, {recursive:true, force:true});
  }
  assert.equal(read('content/site.mjs'), originalConfig);
  assert.equal(read('vercel.json'), hosting);
  assert.equal(fs.existsSync(path.join(root, 'CNAME')) ? read('CNAME') : null, cname);
});

test('JSON-LD text cannot close its enclosing script element', async () => {
  const {structuredData} = await import('../content/seo.mjs');
  const description = '</script><script>unexpected()</script>';
  const result = structuredData({id:'work', path:'/work/', title:'Projects', description});
  assert.ok(!result.includes('<'));
  assert.equal(JSON.parse(result)['@graph'][0].description, description);
});
