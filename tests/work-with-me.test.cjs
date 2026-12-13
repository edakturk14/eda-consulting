const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync(require.resolve('../work-with-me.js'), 'utf8');

test('services use the supplied introduction and exactly four cards with exact summaries and deliverables', () => {
  const html = readFileSync(require.resolve('../work-with-us/index.html'), 'utf8');
  assert.ok(html.includes('<p class="services-intro">We work directly with your engineers, explore your product, and get familiar with your codebase and documentation. That gives us the context to explain what you’ve built accurately and identify where your users need help.</p>'));
  const services = [...html.matchAll(/<article class="service-card" id="([^"]+)">\s*<svg class="service-drawing"[^>]*>[\s\S]*?<\/svg>\s*<h3>(.*?)<\/h3>\s*<p class="service-summary">(.*?)<\/p>\s*<ul role="list">([\s\S]*?)<\/ul>\s*<\/article>/g)]
    .map(([, id, title, summary, list]) => [id, title.replaceAll('&amp;', '&'), summary.replaceAll('&#39;', "'"), [...list.matchAll(/<li>(.*?)<\/li>/g)].map(([, text]) => text.replace(/<[^>]*>/g, ''))]);
  assert.deepEqual(services, [
    ['product-communications', 'Product Communications', 'We help you introduce new products and features, explain why they matter, and reach the right audience.', ['Launch messaging and announcements', 'Feature explainers', 'Product demos']],
    ['technical-content', 'Technical Content & Education', 'We turn the knowledge inside your engineering team into articles, tutorials, videos, and workshops that people can learn from.', ['Articles, tutorials, and newsletters', 'AI explainers and presentations', 'Workshops and internal training']],
    ['developer-experience', 'Developer Experience', 'We identify where developers get stuck and improve the documentation, examples, and onboarding experience that take them from signup to their first working integration.', ['Onboarding reviews', 'Documentation and quickstarts', 'Code examples and sample projects']],
    ['community-growth', 'Community & Growth', 'We help you reach developers, give them reasons to try your product, and build programs that keep them involved.', ['Developer outreach and community programs', 'Event and hackathon planning', 'Technical talks and workshops']]
  ]);
  assert.equal([...html.matchAll(/class="service-card"/g)].length, 4);
  const section = html.match(/<section class="services-grid"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(section, /Also available|Onboarding Flow Design|Content that resonates with developers|I help decide what’s worth creating|Reviewing the path from signup|Identifying where to focus/);
});

test('Work with us jumps past the services and testimonials to an enquiry form with a visible email fallback', () => {
  for (const path of ['../content/work-with-me.html', '../work-with-us/index.html']) {
    const html = readFileSync(require.resolve(path), 'utf8');
    const sections = ['class="services-header"', 'class="services-grid"', 'class="services-invitation"', 'class="testimonials"', 'id="project-enquiry"'];
    const positions = sections.map(section => html.indexOf(section));
    assert.ok(positions.every((position, i) => position >= 0 && (i === 0 || position > positions[i - 1])), `Incorrect section order: ${path}`);
    assert.match(html, /<div class="services-invitation">\s*<a href="#project-enquiry" data-native-link>Have something else in mind\?<\/a>\s*<\/div>/);
    assert.ok(html.includes('class="testimonials" id="all-testimonials"'));
    assert.ok(html.includes('id="enquiry-title" data-enquiry-prompt>Tell us what you’re building.</h2>'));
    assert.ok(html.includes('<label for="enquiry-service">What you need <span>(optional)</span></label>'));
    assert.ok(html.includes('<label for="enquiry-message">What are you building, and where could you use our help?</label>'));
    const ctas = [...html.matchAll(/<a class="[^"]*\bproject-cta\b[^"]*" href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
    assert.deepEqual(ctas.map(([, href, label]) => [href, label]), [['#project-enquiry','Tell us what you’re building']]);
    assert.match(html, /href="#project-enquiry" data-native-link>Tell us what you’re building<\/a>/);
    assert.equal([...html.matchAll(/id="project-enquiry"/g)].length, 1, 'Replace the existing enquiry instead of duplicating it');
    assert.match(html, /<section[^>]*id="project-enquiry"[^>]*tabindex="-1"/);
    assert.match(html, /<h3 id="contact-title" class="sr-only" data-enquiry-prompt>Let’s discuss your project<\/h3>\s*<form/);
    assert.match(html, /<form[^>]+action="\/api\/contact" method="post"/);
    for (const name of ['name', 'email', 'company', 'service', 'timeline', 'message']) {
      assert.match(html, new RegExp(`<label for="enquiry-${name}">`));
      const control = html.match(new RegExp(`<(?:input|select|textarea)\\b[^>]*id="enquiry-${name}"[^>]*>`))[0];
      assert.match(control, new RegExp(`name="${name}"`));
      assert.equal(/\brequired\b/.test(control), !['service', 'timeline'].includes(name));
    }
    assert.match(html, /id="enquiry-website" name="website" tabindex="-1" autocomplete="off"/);
    assert.match(html, /id="enquiry-error" role="alert" tabindex="-1" hidden/);
    assert.match(html, /id="enquiry-success" role="status" tabindex="-1" hidden/);
    const email = path.startsWith('../content/') ? '{{contactEmail}}' : 'hello@pushtoprod.studio';
    assert.ok(html.includes(`href="mailto:${email}">${email}</a>`), path);
    for (const [, address] of html.matchAll(/href="(mailto:[^"]+)"/g)) assert.ok(!address.includes('?'), 'Email must not prefill a questionnaire, subject, or body');
    assert.doesNotMatch(html, /Share what you’re building|Budget range|name="budget"|Email me about a project|Tell me about your project|services-working|working-together-title|contact-address/);
  }
});

test('enquiry service options are generated from the same source as the service cards', async () => {
  const {services} = await import('../content/services.mjs');
  const html = readFileSync(require.resolve('../work-with-us/index.html'), 'utf8');
  const select = html.match(/<select id="enquiry-service"[^>]*>([\s\S]*?)<\/select>/)[1];
  const options = [...select.matchAll(/<option value="([^"]*)">/g)].map(([, value]) => value.replaceAll('&amp;', '&'));
  assert.deepEqual(options, ['', ...services.map(service => service.name), 'Something else']);
});

function setup({reduced = false, width = 820} = {}) {
  class Element {
    constructor() { this.handlers = new Map(); this.attributes = {}; }
    addEventListener(type, fn, {signal} = {}) {
      if (!this.handlers.has(type)) this.handlers.set(type, new Set());
      this.handlers.get(type).add(fn);
      signal?.addEventListener('abort', () => this.handlers.get(type).delete(fn), {once:true});
    }
    emit(type, data = {}) {
      for (const fn of [...(this.handlers.get(type) || [])]) fn({target:this, preventDefault() {}, ...data});
    }
    setAttribute(key, value) { this.attributes[key] = value; }
    querySelector(selector) { return this.selectors?.[selector]; }
  }

  const document = new Element(), window = new Element(), section = new Element();
  const controls = new Element(), previous = new Element(), next = new Element();
  const preference = new Element();
  preference.matches = reduced;
  window.matchMedia = () => preference;
  document.selectors = {'.work-with-me .testimonials':section};
  const row = new Element();
  section.selectors = {'.testimonial-row':row, '.testimonial-controls':controls};
  controls.selectors = {'[data-testimonials-previous]':previous, '[data-testimonials-next]':next};

  const requests = [];
  row.clientWidth = width;
  row.scrollWidth = 1252;
  row.scrollLeft = 0;
  const cards = [0,316,632,948].map(offset => ({
    offset, getBoundingClientRect() { return {left:80 + this.offset - row.scrollLeft}; }
  }));
  row.querySelectorAll = selector => selector === '.testimonial-card' ? cards : [];
  row.scrollTo = ({left, behavior}) => {
    requests.push({left, behavior});
    // Leave smooth requests in flight until the test simulates a scroll.
    if (behavior === 'instant') row.scrollLeft = left;
  };
  runInNewContext(source, {document, window, AbortController});
  return {document, window, section, row, cards, controls, previous, next, requests, preference};
}

test('testimonials stay still until requested and advance one card per click, including rapid clicks', () => {
  const {row, controls, previous, next, requests} = setup();
  assert.equal(row.attributes['data-carousel-controls'], '');
  assert.equal(controls.hidden, false);
  assert.equal(previous.attributes['aria-disabled'], 'true');
  assert.equal(next.attributes['aria-disabled'], 'false');
  previous.emit('click');
  assert.equal(requests.length, 0);
  next.emit('click');
  assert.deepEqual(requests, [{left:316, behavior:'smooth'}]);
  row.scrollLeft = 54;
  row.emit('scroll');
  next.emit('click');
  next.emit('click');
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1], {left:432, behavior:'smooth'}, 'Clamp the final step to the last visible edge');
  row.scrollLeft = 432;
  row.emit('scrollend');
  assert.equal(next.attributes['aria-disabled'], 'true');
  previous.emit('click');
  assert.equal(requests.at(-1).left, 316, 'Return to the previous aligned card from a partial last step');
});

test('reduced motion uses instant scrolling and applies immediately to an in-flight request', () => {
  const {preference, row, previous, next, requests} = setup({width:304});
  next.emit('click');
  preference.matches = true;
  preference.emit('change');
  assert.deepEqual(requests.at(-1), {left:316, behavior:'instant'});
  for (let i = 0; i < 5; i++) next.emit('click');
  assert.equal(row.scrollLeft, 948);
  assert.equal(next.attributes['aria-disabled'], 'true');
  for (let i = 0; i < 5; i++) previous.emit('click');
  assert.equal(row.scrollLeft, 0);
  assert.equal(previous.attributes['aria-disabled'], 'true');
  preference.matches = false;
  preference.emit('change');
  next.emit('click');
  assert.deepEqual(requests.at(-1), {left:316, behavior:'smooth'});
});

test('native swipe and wheel input take over from pending clicks, with no drift from fractional stops', () => {
  for (const type of ['pointerdown', 'wheel']) {
    const {row, next, previous, requests, cards} = setup({width:304});
    cards[2].offset = 632.25;
    next.emit('click');
    row.emit(type);
    row.scrollLeft = 632;
    row.emit('scroll');
    assert.equal(previous.attributes['aria-disabled'], 'false');
    next.emit('click');
    assert.equal(requests.at(-1).left, 948);
    row.scrollLeft = 948;
    row.emit('scroll');
    assert.equal(next.attributes['aria-disabled'], 'true');
    row.scrollLeft = 0;
    row.emit('scroll');
    assert.equal(previous.attributes['aria-disabled'], 'true');
    assert.equal(next.attributes['aria-disabled'], 'false');
  }
});

test('resize uses the new card positions and hides controls if all testimonials fit', () => {
  const {row, window, cards, next, controls, requests} = setup({reduced:true});
  row.clientWidth = row.scrollWidth;
  window.emit('resize');
  assert.equal(controls.hidden, true);
  next.emit('click');
  assert.equal(requests.length, 0);
  row.clientWidth = 264;
  row.scrollWidth = 1092;
  cards.forEach((card, i) => {card.offset = i * 276;});
  window.emit('resize');
  assert.equal(controls.hidden, false);
  next.emit('click');
  assert.equal(row.scrollLeft, 276);
});

test('arrows move the focused row one card and keep focused links and browser shortcuts intact', () => {
  const {row, requests} = setup({reduced:true});
  row.emit('keydown', {key:'ArrowRight'});
  assert.equal(row.scrollLeft, 316);
  row.emit('keydown', {key:'ArrowLeft'});
  assert.equal(row.scrollLeft, 0);
  let prevented = 0;
  const link = {target:{}, preventDefault:() => prevented++};
  for (const key of ['ArrowRight', 'ArrowLeft', 'Enter']) row.emit('keydown', {...link, key});
  row.emit('keydown', {key:'ArrowRight', altKey:true, preventDefault:() => prevented++});
  assert.equal(prevented, 2);
  assert.equal(requests.length, 2);
});

test('soft navigation removes listeners and reconnects without duplicating actions', () => {
  const {document, row, next, requests} = setup({reduced:true});
  document.emit('site:before-render');
  next.emit('click');
  row.emit('keydown', {key:'ArrowRight'});
  assert.equal(requests.length, 0);
  for (let i = 0; i < 3; i++) document.emit('site:page-ready');
  next.emit('click');
  assert.equal(requests.length, 1);
  assert.equal(row.scrollLeft, 316);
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
