const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Readable} = require('node:stream');
const valid = {name:'Preview tester', email:'test@example.com', company:'Example team', service:'Technical Content & Education', timeline:'', message:'A contact form test.', website:'', submissionId:'01234567-89ab-4def-8abc-0123456789ab'};

async function setup(options = {}) {
  const {createContactHandler} = await import('../api/contact.mjs');
  const sent = [];
  const handler = createContactHandler({
    env:{RESEND_API_KEY:'test-only-key', RESEND_FROM_EMAIL:'Website <contact@example.com>'},
    fetch:async (url, options) => {sent.push({url, ...options, email:JSON.parse(options.body)}); return {ok:true, json:async () => ({id:'test-receipt'})};},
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

test('sends plain text only to Eda, with the visitor as reply-to and no exposed credentials', async () => {
  const s = await setup();
  const result = await s.request({...valid, name:'  Preview tester  ', to:'attacker@example.com', html:'<script>bad()</script>'});
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {ok:true});
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].url, 'https://api.resend.com/emails');
  assert.deepEqual(s.sent[0].email.to, ['edakturk96@gmail.com']);
  assert.equal(s.sent[0].email.reply_to, valid.email);
  assert.equal(s.sent[0].email.subject, `Website enquiry: ${valid.service}`);
  assert.equal(s.sent[0].email.html, undefined);
  assert.match(s.sent[0].email.text, /^Name: Preview tester\n/);
  assert.match(s.sent[0].email.text, /Timeline: Not supplied/);
  assert.doesNotMatch(JSON.stringify(result), /test-only-key|Authorization|test-receipt/);
});

test('accepts a blank or omitted service and still labels the enquiry clearly', async () => {
  const s = await setup();
  const withoutService = {...valid};
  delete withoutService.service;
  for (const body of [withoutService, {...valid, service:''}]) {
    assert.equal((await s.request(body)).status, 200);
    const {subject, text} = s.sent.at(-1).email;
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
  assert.equal((await s.request({...valid, website:'spam.example'})).status, 200);
  assert.equal(s.sent.length, 0);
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
  const results = await Promise.all(Array.from({length:6}, () => s.request()));
  assert.deepEqual(results.map(result => result.status).sort(), [200,200,200,200,200,429]);
  assert.equal(s.sent.length,5);
  assert.equal(results.find(result => result.status === 429).headers['retry-after'],'900');
  clock += 15 * 60 * 1000;
  assert.equal((await s.request()).status,200);
});

test('uses Vercel client IPs but ignores spoofed forwarded headers locally', async () => {
  const env = {RESEND_API_KEY:'test-only-key', VERCEL:'1'};
  const s = await setup({env});
  for (let i = 0; i < 5; i++) await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.1'}});
  assert.equal((await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.1'}})).status,429);
  assert.equal((await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.2'}})).status,200);
  delete env.VERCEL;
  for (let i = 0; i < 5; i++) await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':`192.0.2.${i}`}});
  assert.equal((await s.request(valid,{headers:{'content-type':'application/json','x-forwarded-for':'192.0.2.200'}})).status,429);
});

test('keeps retries idempotent while allowing an edited message to use a new key', async () => {
  const s = await setup();
  await s.request();
  await s.request();
  await s.request({...valid, message:'An edited message.'});
  assert.equal(s.sent[0].headers['Idempotency-Key'], s.sent[1].headers['Idempotency-Key']);
  assert.notEqual(s.sent[0].headers['Idempotency-Key'], s.sent[2].headers['Idempotency-Key']);
});

test('fails closed when credentials or the production sender are missing', async () => {
  for (const env of [{}, {RESEND_API_KEY:'test-only-key', VERCEL_ENV:'production'}]) {
    const s = await setup({env});
    assert.equal((await s.request()).status,503);
    assert.equal(s.sent.length,0);
  }
  const preview = await setup({env:{RESEND_API_KEY:'test-only-key', VERCEL_ENV:'preview'}});
  assert.equal((await preview.request()).status,200);
  assert.match(preview.sent[0].email.from, /onboarding@resend\.dev/);
});

test('never claims success for a rejected, failed, timed-out or malformed Resend response', async () => {
  for (const send of [async () => ({ok:false}), async () => {throw new Error('Network failure');}, async () => {throw new DOMException('Timed out','TimeoutError');}, async () => ({ok:true, json:async () => ({error:'not a receipt'})})]) {
    const s = await setup({fetch:send});
    const result = await s.request();
    assert.equal(result.status,502);
    assert.equal(result.body.ok,false);
    assert.match(result.body.error,/email us directly/);
  }
});
