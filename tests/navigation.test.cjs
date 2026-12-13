const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync(require.resolve('../navigation.js'), 'utf8');
const origin = 'https://preview.example';
const routes = ['/#about', '/work-with-us/', '/work/', '/writing/', '/work-with-us/#services-title'];

function setup({automatic = true, onPageReady, mobile = false, reduced = false, siteOrigin = origin} = {}) {
  const origin = siteOrigin;
  const state = {page:'/', requests:[], requestOptions:[], pending:[], events:[], fallbacks:[], reloads:0, pushes:0, focus:0};
  let address = new URL(origin);
  const location = {
    get href() {return address.href;}, get origin() {return address.origin;},
    assign(url) {state.fallbacks.push(url);}, reload() {state.reloads++;}
  };
  const documentHandlers = new Map();
  const windowHandlers = new Map();
  const attributeNode = initial => ({
    attributes:{...initial},
    setAttribute(key,value) {this.attributes[key] = value;},
    getAttribute(key) {return this.attributes[key] ?? null;},
    removeAttribute(key) {delete this.attributes[key];}
  });
  function anchor(path, options = {}) {
    return {
      ...attributeNode(), href:new URL(path,origin).href, target:options.target || '',
      hasAttribute(name) {return (name === 'download' && !!options.download) || (name === 'data-native-link' && !!options.native) || (name === 'data-work-section' && !!options.section);},
      classList:{contains(name) {return options.skip && name === 'skip-link';}},
      matches() {return true;},
      focus() {document.activeElement = this;},
      closest(selector) {return selector === 'a[href]' ? this : selector === '#site-navigation' && options.navigation ? this : null;}
    };
  }
  const links = routes.map(path => anchor(path, {navigation:true}));
  const toggle = {...anchor('/'), ...attributeNode({'aria-expanded':'false'}), getClientRects() {return mobile ? [{}] : [];}};
  const main = {
    ...attributeNode(), id:'main',
    replaceChildren(...nodes) {state.page = nodes[0].route;},
    matches() {return true;},
    closest() {return null;},
    focus() {state.focus++; document.activeElement = main;}
  };
  const body = {children:[...links,main,toggle], contains(element) {
    while (element) {if (element === body) return true; element = element.parentElement;}
    return false;
  }};
  body.children.forEach(element => {element.parentElement = body;});
  const announcement = {textContent:''};
  const metadata = new Map();
  const meta = selector => {
    if (!metadata.has(selector)) metadata.set(selector, attributeNode({content:'initial',href:'https://pushtoprod.studio/'}));
    return metadata.get(selector);
  };
  const history = {
    state:null,
    replaceState(value) {this.state = value;},
    pushState(value, _, href) {this.state = value; address = new URL(href); state.pushes++;}
  };
  const window = {
    history, scrollX:0, scrollY:0, innerHeight:800,
    matchMedia() {return {matches:reduced};},
    scrollTo({left,top}) {this.scrollX = left; this.scrollY = top;},
    addEventListener(type,handler) {windowHandlers.set(type,handler);}
  };
  const targets = new Map(['project-enquiry','services-title','about','selected-work','product-communications','work-videos','work-talks'].map(id => [id, {
    ...attributeNode(), id,
    getBoundingClientRect() {return {top:540 - window.scrollY};},
    matches() {return this.getAttribute('tabindex') !== null;},
    closest() {return null;},
    scrollIntoView(options) {this.scrollOptions = options; window.scrollY = 540;},
    focus() {state.targetFocus = id; document.activeElement = this;},
    addEventListener(type,handler) {state.targetBlur = handler;}
  }]));
  const document = {
    title:'About', documentElement:{outerHTML:'/'}, body,
    querySelector(selector) {
      if (selector === '#main') return main;
      if (selector === '#page-announcement') return announcement;
      if (selector === '.mobile-menu-toggle') return toggle;
      return meta(selector);
    },
    querySelectorAll() {return links;},
    importNode(node) {return {...node};},
    getElementById(id) {
      return id === 'main' ? main : targets.get(id) || null;
    },
    addEventListener(type,handler) {documentHandlers.set(type,handler);},
    dispatchEvent(event) {
      state.events.push(event.type);
      if (event.type === 'site:page-ready') onPageReady?.(window);
    }
  };
  class DOMParser {
    parseFromString(route) {
      return {
        title:route === '/' ? 'About' : `Page ${route}`,
        querySelector(selector) {
          if (route === 'invalid') return null;
          if (selector === '#main') return {childNodes:[{route}]};
          if (selector === '.navigation') return {};
          return {...attributeNode({content:`Metadata ${route}`,href:`https://pushtoprod.studio${route}`}), textContent:JSON.stringify({route})};
        }
      };
    }
  }
  const response = (path, ok = true) => ({ok, headers:{get() {return 'text/html';}}, async text() {return path;}});
  const fetch = (path, options) => {
    state.requests.push(path);
    state.requestOptions.push(options);
    if (automatic) return Promise.resolve(response(path));
    return new Promise((resolve,reject) => state.pending.push({path,resolve,reject}));
  };
  window.fetch = fetch; window.DOMParser = DOMParser;
  runInNewContext(source, {
    window, document, location, fetch, DOMParser, URL, AbortController,
    CustomEvent:class {constructor(type,options) {this.type = type; this.detail = options?.detail;}},
    setTimeout, clearTimeout, cancelAnimationFrame() {}, requestAnimationFrame(fn) {state.scrollCallback = fn; return 1;}
  });
  async function click(path, options = {}) {
    const event = {
      button:0, defaultPrevented:false, ...options, target:anchor(path,options),
      preventDefault() {this.defaultPrevented = true;}
    };
    await documentHandlers.get('click')(event);
    return event;
  }
  function pop(path, position, focus) {
    address = new URL(path,origin);
    history.state = {edaScroll:position, edaFocus:focus};
    return windowHandlers.get('popstate')({state:history.state});
  }
  function nativeHash(path) {
    address = new URL(path,origin);
    return windowHandlers.get('hashchange')();
  }
  return {state, main, links, toggle, document, window, metadata, announcement, history, click, pop, nativeHash, response, documentHandlers, windowHandlers, anchor};
}

test('page links replace only main content and update URL, title, metadata, and active navigation', async () => {
  const page = setup();
  const sidebarLinks = page.links;
  page.window.scrollY = 400;
  const event = await page.click('/work-with-us/');
  assert.equal(event.defaultPrevented, true);
  assert.equal(page.state.page, '/work-with-us/');
  assert.equal(page.document.title, 'Page /work-with-us/');
  assert.equal(page.metadata.get('link[rel="canonical"]').getAttribute('href'), 'https://pushtoprod.studio/work-with-us/');
  for (const field of ['title', 'description', 'image']) {
    assert.equal(page.metadata.get(`meta[name="twitter:${field}"]`).getAttribute('content'), 'Metadata /work-with-us/');
  }
  assert.equal(page.metadata.get('#site-structured-data').textContent, JSON.stringify({route:'/work-with-us/'}));
  assert.equal(page.links, sidebarLinks);
  assert.equal(page.links[1].getAttribute('aria-current'), 'page');
  assert.equal(page.links[0].getAttribute('aria-current'), null);
  assert.equal(page.main.getAttribute('aria-busy'), null);
  assert.equal(page.window.scrollY, 0);
  assert.equal(page.state.pushes, 1);
  assert.equal(page.state.focus, 1);
  assert.equal(page.announcement.textContent, 'Page /work-with-us/');
  assert.deepEqual(page.state.events, ['site:navigate','site:before-render','site:page-ready']);
  assert.deepEqual(page.state.fallbacks, []);
});
test('About reaches its section without falsely marking the homepage as the current About page', async () => {
  const page = setup();
  await page.click('/work/');
  await page.click('/#about');
  assert.equal(page.state.page, '/');
  assert.equal(page.window.scrollY, 540);
  assert.equal(page.state.targetFocus, 'about');
  assert.equal(page.document.getElementById('about').scrollOptions.behavior, 'instant');
  assert.equal(page.document.getElementById('about').getAttribute('tabindex'), '-1');
  page.state.targetBlur();
  assert.equal(page.document.getElementById('about').getAttribute('tabindex'), null);
  assert.equal(page.links[0].getAttribute('aria-current'), 'page');
  await page.click('/');
  assert.ok(page.links.every(link => link.getAttribute('aria-current') === null));
  await page.click('/writing/');
  assert.equal(page.links[3].getAttribute('aria-current'), 'page');
});
test('About and Explore selected work scroll smoothly only on intentional same-page visits', async () => {
  for (const id of ['about', 'selected-work']) {
    const path = '/#' + id;
    const page = setup();
    await page.click(path);
    const target = page.document.getElementById(id);
    assert.equal(target.scrollOptions.behavior, 'smooth');
    assert.equal(page.document.activeElement, target);
    await page.pop('/', {x:0,y:0});
    await page.pop(path);
    assert.equal(target.scrollOptions.behavior, 'instant');
    assert.equal(page.state.pushes, 1);
    assert.deepEqual(page.state.requests, []);

    const reduced = setup({reduced:true});
    await reduced.click(path);
    assert.equal(reduced.document.getElementById(id).scrollOptions.behavior, 'instant');
  }
});
test('Projects section links animate only intentional same-page jumps and keep history and focus', async () => {
  const page = setup();
  await page.click('/work/');
  await page.click('/work/#work-videos', {section:true});
  const videos = page.document.getElementById('work-videos');
  assert.equal(videos.scrollOptions.behavior, 'smooth');
  assert.equal(page.state.targetFocus, 'work-videos');
  assert.equal(page.state.pushes, 2);
  await page.click('/work/#work-videos', {section:true});
  assert.equal(page.state.pushes, 2);
  await page.click('/work/#work-talks', {section:true});
  assert.equal(page.document.getElementById('work-talks').scrollOptions.behavior, 'smooth');
  await page.pop('/work/#work-videos', {x:0,y:700});
  assert.equal(page.window.scrollY, 700);
  assert.equal(page.state.pushes, 3);
  assert.deepEqual(page.state.requests, ['/work/']);
});
test('distant sections in either direction skip the animated scroll and receive focus', async () => {
  for (const top of [3100, -2400]) {
    const page = setup();
    await page.click('/work/');
    const target = page.document.getElementById('work-talks');
    target.getBoundingClientRect = () => ({top});
    await page.click('/work/#work-talks', {section:true});
    assert.equal(target.scrollOptions.behavior, 'instant');
    assert.equal(page.document.activeElement, target);
    assert.equal(page.state.pushes, 2);
  }
});
test('Projects reduced-motion jumps and cross-page bookmarks are immediate', async () => {
  const page = setup({reduced:true});
  await page.click('/work/');
  await page.click('/work/#work-talks', {section:true});
  assert.equal(page.document.getElementById('work-talks').scrollOptions.behavior, 'instant');
  const bookmark = setup();
  await bookmark.click('/work/#work-videos', {section:true});
  assert.equal(bookmark.document.getElementById('work-videos').scrollOptions.behavior, 'instant');
});
test('Back and Forward restore keyboard focus as well as scroll across an About fragment visit', async () => {
  const page = setup();
  page.links[0].focus();
  page.windowHandlers.get('pagehide')();
  const originFocus = page.history.state.edaFocus;
  await page.click('/#about');
  const aboutFocus = page.history.state.edaFocus;
  await page.pop('/', {x:0,y:0}, originFocus);
  assert.equal(page.document.activeElement, page.links[0]);
  assert.equal(page.window.scrollY, 0);
  await page.pop('/#about', {x:0,y:540}, aboutFocus);
  assert.equal(page.document.activeElement, page.document.getElementById('about'));
  assert.equal(page.window.scrollY, 540);
});
test('Back to a closed mobile navigation menu restores its visible trigger instead of losing focus', async () => {
  const page = setup({mobile:true});
  page.links[0].focus();
  page.windowHandlers.get('pagehide')();
  const saved = page.history.state.edaFocus;
  await page.click('/#about');
  await page.pop('/', {x:0,y:0}, saved);
  assert.equal(page.document.activeElement, page.toggle);
  assert.equal(page.toggle.getAttribute('aria-expanded'), 'false');
});
test('a focus change without scrolling is saved for the next Forward visit', async () => {
  const page = setup();
  await page.click('/#about');
  const link = page.anchor('https://www.linkedin.com/in/eda/');
  link.parentElement = page.main;
  page.main.children = [link];
  link.focus();
  page.documentHandlers.get('focusin')({target:link});
  const saved = page.history.state.edaFocus;
  await page.pop('/', {x:0,y:0});
  await page.pop('/#about', {x:0,y:540}, saved);
  assert.equal(page.document.activeElement, link);
  assert.equal(page.window.scrollY, 540);
});
test('history resolves an unnumbered CTA in restored markup instead of keeping a detached focus reference', async () => {
  const page = setup();
  const cta = page.anchor('/work/');
  cta.parentElement = page.main;
  page.main.children = [cta];
  cta.focus();
  page.windowHandlers.get('pagehide')();
  const saved = page.history.state.edaFocus;
  await page.click('/work/');
  const restored = page.anchor('/work/');
  restored.parentElement = page.main;
  page.main.children = [restored];
  await page.pop('/', {x:0,y:700}, saved);
  assert.equal(page.document.activeElement, restored);
  assert.equal(page.window.scrollY, 700);
});
test('modified clicks, downloads, external links, new tabs, skip links, and photo links stay native', async () => {
  const page = setup();
  for (const [path,options] of [
    ['/work/',{metaKey:true}], ['/work/',{ctrlKey:true}], ['/work/',{shiftKey:true}], ['/work/',{altKey:true}],
    ['/work/',{button:1}], ['/work/',{target:'_blank'}], ['/work/',{download:true}],
    ['https://other.example/work/',{}], ['mailto:hello@example.com',{}], ['/assets/photo.jpg',{}], ['/#main',{skip:true}],
    ['/#selected-work',{native:true}]
  ]) assert.equal((await page.click(path,options)).defaultPrevented, false);
  assert.deepEqual(page.state.requests, []);
  assert.equal(page.state.pushes, 0);
});
test('history restores scroll after responsive enhancements have changed the page height', async () => {
  const page = setup({onPageReady(window) {window.scrollY = Math.max(0, window.scrollY - 600);}});
  await page.click('/writing/');
  await page.pop('/', {x:0,y:1600});
  assert.equal(page.window.scrollY, 1600);
});
test('Back and Forward restore saved scroll without adding history or reloading cached pages', async () => {
  const page = setup();
  await page.click('/writing/');
  await page.pop('/',{x:0,y:360});
  assert.equal(page.state.page, '/'); assert.equal(page.window.scrollY, 360);
  await page.pop('/writing/',{x:0,y:820});
  assert.equal(page.state.page, '/writing/'); assert.equal(page.window.scrollY, 820);
  assert.equal(page.state.pushes, 1);
  assert.deepEqual(page.state.requests, ['/writing/']);
  assert.equal(page.state.reloads, 0);
});
test('cross-page anchors and same-page navigation do not refetch or duplicate history', async () => {
  const page = setup();
  await page.click('/work-with-us/#services-title');
  assert.equal(page.window.scrollY, 540);
  await page.click('/work-with-us/#services-title');
  assert.equal(page.state.pushes, 1);
  assert.deepEqual(page.state.requests, ['/work-with-us/']);
  assert.equal(page.links[4].getAttribute('aria-current'), 'page');
  assert.equal(page.links[1].getAttribute('aria-current'), null);
  await page.click('/work-with-us/');
  assert.equal(page.links[4].getAttribute('aria-current'), null);
  assert.equal(page.links[1].getAttribute('aria-current'), 'page');
  assert.equal(page.window.scrollY, 0);
  assert.equal(page.state.pushes, 2);
});
test('Work with us returns to the introduction from the on-page enquiry form', async () => {
  const page = setup();
  await page.click('/work-with-us/');
  page.nativeHash('/work-with-us/#project-enquiry');
  page.window.scrollY = 540;
  await page.click('/work-with-us/');
  assert.equal(page.window.scrollY, 0);
  assert.deepEqual(page.state.requests, ['/work-with-us/']);
});
test('the latest click wins when page responses arrive out of order', async () => {
  const page = setup({automatic:false});
  const first = page.click('/work/');
  const second = page.click('/writing/');
  assert.equal(page.state.page, '/');
  page.state.pending[1].resolve(page.response('/writing/')); await second;
  page.state.pending[0].resolve(page.response('/work/')); await first;
  assert.equal(page.state.page, '/writing/');
  assert.equal(page.state.pushes, 1);
  assert.equal(page.state.events.filter(e => e === 'site:page-ready').length, 1);
});
test('selecting the current page cancels a pending navigation', async () => {
  const page = setup({automatic:false});
  const pending = page.click('/work/');
  await page.click('/');
  page.state.pending[0].resolve(page.response('/work/')); await pending;
  assert.equal(page.state.page, '/');
  assert.equal(page.state.pushes, 0);
  assert.equal(page.main.getAttribute('aria-busy'), null);
});
test('failed and invalid page requests fall back to an ordinary page load', async () => {
  for (const failure of ['reject','404','invalid']) {
    const page = setup({automatic:false});
    const pending = page.click('/work/');
    const request = page.state.pending[0];
    if (failure === 'reject') request.reject(Error('offline'));
    else request.resolve(page.response(failure === 'invalid' ? 'invalid' : '/work/',failure !== '404'));
    await pending;
    assert.equal(page.state.page, '/');
    assert.deepEqual(page.state.fallbacks, [`${origin}/work/`]);
    assert.equal(page.state.pushes, 0);
    assert.equal(page.main.getAttribute('aria-busy'), null);
  }
});
test('hover prefetch is reused and scrolling saves the current history position', async () => {
  const page = setup();
  page.documentHandlers.get('pointerover')({target:page.anchor('/writing/')});
  await page.click('/writing/');
  assert.deepEqual(page.state.requests, ['/writing/']);
  page.window.scrollY = 650;
  page.windowHandlers.get('scroll')(); page.state.scrollCallback();
  assert.equal(page.history.state.edaScroll.y, 650);
});
test('preview visits refetch even previously visited and initially loaded pages without caching HTML', async () => {
  for (const siteOrigin of ['http://localhost:3000', 'http://127.0.0.1:3001', 'https://eda-website-preview--8jtrkm2p.preview.devinapps.com']) {
    const page = setup({siteOrigin});
    await page.click('/work/');
    await page.click('/writing/');
    await page.click('/work/');
    await page.click('/');
    assert.deepEqual(page.state.requests, ['/work/','/writing/','/work/','/']);
    assert.ok(page.state.requestOptions.every(options => options.cache === 'no-store'));
  }
});
test('native skip-link hash changes keep recording the correct scroll position', () => {
  const page = setup();
  page.nativeHash('/#main');
  page.window.scrollY = 280;
  page.windowHandlers.get('scroll')(); page.state.scrollCallback();
  assert.equal(page.history.state.edaScroll.y, 280);
  assert.equal(page.state.pushes, 0);
});
