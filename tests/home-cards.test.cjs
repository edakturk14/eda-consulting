const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const escape = s => s.replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('the homepage hero publishes the approved intro, headline and description', () => {
  const html = readFileSync('index.html','utf8');
  assert.match(html, /<p class="eyebrow">Push to Prod Studio, by Eda Akturk<\/p>\s*<h1 id="home-title">/);
  assert.ok(html.includes('id="history-title">I’ve worked with.</h2>'));
  const [, heading] = html.match(/<h1 id="home-title">([^]*?)<\/h1>/);
  assert.equal(heading.replace(/<[^>]+>/g, ''), 'Making complicated technology easier to understand.');
  assert.equal(heading, '<span class="home-title-line">Making complicated technology</span> <span class="home-title-line">easier to understand.</span>');
  assert.match(html, /<\/h1>\s*<div class="bio">\s*<p>Technical content, education, and community growth for companies and organizations\.<\/p>/);
});

test('About preserves the four-paragraph founder bio', () => {
  const html = readFileSync('index.html','utf8');
  const [, about] = html.match(/<section class="home-background"[^>]*>([\s\S]*?)<\/section>/);
  const bio = [...about.matchAll(/<p>([^<]+)<\/p>/g)].map(([, paragraph]) => paragraph.replaceAll('&amp;', '&'));
  assert.deepEqual(bio, [
    "Hey, I’m Eda! I'm the founder of Push to Prod Studio. I started as a software developer and now help people understand and use technology. I work with founders and teams across content, developer experience, and community to make complicated technology clear and approachable.",
    "Before starting the studio, I worked at Cisco and the World Bank Group. At the World Bank Group’s Technology & Innovation Lab, I worked on AI and blockchain projects. At BuidlGuidl, I co-created a 15-part video guide to building on Ethereum and helped launch BuidlGuidl Batches, where developers build applications together and contribute to open source. The program has since run 24 cohorts, with over 200 graduates.",
    "I later joined Hyperlane as its first developer relations hire. My work covered documentation, developer education, and product launches before expanding into product and partner engineering.",
    "I’ve been writing online since 2021 and now publish on Substack about AI, technology, and marketing. I write for both technical and non-technical readers, making complicated topics understandable to someone encountering them for the first time.",
  ]);
});

test('the work history logos appear once, directly after About and before the contact prompt', () => {
  const html = readFileSync('index.html','utf8');
  assert.equal((html.match(/<section class="home-history"/g) || []).length, 1);
  const [, history] = html.match(/<section class="home-background"[^>]*>[^]*?<\/section>\s*<section class="home-history"[^>]*>([^]*?)<\/section>\s*<section class="home-contact"/);
  assert.match(history, /<h2 class="eyebrow" id="history-title">I’ve worked with\.<\/h2>/);
  assert.deepEqual([...history.matchAll(/<img [^>]+alt="([^"]+)"/g)].map(([, alt]) => alt),
    ['Hyperlane', 'BuidlGuidl', 'Ethereum Foundation', 'World Bank Group', 'Cisco']);
});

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
