const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Readable} = require('node:stream');
const sender = 'Push to Prod Studio <forms@notify.pushtoprod.studio>';
const studioEmail = 'hello@pushtoprod.studio';
const valid = {name:'Preview tester', email:'test@example.com', company:'Example team', service:'Technical Content & Education', timeline:'', message:'A contact form test.', website:'', submissionId:'01234567-89ab-4def-8abc-0123456789ab'};
const accepted = () => ({ok:true, json:async () => ({id:'test-receipt'})});
const failures = [
  () => ({ok:false, status:422}),
  () => {throw new Error('Network failure for test@example.com');},
  () => {throw new DOMException('Timed out', 'TimeoutError');},
  () => ({ok:true, json:async () => ({error:'not a receipt'})}),
  () => ({ok:true, json:async () => ({id:'  '})}),
  () => ({ok:true, json:async () => {throw new SyntaxError('Invalid JSON');}})
];

async function setup({respond = accepted, ...options} = {}) {
  const {createContactHandler} = await import('../api/contact.mjs');
  const sent = [];
  const handler = createContactHandler({
    env:{RESEND_API_KEY:'test-only-key', RESEND_FROM_EMAIL:sender},
    fetch:async (url, options) => {
      const email = JSON.parse(options.body);
      sent.push({url, ...options, email});
      return respond(email);
    },
    ...options
  });
  async function request(body = valid, changes = {}) {
    const req = changes instanceof Readable ? changes : {method:'POST', headers:{'content-type':'application/json'}, socket:{remoteAddress:'127.0.0.1'}, body, ...changes};
    const headers = {};
    const response = {setHeader:(name,value) => {headers[name.toLowerCase()] = value;}, end:value => {response.body = JSON.parse(value);}};
    await handler(req, response);
    assert.equal(headers['cache-control'], 'no-store');
    return {status:response.statusCode, body:response.body, headers};
  }
  return {request, sent};
}

test('sends separate plain-text emails with the configured sender and the correct reply addresses', async () => {
  const s = await setup({env:{RESEND_API_KEY:'test-only-key', RESEND_FROM_EMAIL:sender, VERCEL_ENV:'production'}});
  const result = await s.request({
    ...valid, name:'  Preview tester  ', to:'attacker@example.com', from:'other@example.com',
    reply_to:'other@example.com', cc:['other@example.com'], bcc:['other@example.com'], html:'<script>bad()</script>'
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {ok:true, confirmation:true});
  assert.equal(s.sent.length, 2);
  for (const {url, method, email} of s.sent) {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(method, 'POST');
    assert.equal(email.from, sender);
    assert.equal(email.html, undefined);
    assert.equal(email.cc, undefined);
    assert.equal(email.bcc, undefined);
    assert.ok(email.text.trim());
  }
  const [enquiry, confirmation] = s.sent.map(call => call.email);
  assert.deepEqual(enquiry.to, [studioEmail]);
  assert.equal(enquiry.reply_to, valid.email);
  assert.equal(enquiry.subject, `Website enquiry: ${valid.service}`);
  assert.match(enquiry.text, /^Name: Preview tester\n/);
  assert.match(enquiry.text, /Timeline: Not supplied/);
  assert.deepEqual(confirmation.to, [valid.email]);
  assert.equal(confirmation.reply_to, studioEmail);
  assert.equal(confirmation.subject, 'We received your message | Push to Prod Studio');
  assert.equal(confirmation.headers['Auto-Submitted'], 'auto-replied');
  assert.doesNotMatch(JSON.stringify(result), /test-only-key|Authorization|test-receipt/);
});

test('the confirmation never forwards user-supplied text or links to the recipient', async () => {
  const s = await setup();
  await s.request();
  const enquiry = {
    ...valid, name:'Private name', company:'Private company', timeline:'Private date', service:'Something else',
    email:'visitor+alias@example.org', message:'Private message\nhttps://example.org/unsolicited', subject:'Other subject', text:'Custom body'
  };
  assert.deepEqual((await s.request(enquiry)).body, {ok:true, confirmation:true});
  const confirmation = s.sent[3].email;
  assert.deepEqual(confirmation, {...s.sent[1].email, to:[enquiry.email]});
  for (const key of ['name', 'company', 'timeline', 'service', 'message', 'subject', 'text', 'submissionId']) {
    assert.ok(!JSON.stringify(confirmation).includes(enquiry[key]), key);
  }
  assert.ok(s.sent[2].email.text.includes(enquiry.message));
});

test('accepts a blank or omitted service and still labels the enquiry clearly', async () => {
  const s = await setup();
  const withoutService = {...valid};
  delete withoutService.service;
  for (const body of [withoutService, {...valid, service:''}]) {
    assert.equal((await s.request(body)).status, 200);
    const {subject, text} = s.sent.at(-2).email;
    assert.equal(subject, 'Website enquiry');
    assert.match(text, /What you need: Not supplied/);
  }
});

test('includes the supplied timeline in the enquiry email without a budget field', async () => {
  const s = await setup();
  const result = await s.request({...valid,timeline:'January 2027'});
  assert.equal(result.status,200);
  assert.match(s.sent[0].email.text,/Timeline: January 2027/);
  assert.doesNotMatch(s.sent[0].email.text,/Budget/);
});

test('a filled honeypot is silently discarded without sending mail', async () => {
  const s = await setup();
  const result = await s.request({...valid, website:'spam.example'});
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {ok:true});
  assert.equal(s.sent.length, 0);
});

test('does not send a confirmation to the studio inbox or the sending address', async () => {
  const s = await setup();
  for (const email of [studioEmail, 'HELLO@PUSHTOPROD.STUDIO', 'forms@notify.pushtoprod.studio', 'Forms@Notify.PushToProd.Studio']) {
    const result = await s.request({...valid, email});
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, {ok:true, confirmation:false});
  }
  assert.equal(s.sent.length, 4);
  for (const call of s.sent) assert.deepEqual(call.email.to, [studioEmail]);
  const bare = await setup({env:{RESEND_API_KEY:'test-only-key', RESEND_FROM_EMAIL:'site@notify.pushtoprod.studio'}});
  assert.deepEqual((await bare.request({...valid, email:'Site@notify.pushtoprod.studio'})).body, {ok:true, confirmation:false});
  assert.deepEqual(bare.sent.map(call => call.email.to), [[studioEmail]]);
});

test('rejects invalid, missing, oversized and injected fields without sending mail', async () => {
  const s = await setup();
  for (const fields of [{name:''}, {email:'invalid'}, {email:'a@example.com\r\nBcc: other@example.com'}, {company:[]}, {service:'Unlisted'}, {service:[]}, {service:'x'.repeat(101)}, {timeline:'x'.repeat(101)}, {message:''}, {message:'x'.repeat(5001)}]) {
    const result = await s.request({...valid, ...fields});
    assert.equal(result.status, 400);
    assert.ok(result.body.errors[Object.keys(fields)[0]]);
  }
  for (const body of [null, [], 'text', {...valid, submissionId:'invalid'}]) assert.equal((await s.request(body)).status, 400);
  assert.equal(s.sent.length, 0);
});

test('rejects malformed or multiple recipient addresses before sending either email', async () => {
  const s = await setup();
  for (const email of [
    'one@example.com,two@example.org', 'one@example.com;two@example.org',
    'Name <one@example.com>', 'one@two@example.org', 'one@bad..example', 'one@-bad.example',
    'one..two@example.com', 'one@example.com\0', 'one@example.com\nBcc:other@example.org'
  ]) {
    const result = await s.request({...valid,email});
    assert.equal(result.status, 400, email);
    assert.ok(result.body.errors.email);
  }
  assert.equal(s.sent.length, 0);
});

test('rejects oversized bodies, non-JSON and cross-site requests', async () => {
  const s = await setup();
  assert.equal((await s.request(valid, {headers:{'content-type':'application/json', 'content-length':'40000'}})).status, 413);
  assert.equal((await s.request({...valid, extra:'x'.repeat(40000)})).status, 413);
  assert.equal((await s.request(valid, {headers:{'content-type':'application/x-www-form-urlencoded'}})).status, 415);
  assert.equal((await s.request(valid, {headers:{'content-type':'application/json', 'sec-fetch-site':'cross-site'}})).status, 403);
  for (const method of ['GET','HEAD','PUT','DELETE','OPTIONS']) {
    const result = await s.request(valid, {method});
    assert.equal(result.status, 405);
    assert.equal(result.headers.allow, 'POST');
  }
  assert.equal(s.sent.length, 0);
});

test('handles streamed local JSON and malformed Vercel body getters', async () => {
  const s = await setup();
  const stream = Readable.from([JSON.stringify(valid)]);
  Object.assign(stream, {method:'POST', headers:{'content-type':'application/json'}, socket:{remoteAddress:'127.0.0.1'}});
  assert.equal((await s.request(undefined, stream)).status, 200);
  for (const [raw, status] of [['not JSON',400], ['"' + 'x'.repeat(40000) + '"',413]]) {
    const invalid = Readable.from([raw]);
    Object.assign(invalid, {method:'POST', headers:{'content-type':'application/json'}});
    assert.equal((await s.request(undefined,invalid)).status,status);
  }
  const broken = {get body() {throw new SyntaxError('Malformed JSON');}};
  // Keep the getter on the request, rather than evaluating it in object spread.
  const {createContactHandler} = await import('../api/contact.mjs');
  const handler = createContactHandler({env:{}});
  Object.assign(broken, {method:'POST', headers:{'content-type':'application/json'}});
  const response = {setHeader() {}, end(value) {this.body = JSON.parse(value);}};
  await handler(broken,response);
  assert.equal(response.statusCode,400);
});

test('limits concurrent sends to five per client per 15 minutes and then expires', async () => {
  let clock = 0;
  const s = await setup({now:() => clock});
  const results = await Promise.all(Array.from({length:6}, (_, i) => s.request({...valid, email:`visitor${i}@example.com`})));
  assert.deepEqual(results.map(result => result.status).sort(), [200,200,200,200,200,429]);
  assert.equal(s.sent.filter(call => call.email.to.includes(studioEmail)).length, 5);
  assert.equal(s.sent.length, 10);
  assert.equal(results.find(result => result.status === 429).headers['retry-after'],'900');
  clock += 15 * 60 * 1000;
  assert.equal((await s.request()).status,200);
});

test('uses Vercel client IPs but ignores spoofed forwarded headers locally', async () => {
  const env = {RESEND_API_KEY:'test-only-key', RESEND_FROM_EMAIL:sender, VERCEL:'1'};
  const s = await setup({env});
  for (let i = 0; i < 5; i++) await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.1'}});
  assert.equal((await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.1'}})).status,429);
  assert.equal((await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.2'}})).status,200);
  delete env.VERCEL;
  for (let i = 0; i < 5; i++) await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':`192.0.2.${i}`}});
  assert.equal((await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.200'}})).status,429);
});

test('retries reuse separate keys for each email but edits and fresh submissions get new keys', async () => {
  const s = await setup();
  await s.request();
  await s.request();
  await s.request({...valid, message:'An edited message.'});
  await s.request({...valid, submissionId:'01234567-89ab-4def-8abc-0123456789ac'});
  const keys = s.sent.map(call => call.headers['Idempotency-Key']);
  assert.equal(keys.length, 8);
  assert.ok(keys.every(key => typeof key === 'string' && key.length > 0));
  assert.deepEqual(keys.slice(0,2), keys.slice(2,4));
  assert.equal(new Set(keys).size, 6);
});

test('limits distinct visitor confirmations across IPs and casing without dropping enquiries or blocking retries', async () => {
  let clock = 0;
  const s = await setup({now:() => clock});
  const submit = i => s.request({
    ...valid, email:i % 2 ? valid.email.toUpperCase() : valid.email,
    submissionId:valid.submissionId.slice(0,-1) + i
  }, {socket:{remoteAddress:`192.0.2.${i}`}});
  const results = await Promise.all([1,2,3,4].map(submit));
  assert.ok(results.every(result => result.status === 200 && result.body.ok));
  assert.equal(results.filter(result => result.body.confirmation).length, 3);
  assert.equal(s.sent.filter(call => call.email.to.includes(studioEmail)).length, 4);
  assert.equal(s.sent.length, 7);

  const retry = results.findIndex(result => result.body.confirmation) + 1;
  const firstKeys = new Set(s.sent.map(call => call.headers['Idempotency-Key']));
  assert.deepEqual((await submit(retry)).body, {ok:true, confirmation:true});
  for (const call of s.sent.slice(-2)) assert.ok(firstKeys.has(call.headers['Idempotency-Key']));
  assert.deepEqual((await s.request({...valid, email:'someone-else@example.org'})).body, {ok:true, confirmation:true});
  clock = 15 * 60 * 1000 - 1;
  assert.deepEqual((await submit(5)).body, {ok:true, confirmation:false});
  assert.deepEqual(s.sent.at(-1).email.to, [studioEmail]);
  clock++;
  assert.deepEqual((await submit(6)).body, {ok:true, confirmation:true});
  assert.deepEqual(s.sent.at(-1).email.to, [valid.email]);
});

test('requires an API key and explicit sender in every environment', async () => {
  for (const env of [
    {RESEND_FROM_EMAIL:sender},
    {RESEND_API_KEY:'test-only-key'},
    {RESEND_API_KEY:'test-only-key', VERCEL_ENV:'production'},
    {RESEND_API_KEY:'test-only-key', VERCEL_ENV:'preview'},
    {RESEND_API_KEY:'test-only-key', RESEND_FROM_EMAIL:'  '}
  ]) {
    const s = await setup({env});
    assert.equal((await s.request()).status,503);
    assert.equal(s.sent.length,0);
  }
});

function checkPrivateLogs(t) {
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => warnings.push(args.join(' ')));
  t.after(() => assert.doesNotMatch(warnings.join('\n'), /test@example.com|test-only-key|Network failure|not a receipt|Invalid JSON|Preview tester|A contact form test/));
}

test('never sends a confirmation after a rejected, failed, timed-out or malformed studio response', async t => {
  checkPrivateLogs(t);
  for (const respond of failures) {
    const s = await setup({respond});
    const result = await s.request();
    assert.equal(result.status,502);
    assert.equal(result.body.ok,false);
    assert.match(result.body.error,/email us directly/);
    assert.deepEqual(s.sent.map(call => call.email.to), [[studioEmail]]);
  }
});

test('a failed confirmation preserves studio success and never leaks provider errors', async t => {
  checkPrivateLogs(t);
  for (const fail of failures) {
    const s = await setup({respond:email => email.to[0] === studioEmail ? accepted() : fail()});
    const result = await s.request();
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, {ok:true, confirmation:false});
    assert.deepEqual(s.sent.map(call => call.email.to), [[studioEmail], [valid.email]]);
  }
});
