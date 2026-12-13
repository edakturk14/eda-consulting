import {createHash} from 'node:crypto';
import {services} from '../content/services.mjs';

const recipient = 'edakturk96@gmail.com';
const serviceNames = new Set([...services.map(service => service.name), 'Something else']);
const bodyLimit = 32768;
const windowMs = 15 * 60 * 1000;

function json(response, status, body) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  if (Number(request.headers['content-length']) > bodyLimit) throw {status:413};
  const parsed = request.body; // Vercel parses JSON; the local Node server streams it.
  if (parsed !== undefined) {
    if (Buffer.byteLength(JSON.stringify(parsed)) > bodyLimit) throw {status:413};
    return parsed;
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += Buffer.byteLength(chunk);
    if (length > bodyLimit) throw {status:413};
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Deliberately best-effort per warm function instance, not a distributed quota.
export function createContactHandler({env = process.env, fetch:send = globalThis.fetch, now = Date.now} = {}) {
  const attempts = new Map();
  return async function contact(request, response) {
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      return json(response, 405, {ok:false, error:'Use POST to send a message.'});
    }
    // JSON-only requests, no CORS, and Fetch Metadata reject cross-site forms.
    if (request.headers['sec-fetch-site'] === 'cross-site') return json(response, 403, {ok:false, error:'Please send your message from this website.'});
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) return json(response, 415, {ok:false, error:'Please use the contact form to send a message.'});
    let body;
    try {
      body = await readBody(request);
    } catch (error) {
      return json(response, error.status || 400, {ok:false, error:error.status === 413 ? 'Your message is too long.' : 'Please check your form and try again.'});
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json(response, 400, {ok:false, error:'Please check your form and try again.'});
    // Silently discard bot submissions; never forward or store their contents.
    if (body.website) return json(response, 200, {ok:true});
    const fields = {};
    const errors = {};
    for (const [name, maximum, required] of [['name',100,true], ['email',254,true], ['company',160,true], ['service',100,false], ['timeline',100,false], ['message',5000,true]]) {
      const value = body[name];
      if (value === undefined && !required) fields[name] = '';
      else if (typeof value !== 'string' || value.length > maximum || (required && !value.trim()) || (name !== 'message' && /[\r\n\0]/.test(value))) errors[name] = `Please enter a valid ${name === 'service' ? 'service' : name}.`;
      else fields[name] = value.trim();
    }
    if (fields.email && !/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(fields.email)) errors.email = 'Please enter a valid email address.';
    if (fields.service && !serviceNames.has(fields.service)) errors.service = 'Please select a service.';
    if (typeof body.submissionId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.submissionId)) return json(response, 400, {ok:false, error:'Please reload the form and try again.'});
    if (Object.keys(errors).length) return json(response, 400, {ok:false, error:'Please check the highlighted fields.', errors});
    const from = env.RESEND_FROM_EMAIL || (env.VERCEL_ENV !== 'production' ? 'Eda Akturk website <onboarding@resend.dev>' : '');
    if (!env.RESEND_API_KEY || !from) return json(response, 503, {ok:false, error:'The form is temporarily unavailable. Please email us directly.'});
    const timestamp = now();
    for (const [key, entry] of attempts) if (entry.expires <= timestamp) attempts.delete(key);
    // Vercel supplies the client IP; do not trust forwarded headers locally.
    const address = env.VERCEL === '1' ? String(request.headers['x-forwarded-for'] || request.socket?.remoteAddress || 'unknown').split(',')[0].trim() : request.socket?.remoteAddress || 'unknown';
    const key = createHash('sha256').update(address).digest('hex');
    const entry = attempts.get(key) || {count:0, expires:timestamp + windowMs};
    if (entry.count >= 5 || (!attempts.has(key) && attempts.size >= 10000)) {
      response.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.expires - timestamp) / 1000))));
      return json(response, 429, {ok:false, error:'Too many messages. Please try again in 15 minutes or email us directly.'});
    }
    entry.count++;
    attempts.set(key, entry);
    const idempotency = createHash('sha256').update(JSON.stringify([body.submissionId, fields])).digest('hex');
    try {
      const result = await send('https://api.resend.com/emails', {
        method:'POST',
        headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`, 'Content-Type':'application/json', 'Idempotency-Key':`enquiry-${idempotency}`},
        body:JSON.stringify({from, to:[recipient], reply_to:fields.email, subject:fields.service ? `Website enquiry: ${fields.service}` : 'Website enquiry', text:`Name: ${fields.name}\nEmail: ${fields.email}\nCompany: ${fields.company}\nWhat you need: ${fields.service || 'Not supplied'}\nTimeline: ${fields.timeline || 'Not supplied'}\n\nMessage:\n${fields.message}`}),
        signal:AbortSignal.timeout(10000)
      });
      if (!result.ok) return json(response, 502, {ok:false, error:'Your message couldn’t be sent. Please try again or email us directly.'});
      const receipt = await result.json();
      if (typeof receipt.id !== 'string' || !receipt.id) throw new Error('Missing email receipt');
      return json(response, 200, {ok:true});
    } catch {
      return json(response, 502, {ok:false, error:'Your message couldn’t be sent. Please try again or email us directly.'});
    }
  };
}

export default createContactHandler();
