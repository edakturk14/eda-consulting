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
  assert.equal(origin, 'https://pushtoprod.studio');
  const titles = new Set();
  const descriptions = new Set();
  for (const page of pages) {
    const html = read(`.${page.path}index.html`);
    const canonical = `${origin}${page.path}`;
    const title = decode(html.match(/<title>(.*?)<\/title>/)[1]);
    assert.equal(title, page.title);
    if (page.id === 'home') assert.equal(title, 'Push to Prod Studio');
    assert.match(title, /Push to Prod Studio/);
    titles.add(title);
    descriptions.add(meta(html, 'description'));
    assert.equal(meta(html, 'description'), page.description);
    assert.equal(meta(html, 'og:title'), title);
    assert.equal(meta(html, 'twitter:title'), title);
    assert.equal(meta(html, 'og:description'), page.description);
    assert.equal(meta(html, 'twitter:description'), page.description);
    assert.equal(meta(html, 'og:url'), canonical);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`));
    assert.equal(meta(html, 'og:site_name'), 'Push to Prod Studio');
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
    const website = graph(html).find(node => node['@type'] === 'WebSite');
    const person = graph(html).find(node => node['@type'] === 'Person');
    assert.equal(website['@id'], webpage.isPartOf['@id']);
    const studio = graph(html).find(node => node['@type'] === 'Organization');
    assert.equal(studio.name, 'Push to Prod Studio');
    assert.equal(studio.founder['@id'], person['@id']);
    assert.equal(website.publisher['@id'], studio['@id']);
    assert.equal(webpage.about['@id'], ['home','work-with-me','release-brief','docs-readiness'].includes(page.id) ? studio['@id'] : person['@id']);
    assert.equal(person.url, `${origin}/#about`);
    assert.equal(studio.mainEntityOfPage['@id'], `${origin}/#webpage`);
    if (page.id === 'home') assert.equal(webpage.mainEntity['@id'], studio['@id']);
  }
  assert.equal(titles.size, pages.length);
  assert.equal(descriptions.size, pages.length);
});

test('identity and service data describe the visible person and existing service cards', async () => {
  const {services, questions} = await import('../content/services.mjs');
  const home = read('index.html');
  const html = read('work-with-us/index.html');
  const visible = decode(html.slice(html.indexOf('<main')));
  const person = graph(home).find(node => node['@type'] === 'Person');
  const studio = graph(home).find(node => node['@type'] === 'Organization');
  const business = graph(html).find(node => node['@type'] === 'Service');
  assert.equal(person.name, 'Eda Akturk');
  assert.ok(person.sameAs.every(url => home.includes(url)));
  assert.ok(!('worksFor' in person));
  assert.ok(!('aggregateRating' in business));
  assert.ok(!('address' in business));
  assert.equal(business.provider['@id'], studio['@id']);
  assert.deepEqual(business.serviceType, services.map(service => service.name));
  assert.ok(!graph(html).some(node => node['@type'] === 'ProfessionalService'), 'No physical business is implied');
  const offers = business.hasOfferCatalog.itemListElement;
  assert.equal(offers.length, 4);
  const cards = [...visible.matchAll(/<article\b[^>]*class="service-card"[^>]*>[\s\S]*?<\/article>/g)].map(match => match[0]);
  assert.equal(cards.length, offers.length);
  for (const [index, {itemOffered:service}] of offers.entries()) {
    const source = services[index];
    const card = cards[index];
    assert.equal(service.name, source.name);
    assert.equal(service.description, source.description);
    assert.ok(card.includes(`id="${source.id}"`));
    assert.ok(card.includes(`<h3>${service.name}</h3>`));
    assert.ok(card.includes(service.description));
    assert.equal(service.provider['@id'], studio['@id']);
    assert.ok(!('price' in offers[index]));
    for (const example of source.examples) assert.ok(card.includes(`<li>${example}</li>`));
  }
  const faq = visible.match(/<section class="services-faq"[\s\S]*?<\/section>/)[0];
  assert.match(faq, /<h2[^>]*>FAQ<\/h2>/);
  const disclosures = [...faq.matchAll(/<details class="service-question"([^>]*)>([\s\S]*?)<\/details>/g)];
  assert.equal(disclosures.length, questions.length);
  for (const [index, question] of questions.entries()) {
    const [, attributes, content] = disclosures[index];
    assert.equal(/\bopen(?:\s|=|$)/.test(attributes), index === 0, 'The first answer is visible; other answers start collapsed');
    const summary = content.match(/^<summary>([\s\S]*?)<\/summary>/)[1].replace(/<[^>]*>/g, '');
    assert.equal(summary, question.question);
    assert.ok(content.replace(/<[^>]*>/g, '').includes(question.answer), 'Answers remain in static HTML without JavaScript');
  }
  assert.deepEqual(questions.map(item => item.question), [
    'Who do you work with?',
    'Can we start with one project?',
    'Do we need a project brief?',
    'Who will we work with?',
    'What do you need from our team?',
    'What happens after we reach out?',
  ]);
  assert.ok(visible.indexOf('id="project-enquiry"') > visible.indexOf(faq));
  assert.match(visible, /href="#project-enquiry" data-native-link>Tell us what you’re building<\/a>/);
  assert.ok(visible.includes('href="mailto:hello@pushtoprod.studio">hello@pushtoprod.studio</a>'));
  const faqData = graph(html).find(node => node['@type'] === 'FAQPage');
  assert.equal(faqData['@id'], graph(html)[0].hasPart['@id']);
  assert.equal(faqData.isPartOf['@id'], graph(html)[0]['@id']);
  assert.deepEqual(faqData.mainEntity, questions.map(({question, answer}) => ({
    '@type':'Question', name:question,
    acceptedAnswer:{'@type':'Answer', text:answer},
  })), 'Machine-readable answers must be exactly the existing visible FAQ copy');
});

test('the optional reading guide uses only current canonical pages and approved descriptions', async () => {
  const {origin, pages, studio} = await import('../content/site.mjs');
  const {identity} = await import('../content/seo.mjs');
  const {services} = await import('../content/services.mjs');
  const guide = read('llms.txt');
  assert.ok(guide.startsWith(`# ${studio.name}\n\n> ${studio.description}\n`));
  assert.equal(meta(read('index.html'), 'description'), studio.description);
  assert.equal(new Set(services.map(service => service.id)).size, services.length);
  for (const service of services) {
    assert.match(service.id, /^[a-z][a-z0-9-]*$/);
    assert.ok(guide.includes(`- [${service.name}](${origin}/work-with-us/#${service.id}): ${service.description}\n`));
  }
  const entries = guide.split('\n').filter(line => line.startsWith('- '));
  assert.equal(entries.length, services.length + pages.length + identity.profiles.length);
  for (const entry of entries) assert.match(entry, /^- \[[^\]]+\]\(https:\/\/[^)]+\)(?:: .+)?$/, 'Each section entry must be a link, not an unparsed plain bullet');
  for (const page of pages) {
    assert.ok(guide.includes(`[${page.title}](${origin}${page.path}): ${page.description}`));
    assert.ok(read(`.${page.path}index.html`).includes('<link rel="describedby" href="/llms.txt" type="text/plain"'));
  }
  for (const url of identity.profiles) assert.ok(guide.includes(`](${url})`));
  const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(sitemap, pages.map(page => `${origin}${page.path}`));
  assert.ok(!sitemap.includes(`${origin}/experience/`));
  assert.doesNotMatch(guide, /\/experience\/|\/events\/|\/api\/|\.preview\.|vercel\.app/);
});

test('sharing asset is a real 1200 by 630 PNG', async () => {
  const {social} = await import('../content/seo.mjs');
  assert.match(social.alt, /^Push to Prod Studio\./);
  const image = fs.readFileSync(path.join(root, social.image));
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
    fs.writeFileSync(path.join(sandbox, 'content/site.mjs'), originalConfig.replace(/export const origin = '[^']+';/, "export const origin = 'https://studio.example';"));
    execFileSync(process.execPath, ['scripts/build.mjs'], {cwd:sandbox, stdio:'pipe'});
    for (const route of ['', 'experience/', 'work/', 'work/release-brief/', 'work/docs-readiness/', 'writing/', 'work-with-us/', 'work-with-me/', 'events/']) {
      const html = fs.readFileSync(path.join(sandbox, route, 'index.html'), 'utf8');
      assert.ok(html.includes('https://studio.example/'));
      assert.ok(!html.includes('https://pushtoprod.studio'));
    }
    assert.match(fs.readFileSync(path.join(sandbox, 'robots.txt'), 'utf8'), /Sitemap: https:\/\/studio\.example\/sitemap\.xml/);
    const sitemap = fs.readFileSync(path.join(sandbox, 'sitemap.xml'), 'utf8');
    assert.equal((sitemap.match(/<loc>https:\/\/studio\.example/g) || []).length, 6);
    assert.ok(!sitemap.includes('https://pushtoprod.studio/'));
    const guide = fs.readFileSync(path.join(sandbox, 'llms.txt'), 'utf8');
    assert.ok(guide.includes('](https://studio.example/work-with-us/)'));
    assert.ok(!guide.includes('https://pushtoprod.studio'));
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
