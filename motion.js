(() => {
  // Touch gets the same full-color preview as hover, without intercepting links.
  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    const target = event.target.closest('.home-project, .work-page .card, .home-portrait');
    document.querySelectorAll('.image-active').forEach(element => {
      if (element !== target) element.classList.remove('image-active');
    });
    target?.classList.toggle('image-active');
  });
  function connectMotion({restoring = false} = {}) {
    // Section headings and navigation stay still; cards and writing enter once.
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches || !('IntersectionObserver' in window)) return () => {};
    // Preserve the heading's exact text, spaces and serif emphasis. Without JS
    // (or motion support), the original, fully visible heading is untouched.
    const heading = document.querySelector('.home-intro > h1');
    if (heading && !heading.querySelector('.hero-word')) {
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      let wordIndex = 0;
      nodes.forEach(node => {
        const fragment = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) fragment.append(document.createTextNode(part));
          else {
            const word = document.createElement('span');
            word.className = 'hero-word';
            word.textContent = part;
            word.style.setProperty('--word-index', wordIndex++);
            fragment.append(word);
          }
        });
        node.replaceWith(fragment);
      });
    }
    const events = new AbortController();
    const heroWords = [...(heading?.querySelectorAll('.hero-word') || [])];
    let heroTimer;
    const settleHeading = () => {
      heading?.classList.add('hero-settled');
      if (heroTimer !== undefined) clearTimeout(heroTimer);
      heroTimer = undefined;
    };
    // Inline blocks are only needed during the entrance. Keeping them afterward
    // splits Chromium's native Find into single-word search blocks.
    heading?.addEventListener('animationend', event => {
      if (event.animationName === 'hero-word-enter' && event.target === heroWords.at(-1)) settleHeading();
    }, {signal:events.signal});
    const targets = [...document.querySelectorAll([
      '.home-intro > h1', '.home-project', '.home-writing-row', '.home-portrait',
      '.work-page .card', '.writing-page .card', '.writing-row:not([hidden])', '.service-card'
    ].join(','))];
    if (!targets.length) return () => events.abort();
    const revealed = new Set();
    const reveal = (element, instant = false) => {
      if (instant) element.classList.add('reveal-instant');
      element.classList.add('is-revealed');
      revealed.add(element);
      if (element === heading) {
        if (instant) settleHeading();
        else if (heroTimer === undefined) heroTimer = setTimeout(settleHeading, 850 + Math.max(0, heroWords.length - 1) * 80);
      }
      observer.unobserve(element);
    };
    let scrolling = window.scrollY > 0;
    const pending = new Set();
    const enter = (entries, opening = false) => {
      const visible = entries.filter(entry => entry.isIntersecting && !revealed.has(entry.target))
        .sort((a,b) => targets.indexOf(a.target) - targets.indexOf(b.target));
      const writing = visible.filter(entry => entry.target.matches('.home-writing-row'));
      // Cards in a visual row share one start time, regardless of responsive
      // column count. Subsequent scroll rows enter immediately, without a
      // per-card delay that could let a later Writing row overtake an earlier one.
      const rows = opening ? visible.map(entry => entry.target.getBoundingClientRect().top)
        .sort((a,b) => a-b).filter((top,index,all) => !index || top-all[index-1] > 2) : [];
      visible.forEach(entry => {
        // A visual just below the opening fold waits for the reader's first
        // scroll, rather than finishing its entrance while they read the hero.
        if (!scrolling && !opening) {pending.add(entry.target); return;}
        const rect = entry.target.getBoundingClientRect();
        // A late observer or a fast scroll must never fade out something the
        // reader can already see. Start entrances only just below the viewport.
        if (!opening && rect.top < window.innerHeight) return reveal(entry.target, true);
        const writingIndex = writing.indexOf(entry);
        // Home's three cards keep their order even if observer callbacks split
        // the grid across frames. Mobile cards still wait until scrolled into view.
        const homeIndex = entry.target.matches('.home-project')
          ? targets.filter(target => target.matches('.home-project')).indexOf(entry.target) : -1;
        const delay = homeIndex >= 0 ? homeIndex * 400
          : writingIndex >= 0 ? 200 + Math.min(writingIndex, 3) * 180
          : entry.target.matches('.home-portrait') ? 650
          : opening ? Math.max(0, rows.findIndex(top => Math.abs(top-rect.top) <= 2)) * 180 : 0;
        entry.target.style.setProperty('--reveal-delay', `${delay}ms`);
        reveal(entry.target);
      });
    };
    const observer = new IntersectionObserver(entries => enter(entries), {threshold:0, rootMargin:'0px 0px 192px 0px'});
    window.addEventListener('scroll', () => {
      if (scrolling) return;
      scrolling = true;
      enter([...pending].map(target => ({target, isIntersecting:true})));
      pending.clear();
    }, {passive:true, signal:events.signal});
    const fragment = document.querySelector(':target');
    const opening = [];
    targets.forEach(element => {
      element.classList.add('reveal');
      const rect = element.getBoundingClientRect();
      // Fragment/history positions must never depend on a reveal's transform.
      if (restoring || element === fragment || element.contains(fragment)) reveal(element, true);
      else if (element === heading) reveal(element, Boolean(fragment));
      else if (rect.top < window.innerHeight) {
        if (heading || fragment || rect.bottom <= 0) reveal(element, true);
        else opening.push({target:element, isIntersecting:true});
      }
      else observer.observe(element);
    });
    enter(opening, true);
    document.documentElement.classList.add('motion-ready');
    document.addEventListener('focusin', event => {
      const target = event.target.closest('.reveal');
      if (target) reveal(target, true);
    }, {signal:events.signal});
    const showAll = () => {
      settleHeading();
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
