// Every quote and source link is available without JavaScript.
(() => {
  function connectWorkWithMe() {
    const page = document.querySelector('.work-with-me');
    if (!page) return () => {};
    const events = new AbortController();
    const {signal} = events;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const section = page.querySelector('.testimonials');
    const rows = [...section.querySelectorAll('.testimonial-row')];
    const controls = section.querySelector('.testimonial-controls');
    const previous = controls?.querySelector('[data-testimonials-previous]');
    const next = controls?.querySelector('[data-testimonials-next]');
    let touched = false;
    let hovered = false;
    let focused = false;
    let visible = !('IntersectionObserver' in window);
    let frame = 0;
    let last = 0;
    const offsets = new Map();
    const directions = new Map();

    function updateControls() {
      const row = rows[0];
      if (!controls || !row) return;
      const maximum = Math.max(0, row.scrollWidth - row.clientWidth);
      controls.hidden = maximum <= 1;
      previous?.setAttribute('aria-disabled', String(row.scrollLeft <= 1));
      next?.setAttribute('aria-disabled', String(row.scrollLeft >= maximum - 1));
    }
    function step(direction) {
      const row = rows[0];
      if (!row) return;
      row.scrollBy({left:direction * row.clientWidth * 0.8, behavior:'instant'});
      syncMotion();
      updateControls();
    }
    previous?.addEventListener('click', () => step(-1), {signal});
    next?.addEventListener('click', () => step(1), {signal});
    window.addEventListener('resize', updateControls, {signal});

    rows.forEach(row => {
      // Keep the native scrollbar as a mouse fallback if enhancement never runs.
      if (controls) row.setAttribute('data-carousel-controls', '');
      row.addEventListener('scroll', updateControls, {signal, passive:true});
      row.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          // Pan the focused region, never move a focused source link offscreen.
          if (event.target !== row) return;
          row.scrollBy({left:(event.key === 'ArrowLeft' ? -1 : 1) * row.clientWidth * 0.8, behavior:'instant'});
        }
      }, {signal});
    });
    updateControls();

    function tick(now) {
      const elapsed = last ? Math.min(now - last, 64) : 0;
      last = now;
      rows.forEach(row => {
        // Reverse at each end instead of appending duplicate quote cards.
        const maximum = Math.max(0, row.scrollWidth - row.clientWidth);
        const next = (offsets.get(row) || 0) + (directions.get(row) || 1) * elapsed * 0.020;
        const offset = Math.max(0, Math.min(maximum, next));
        if (next >= maximum) directions.set(row, -1);
        else if (next <= 0) directions.set(row, 1);
        offsets.set(row, offset);
        row.scrollLeft = offset;
      });
      frame = requestAnimationFrame(tick);
    }
    function syncMotion() {
      cancelAnimationFrame(frame);
      last = 0;
      rows.forEach(row => offsets.set(row, row.scrollLeft));
      if (!touched && !hovered && !focused && visible && !document.hidden && !preference.matches) frame = requestAnimationFrame(tick);
    }
    section.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { hovered = true; syncMotion(); } }, {signal});
    section.addEventListener('pointerleave', () => { hovered = false; syncMotion(); }, {signal});
    // A focused control should never move away from someone using a keyboard.
    section.addEventListener('focusin', () => { focused = true; syncMotion(); }, {signal});
    section.addEventListener('focusout', event => { focused = section.contains(event.relatedTarget); syncMotion(); }, {signal});
    // On touchscreens, pause to read until the next tap outside the carousel.
    document.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse') { touched = section.contains(event.target); syncMotion(); }
    }, {signal});
    document.addEventListener('visibilitychange', syncMotion, {signal});
    preference.addEventListener('change', syncMotion, {signal});
    let observer;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {visible = entries[0].isIntersecting; syncMotion();});
      observer.observe(section);
    }
    syncMotion();
    return () => {
      events.abort();
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }
  let cleanup = connectWorkWithMe();
  document.addEventListener('site:before-render', () => cleanup());
  document.addEventListener('site:page-ready', () => {cleanup(); cleanup = connectWorkWithMe();});
})();
