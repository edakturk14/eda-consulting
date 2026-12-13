const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const escape = s => s.replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('the homepage hero publishes the approved intro, headline and description', () => {
  const html = readFileSync('index.html','utf8');
  assert.match(html, /<p class="eyebrow">Push to Prod Studio<\/p>\s*<h1 id="home-title">/);
  assert.ok(html.includes('<h1 id="home-title">We help technical companies explain their products, reach developers, and grow.</h1>'));
  assert.ok(html.includes('<p>We work with founders and their teams on product communications, technical content, developer experience, and community growth.</p>'));
  assert.equal(html.split('href="/work-with-us/">Work with us').length - 1, 2);
  assert.ok(html.includes('href="/work-with-us/#services-title">View all services'));
  assert.ok(html.includes('href="#selected-work">Explore selected work'));
});

test('About keeps the full founder introduction and logo heading, without links', () => {
  const html = readFileSync('index.html','utf8');
  const [, about] = html.match(/<section class="home-background"[^>]*>([\s\S]*?)<\/section>/);
  assert.doesNotMatch(about, /<a\b/);
  assert.ok(about.includes('id="about-teams-title">Teams I’ve worked with</h3>'));
  const bio = [...about.matchAll(/<p>([^<]+)<\/p>/g)].map(([, paragraph]) => paragraph.replaceAll('&amp;', '&'));
  assert.deepEqual(bio, [
    "Hey, I’m Eda! I’m the founder of Push to Prod Studio.",
    "I started my career as a software developer. Today, I work with founders and their teams to make technical products easier to understand and use.",
    "I joined Hyperlane as its first developer relations hire. I led the work on our developer docs, taught workshops, and helped launch new products. I later moved into product and partner engineering, working directly with the teams integrating Hyperlane.",
    "Before that, I worked at Cisco and the World Bank Group. At BuidlGuidl, I co-created a 15-part video series on building with Ethereum and helped launch BuidlGuidl Batches, where developers build apps together and contribute to open source. The program has since run 24 cohorts with over 200 graduates.",
    "I started Push to Prod to work with founders who care as much about how people experience their products as they do about the technology behind them.",
  ]);
});

test('Home links each project image and title together and retains the individual actions', async () => {
  const {items} = await import('../content/gallery.mjs');
  const html = readFileSync('index.html','utf8');
  const cards = [...html.matchAll(/<article class="home-project" data-project-card aria-labelledby="home-project-([^"]+)">([\s\S]*?)<\/article>/g)];
  assert.deepEqual(cards.map(match => match[1]), ['batches','web2-web3','chatgpt-question']);
  const descriptions = {
    batches:'A hands-on developer program where participants build Ethereum applications and contribute to open source. 24 cohorts and 200+ graduates.',
    'chatgpt-question':'An illustrated explanation of how ChatGPT processes a question, from tokenization to generating a response.',
  };
  for (const [,id,card] of cards) {
    const item = items.find(p => p.id === id);
    const [, main, actions] = card.match(/<a class="home-project-main" ([\s\S]*?)<\/a>[\s\S]*?<div class="home-project-links">([\s\S]*?)<\/div>/);
    assert.ok(main.includes(`href="${escape(item.links[0][1])}"`));
    assert.ok(main.includes(`aria-labelledby="home-project-${id}"`));
    assert.ok(main.includes(`alt="${escape(item.alt)}"`));
    assert.ok(main.includes(`<h3 id="home-project-${id}">${escape(item.title)}</h3>`));
    assert.ok(card.includes(`<p>${escape(descriptions[id] || item.description)}</p>`));
    const destinations = [...actions.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+) <span/g)];
    assert.deepEqual(destinations.map(([,url,label]) => [label,url]), item.links.map(pair => pair.map(escape)));
    assert.equal((card.match(/<img /g) || []).length, 1);
    assert.ok(!/\shidden(?:\s|>|=)/.test(card));
  }
  assert.ok(!/data-project-select|home-project-preview|home-projects\.js/.test(html));
});

test('selected writing lists four curated archive posts with original titles, links and dates', async () => {
  const {archiveWriting} = await import('../content/writing.mjs');
  const html = readFileSync('index.html','utf8');
  const latest = html.match(/<ul class="home-writing-list">([\s\S]*?)<\/ul>/)[1];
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
