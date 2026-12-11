const {test} = require('node:test');
const assert = require('node:assert/strict');
const {legacyDestination} = require('../gallery.js');

test('existing section bookmarks move to real pages', () => {
  const routes = {
    '#home':'/', '#writing':'/writing/', '#work':'/work/', '#events':'/work/#work-talks',
    '#talks':'/work/', '#other-work':'/work/', '#photos':'/work/#work-talks',
    '#judging':'/work/#card-judging', '#experience':'/experience/', '#work-with-me':'/work-with-us/'
  };
  for (const [hash, path] of Object.entries(routes)) assert.equal(legacyDestination(hash), path);
});

test('old item links preserve their destination', () => {
  assert.equal(legacyDestination('#writing/hyperlane-guide'), '/writing/#card-hyperlane-guide');
  assert.equal(legacyDestination('#talks/ethcc-intents'), '/work/#card-ethcc-intents');
  assert.equal(legacyDestination('#photos/cannes'), '/work/#card-ethcc-intents');
  assert.equal(legacyDestination('#experience/hyperlane'), '/experience/#hyperlane');
});

test('native anchors, skip links, and ordinary page loads are not redirected', () => {
  for (const hash of ['', '#main', '#card-batches', '#hyperlane', '#world-bank', '#unknown']) {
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
  const fs = require('node:fs');
  const redirects = require('../vercel.json').redirects;
  for (const source of ['/work-with-me', '/work-with-me/']) {
    assert.ok(redirects.some(rule => rule.source === source && rule.destination === '/work-with-us/' && rule.permanent));
  }
  const fallback = fs.readFileSync(require.resolve('../work-with-me/index.html'), 'utf8');
  assert.ok(fallback.includes("location.replace('/work-with-us/' + location.search + location.hash)"));
  const page = fs.readFileSync(require.resolve('../work-with-us/index.html'), 'utf8');
  assert.match(page, /<h1[^>]*>Work with us<\/h1>/);
  assert.ok(page.includes('id="project-enquiry"'));
});
