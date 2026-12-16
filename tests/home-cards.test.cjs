const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const escape = s => s.replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('the homepage pairs the original headline and approved subtitle with work actions and a workshop image', () => {
  const html = readFileSync('index.html','utf8');
  const [, hero] = html.match(/<section[^>]*id="home-intro"[^>]*>([\s\S]*?)<\/section>/);
  assert.ok(hero.includes('<h1 id="home-title">We help technical companies explain their products, reach developers, and grow.</h1>'));
  assert.ok(hero.includes('<p>Product messaging, content and education for technical teams.</p>'));
  assert.equal((hero.match(/<(?:a|button)\b/g) || []).length, 2);
  assert.match(hero, /<a [^>]*href="\/work-with-us\/"[^>]*>Work with us/);
  assert.match(hero, /<a [^>]*href="\/work\/"[^>]*>View all work<\/a>/);
  assert.match(hero, /<img[^>]*src="\/assets\/g-workshop\.jpg"[^>]*alt="Eda leading a developer workshop in Brussels"/);
  assert.doesNotMatch(hero, /<figcaption\b/);
  assert.match(html, /id="home-intro"[\s\S]*id="selected-work"[\s\S]*id="how-we-can-help"/);
  assert.ok(html.includes('href="/work/">View all work'));
  const quote = '“If you’ve heard of @hyperlane and haven’t yet given it a try, this guide is an excellent place to start!”';
  assert.equal(html.split(quote).length - 1, 1, 'Keep the original testimonial in the testimonials section');
  assert.match(html, /<h2[^>]*id="quote-title"/);
  assert.match(html, /href="https:\/\/x\.com\/thePalenimbus\/status\/1848068464797454423"[^>]*>Jon Kol<\/a>/);
});

test('About keeps the full founder introduction and logo heading, without links', () => {
  const html = readFileSync('index.html','utf8');
  const [, about] = html.match(/<section[^>]*id="about"[^>]*>([\s\S]*?)<\/section>/);
  assert.doesNotMatch(about, /<a\b/);
  assert.ok(about.includes('id="about-teams-title">Worked with</h3>'));
  const bio = [...about.matchAll(/<p(?: class="about-intro")?>([^<]+)<\/p>/g)].map(([, paragraph]) => paragraph.replaceAll('&amp;', '&'));
  assert.deepEqual(bio, [
    "Hey, I’m Eda! I’m the founder of Push to Prod Studio.",
    "I started as a software developer and now help people understand and use technology. I work with founders and teams across content, developer experience, and community to make complicated technology clear and approachable.",
    "I’ve led developer documentation, taught technical workshops, built education programs, and helped launch products. My work has also expanded into product and partner engineering, working directly with teams building on the technology.",
    "At the World Bank Group’s Technology & Innovation Lab, I worked on AI and blockchain projects. At BuidlGuidl, I co-created a 15-part video guide to building on Ethereum and helped launch BuidlGuidl Batches, where developers build applications together and contribute to open source. At Hyperlane, I helped developers understand and use cross-chain infrastructure through documentation, education, and product launches.",
    "I started Push to Prod to work with founders who care as much about how people experience their products as they do about the technology behind them.",
  ]);
});

test('Home preserves the selected projects, original destinations, descriptions and images', async () => {
  const {items} = await import('../content/gallery.mjs');
  const html = readFileSync('index.html','utf8');
  const cards = [...html.matchAll(/<article class="project" data-project-card aria-labelledby="home-project-([^"]+)">([\s\S]*?)<\/article>/g)];
  assert.deepEqual(cards.map(match => match[1]), ['batches','web2-web3','chatgpt-question']);
  const captions = {
    batches:'Developer program · 24 cohorts',
    'web2-web3':'Video series · 15 episodes',
    'chatgpt-question':'Illustrated article',
  };
  for (const [,id,card] of cards) {
    const item = items.find(p => p.id === id);
    const links = [...card.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
    assert.equal(links.length, 2);
    for (const [, attributes] of links) {
      assert.ok(attributes.includes(`href="${escape(item.links[0][1])}"`));
      assert.ok(attributes.includes('rel="noopener noreferrer"'));
    }
    const [, main, image] = links[0];
    assert.ok(main.includes(`aria-label="${escape(item.title)}"`));
    assert.ok(image.includes(`alt="${escape(item.alt)}"`));
    assert.equal(links[1][2], escape(item.links[0][0]));
    const [, titleId, title] = card.match(/<h3 id="([^"]+)">([\s\S]*?)<\/h3>/);
    assert.equal(titleId, `home-project-${id}`);
    assert.equal(title.replace(/<[^>]+>/g, '').trim(), escape(item.title));
    assert.ok(card.includes(`<div class="project-meta">${captions[id]}</div>`));
    assert.deepEqual([...card.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(([, text]) => text), item.description ? [escape(item.description)] : []);
    assert.equal((card.match(/<img /g) || []).length, 1);
    assert.ok(!/\shidden(?:\s|>|=)/.test(card));
  }
  assert.ok(!/data-project-select|home-project-preview|home-projects\.js/.test(html));
});

test('selected writing lists four curated archive posts with original titles, links and dates', async () => {
  const {archiveWriting} = await import('../content/writing.mjs');
  const html = readFileSync('index.html','utf8');
  const latest = html.match(/<ul class="[^"]*\bhome-writing-list\b[^"]*">([\s\S]*?)<\/ul>/)[1];
  assert.equal((latest.match(/class="home-writing-row"/g) || []).length, 4);
  assert.ok(!latest.includes('<img'));
  assert.ok(!latest.includes('Substack'));
  let previous = -1;
  for (const id of ['writing-post-67','lovable','writing-post-11','writing-post-13']) {
    const post = archiveWriting.find(item => (item.archiveId || item.id) === id);
    const position = latest.indexOf(escape(post.title));
    assert.ok(position > previous);
    previous = position;
    assert.ok(latest.includes(`href="${escape(post.url)}"`));
    assert.ok(latest.includes(`datetime="${post.publishedAt}"`));
  }
});
