const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync(require.resolve('../work-with-me.js'), 'utf8');

test('services use the supplied introduction and exactly four cards with exact summaries and deliverables', () => {
  const html = readFileSync(require.resolve('../work-with-me/index.html'), 'utf8');
  assert.match(html, /<p class="services-intro">Most teams don't have a technology problem, they have a translation problem\. I work with founders, ecosystems, and technical teams to make complicated technology clear, approachable, and easier to build with\.<\/p>/);
  const services = [...html.matchAll(/<article class="service-card">\s*<h3>(.*?)<\/h3>\s*<p class="service-summary">(.*?)<\/p>\s*<ul role="list">([\s\S]*?)<\/ul>\s*<\/article>/g)]
    .map(([, title, summary, list]) => [title.replaceAll('&amp;', '&'), summary.replaceAll('&#39;', "'"), [...list.matchAll(/<li>(.*?)<\/li>/g)].map(([, text]) => text.replace(/<[^>]*>/g, ''))]);
  assert.deepEqual(services, [
    ['Technical Content & Documentation', "Help developers, partners, and users understand what you're building.", ['Articles, tutorials, and newsletters', 'Sponsored deep dives and walkthroughs', 'Technical presentations']],
    ['Product Communications', 'Introduce new products and features with clear messaging.', ['Launch messaging and announcements', 'Feature explainers', 'Product demos']],
    ['Developer Experience', 'Make the path from signup to a working integration easier.', ['Onboarding reviews', 'Documentation and quickstarts', 'Code examples and sample projects']],
    ['Community & Growth', 'Help developers discover your product and build a community around it.', ['Developer outreach and community programs', 'Event and hackathon planning', 'Technical talks and workshops']]
  ]);
  assert.equal([...html.matchAll(/class="service-card"/g)].length, 4);
  const section = html.match(/<section class="services-grid"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(section, /Also available|Onboarding Flow Design|Content that resonates with developers|I help decide what’s worth creating|Reviewing the path from signup|Identifying where to focus/);
});

test('Work with me jumps past the services and testimonials to an enquiry form with a visible email fallback', () => {
  for (const path of ['../content/work-with-me.html', '../work-with-me/index.html']) {
    const html = readFileSync(require.resolve(path), 'utf8');
    const sections = ['class="services-header"', 'class="services-grid"', 'class="services-invitation"', 'class="testimonials"', 'id="project-enquiry"'];
    const positions = sections.map(section => html.indexOf(section));
    assert.ok(positions.every((position, i) => position >= 0 && (i === 0 || position > positions[i - 1])), `Incorrect section order: ${path}`);
    assert.match(html, /<div class="services-invitation">\s*<a href="#project-enquiry" data-native-link>Have something else in mind\? ↓<\/a>\s*<\/div>/);
    const ctas = [...html.matchAll(/<a class="[^"]*\bproject-cta\b[^"]*" href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
    assert.deepEqual(ctas.map(([, href, label]) => [href, label]), [['#project-enquiry','Send a message']]);
    assert.match(html, /href="#project-enquiry" data-native-link>Send a message<\/a>/);
    assert.equal([...html.matchAll(/id="project-enquiry"/g)].length, 1, 'Replace the existing enquiry instead of duplicating it');
    assert.match(html, /<section[^>]*id="project-enquiry"[^>]*tabindex="-1"/);
    assert.match(html, /<h3 id="contact-title" data-enquiry-prompt>Let’s discuss your project<\/h3>\s*<p data-enquiry-prompt>Tell me what you’re building, where you need help, and any timeline you have in mind\.<\/p>\s*<form/);
    assert.match(html, /<form[^>]+action="\/api\/contact" method="post"/);
    for (const name of ['name', 'email', 'company', 'service', 'timeline', 'message']) {
      assert.match(html, new RegExp(`<label for="enquiry-${name}">`));
      const control = html.match(new RegExp(`<(?:input|select|textarea)\\b[^>]*id="enquiry-${name}"[^>]*>`))[0];
      assert.match(control, new RegExp(`name="${name}"`));
      assert.equal(/\brequired\b/.test(control), name !== 'timeline');
    }
    assert.match(html, /id="enquiry-website" name="website" tabindex="-1" autocomplete="off"/);
    assert.match(html, /id="enquiry-error" role="alert" tabindex="-1" hidden/);
    assert.match(html, /id="enquiry-success" role="status" tabindex="-1" hidden/);
    assert.match(html, /href="mailto:edakturk19@gmail\.com">edakturk19@gmail\.com<\/a>/);
    for (const [, address] of html.matchAll(/href="(mailto:[^"]+)"/g)) assert.ok(!address.includes('?'), 'Email must not prefill a questionnaire, subject, or body');
    assert.doesNotMatch(html, /Share what you’re building|Budget range|name="budget"|Email me about a project|Tell me about your project|services-working|working-together-title|contact-address/);
  }
});

test('enquiry service options are generated from the same source as the service cards', async () => {
  const {services} = await import('../content/services.mjs');
  const html = readFileSync(require.resolve('../work-with-me/index.html'), 'utf8');
  const select = html.match(/<select id="enquiry-service"[^>]*>([\s\S]*?)<\/select>/)[1];
  const options = [...select.matchAll(/<option value="([^"]*)">/g)].map(([, value]) => value.replaceAll('&amp;', '&'));
  assert.deepEqual(options, ['', ...services.map(service => service.name), 'Something else']);
});

function setup({reduced = false} = {}) {
  const frames = new Map();
  let frameId = 0;
  class Element {
    constructor() { this.handlers = new Map(); this.attributes = {}; this.hidden = false; this.children = []; this.scrollLeft = 0; this.scrollWidth = 1248; this.clientWidth = 820; this.style = {setProperty:(key, value) => {this[key] = value;}}; this.classList = {add:() => {}}; }
    addEventListener(type, fn, {signal} = {}) {
      if (!this.handlers.has(type)) this.handlers.set(type, new Set());
      this.handlers.get(type).add(fn);
      signal?.addEventListener('abort', () => this.handlers.get(type).delete(fn), {once:true});
    }
    emit(type, data = {}) { for (const fn of [...(this.handlers.get(type) || [])]) fn({preventDefault() {}, ...data}); }
    setAttribute(key, value) { this.attributes[key] = value; }
    contains(target) { return target === this || this.children.some(child => child.contains(target)); }
    append(child) { this.children.push(child); child.parent = this; }
    get firstElementChild() { return this.children[0]; }
    getBoundingClientRect() { return {width:1248}; }
    scrollBy({left}) { this.scrollLeft = Math.max(0, Math.min(this.scrollWidth - this.clientWidth, this.scrollLeft + left)); }
    querySelector(selector) { return this.selectors?.[selector]; }
    querySelectorAll(selector) { return this.selectors?.[selector] || []; }
  }
  const document = new Element();
  const page = new Element();
  const section = new Element();
  const rows = [new Element()];
  const controls = new Element();
  const previous = new Element();
  const next = new Element();
  controls.selectors = {'[data-testimonials-previous]':previous, '[data-testimonials-next]':next};
  rows.forEach(row => row.append(new Element()));
  section.children = rows;
  section.selectors = {'.testimonial-row':rows, '.testimonial-controls':controls};
  page.selectors = {'.testimonials':section};
  document.selectors = {'.work-with-me':page};
  const preference = new Element(); preference.matches = reduced;
  const observers = [];
  class Observer {
    constructor(fn) { this.fn = fn; observers.push(this); }
    observe() { this.fn([{isIntersecting:true}]); }
    disconnect() { this.disconnected = true; }
  }
  const window = new Element();
  Object.assign(window, {matchMedia:() => preference, IntersectionObserver:Observer});
  runInNewContext(source, {
    document, window,
    IntersectionObserver:Observer, AbortController,
    requestAnimationFrame:fn => {frames.set(++frameId, fn); return frameId;},
    cancelAnimationFrame:id => frames.delete(id)
  });
  const advance = now => {
    const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now));
  };
  return {document, window, page, section, rows, controls, previous, next, preference, observers, frames, advance};
}

test('click-only readers can reach every quote with reduced motion and no scrollbar', () => {
  const s = setup({reduced:true});
  const row = s.rows[0];
  assert.equal(row.attributes['data-carousel-controls'], '');
  row.clientWidth = 264;
  s.window.emit('resize');
  assert.equal(s.controls.hidden, false);
  assert.equal(s.previous.attributes['aria-disabled'], 'true');
  assert.equal(s.next.attributes['aria-disabled'], 'false');
  for (let i = 0; i < 8; i++) s.next.emit('click');
  assert.equal(row.scrollLeft, row.scrollWidth - row.clientWidth);
  assert.equal(s.next.attributes['aria-disabled'], 'true');
  assert.equal(s.frames.size, 0);
  for (let i = 0; i < 8; i++) s.previous.emit('click');
  assert.equal(row.scrollLeft, 0);
  assert.equal(s.previous.attributes['aria-disabled'], 'true');
  row.scrollLeft = 200;
  row.emit('scroll');
  assert.equal(s.previous.attributes['aria-disabled'], 'false');
  row.clientWidth = row.scrollWidth;
  s.window.emit('resize');
  assert.equal(s.controls.hidden, true);
  s.document.emit('site:before-render');
  s.window.emit('resize');
  s.next.emit('click');
  assert.equal(row.scrollLeft, 200, 'Detached controls must not retain navigation handlers');
});

test('quotes move at fractional speeds, reverse at the ends, and pause for reading or manual control', () => {
  const s = setup();
  s.advance(100); s.advance(116);
  assert.ok(s.rows[0].scrollLeft > 0 && s.rows[0].scrollLeft < 1);
  s.section.emit('pointerenter', {pointerType:'mouse'});
  assert.equal(s.frames.size, 0);
  s.section.emit('pointerleave');
  assert.equal(s.frames.size, 1);
  s.section.emit('focusin', {target:s.rows[0]});
  assert.equal(s.frames.size, 0);
  s.section.emit('focusout', {relatedTarget:null});
  assert.equal(s.frames.size, 1);
  s.rows[0].scrollLeft = s.rows[0].scrollWidth - s.rows[0].clientWidth - 1;
  s.document.emit('visibilitychange');
  s.advance(200); s.advance(264);
  assert.equal(s.rows[0].scrollLeft, 428);
  s.advance(328);
  assert.ok(s.rows[0].scrollLeft < 428);
  s.rows[0].scrollLeft = 1;
  s.document.emit('visibilitychange');
  s.advance(400); s.advance(464);
  assert.equal(s.rows[0].scrollLeft, 0);
  s.advance(528);
  assert.ok(s.rows[0].scrollLeft > 0);
  s.document.emit('pointerdown', {pointerType:'touch', target:s.rows[0]});
  assert.equal(s.frames.size, 0);
  s.document.emit('pointerdown', {pointerType:'touch', target:s.page});
  assert.equal(s.frames.size, 1);
});

test('reduced motion stops auto-scroll, including live preference changes', () => {
  const s = setup({reduced:true});
  assert.equal(s.frames.size, 0);
  s.rows.forEach(row => assert.equal(row.scrollLeft, 0));
  s.preference.matches = false;
  s.preference.emit('change');
  assert.equal(s.frames.size, 1);
  s.preference.matches = true;
  s.preference.emit('change');
  assert.equal(s.frames.size, 0);
});

test('arrow keys pan without skipping text, including narrow screens and focused links', () => {
  for (const width of [820, 264]) {
    const s = setup({reduced:true});
    for (const row of s.rows) {
      row.clientWidth = width;
      row.emit('keydown', {key:'ArrowRight', target:row});
      assert.equal(row.scrollLeft, Math.min(row.scrollWidth - width, width * 0.8));
      assert.ok(row.scrollLeft <= width);
      row.emit('keydown', {key:'ArrowLeft', target:row});
      assert.equal(row.scrollLeft, 0);
      const link = {};
      let prevented = 0;
      for (const key of ['ArrowRight', 'ArrowLeft']) {
        row.emit('keydown', {key, target:link, preventDefault:() => prevented++});
        assert.equal(row.scrollLeft, 0);
      }
      assert.equal(prevented, 2);
      row.emit('keydown', {key:'Enter', target:link, preventDefault:() => prevented++});
      assert.equal(prevented, 2);
    }
  }
});

test('soft navigation cleans up animation without duplicating quotes or accumulating listeners', () => {
  const s = setup();
  assert.equal(s.rows[0].children.length, 1);
  s.document.emit('site:before-render');
  assert.equal(s.frames.size, 0);
  assert.equal(s.rows[0].children.length, 1);
  assert.equal(s.observers[0].disconnected, true);
  for (let i = 0; i < 3; i++) s.document.emit('site:page-ready');
  assert.equal(s.rows[0].children.length, 1);
  assert.equal(s.frames.size, 1);
  s.section.emit('pointerenter', {pointerType:'mouse'});
  assert.equal(s.frames.size, 0);
  s.section.emit('pointerleave');
  assert.equal(s.frames.size, 1);
});

test('testimonials lead with the Devcon award and specific work endorsements, without duplicates', () => {
  const html = readFileSync(require.resolve('../content/work-with-me.html'), 'utf8');
  const links = [...html.matchAll(/class="testimonial-source" href="([^\"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, [
    'https://x.com/ETHIstanbul/status/1581016882639179777',
    'https://x.com/thePalenimbus/status/1848068464797454423',
    'https://x.com/dabit3/status/1817912307453735112',
    'https://x.com/eth_seoul_/status/1773626978731426233',
    'https://x.com/LC/status/1531942666396651521',
    'https://x.com/o1_labs/status/1592518845914566656',
    'https://x.com/austingriffith/status/1570794474812633088',
    'https://x.com/dabit3/status/1751004340683264216',
    'https://x.com/austingriffith/status/1818748839702282265',
    'https://x.com/ptimfv/status/1894095629204291716',
    'https://x.com/aalimsahin/status/1895107804937040236',
    'https://www.devntell.com/podcast/getting-started-with-hyperlane',
    'https://x.com/0xrishavsharma/status/1575510548615114753',
    'https://x.com/keshav0x/status/1572868763854446594',
    'https://x.com/huicanu/status/1889401740291944719',
    'https://x.com/pixawna/status/1510544485666631681',
    'https://x.com/SuhailKakar/status/1458748760243073027',
    'https://x.com/dinaturalist/status/1633985065595068416'
  ]);
  assert.equal(new Set(links).size, links.length);
  assert.doesNotMatch(html, /pumatheuma|Uma Roy|StaniKulechov|>Stani<|sreeramkannan|Sreeram Kannan/);
  assert.doesNotMatch(html, /testimonials-toggle/);
  assert.doesNotMatch(html, /Kind words from people I've worked with/);
  assert.equal([...html.matchAll(/class="testimonial-row"/g)].length, 1);
});
