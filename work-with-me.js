// Every quote and source link is available without JavaScript.
(() => {
  function connectWorkWithMe() {
    const section = document.querySelector('.work-with-me .testimonials');
    const row = section?.querySelector('.testimonial-row');
    const controls = section?.querySelector('.testimonial-controls');
    const previous = controls?.querySelector('[data-testimonials-previous]');
    const next = controls?.querySelector('[data-testimonials-next]');
    if (!row || !previous || !next) return () => {};

    const cards = [...row.querySelectorAll('.testimonial-card')];
    const events = new AbortController();
    const {signal} = events;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let destination = null;

    function updateControls() {
      const maximum = row.scrollWidth - row.clientWidth;
      // Browsers can round fractional card positions to whole CSS pixels.
      if (destination !== null && Math.abs(row.scrollLeft - destination) <= 1) destination = null;
      const position = destination ?? row.scrollLeft;
      controls.hidden = maximum <= 1;
      previous.setAttribute('aria-disabled', String(position <= 1));
      next.setAttribute('aria-disabled', String(position >= maximum - 1));
    }

    function step(direction) {
      // Count rapid presses from the requested card even during a smooth scroll.
      const position = destination ?? row.scrollLeft;
      const maximum = row.scrollWidth - row.clientWidth;
      if (maximum <= 1 || !cards.length) return;
      const start = cards[0].getBoundingClientRect().left;
      const stops = cards.map(card => Math.min(maximum, card.getBoundingClientRect().left - start));
      const left = direction < 0
        ? stops.reverse().find(offset => offset < position - 1)
        : stops.find(offset => offset > position + 1);
      if (left === undefined) return;
      destination = left;
      row.scrollTo({left, behavior:preference.matches ? 'instant' : 'smooth'});
      updateControls();
    }

    function useCurrentPosition() {
      destination = null;
      updateControls();
    }

    row.setAttribute('data-carousel-controls', '');
    previous.addEventListener('click', () => step(-1), {signal});
    next.addEventListener('click', () => step(1), {signal});
    row.addEventListener('keydown', event => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      // Keep a focused source link in view when navigating the region by keyboard.
      if (event.target === row) step(event.key === 'ArrowLeft' ? -1 : 1);
    }, {signal});
    row.addEventListener('scroll', updateControls, {signal, passive:true});
    for (const type of ['pointerdown', 'wheel', 'focusin', 'scrollend']) {
      row.addEventListener(type, useCurrentPosition, {signal, passive:true});
    }
    window.addEventListener('resize', useCurrentPosition, {signal});
    preference.addEventListener('change', () => {
      if (preference.matches && destination !== null) {
        row.scrollTo({left:destination, behavior:'instant'});
        useCurrentPosition();
      }
    }, {signal});
    updateControls();
    return () => events.abort();
  }
  let cleanup = connectWorkWithMe();
  document.addEventListener('site:before-render', () => cleanup());
  document.addEventListener('site:page-ready', () => {cleanup(); cleanup = connectWorkWithMe();});
})();
