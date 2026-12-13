// Enhance the form after both full loads and the site's internal navigation.
(() => {
  // Keep the draft only for internal page swaps. Retry the same submission ID
  // if navigation interrupted a send that the server may already have received.
  const draftFields = ['name', 'email', 'company', 'service', 'timeline', 'message'];
  let draft = {};
  let submissionId;

  function connectEnquiry() {
    const form = document.querySelector('#enquiry-form');
    if (!form) return () => {};
    const events = new AbortController();
    const {signal} = events;
    const button = form.querySelector('[type="submit"]');
    const error = form.querySelector('#enquiry-error');
    const success = document.querySelector('#enquiry-success');
    let pending = false;
    for (const [name, value] of Object.entries(draft)) form.elements.namedItem(name).value = value;
    button.disabled = false;
    form.addEventListener('input', event => event.target.setCustomValidity?.(''), {signal});
    form.addEventListener('change', event => event.target.setCustomValidity?.(''), {signal});
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pending || form.hidden || !form.reportValidity()) return;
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
        // A late response belongs to the form that was just replaced.
        if (signal.aborted) return;
        if (!response.ok || result.ok !== true) {
          if (result.errors) {
            for (const [name, message] of Object.entries(result.errors)) form.elements.namedItem(name)?.setCustomValidity(message);
          }
          if (typeof result.error === 'string') feedback = result.error;
          throw new Error('Submission rejected');
        }
        draft = {};
        submissionId = undefined;
        form.hidden = true;
        form.reset();
        document.querySelectorAll('[data-enquiry-prompt]').forEach(prompt => {prompt.hidden = true;});
        document.querySelectorAll('[data-enquiry-region]').forEach(region => region.setAttribute('aria-labelledby', 'enquiry-success-title'));
        if (typeof result.confirmation === 'boolean') {
          success.querySelector('p').textContent = result.confirmation
            ? 'We sent you a confirmation email. You can reply to it with any extra details.'
            : 'Your enquiry went through, but we couldn’t send a confirmation email. No need to submit again.';
        }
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
    return () => {
      if (signal.aborted) return;
      if (!form.hidden) {
        for (const name of draftFields) draft[name] = form.elements.namedItem(name).value;
      }
      events.abort();
    };
  }
  let cleanup = connectEnquiry();
  document.addEventListener('site:before-render', () => cleanup());
  document.addEventListener('site:page-ready', () => {cleanup(); cleanup = connectEnquiry();});
})();
