(() => {
  // Home thumbnails are links. Leave their touch feedback to the browser.
  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    const target = event.target.closest('.work-page .card, .home-portrait');
    document.querySelectorAll('.image-active').forEach(element => {
      if (element !== target) element.classList.remove('image-active');
    });
    target?.classList.toggle('image-active');
  });
  function connectMotion({restoring = false} = {}) {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches || !('IntersectionObserver' in window)) return () => {};
    // Animate the heading as a unit so the original text and line breaks stay intact.
    const targets = [...document.querySelectorAll([
      '.home-intro > h1', '.home-project', '.home-writing-row', '.home-portrait',
      '.work-page .card', '.writing-page .card', '.writing-row:not([hidden])', '.service-card'
    ].join(','))];
    if (!targets.length) return () => {};

    const events = new AbortController();
    const projects = targets.filter(target => target.matches('.home-project'));
    const wide = window.matchMedia('(min-width: 900px)');
    const revealed = new Set();
    const pending = new Set();
    let scrolling = window.scrollY > 0;
    function reveal(element, instant = false) {
      if (instant) element.classList.add('reveal-instant');
      // Use DOM order even if the observer delivers a row in separate batches.
      const index = projects.indexOf(element);
      const delay = !instant && wide.matches && index > 0 ? index * 45 : 0;
      element.style.setProperty('--reveal-delay', `${delay}ms`);
      element.classList.add('is-revealed');
      revealed.add(element);
      pending.delete(element);
      observer.unobserve(element);
    }
    function enter(target) {
      // A fast scroll or late callback must not fade out an already visible card.
      reveal(target, target.getBoundingClientRect().top < window.innerHeight);
    }
    const observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting) {
          pending.delete(target);
          continue;
        }
        if (revealed.has(target)) continue;
        // Wait for the first scroll before animating content below the fold.
        if (scrolling) enter(target);
        else pending.add(target);
      }
    }, {rootMargin:'0px 0px 48px 0px'});
    window.addEventListener('scroll', () => {
      scrolling = true;
      pending.forEach(enter);
    }, {once:true, passive:true, signal:events.signal});

    const fragment = document.querySelector(':target');
    targets.forEach(element => {
      element.classList.add('reveal');
      const rect = element.getBoundingClientRect();
      // Never move a bookmark, a restored reading position, or focused content.
      if (restoring || element === fragment || element.contains(fragment) || rect.bottom <= 0) reveal(element, true);
      else if (rect.top < window.innerHeight) reveal(element, Boolean(fragment));
      else observer.observe(element);
    });
    document.documentElement.classList.add('motion-ready');
    document.addEventListener('focusin', event => {
      const target = event.target.closest('.reveal');
      if (target) reveal(target, true);
    }, {signal:events.signal});
    const showAll = () => {
      document.documentElement.classList.remove('motion-ready');
      observer.disconnect();
      pending.clear();
    };
    preference.addEventListener('change', event => {if (event.matches) showAll();}, {signal:events.signal});
    window.addEventListener('pageshow', event => {if (event.persisted) showAll();}, {signal:events.signal});
    window.addEventListener('beforeprint', showAll, {signal:events.signal});
    return () => {events.abort(); showAll();};
  }
  let cleanup = connectMotion();
  document.addEventListener('site:before-render', () => cleanup());
  document.addEventListener('site:page-ready', event => {cleanup = connectMotion(event.detail);});
})();
