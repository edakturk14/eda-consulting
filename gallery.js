'use strict';

// Old bookmarks still open the matching page and item. New links use real HTML routes.
function legacyDestination(hash) {
  if (hash === '#work-with-me') return '/work-with-me/';
  let [section, id] = hash.replace(/^#/, '').split('/');
  if (section === 'events' || section === 'photos') {
    const targets = {'ethgunu-stage':'card-ethgunu-stage', fireside:'card-fireside', volunteers:'card-ethgunu', cannes:'card-ethcc-intents'};
    return `/work/#${targets[id] || 'work-talks'}`;
  }
  const aliases = {talks:'work', 'other-work':'work', judging:'work', home:''};
  if (section === 'judging') id = 'judging';
  if (Object.hasOwn(aliases, section)) section = aliases[section];
  else if (!['experience', 'work', 'writing'].includes(section)) return null;
  return `/${section ? `${section}/` : ''}${id ? `#${section === 'experience' ? '' : 'card-'}${encodeURIComponent(id)}` : ''}`;
}

// Enhance only the Writing page; static HTML still exposes the whole archive
// without JavaScript. Reconnect after the site's existing soft navigation.
if (typeof document !== 'undefined') {
  const writingRoots = new WeakSet();
  function connectWritingCarousel(root, initialLeft = 0, remember = () => {}) {
    const gallery = root.querySelector('.writing-carousel');
    if (!gallery) return () => {};
    const cards = [...gallery.querySelectorAll('.card')];
    const controls = root.querySelector('.writing-carousel-controls');
    const previous = controls.querySelector('[data-writing-previous]');
    const next = controls.querySelector('[data-writing-next]');
    const events = new AbortController();
    const options = {signal:events.signal};
    let saveTimer;
    function savePosition() {
      if (saveTimer === undefined) return;
      clearTimeout(saveTimer);
      saveTimer = undefined;
      // History persistence is best effort if a browser has exhausted its quota.
      try {remember(gallery.scrollLeft);} catch {}
    }
    const maximum = () => Math.max(0, gallery.scrollWidth - gallery.clientWidth);
    const positions = () => cards.map(card => card.offsetLeft - cards[0].offsetLeft);
    const current = () => positions().reduce((nearest, left, index, offsets) =>
      Math.abs(left - gallery.scrollLeft) < Math.abs(offsets[nearest] - gallery.scrollLeft) ? index : nearest, 0);
    function update() {
      controls.hidden = maximum() <= 1;
      previous.setAttribute('aria-disabled', String(gallery.scrollLeft <= 1));
      next.setAttribute('aria-disabled', String(gallery.scrollLeft >= maximum() - 1));
    }
    function scroll(left) {
      gallery.scrollTo({left:Math.max(0, Math.min(left, maximum())),
        behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    }
    previous.addEventListener('click', () => {
      if (previous.getAttribute('aria-disabled') !== 'true') scroll(gallery.scrollLeft - (positions()[1] || gallery.clientWidth));
    }, options);
    next.addEventListener('click', () => {
      if (next.getAttribute('aria-disabled') !== 'true') scroll(gallery.scrollLeft + (positions()[1] || gallery.clientWidth));
    }, options);
    gallery.addEventListener('scroll', () => {
      update();
      clearTimeout(saveTimer);
      // Save after scrolling settles, not on every smooth-scroll frame: Safari
      // rate-limits history writes. Flush before navigation changes the entry.
      saveTimer = setTimeout(savePosition, 500);
    }, {...options, passive:true});
    document.addEventListener('site:navigate', savePosition, options);
    window.addEventListener('pagehide', savePosition, options);
    gallery.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const focused = cards.findIndex(card => card.contains(document.activeElement));
      const index = focused < 0 ? current() : focused;
      const targets = {ArrowLeft:index - 1, ArrowRight:index + 1, Home:0, End:cards.length - 1};
      if (!(event.key in targets)) return;
      event.preventDefault();
      const target = Math.max(0, Math.min(cards.length - 1, targets[event.key]));
      cards[target].querySelector('a').focus({preventScroll:true});
      scroll(positions()[target]);
    }, options);
    window.addEventListener('resize', update, options);
    gallery.scrollLeft = Math.min(initialLeft, maximum());
    update();
    return () => {clearTimeout(saveTimer); saveTimer = undefined; events.abort();};
  }
  function connectWriting(event) {
    const root = document.querySelector('.writing-page');
    if (!root || writingRoots.has(root)) return;
    writingRoots.add(root);
    const filters = [...root.querySelectorAll('[data-filter]')];
    const archive = [...root.querySelectorAll('.writing-row')];
    const empty = root.querySelector('.writing-empty');
    const reset = root.querySelector('.writing-reset');
    const showMore = root.querySelector('.writing-show-more');
    const results = root.querySelector('#writing-results');
    const restoring = event?.detail?.restoring === true;
    const restoredPosition = restoring ? window.history.state?.edaScroll : null;
    const saved = restoring ? window.history.state?.writing : null;
    const batchSize = 9;
    let active = saved?.active || 'all';
    let limit = saved?.limit || batchSize;
    const matches = item => active === 'all' || item.dataset.writingFilter === active;
    function render(announce = false) {
      const matchingArchive = archive.filter(matches);
      archive.forEach(item => {item.hidden = true;});
      matchingArchive.slice(0, limit).forEach(item => {item.hidden = false;});
      empty.hidden = matchingArchive.length !== 0;
      showMore.hidden = matchingArchive.length <= limit;
      filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === active)));
      window.history.replaceState({...window.history.state, writing:{...window.history.state?.writing, active, limit}}, '', location.href);
      if (announce) results.textContent = `Showing ${Math.min(limit, matchingArchive.length)} of ${matchingArchive.length} archive posts.`;
    }
    root.querySelector('.writing-filters').hidden = false;
    filters.forEach(button => button.addEventListener('click', () => {
      active = button.dataset.filter;
      limit = batchSize;
      render(true);
    }));
    reset.addEventListener('click', () => {
      active = 'all';
      limit = batchSize;
      render(true);
      filters[0].focus({preventScroll:true});
    });
    showMore.addEventListener('click', () => {
      const next = archive.filter(matches)[limit];
      limit += batchSize;
      render(true);
      // Continue reading at the first revealed row, including the final batch
      // when Show more disappears. Scroll anchoring may have followed the
      // button down, so explicitly reveal the newly focused row as well.
      next?.querySelector('a')?.focus({preventScroll:true});
      next?.scrollIntoView({block:'start', behavior:'instant'});
    });
    function revealLinkedPost() {
      let target;
      try {target = document.getElementById(decodeURIComponent(location.hash.slice(1)));} catch {return;}
      if (!target || !archive.includes(target)) return;
      active = 'all';
      limit = Math.max(batchSize, Math.ceil((archive.indexOf(target) + 1) / batchSize) * batchSize);
      render();
      target.scrollIntoView({block:'start'});
    }
    render();
    const writingURL = location.href.split('#')[0];
    const cleanupCarousel = connectWritingCarousel(root, saved?.carouselLeft || 0, left => {
      // A popstate has already selected a different entry before navigation.
      if (location.href.split('#')[0] !== writingURL) return;
      window.history.replaceState({...window.history.state, writing:{...window.history.state?.writing, carouselLeft:left}}, '', location.href);
    });
    if (restoring) {
      // Navigation restores scroll before page-ready. Restore the archive's
      // expanded/filter state first, then the saved position, not the old hash.
      if (restoredPosition) window.scrollTo({left:restoredPosition.x, top:restoredPosition.y, behavior:'instant'});
    } else revealLinkedPost();
    window.addEventListener('hashchange', revealLinkedPost);
    document.addEventListener('site:before-render', () => {
      window.removeEventListener('hashchange', revealLinkedPost);
      cleanupCarousel();
    }, {once:true});
  }
  connectWriting();
  document.addEventListener('site:page-ready', connectWriting);
}

function restoreLegacyLink() {
  const destination = legacyDestination(location.hash);
  if (destination && destination !== `${location.pathname}${location.hash}`) location.replace(destination);
}

// Export only the pure route mapper for Node regression checks.
if (typeof module !== 'undefined') module.exports = {legacyDestination};
if (typeof document !== 'undefined') {
  restoreLegacyLink();
  window.addEventListener('hashchange', restoreLegacyLink);
  const $ = selector => document.querySelector(selector);
  const mobileViewport = window.matchMedia('(max-width: 700px)');
  const mobileMenu = $('.mobile-menu-toggle');
  const contactMenu = $('.header-contact');
  let contactHadFocusOnPointerDown = false;
  const themeControls = $('.theme-controls');

  // Keep theme controls in the top bar at every size; social links live below main.
  if (themeControls) $('.identity-actions').insertBefore(themeControls, mobileMenu);
  function setMobileMenu(open) {
    if (!open && contactMenu) contactMenu.open = false;
    $('.sidebar').dataset.menuOpen = String(open);
    mobileMenu.setAttribute('aria-expanded', String(open));
    mobileMenu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mobileMenu.querySelector('path').setAttribute('d', open ? 'm5 5 10 10M5 15 15 5' : 'M3 7h14M3 13h14');
  }
  mobileMenu.addEventListener('click', () => setMobileMenu(mobileMenu.getAttribute('aria-expanded') !== 'true'));
  $('.skip-link')?.addEventListener('click', () => setMobileMenu(false));
  document.addEventListener('site:navigate', () => setMobileMenu(false));
  contactMenu?.addEventListener('focusout', event => {
    // Pointer dismissal waits for click so an in-flow menu cannot move its target mid-gesture.
    if (!contactHadFocusOnPointerDown && event.relatedTarget && !contactMenu.contains(event.relatedTarget)) contactMenu.open = false;
  });
  document.addEventListener('pointerdown', () => {
    contactHadFocusOnPointerDown = contactMenu?.contains(document.activeElement) ?? false;
  });
  document.addEventListener('keydown', event => {
    contactHadFocusOnPointerDown = false;
    if (event.key === 'Escape' && contactMenu?.open) {
      contactMenu.open = false;
      contactMenu.querySelector('summary').focus();
      return;
    }
    if (event.key === 'Escape' && mobileViewport.matches && mobileMenu.getAttribute('aria-expanded') === 'true') {
      setMobileMenu(false);
      mobileMenu.focus();
    }
  });
  document.addEventListener('click', event => {
    const focusMovedToPage = contactHadFocusOnPointerDown && document.activeElement === document.body;
    contactHadFocusOnPointerDown = false;
    if (!contactMenu?.open) return;
    if (contactMenu.contains(event.target) && !event.target.closest('a')) return;
    const focusWasInside = contactMenu.contains(document.activeElement) || focusMovedToPage;
    contactMenu.open = false;
    if (focusWasInside) contactMenu.querySelector('summary').focus();
  });
  mobileViewport.addEventListener('change', () => {
    setMobileMenu(false);
    if (!mobileViewport.matches && document.activeElement === mobileMenu) $('.name').focus();
  });
  document.documentElement.classList.add('enhanced');

}
