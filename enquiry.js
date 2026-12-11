// Enhance the form after both full loads and the site's internal navigation.
(() => {
  function connectEnquiry() {
    const form = document.querySelector('#enquiry-form');
    if (!form) return () => {};
    const events = new AbortController();
    const {signal} = events;
    const button = form.querySelector('[type="submit"]');
    const error = form.querySelector('#enquiry-error');
    const success = document.querySelector('#enquiry-success');
    let pending = false;
    let submissionId;
    button.disabled = false;
    form.addEventListener('input', event => event.target.setCustomValidity?.(''), {signal});
    form.addEventListener('change', event => event.target.setCustomValidity?.(''), {signal});
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pending || !form.reportValidity()) return;
      pending = true;
      button.disabled = true;
      button.textContent = 'Sending…';
      form.setAttribute('aria-busy', 'true');
      error.hidden = true;
      let feedback = 'Your message couldn’t be sent. Please try again or email us directly.';
      const request = new AbortController();
      const cancel = () => request.abort();
      signal.addEventListener('abort', cancel, {once:true});
      const timeout = setTimeout(cancel, 20000);
      try {
        submissionId ||= window.crypto.randomUUID();
        const fields = Object.fromEntries(new FormData(form));
        const response = await fetch(form.action, {
          method:'POST', credentials:'same-origin',
          headers:{'Content-Type':'application/json', Accept:'application/json'},
          body:JSON.stringify({...fields, submissionId}),
          signal:request.signal
        });
        const result = await response.json();
        if (!response.ok || result.ok !== true) {
          if (result.errors) {
            for (const [name, message] of Object.entries(result.errors)) form.elements.namedItem(name)?.setCustomValidity(message);
          }
          if (typeof result.error === 'string') feedback = result.error;
          throw new Error('Submission rejected');
        }
        form.hidden = true;
        document.querySelectorAll('[data-enquiry-prompt]').forEach(prompt => {prompt.hidden = true;});
        document.querySelectorAll('[data-enquiry-region]').forEach(region => region.setAttribute('aria-labelledby', 'enquiry-success-title'));
        success.hidden = false;
        success.focus();
      } catch (failure) {
        if (signal.aborted) return;
        error.textContent = failure.name === 'AbortError' || failure.name === 'TimeoutError'
          ? 'The request timed out. Please try again or email us directly.'
          : failure.message === 'Failed to fetch' || failure instanceof TypeError
            ? 'Your message couldn’t be sent. Please check your connection or email us directly.'
            : feedback;
        error.hidden = false;
        error.focus();
        form.reportValidity();
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
        pending = false;
        button.disabled = false;
        button.textContent = 'Send a message';
        form.removeAttribute('aria-busy');
      }
    }, {signal});
    return () => events.abort();
  }
  let cleanup = connectEnquiry();
  document.addEventListener('site:before-render', () => cleanup());
  document.addEventListener('site:page-ready', () => {cleanup(); cleanup = connectEnquiry();});
})();
