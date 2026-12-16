const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {legacyDestination} = require('../gallery.js');
const readPage = route => fs.readFileSync(require.resolve(`..${route}index.html`), 'utf8');

test('primary navigation opens the Services page and links Work with us to its enquiry form on every page', async () => {
  const {pages} = await import('../content/site.mjs');
  const expected = [
    ['Work', '/work/'],
    ['Services', '/work-with-us/'],
    ['Writing', '/writing/'],
    ['About', '/#about'],
    ['Work with us', '/work-with-us/#project-enquiry'],
  ];
  for (const page of pages) {
    const html = readPage(page.path);
    const nav = html.match(/<nav\b[^>]*id="site-navigation"[^>]*>([\s\S]*?)<\/nav>/)[1];
    const links = [...nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
    assert.deepEqual(links.map(([, href, body]) => [body.replace(/<[^>]*>/g, '').trim(), href]), expected, page.path);
    const footer = html.match(/<footer class="sidebar-footer"[^>]*>[\s\S]*?<\/footer>/)[0];
    assert.ok(footer.includes('href="mailto:hello@pushtoprod.studio"'), page.path);
    assert.ok(!html.includes('edakturk19@gmail.com'), page.path);
  }
});

test('retired experience page redirects to About without relying on JavaScript', async () => {
  const {origin, pages} = await import('../content/site.mjs');
  assert.ok(!pages.some(page => page.path === '/experience/'));
  const html = readPage('/experience/');
  assert.match(html, /<meta name="robots" content="noindex"/);
  assert.match(html, /<meta http-equiv="refresh" content="0;\s*url=\/#about"/i);
  assert.ok(html.includes(`<link rel="canonical" href="${origin}/"`));
  assert.ok(html.includes('href="/#about"'));
  assert.ok(readPage('/').includes('id="about"'));
});

test('existing section bookmarks move to real pages', () => {
  const routes = {
    '#home':'/', '#writing':'/writing/', '#work':'/work/', '#events':'/work/#work-talks',
    '#talks':'/work/', '#other-work':'/work/', '#photos':'/work/#work-talks',
    '#judging':'/work/#card-judging', '#experience':'/#about', '#work-with-me':'/work-with-us/'
  };
  for (const [hash, path] of Object.entries(routes)) assert.equal(legacyDestination(hash), path);
});

test('old item links preserve their destination', () => {
  assert.equal(legacyDestination('#writing/hyperlane-guide'), '/writing/#card-hyperlane-guide');
  assert.equal(legacyDestination('#talks/ethcc-intents'), '/work/#card-ethcc-intents');
  assert.equal(legacyDestination('#photos/cannes'), '/work/#card-ethcc-intents');
  for (const role of ['hyperlane', 'world-bank', 'cisco', 'unknown']) {
    assert.equal(legacyDestination(`#experience/${role}`), '/#about');
  }
});

test('native anchors, skip links, and ordinary page loads are not redirected', () => {
  for (const hash of ['', '#main', '#about', '#project-enquiry', '#card-batches', '#hyperlane', '#world-bank', '#unknown']) {
    assert.equal(legacyDestination(hash), null);
  }
});

test('retired event bookmarks reach surviving work entries', () => {
  assert.equal(legacyDestination('#events/ethgunu-stage'), '/work/#card-ethgunu-stage');
  assert.equal(legacyDestination('#photos/fireside'), '/work/#card-fireside');
  assert.equal(legacyDestination('#events/brussels'), '/work/#work-talks');
  assert.equal(legacyDestination('#events/unknown'), '/work/#work-talks');
});

test('old consulting links redirect to Work with us and keep enquiry bookmarks', () => {
  const redirects = require('../vercel.json').redirects;
  for (const source of ['/work-with-me', '/work-with-me/']) {
    assert.ok(redirects.some(rule => rule.source === source && rule.destination === '/work-with-us/' && rule.permanent));
  }
  const fallback = readPage('/work-with-me/');
  assert.ok(fallback.includes("location.replace('/work-with-us/' + location.search + location.hash)"));
  const page = readPage('/work-with-us/');
  assert.match(page, /<h1[^>]*>Work with us<\/h1>/);
  assert.ok(page.includes('id="project-enquiry"'));
});
