const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const escape = s => s.replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('Home has the three requested static projects with their exact published content and destinations', async () => {
  const {items} = await import('../content/gallery.mjs');
  const html = readFileSync('index.html','utf8');
  const cards = [...html.matchAll(/<article class="home-project" data-project-card aria-labelledby="home-project-([^"]+)">([\s\S]*?)<\/article>/g)];
  assert.deepEqual(cards.map(match => match[1]), ['batches','web2-web3','chatgpt-question']);
  for (const [,id,card] of cards) {
    const item = items.find(p => p.id === id);
    assert.ok(card.includes(escape(item.title)));
    assert.ok(card.includes(escape(item.description || item.meta)));
    assert.ok(card.includes(`alt="${escape(item.alt)}"`));
    for (const [label,url] of item.links) {
      assert.ok(card.includes(`href="${escape(url)}"`));
      assert.ok(card.includes(escape(label)));
    }
    assert.equal((card.match(/<img /g) || []).length, 1);
    assert.ok(!/\shidden(?:\s|>|=)/.test(card));
  }
  assert.ok(!/data-project-select|home-project-preview|home-projects\.js/.test(html));
});

test('latest writing uses the four newest archive posts without invented summaries or thumbnails', async () => {
  const {archiveWriting} = await import('../content/writing.mjs');
  const html = readFileSync('index.html','utf8');
  const latest = html.match(/<ul class="home-writing-list">([\s\S]*?)<\/ul>/)[1];
  assert.equal((latest.match(/class="home-writing-row"/g) || []).length, 4);
  assert.ok(!latest.includes('<img'));
  assert.ok(!latest.includes('Substack'));
  let previous = -1;
  for (const post of archiveWriting.slice(0,4)) {
    const position = latest.indexOf(escape(post.title));
    assert.ok(position > previous);
    previous = position;
    assert.ok(latest.includes(`href="${escape(post.url)}"`));
    assert.ok(latest.includes(`datetime="${post.publishedAt}"`));
  }
});
