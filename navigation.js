// Keep the sidebar and theme mounted while visiting the site's static HTML pages.
(() => {
  const main = document.querySelector('#main');
  const links = [...document.querySelectorAll('.nav-link')];
  if (!main || !links.length || !window.fetch || !window.DOMParser || !window.history.pushState) return;
  const destinations = links.map(link => new URL(link.href));
  const routes = new Set(destinations.map(url => url.pathname));
  const history = window.history;
  const announcement = document.querySelector('#page-announcement');
  const parse = html => new DOMParser().parseFromString(html, 'text/html');
  const pageKey = url => url.pathname + url.search;
  let renderedURL = new URL(location.href);
  const preview = renderedURL.hostname.endsWith('.preview.devinapps.com') || ['localhost', '127.0.0.1'].includes(renderedURL.hostname);
  let navigationId = 0;
  let scrollFrame;
  // Capture the initial, unenhanced content before the carousel/motion scripts run.
  const pages = new Map([[pageKey(renderedURL), Promise.resolve(parse(document.documentElement.outerHTML))]]);

  // Services and the enquiry form share a page. Prefer an exact fragment match.
  function markNavigation(url) {
    const matches = destination => destination.pathname === url.pathname;
    const section = destinations.findIndex(destination => matches(destination) && destination.hash === url.hash);
    const active = section >= 0 ? section : destinations.findIndex(destination => matches(destination) && !destination.hash);
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function captureFocus() {
    let element = document.activeElement;
    if (!element || element === document.body) return null;
    if (element.id) return {id:element.id};
    if (!document.body.contains(element)) return null;
    const path = [];
    while (element !== document.body) {
      path.unshift([...element.parentElement.children].indexOf(element));
      element = element.parentElement;
    }
    return {path};
  }
  function restoreFocus(saved) {
    if (saved?.id) return document.getElementById(saved.id);
    if (!Array.isArray(saved?.path)) return null;
    return saved.path.reduce((element,index) => element?.children[index], document.body);
  }
  function focusElement(element) {
    // Navigation closes the mobile menu; restore its visible trigger, not a hidden link.
    const toggle = element.closest('#site-navigation') && document.querySelector('.mobile-menu-toggle');
    if (toggle && toggle.getAttribute('aria-expanded') === 'false' && toggle.getClientRects().length) element = toggle;
    // Headings need a temporary focus target; native controls keep their tab order.
    if (!element.matches('a[href],button,input,select,textarea,summary,[contenteditable],[tabindex]')) {
      element.setAttribute('tabindex', '-1');
      element.addEventListener('blur', () => element.removeAttribute('tabindex'), {once:true});
    }
    element.focus({preventScroll:true});
    if (document.activeElement !== element) main.focus({preventScroll:true});
  }
  function rememberPosition() {
    if (location.href !== renderedURL.href) return;
    history.replaceState({...history.state, edaScroll:{x:window.scrollX, y:window.scrollY}, edaFocus:captureFocus()}, '', location.href);
  }
  function destinationFor(link) {
    if (!link || link.hasAttribute('download') || link.hasAttribute('data-native-link') || (link.target && link.target !== '_self') || link.classList.contains('skip-link')) return null;
    const url = new URL(link.href, location.href);
    return url.origin === location.origin && routes.has(url.pathname) ? url : null;
  }
  function loadPage(url) {
    const key = pageKey(url);
    // A long-lived preview tab must not keep serving an earlier build.
    if (preview) pages.delete(key);
    if (!pages.has(key)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const request = fetch(key, {headers:{Accept:'text/html'}, credentials:'same-origin', cache:preview ? 'no-store' : 'default', signal:controller.signal})
        .then(async response => {
          if (!response.ok) throw Error('Page unavailable');
          const type = response.headers.get('content-type');
          if (type && !type.includes('text/html')) throw Error('Not an HTML page');
          const page = parse(await response.text());
          if (!page.querySelector('#main') || !page.querySelector('.navigation')) throw Error('Missing site content');
          return page;
        })
        .catch(error => {pages.delete(key); throw error;})
        .finally(() => clearTimeout(timeout));
      pages.set(key, request);
    }
    return pages.get(key);
  }
  function updateMetadata(page) {
    document.title = page.title;
    for (const selector of ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:image"]', 'meta[property="og:url"]', 'meta[name="twitter:title"]', 'meta[name="twitter:description"]', 'meta[name="twitter:image"]', 'link[rel="canonical"]']) {
      const current = document.querySelector(selector);
      const next = page.querySelector(selector);
      if (current && next) {
        const attribute = selector.startsWith('link') ? 'href' : 'content';
        current.setAttribute(attribute, next.getAttribute(attribute));
      }
    }
    const currentData = document.querySelector('#site-structured-data');
    const nextData = page.querySelector('#site-structured-data');
    if (currentData && nextData) currentData.textContent = nextData.textContent;
  }
  function placePage(url, position, smooth = false) {
    if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) {
      window.scrollTo({left:position.x, top:position.y, behavior:'instant'});
    } else {
      let target;
      try {target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));} catch {}
      if (target) {
        // Keep nearby anchors easy to follow without sweeping through several screens.
        const animate = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
          && Math.abs(target.getBoundingClientRect().top) <= 1.5 * window.innerHeight;
        target.scrollIntoView({behavior:animate ? 'smooth' : 'instant', block:'start'});
      } else window.scrollTo({left:0, top:0, behavior:'instant'});
      return target;
    }
  }
  async function navigate(url, {fromHistory = false, position} = {}) {
    const id = ++navigationId;
    const savedFocus = fromHistory ? history.state?.edaFocus : null;
    const replaceContent = pageKey(url) !== pageKey(renderedURL);
    if (!fromHistory) rememberPosition();
    main.setAttribute('aria-busy', 'true');
    try {
      // The current page stays visible while the next page is fetched.
      const page = replaceContent ? await loadPage(url) : null;
      if (id !== navigationId) return;
      document.dispatchEvent(new CustomEvent('site:navigate'));
      if (!fromHistory && url.href !== location.href) {
        rememberPosition();
        history.pushState({edaScroll:{x:0,y:0}}, '', url.href);
      }
      if (replaceContent) {
        document.dispatchEvent(new CustomEvent('site:before-render'));
        const nodes = [...page.querySelector('#main').childNodes].map(node => document.importNode(node, true));
        main.replaceChildren(...nodes);
        updateMetadata(page);
      }
      renderedURL = url;
      markNavigation(url);
      main.removeAttribute('aria-busy');
      if (replaceContent) {
        document.dispatchEvent(new CustomEvent('site:page-ready', {detail:{navigation:true, restoring:fromHistory}}));
        if (announcement) announcement.textContent = document.title;
      }
      // Only user-initiated anchors on the current page scroll smoothly.
      // Apply the measured sticky offset after page enhancements have run.
      const target = placePage(url, position, !fromHistory && !replaceContent);
      // History restores the original control, not the section just left behind.
      focusElement((fromHistory ? restoreFocus(savedFocus) : target) || main);
      rememberPosition();
    } catch {
      if (id !== navigationId) return;
      main.removeAttribute('aria-busy');
      // Ordinary page navigation remains the fallback for failed requests.
      if (fromHistory) location.reload();
      else location.assign(url.href);
    }
  }
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    const url = destinationFor(link);
    if (!url) return;
    event.preventDefault();
    return navigate(url);
  });
  const prefetch = event => {
    const url = destinationFor(event.target.closest('a[href]'));
    if (url) loadPage(url).catch(() => {});
  };
  document.addEventListener('pointerover', prefetch);
  document.addEventListener('focusin', event => {
    prefetch(event);
    rememberPosition();
  });
  window.addEventListener('popstate', event => navigate(new URL(location.href), {fromHistory:true, position:event.state?.edaScroll}));
  window.addEventListener('hashchange', () => {
    const url = new URL(location.href);
    if (pageKey(url) === pageKey(renderedURL)) {
      renderedURL = url;
      markNavigation(url);
      rememberPosition();
    }
  });
  window.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(rememberPosition);
  }, {passive:true});
  window.addEventListener('pagehide', rememberPosition);
  markNavigation(renderedURL);
  history.scrollRestoration = 'manual';
  rememberPosition();
})();
