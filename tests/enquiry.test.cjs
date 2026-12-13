const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync(require.resolve('../enquiry.js'),'utf8');

function setup({pending = false, respond} = {}) {
  const documentEvents = new Map();
  const formEvents = new Map();
  const timers = new Map();
  const requests = [];
  const button = {disabled:true,textContent:'Send a message'};
  const error = {hidden:true,focus() {this.focused = true;}};
  const note = {textContent:'We’ll be in touch.'};
  const success = {hidden:true,focus() {this.focused = true;}, querySelector:selector => selector === 'p' ? note : null};
  const prompts = Array.from({length:3}, () => ({hidden:false}));
  const regions = ['enquiry-title','contact-title'].map(label => ({'aria-labelledby':label, setAttribute(name,value) {this[name] = value;}}));
  const fields = {name:'Test', email:'test@example.com', company:'Example', service:'Technical Content & Education', timeline:'', message:'A test', website:''};
  let mounted = true;
  let sequence = 0;
  const form = {
    action:'https://example.com/api/contact', hidden:false,
    elements:{namedItem(name) {return {get value() {return fields[name];}, set value(value) {fields[name] = value;}};}},
    reset() {for (const name of Object.keys(fields)) fields[name] = '';},
    querySelector:selector => selector === '[type="submit"]' ? button : error,
    addEventListener(type,listener,{signal} = {}) {formEvents.set(type,listener); signal?.addEventListener('abort',() => formEvents.delete(type),{once:true});},
    reportValidity:() => true,
    setAttribute(name,value) {this[name] = value;}, removeAttribute(name) {delete this[name];}
  };
  runInNewContext(source, {
    document:{querySelector:selector => !mounted ? null : selector === '#enquiry-form' ? form : success, querySelectorAll:selector => selector === '[data-enquiry-prompt]' ? prompts : regions, addEventListener:(type,listener) => documentEvents.set(type,listener)},
    window:{crypto:{randomUUID:() => `01234567-89ab-4def-8abc-0123456789a${++sequence}`}},
    // No AbortSignal static helpers exist in this browser environment.
    AbortController,
    FormData:class { *[Symbol.iterator]() {yield* Object.entries(fields);} },
    setTimeout:(fn,delay) => {const id = Symbol(); timers.set(id,{fn,delay}); return id;},
    clearTimeout:id => timers.delete(id),
    fetch:async (url,options) => {
      requests.push({url,...options});
      if (respond) return respond(requests.length);
      if (pending) return new Promise((resolve,reject) => options.signal.addEventListener('abort',() => reject(Object.assign(new Error('Aborted'),{name:'AbortError'})),{once:true}));
      return {ok:true,json:async () => ({ok:true})};
    }
  });
  function leaveAndReturn() {
    documentEvents.get('site:before-render')();
    mounted = false;
    documentEvents.get('site:page-ready')();
    documentEvents.get('site:before-render')();
    form.reset();
    form.hidden = false;
    success.hidden = error.hidden = true;
    mounted = true;
    documentEvents.get('site:page-ready')();
  }
  return {form, button, error, success, prompts, regions, requests, fields, timers, documentEvents, leaveAndReturn, submit:() => formEvents.get('submit')({preventDefault() {}})};
}

test('submits successfully without AbortSignal.any or AbortSignal.timeout', async () => {
  const s = setup();
  await s.submit();
  assert.equal(s.requests.length,1);
  assert.equal(s.form.hidden,true);
  assert.equal(s.success.hidden,false);
  assert.equal(s.success.focused,true);
  assert.ok(s.prompts.every(prompt => prompt.hidden));
  assert.ok(s.regions.every(region => region['aria-labelledby'] === 'enquiry-success-title'));
  assert.equal(s.timers.size,0);
});

test('the success message distinguishes confirmation from a studio-only send', async () => {
  for (const confirmation of [true, false]) {
    const s = setup({respond:() => ({ok:true, json:async () => ({ok:true, confirmation})})});
    await s.submit();
    assert.equal(s.form.hidden,true);
    assert.equal(s.success.hidden,false);
    assert.equal(s.error.hidden,true);
    assert.equal(s.requests.length,1);
    const copy = s.success.querySelector('p').textContent;
    assert.match(copy, confirmation ? /sent you a confirmation email/i : /couldn’t send a confirmation email.*no need to submit again/i);
  }
});

test('visitors can send an enquiry without selecting a service or timeline', async () => {
  const s = setup();
  s.fields.service = '';
  await s.submit();
  assert.equal(s.success.hidden, false);
  const body = JSON.parse(s.requests[0].body);
  assert.equal(body.service, '');
  assert.equal(body.timeline, '');
});

test('the request timeout preserves entries, restores the button and focuses a useful error', async () => {
  const s = setup({pending:true});
  const submission = s.submit();
  assert.equal(s.button.disabled,true);
  assert.equal(s.form['aria-busy'],'true');
  const timer = [...s.timers.values()][0];
  assert.equal(timer.delay,20000);
  timer.fn();
  await submission;
  assert.equal(s.requests[0].signal.aborted,true);
  assert.equal(s.form.hidden,false);
  assert.ok(s.prompts.every(prompt => !prompt.hidden));
  assert.deepEqual(s.regions.map(region => region['aria-labelledby']), ['enquiry-title','contact-title']);
  assert.match(s.error.textContent,/request timed out/);
  assert.equal(s.error.focused,true);
  assert.equal(s.button.disabled,false);
  assert.equal(s.form['aria-busy'],undefined);
  assert.equal(s.timers.size,0);
  assert.equal(s.fields.message,'A test');
});

test('only public fields survive page swaps, including later edits and intentional clearing', () => {
  const s = setup();
  s.fields.timeline = 'Next quarter';
  s.fields.website = 'Never restore this';
  const expected = {...s.fields, website:''};
  s.leaveAndReturn();
  assert.deepEqual(s.fields, expected);
  s.fields.timeline = '';
  s.fields.message = 'Edited\nproject details';
  s.leaveAndReturn();
  assert.deepEqual(s.fields, {...expected, timeline:'', message:'Edited\nproject details'});
  assert.equal(s.requests.length, 0);
});

test('a failed send can be retried after navigation, while success clears the draft and retry ID', async () => {
  const s = setup({respond:attempt => ({ok:attempt > 1, json:async () => ({ok:attempt > 1})})});
  const original = {...s.fields};
  await s.submit();
  s.leaveAndReturn();
  assert.deepEqual(s.fields, original);
  await s.submit();
  assert.equal(s.success.hidden, false);
  assert.equal(s.requests[0].body, s.requests[1].body);
  s.leaveAndReturn();
  assert.ok(Object.values(s.fields).every(value => value === ''));
  Object.assign(s.fields, original);
  await s.submit();
  assert.notEqual(JSON.parse(s.requests[1].body).submissionId, JSON.parse(s.requests[2].body).submissionId);
});

test('a detached submission cannot hide a restored form or clear the current draft', async () => {
  let finish;
  const s = setup({respond:() => new Promise(resolve => {finish = resolve;})});
  const submission = s.submit();
  s.leaveAndReturn();
  assert.equal(s.requests[0].signal.aborted, true);
  assert.equal(s.fields.message, 'A test');
  s.fields.message = 'New details';
  s.leaveAndReturn();
  finish({ok:true, json:async () => ({ok:true})});
  await submission;
  assert.equal(s.success.hidden, true);
  assert.equal(s.form.hidden, false);
  assert.ok(s.prompts.every(prompt => !prompt.hidden));
  s.leaveAndReturn();
  assert.equal(s.fields.message, 'New details');
});

test('leaving the page aborts an in-flight request and clears its timeout without displaying an error', async () => {
  const s = setup({pending:true});
  const submission = s.submit();
  s.documentEvents.get('site:before-render')();
  await submission;
  assert.equal(s.requests[0].signal.aborted,true);
  assert.equal(s.error.hidden,true);
  assert.equal(s.success.hidden,true);
  assert.equal(s.timers.size,0);
});
