(() => {
  function connectSections({restoring = false} = {}) {
    const root = document.querySelector('.work-page');
    if (!root) return () => {};
    const nav = root.querySelector('.work-section-nav');
    const links = [...root.querySelectorAll('[data-work-section]')];
    const select = root.querySelector('[data-work-section-select]');
    const go = root.querySelector('[data-work-section-go]');
    const hashes = links.map(link => new URL(link.getAttribute('href'), location.href).hash);
    const sections = hashes.map(hash => document.getElementById(hash.slice(1)));
    if (!nav || !select || !sections.length || sections.some(section => !section)) return () => {};
    const header = document.querySelector('.sidebar');
    const events = new AbortController();
    const options = {signal:events.signal};
    const pageStyle = document.documentElement.style;
    const oldPadding = pageStyle.getPropertyValue('scroll-padding-top');
    const oldPriority = pageStyle.getPropertyPriority('scroll-padding-top');
    let offset = 0;
    let frame;
    let jumpFrame;
    let choosing = false;
    let destination;
    function updateActive() {
      let current = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= offset + 17) current = section;
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) current = sections.at(-1);
      // Keep the requested section selected while smooth scrolling past others.
      if (destination && destination !== current) return;
      destination = null;
      links.forEach((link, index) => {
        if (hashes[index] === `#${current.id}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      if (!choosing) select.value = `#${current.id}`;
    }
    function measure() {
      const headerHeight = Math.ceil(header?.getBoundingClientRect().height || 0);
      offset = headerHeight + Math.ceil(nav.getBoundingClientRect().height);
      root.style.setProperty('--work-header-height', `${headerHeight}px`);
      root.style.setProperty('--work-anchor-gap', '16px');
      pageStyle.setProperty('scroll-padding-top', `${offset}px`);
      updateActive();
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateActive);
    }
    // Use the same real anchor as desktop: the router animates intentional jumps
    // without a second hash correction, and restores history positions instantly.
    function jump() {
      const index = hashes.indexOf(select.value);
      if (index < 0) return;
      destination = sections[index];
      choosing = false;
      links[index].click();
      updateActive();
    }
    function interruptJump(event) {
      // A prior scroll can finish while the next choice is waiting for Go.
      if (event.type !== 'scrollend') choosing = false;
      if (!destination) return;
      destination = null;
      schedule();
    }
    // Only Go navigates, including when returning to the current heading.
    select.addEventListener('change', () => {choosing = true;}, options);
    go?.addEventListener('click', jump, options);
    document.addEventListener('scrollend', interruptJump, options);
    for (const type of ['touchmove', 'wheel', 'popstate']) {
      window.addEventListener(type, interruptJump, {...options, passive:true});
    }
    window.addEventListener('scroll', schedule, {...options, passive:true});
    window.addEventListener('resize', measure, options);
    let observer;
    if ('ResizeObserver' in window) {
      observer = new ResizeObserver(measure);
      if (header) observer.observe(header);
      observer.observe(nav);
      observer.observe(root);
    }
    measure();
    // The router places cross-page anchors before page-ready. Correct the offset
    // after measuring both bars, but never replace Back's saved reading position.
    if (!restoring) {
      const target = sections.find(section => `#${section.id}` === location.hash);
      if (target) jumpFrame = requestAnimationFrame(() => {
        target.scrollIntoView({block:'start', behavior:'instant'});
        updateActive();
      });
    }
    return () => {
      events.abort();
      observer?.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(jumpFrame);
      if (oldPadding) pageStyle.setProperty('scroll-padding-top', oldPadding, oldPriority);
      else pageStyle.removeProperty('scroll-padding-top');
    };
  }
  let cleanup = connectSections();
  document.addEventListener('site:before-render', () => cleanup());
  document.addEventListener('site:page-ready', event => {cleanup = connectSections(event.detail);});
})();
