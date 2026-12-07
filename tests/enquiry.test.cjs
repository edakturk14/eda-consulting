const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync(require.resolve('../enquiry.js'),'utf8');

function setup({pending = false} = {}) {
  const documentEvents = new Map();
  const formEvents = new Map();
  const timers = new Map();
  const requests = [];
  const button = {disabled:true,textContent:'Send a message'};
  const error = {hidden:true,focus() {this.focused = true;}};
  const success = {hidden:true,focus() {this.focused = true;}};
  const prompts = Array.from({length:3}, () => ({hidden:false}));
  const regions = ['enquiry-title','contact-title'].map(label => ({'aria-labelledby':label, setAttribute(name,value) {this[name] = value;}}));
  const fields = [['name','Test'],['email','test@example.com'],['company','Example'],['service','Technical Content & Documentation'],['timeline',''],['message','A test'],['website','']];
  const form = {
    action:'https://example.com/api/contact', hidden:false,
    querySelector:selector => selector === '[type="submit"]' ? button : error,
    addEventListener(type,listener,{signal} = {}) {formEvents.set(type,listener); signal?.addEventListener('abort',() => formEvents.delete(type),{once:true});},
    reportValidity:() => true,
    setAttribute(name,value) {this[name] = value;}, removeAttribute(name) {delete this[name];}
  };
  runInNewContext(source, {
    document:{querySelector:selector => selector === '#enquiry-form' ? form : success, querySelectorAll:selector => selector === '[data-enquiry-prompt]' ? prompts : regions, addEventListener:(type,listener) => documentEvents.set(type,listener)},
    window:{crypto:{randomUUID:() => '01234567-89ab-4def-8abc-0123456789ab'}},
    // No AbortSignal static helpers exist in this browser environment.
    AbortController,
    FormData:class { *[Symbol.iterator]() {yield* fields;} },
    setTimeout:(fn,delay) => {const id = Symbol(); timers.set(id,{fn,delay}); return id;},
    clearTimeout:id => timers.delete(id),
    fetch:async (url,options) => {
      requests.push({url,...options});
      if (pending) return new Promise((resolve,reject) => options.signal.addEventListener('abort',() => reject(Object.assign(new Error('Aborted'),{name:'AbortError'})),{once:true}));
      return {ok:true,json:async () => ({ok:true})};
    }
  });
  return {form, button, error, success, prompts, regions, requests, fields, timers, documentEvents, submit:() => formEvents.get('submit')({preventDefault() {}})};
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
  assert.equal(s.fields.find(([name]) => name === 'message')[1],'A test');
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
