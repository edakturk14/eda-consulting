import {createHash} from 'node:crypto';
import {lookup as dnsLookup} from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import {isIP} from 'node:net';
import zlib from 'node:zlib';
import {origin as studioOrigin} from '../content/site.mjs';

const bodyLimit = 8192;
const maxResponseBytes = 1024 * 1024 * 1.5; // 1.5 MB cap per fetched document
const maxRedirects = 5;
const windowMs = 15 * 60 * 1000;
const maxChecksPerWindow = 20;
const defaultTimeoutMs = 8000;
const probeTimeoutMs = 4500;
const userAgent = `PushToProdDocsCheck/1.0 (+${studioOrigin}/work/docs-readiness/)`;

const aiCrawlers = ['GPTBot', 'ClaudeBot', 'Anthropic-ai', 'OAI-SearchBot', 'PerplexityBot', 'CCBot'];

function json(response, status, body) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  if (Number(request.headers['content-length']) > bodyLimit) throw {status: 413};
  const parsed = request.body;
  if (parsed !== undefined) {
    if (Buffer.byteLength(JSON.stringify(parsed)) > bodyLimit) throw {status: 413};
    return parsed;
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += Buffer.byteLength(chunk);
    if (length > bodyLimit) throw {status: 413};
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function isPrivateIp(address) {
  if (!address || typeof address !== 'string') return true;
  const clean = address.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (clean.startsWith('::ffff:')) return isPrivateIp(clean.slice(7));
  const version = isIP(clean);
  if (version === 4) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some(n => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    if (clean === '::' || clean === '::1') return true;
    const first = parseInt(clean.split(':')[0] || '0', 16);
    if (Number.isNaN(first)) return true;
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // multicast
    if (clean.startsWith('2001:db8:')) return true;
    return false;
  }
  return true;
}

export function normalizeTargetUrl(raw) {
  if (typeof raw !== 'string') return {error: 'Paste a public docs URL to check.'};
  let value = raw.trim();
  if (!value) return {error: 'Paste a public docs URL to check.'};
  if (value.length > 600) return {error: 'That URL is too long to check.'};
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return {error: 'Enter a valid http or https URL.'};
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return {error: 'Only http and https URLs are supported.'};
  if (parsed.username || parsed.password) return {error: 'URLs with embedded credentials are not allowed.'};
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    (!host.includes('.') && !isIP(host.replace(/^\[|\]$/g, '')))
  ) {
    return {error: 'Enter a public documentation domain, not a local address.'};
  }
  if (isIP(host.replace(/^\[|\]$/g, '')) && isPrivateIp(host)) {
    return {error: 'Private or local network addresses cannot be checked.'};
  }
  return {url: parsed};
}

async function assertPublicHost(url, resolveDns) {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Blocked local hostname');
  }
  const ipVersion = isIP(host);
  if (ipVersion) {
    if (isPrivateIp(host)) throw new Error('Blocked private IP');
    return [{address: host, family: ipVersion}];
  }
  const records = await resolveDns(host);
  if (!records || !records.length) throw new Error('Could not resolve host');
  const validated = [];
  for (const record of records) {
    const addr = typeof record === 'string' ? record : record.address;
    if (isPrivateIp(addr)) throw new Error('Blocked private IP');
    const family = (typeof record === 'object' && record.family) || isIP(addr) || 4;
    validated.push({address: addr, family});
  }
  return validated;
}

function pinnedHttpGet(url, records, {accept, timeoutMs, maxBytes}) {
  return new Promise((resolve, reject) => {
    const isHttps = url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const pinned = records[0];
    let settled = false;
    let timer = null;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (err) reject(err);
      else resolve(value);
    };

    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        headers: {
          'User-Agent': userAgent,
          Accept: accept,
          'Accept-Encoding': 'gzip, deflate, br',
          Host: url.host,
        },
        ...(isHttps && !isIP(url.hostname.replace(/^\[|\]$/g, '')) ? {servername: url.hostname} : {}),
        lookup: (_hostname, options, cb) => {
          const callback = typeof options === 'function' ? options : cb;
          if (typeof options === 'object' && options && options.all) {
            callback(null, records);
          } else {
            callback(null, pinned.address, pinned.family);
          }
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        const contentType = String(res.headers['content-type'] || '');
        const link = String(res.headers.link || '');
        const location = res.headers.location ? String(res.headers.location) : null;
        if (status >= 300 && status < 400) {
          res.destroy();
          req.destroy();
          return finish(null, {ok: false, status, url: url.href, contentType, link, location, text: '', bytes: 0, truncated: false});
        }
        const encodings = String(res.headers['content-encoding'] || '')
          .split(',')
          .map(e => e.trim().toLowerCase())
          .filter(e => e && e !== 'identity');
        const pipelineStreams = [res];
        let stream = res;
        for (let i = encodings.length - 1; i >= 0; i--) {
          const enc = encodings[i];
          let decoder = null;
          if (enc === 'gzip' || enc === 'x-gzip') decoder = zlib.createGunzip();
          else if (enc === 'deflate') decoder = zlib.createInflate();
          else if (enc === 'br') decoder = zlib.createBrotliDecompress();
          if (decoder) {
            stream = stream.pipe(decoder);
            pipelineStreams.push(decoder);
          }
        }

        const destroyAll = () => {
          for (const s of pipelineStreams) {
            if (!s.destroyed) s.destroy();
          }
        };

        const chunks = [];
        let total = 0;
        let truncated = false;
        const handleStreamError = (err) => {
          destroyAll();
          if (chunks.length) {
            finish(null, {
              ok: status >= 200 && status < 300,
              status,
              url: url.href,
              contentType,
              link,
              location: null,
              text: Buffer.concat(chunks).toString('utf8'),
              bytes: total,
              truncated: true,
            });
          } else {
            finish(err);
          }
        };

        for (const s of pipelineStreams) {
          s.on('error', handleStreamError);
        }
        res.on('aborted', () => handleStreamError(new Error('Response aborted')));
        res.on('close', () => {
          if (!res.complete && !settled) {
            handleStreamError(new Error('Response closed prematurely'));
          }
        });

        stream.on('data', (chunk) => {
          const buf = Buffer.from(chunk);
          if (total + buf.length > maxBytes) {
            const remaining = maxBytes - total;
            if (remaining > 0) chunks.push(buf.subarray(0, remaining));
            total = maxBytes;
            truncated = true;
            destroyAll();
            finish(null, {
              ok: status >= 200 && status < 300,
              status,
              url: url.href,
              contentType,
              link,
              location: null,
              text: Buffer.concat(chunks).toString('utf8'),
              bytes: total,
              truncated,
            });
            return;
          }
          chunks.push(buf);
          total += buf.length;
        });
        stream.on('end', () => {
          finish(null, {
            ok: status >= 200 && status < 300,
            status,
            url: url.href,
            contentType,
            link,
            location: null,
            text: Buffer.concat(chunks).toString('utf8'),
            bytes: total,
            truncated,
          });
        });
      },
    );

    timer = setTimeout(() => {
      const err = new Error('Request timed out');
      err.name = 'TimeoutError';
      req.destroy(err);
      finish(err);
    }, timeoutMs);

    req.on('error', (err) => finish(err));
    req.end();
  });
}

async function readBoundedText(response, limit = maxResponseBytes) {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > limit) {
    // Still read up to limit if body exists, so giant docs pages can be audited without OOM.
  }
  if (!response.body || typeof response.body.getReader !== 'function') {
    const text = await response.text();
    const bytes = Buffer.byteLength(text, 'utf8');
    return {text: text.slice(0, limit), bytes, truncated: bytes > limit};
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      if (total + chunk.length > limit) {
        const remaining = limit - total;
        if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
        total = limit;
        truncated = true;
        try { await reader.cancel(); } catch {}
        break;
      }
      chunks.push(chunk);
      total += chunk.length;
    }
  } catch {
    // Return partial content if stream aborted after reading
  }
  return {text: Buffer.concat(chunks).toString('utf8'), bytes: total, truncated};
}

function isHtmlDocument(text, contentType = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return true;
  const sample = String(text || '').trimStart().slice(0, 600).toLowerCase();
  return /^<!doctype\s+html\b|^<html\b|^<head\b|^<body\b/.test(sample);
}

function isMarkdownContentType(contentType = '') {
  const ct = String(contentType || '').toLowerCase();
  return ct.includes('text/markdown') || ct.includes('text/x-markdown');
}

function isBotChallenge(status, text, visibleTextLength = 0, title = '') {
  if (status === 401 || status === 403 || status === 429) return true;
  if (visibleTextLength >= 1200 && !/^(?:just a moment|attention required|access denied|checking your browser)/i.test(title.trim())) {
    return false;
  }
  const sample = String(text || '').slice(0, 4000);
  if (/cf-browser-verification|captcha-delivery|attention required!\s*\|\s*cloudflare|enable javascript and cookies to continue/i.test(sample)) {
    return true;
  }
  return /^(?:just a moment|attention required|access denied|checking your browser)/i.test(title.trim()) &&
    /just a moment\.\.\.|checking your browser|access denied.*akamai|cloudflare/i.test(sample);
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    });
}

function stripTags(value) {
  return decodeEntities(String(value || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parseAttributes(tag) {
  const attrs = {};
  for (const match of String(tag || '').matchAll(/([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    const key = match[1].toLowerCase();
    attrs[key] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function analyzeHtml(html, baseUrl) {
  const raw = String(html || '');
  const rawBytes = Buffer.byteLength(raw, 'utf8');

  const titleMatch = raw.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : '';

  let description = '';
  let canonical = '';
  let alternateMarkdown = '';
  let describedBy = '';
  let openApiLink = '';

  for (const match of raw.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const name = (attrs.name || attrs.property || '').toLowerCase();
    if ((name === 'description' || name === 'og:description') && attrs.content && !description) {
      description = attrs.content.trim();
    }
  }
  for (const match of raw.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const rel = (attrs.rel || '').toLowerCase().split(/\s+/);
    const type = (attrs.type || '').toLowerCase();
    const href = attrs.href || '';
    if (!href) continue;
    let resolved = '';
    try { resolved = new URL(href, baseUrl).href; } catch { continue; }
    if (rel.includes('canonical') && !canonical) canonical = resolved;
    if (rel.includes('alternate') && (type.includes('markdown') || /\.md(?:$|\?)/i.test(href)) && !alternateMarkdown) {
      alternateMarkdown = resolved;
    }
    if (rel.includes('describedby') && /llms(?:-full)?\.txt/i.test(href) && !describedBy) {
      describedBy = resolved;
    }
    if (/(?:openapi|swagger).*\.(?:json|ya?ml)/i.test(href) && !openApiLink) {
      openApiLink = resolved;
    }
  }

  let scriptBytes = 0;
  let hydrationBytes = 0;
  for (const match of raw.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = match[1] || '';
    const body = match[2] || '';
    const size = Buffer.byteLength(body, 'utf8');
    scriptBytes += size;
    if (/id\s*=\s*["'](?:__NEXT_DATA__|__NUXT__|__GATSBY|__INITIAL_STATE__|__ASTRO)/i.test(attrs) || /window\.__(?:NEXT_DATA__|NUXT__|INITIAL_STATE__)/i.test(body.slice(0, 200))) {
      hydrationBytes += size;
    }
  }

  const hasMain = /<main\b/i.test(raw) || /role\s*=\s*["']main["']/i.test(raw);
  const hasArticle = /<article\b/i.test(raw);

  const mainMatch = raw.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || raw.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const contentScope = mainMatch ? mainMatch[1] : raw;

  const cleanedForText = contentScope
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(?:nav|footer)\b[^>]*>[\s\S]*?<\/(?:nav|footer)>/gi, ' ');
  const visibleText = stripTags(cleanedForText);
  const textBytes = Buffer.byteLength(visibleText, 'utf8');

  const fullCleaned = raw
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const fullVisibleText = stripTags(fullCleaned);
  const proseText = decodeEntities(
    fullCleaned
      .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, '\n')
      .replace(/<\/?(?:p|div|li|h[1-6]|tr|section|article|br|blockquote|dt|dd)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .split(/\r?\n/)
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

  const noscriptMatches = [...raw.matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi)].map(m => stripTags(m[1]));
  const hasJsWallNoscript = noscriptMatches.some(t => /enable javascript|javascript is required|requires javascript|turn on javascript/i.test(t));
  const hasEmptySpaMount = /<div\b[^>]*id\s*=\s*["'](?:root|app|__next|__nuxt)["'][^>]*>\s*<\/div>/i.test(raw);

  const headings = [];
  for (const match of raw.matchAll(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi)) {
    const level = Number(match[1]);
    const attrs = parseAttributes(match[2]);
    const text = stripTags(match[3]);
    if (!text) continue;
    const hasInnerAnchor = /<a\b[^>]*(?:id=|href="#)/i.test(match[3]);
    headings.push({level, id: attrs.id || '', hasAnchor: Boolean(attrs.id || hasInnerAnchor), text});
  }

  const codeBlocks = [];
  for (const match of raw.matchAll(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi)) {
    const preAttrs = parseAttributes(match[1]);
    const inner = match[2];
    const codeMatch = inner.match(/<code\b([^>]*)>([\s\S]*?)<\/code>/i);
    const codeAttrs = codeMatch ? parseAttributes(codeMatch[1]) : {};
    const codeText = decodeEntities((codeMatch ? codeMatch[2] : inner).replace(/<[^>]*>/g, '')).trim();
    if (codeText.length < 10) continue;
    const rawLang =
      `${preAttrs.class || ''} ${codeAttrs.class || ''}`.match(/(?:language-|lang-)([a-z0-9_+#-]+)/i)?.[1] ||
      preAttrs['data-language'] ||
      codeAttrs['data-language'] ||
      preAttrs['data-lang'] ||
      codeAttrs['data-lang'] ||
      preAttrs.language ||
      codeAttrs.language ||
      '';
    const normalizedLang = String(rawLang).trim().toLowerCase();
    const isGenericText = /^(?:text|plaintext|plain|none|nohighlight)$/.test(normalizedLang);
    codeBlocks.push({
      text: codeText,
      language: isGenericText ? '' : normalizedLang,
      rawLanguage: normalizedLang,
    });
  }

  const links = [];
  for (const match of raw.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = parseAttributes(match[1]);
    const href = (attrs.href || '').trim();
    if (!href || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    const text = stripTags(match[2]);
    let resolved = '';
    try { resolved = new URL(href, baseUrl).href; } catch { continue; }
    links.push({href, resolved, text});
  }

  return {
    rawBytes,
    textBytes,
    visibleText,
    fullVisibleText,
    proseText,
    scriptBytes,
    hydrationBytes,
    title,
    description,
    canonical,
    alternateMarkdown,
    describedBy,
    openApiLink,
    hasMain,
    hasArticle,
    hasJsWallNoscript,
    hasEmptySpaMount,
    headings,
    codeBlocks,
    links,
  };
}

function analyzeMarkdown(markdown, baseUrl = '') {
  const text = String(markdown || '');
  const lines = text.split(/\r?\n/);
  const codeBlocks = [];
  const headings = [];
  const links = [];

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceLang = '';
  let fenceIndent = 0;
  let fenceQuoteDepth = 0;
  let fenceLines = [];

  const flushFence = () => {
    const body = fenceLines.join('\n').trim();
    if (body.length >= 10) {
      const normalizedLang = String(fenceLang || '').trim().toLowerCase();
      const isGenericText = /^(?:text|plaintext|plain|none|nohighlight)$/.test(normalizedLang);
      codeBlocks.push({
        text: body,
        language: isGenericText ? '' : normalizedLang,
        rawLanguage: normalizedLang,
      });
    }
    inFence = false;
    fenceChar = '';
    fenceLen = 0;
    fenceLang = '';
    fenceIndent = 0;
    fenceQuoteDepth = 0;
    fenceLines = [];
  };

  const stripQuotes = (rawLine) => {
    let rest = rawLine;
    let depth = 0;
    while (/^\s{0,3}>/.test(rest)) {
      depth++;
      rest = rest.replace(/^\s{0,3}> ?/, '');
    }
    return {depth, rest};
  };

  for (const line of lines) {
    if (inFence) {
      const {depth, rest} = stripQuotes(line);
      if (fenceQuoteDepth > 0 && depth < fenceQuoteDepth) {
        flushFence();
        // Fall through to parse this line outside the ended blockquote.
      } else {
        const inner = fenceQuoteDepth > 0 ? rest : line;
        const closeMatch = inner.match(/^([ \t]*)(`{3,}|~{3,})\s*$/);
        if (
          closeMatch &&
          closeMatch[2][0] === fenceChar &&
          closeMatch[2].length >= fenceLen &&
          closeMatch[1].length <= fenceIndent + 3
        ) {
          flushFence();
          continue;
        }
        fenceLines.push(inner);
        continue;
      }
    }

    const {depth, rest} = stripQuotes(line);
    const openMatch = rest.match(/^([ \t]*)(`{3,}|~{3,})([^\n]*)$/);
    if (openMatch) {
      const marker = openMatch[2];
      const info = openMatch[3].trim();
      if (marker[0] !== '`' || !info.includes('`')) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        fenceLang = (info.split(/\s+/)[0] || '').toLowerCase();
        fenceIndent = openMatch[1].length;
        fenceQuoteDepth = depth;
        fenceLines = [];
        continue;
      }
    }
    const headingMatch = rest.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      headings.push({level: headingMatch[1].length, text: headingMatch[2].trim()});
    }
    for (const match of rest.matchAll(/\[([^\]]+)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
      const href = match[2].trim();
      if (!href || href.startsWith('#') || /^mailto:|^javascript:/i.test(href)) continue;
      let resolved = href;
      if (baseUrl) {
        try { resolved = new URL(href, baseUrl).href; } catch { continue; }
      }
      links.push({text: match[1].trim(), href, resolved});
    }
  }
  if (inFence) flushFence();

  return {
    bytes: Buffer.byteLength(text, 'utf8'),
    codeBlocks,
    headings,
    links,
  };
}

function parseLinkHeaders(headerValue, baseUrl) {
  const results = [];
  const raw = String(headerValue || '');
  for (const match of raw.matchAll(/<([^>]+)>([^<]*)/g)) {
    const href = match[1].trim();
    const params = match[2];
    const relMatch = params.match(/;\s*rel\s*=\s*(?:"([^"]+)"|([^;,\s]+))/i);
    if (!relMatch) continue;
    let resolved = href;
    try { resolved = new URL(resolved, baseUrl).href; } catch { continue; }
    const rels = (relMatch[1] || relMatch[2] || '').trim().split(/\s+/).filter(Boolean);
    for (const rel of rels) {
      results.push({rel: rel.toLowerCase(), url: resolved});
    }
  }
  return results;
}

function detectDocsPlatform(html, urlString) {
  const raw = String(html || '');
  const sample = raw.slice(0, 60000);
  if (/mintlify|mintcdn\.com/i.test(sample)) return 'Mintlify';
  if (/docusaurus/i.test(sample)) return 'Docusaurus';
  if (/fumadocs/i.test(sample)) return 'Fumadocs';
  if (/gitbook/i.test(sample)) return 'GitBook';
  if (/nextra/i.test(sample)) return 'Nextra';
  if (/readme\.io|rdmd-code/i.test(sample)) return 'ReadMe';
  if (/vitepress/i.test(sample)) return 'VitePress';
  if (/starlight/i.test(sample)) return 'Astro Starlight';
  if (/mkdocs|md-content/i.test(sample)) return 'MkDocs';
  if (/buildwithfern|fern-docs/i.test(sample)) return 'Fern';
  if (/redocly/i.test(sample)) return 'Redocly';
  if (/sphinx_rtd_theme|readthedocs/i.test(sample)) return 'Sphinx / Read the Docs';
  if (/__NEXT_DATA__|\/_next\/static\//i.test(sample)) return 'Next.js';
  if (/\/_astro\//i.test(sample)) return 'Astro';
  if (/\.md$/i.test(urlString)) return 'Direct Markdown';
  return 'Custom / Static HTML';
}

function classifyCodeCommands(codeBlocks) {
  const installPattern = /\b(?:npm\s+(?:install|i|add)|npx\s+|pnpm\s+(?:add|install|dlx)|yarn\s+add|bun\s+(?:add|install|x)|pip3?\s+install|uv\s+(?:add|pip|run)|brew\s+install|cargo\s+add|go\s+(?:get|install)|gem\s+install|composer\s+require|docker\s+(?:run|pull)|git\s+clone)\b/i;
  const runOrApiPattern = /\b(?:curl\s+|export\s+[A-Z0-9_]+=|Authorization:\s*Bearer|API_KEY|import\s+.+\s+from\s+|from\s+[a-z0-9_.]+\s+import\s+|require\(|fetch\(|client\.[a-z_]+\()/i;
  let installCount = 0;
  let usageCount = 0;
  let taggedCount = 0;
  let genericTextCount = 0;
  const languages = new Map();
  const installSamples = [];
  const usageSamples = [];
  const previews = [];

  for (const block of codeBlocks) {
    const firstLine = block.text.split(/\r?\n/).map(l => l.trim()).find(Boolean) || '';
    if (previews.length < 3 && firstLine) {
      previews.push({lang: block.language || block.rawLanguage || 'untagged', line: firstLine.slice(0, 100)});
    }
    if (block.language) {
      taggedCount++;
      languages.set(block.language, (languages.get(block.language) || 0) + 1);
    } else if (block.rawLanguage) {
      genericTextCount++;
    }
    if (installPattern.test(block.text)) {
      installCount++;
      if (installSamples.length < 2) {
        const line = block.text.split(/\r?\n/).map(l => l.trim()).find(l => installPattern.test(l)) || firstLine;
        installSamples.push(line.slice(0, 100));
      }
    }
    if (runOrApiPattern.test(block.text)) {
      usageCount++;
      if (usageSamples.length < 2) {
        const line = block.text.split(/\r?\n/).map(l => l.trim()).find(l => runOrApiPattern.test(l)) || firstLine;
        usageSamples.push(line.slice(0, 100));
      }
    }
  }
  return {
    total: codeBlocks.length,
    installCount,
    usageCount,
    taggedCount,
    genericTextCount,
    languages: [...languages.entries()].sort((a, b) => b[1] - a[1]).map(([lang, count]) => `${lang} (${count})`),
    installSamples,
    usageSamples,
    previews,
  };
}

function analyzeFirstTask(sources) {
  const installLineRe = /\b(?:npm\s+(?:install|i|add)|pnpm\s+(?:add|install)|yarn\s+add|bun\s+(?:add|install)|pip3?\s+install|uv\s+(?:add|pip\s+install)|brew\s+install|cargo\s+add|go\s+(?:get|install)|gem\s+install|composer\s+require|docker\s+pull|git\s+clone|curl\b[^|\n]*\|\s*(?:ba)?sh)\b/i;
  const prereqProseRe = /\b(?:prerequisites?|requirements?|before\s+you\s+(?:begin|start)|node(?:\.js)?\s+\d+|python\s+3\.\d+|go\s+1\.\d+|rust\s+1\.\d+|install\s+the\s+(?:sdk|cli|package|library))\b/i;
  const credentialNeedRe = /(?:\b(?:export|set)\s+[A-Z0-9_]*(?:API_KEY|ACCESS_TOKEN|AUTH_TOKEN|SECRET_KEY|CLIENT_SECRET|BEARER_TOKEN|TOKEN|KEY)=|\bAuthorization:\s*Bearer\b|\bx-api-key\b|\bapi[_-]?key\s*[:=]|\b(?:YOUR_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|[A-Z][A-Z0-9_]+_(?:API_KEY|ACCESS_TOKEN|AUTH_TOKEN|SECRET_KEY|CLIENT_SECRET))\b|\bsk-[a-zA-Z0-9*._-]{4,})/;
  const credNounRe = /\b(?:api[\s_-]?key|access[\s_-]?token|auth[\s_-]?token|bearer\s+token|secret[\s_-]?key|credentials?|tokens?|keys?)\b/i;
  const credSourceRe = /\b(?:dashboard|console|settings|portal|account|developer\s+portal|api\s+keys?\s+(?:page|tab|section)|sign\s+up|billing|https?:\/\/[^\s)]*(?:keys?|tokens?|settings|console|dashboard|portal|account)|(?:from|in|on|at|under)\s+(?:your\s+|the\s+)?[\w-]+\s+(?:dashboard|console|settings|portal|account|page|tab|panel|cli))\b/i;

  const nonActionBlockLangRe = /^(?:json|jsonc|yaml|yml|xml|toml|ini|env|dotenv|text|txt|plaintext|plain|output|log)$/;
  const setupOnlyLineRe = /^(?:(?:\$\s*)?(?:npm\s+(?:install|i|add|init|ci)|pnpm\s+(?:add|install|init)|yarn\s+(?:add|install|init)|bun\s+(?:add|install|init)|pip3?\s+install|uv\s+(?:add|pip\s+install|venv)|brew\s+install|cargo\s+add|go\s+(?:get|install|mod\s+init)|gem\s+install|composer\s+require|docker\s+pull|git\s+clone|export\s+[A-Z0-9_]+=|set\s+[A-Z0-9_]+=|\$env:[A-Z0-9_]+=|[A-Z][A-Z0-9_]{2,}=\S*|cd\b|mkdir\b|ls\b|pwd\b|cat\b|echo\b|source\b|touch\b|cp\b|mv\b|rm\b|chmod\b|which\b|node\s+-v\b|python3?\s+--version\b)|import\s+|from\s+[a-zA-Z0-9_.]+\s+import\s+|(?:const|let|var)\s+[^=]+=\s*require\s*\(|using\s+[A-Za-z0-9_.]+;|use\s+[A-Za-z0-9_:]+;|#include\b)/i;
  const bareClientInitRe = /^(?:(?:const|let|var|final)\s+)?[a-zA-Z_$][\w$]*\s*=\s*(?:new\s+[A-Z][\w$.]*|(?:createClient|init|configure)|[A-Z][\w$]*)\s*\([^()]*\)\s*;?\s*$/;
  const curlPipeShellRe = /\|\s*(?:ba)?sh\b/i;
  const httpActionRe = /(?:\b(?:fetch|axios\.(?:get|post|put|patch|delete)|requests\.(?:get|post|put|patch|delete)|httpx\.(?:get|post|put|patch|delete)|http\.(?:Get|Post))\s*\(|^(?:GET|POST|PUT|PATCH|DELETE)\s+\/\S+)/i;
  const curlCommandRe = /(?:^|[;&|]\s*)(?:\$\s*)?curl\s+/im;
  const curlTargetRe = /(?:https?:\/\/|(?:^|\s)-X\s*(?:GET|POST|PUT|PATCH|DELETE)\b|(?:^|\s)--(?:request|url)\b)/i;
  const sdkCallRe = /\b([a-zA-Z_$][\w$]*(?:\(\))?(?:\.[a-zA-Z_$][\w$]*){1,4})\s*\(/g;
  const nonActionMethods = new Set([
    'log', 'warn', 'error', 'info', 'debug', 'dir', 'table', 'stringify', 'parse',
    'keys', 'values', 'entries', 'map', 'filter', 'forEach', 'reduce', 'push', 'pop',
    'join', 'split', 'trim', 'slice', 'replace', 'match', 'test', 'toString', 'valueOf',
    'resolve', 'reject', 'all', 'race', 'config', 'getenv', 'setdefault', 'print',
    'format', 'loads', 'dumps', 'exit', 'require', 'init', 'createClient', 'configure',
  ]);
  const shellLangRe = /^(?:bash|sh|shell|zsh|fish|console|terminal|powershell|ps1|cmd|)$/;
  const nonProductBinaries = new Set([
    'npm', 'pnpm', 'yarn', 'bun', 'pip', 'pip3', 'uv', 'brew', 'cargo', 'go', 'gem',
    'composer', 'apt', 'apt-get', 'yum', 'dnf', 'pacman', 'apk', 'conda', 'poetry',
    'pyenv', 'nvm', 'rustup', 'export', 'set', 'unset', 'cd', 'mkdir', 'ls', 'pwd',
    'cat', 'echo', 'source', 'touch', 'cp', 'mv', 'rm', 'chmod', 'chown', 'which',
    'env', 'git', 'node', 'python', 'python3', 'ruby', 'java', 'javac', 'gcc', 'make',
    'cmake', 'sudo', 'curl', 'wget', 'true', 'false', 'test', 'if', 'then', 'fi', 'for',
    'while', 'do', 'done', 'return', 'const', 'let', 'var', 'function', 'import', 'from',
    'class', 'def', 'async', 'await', 'http', 'https',
  ]);

  const configJsonRe = /"(?:dependencies|devDependencies|peerDependencies|compilerOptions|scripts|eslintConfig)"\s*:/;
  const errorPayloadRe = /(?:"(?:error|errors)"\s*:\s*(?:\{\s*[^}\s]|\[\s*[^\]\s]|"(?!null|none|false)[^"]+")|"(?:ok|success)"\s*:\s*false\b|"status(?:Code|_code)?"\s*:\s*(?:4\d\d|5\d\d|"(?:error|failed|failure)")|HTTP\/[12](?:\.\d)?\s+[45]\d\d\b)/i;
  const responseJsonFieldRe = /"(?:id|status|ok|data|result|results|content|choices|message|messages|output|object|url|created|created_at|items|projects|deployments|usage|model|text|name|answer|response)"\s*:/i;
  const httpSuccessRe = /HTTP\/[12](?:\.\d)?\s+2\d\d\b|\b20[014]\s+(?:OK|Created|No Content)\b/i;
  const terminalSuccessRe = /(?:^|\n)\s*(?:[✓✔✅]|Deployed\s+to\s+https?:\/\/|Listening\s+on\s+https?:\/\/|Server\s+running\s+(?:at|on)\s+https?:\/\/|Created\s+(?:file\s+|project\s+|deployment\s+|`?\.?\/)?\S+|Saved\s+(?:to\s+)?\S+|Output:|Response:|Result:|Done\s+in\s+\d)/im;
  const proseOutputRe = /\b(?:expected\s+output|example\s+response|sample\s+response|returns?\s+(?:a\s+)?(?:200|201|json|response)|you\s+should\s+see|creates?\s+(?:a\s+file\s+|the\s+file\s+)?[`"']?(?:\.?\/)?[\w.-]+\.(?:json|yaml|yml|md|txt|html|js|ts|env|csv|log)[`"']?)\b/i;

  const concreteErrorRe = /(?:\b(?:400|401|403|404|409|422|429|500|502|503|504)\b|\b(?:ECONNREFUSED|ENOENT|EACCES|ETIMEDOUT|EADDRINUSE|MODULE_NOT_FOUND|ERR_[A-Z0-9_]+|RateLimitError|AuthenticationError|PermissionDenied|InvalidAPIKey|NotFoundError|BadRequestError|Unauthorized|Forbidden|invalid_api_key|insufficient_quota|rate_limit_exceeded|command\s+not\s+found|CORS\s+error)\b)/;
  const errorContextRe = /\b(?:error|status|http|returns?|get|receive|response|fail|unauthorized|forbidden|denied|rate\s*limit|not\s+found|timeout|exception|troubleshoot|fix|if\s+you\s+(?:get|see|hit|encounter))\b/i;
  const specificFixRe = /(?:\b(?:grant|give|add|assign|enable|attach)\b[^.\n]{0,80}\b(?:permission|scope|role|header|key|token|access|flag|policy)\b|\b(?:regenerate|rotate|revoke|recreate)\b[^.\n]{0,40}\b(?:key|token|secret)\b|\b(?:set|export|pass|include|send|use|replace)\b[^.\n]{0,60}\b(?:Authorization|Bearer|x-api-key|header|--[a-z0-9-]+)\b|\b(?:run|execute)\s+[`"']?[a-z][a-z0-9_-]+\s+[a-z0-9_.-]+|\b(?:exponential\s+backoff|retry[- ]after|wait\s+\d+\s*(?:s|sec|seconds|ms|min|minutes))\b|\b(?:switch|change|update)\b[^.\n]{0,50}\b(?:endpoint|base\s*url|region|port|version|model)\b)/i;
  const specificEnvFixRe = /\b(?:[Ss]et|[Ee]xport|[Pp]ass|[Ii]nclude|[Ss]end|[Uu]se|[Rr]eplace)\b[^.\n]{0,60}\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/;
  const vagueOnlyRe = /\b(?:check\s+your\s+(?:configuration|config|settings|setup)|verify\s+your\s+(?:configuration|config|settings|setup)|contact\s+support|try\s+again\s+later|see\s+(?:the\s+)?documentation)\b/i;

  let installMatch = null;
  let prereqMatch = null;
  let credentialNeed = null;
  let credentialSource = null;
  let actionMatch = null;
  let resultMatch = null;
  let recoveryMatch = null;

  for (const src of sources) {
    const pagePath = src.path || src.url;
    const blocks = src.codeBlocks || [];
    const text = String(src.text || '').replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, '\n');
    const sentences = text.split(/(?<=[.!?])\s+|\r?\n+/).map(s => s.trim()).filter(s => s.length >= 12);

    // 1. Setup: install commands, prerequisites, credentials & where to obtain them
    for (const block of blocks) {
      const lines = block.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      for (const line of lines) {
        if (!installMatch && installLineRe.test(line)) {
          installMatch = {page: src.url, path: pagePath, snippet: line.slice(0, 120)};
        }
        if (!credentialNeed && credentialNeedRe.test(line)) {
          credentialNeed = {page: src.url, path: pagePath, snippet: line.slice(0, 120)};
        }
      }
    }
    for (const sentence of sentences) {
      if (!prereqMatch && prereqProseRe.test(sentence)) {
        prereqMatch = {page: src.url, path: pagePath, snippet: sentence.slice(0, 140)};
      }
      if (!credentialNeed && credentialNeedRe.test(sentence)) {
        credentialNeed = {page: src.url, path: pagePath, snippet: sentence.slice(0, 140)};
      }
      if (!credentialSource && credNounRe.test(sentence) && credSourceRe.test(sentence)) {
        credentialSource = {page: src.url, path: pagePath, snippet: sentence.slice(0, 150)};
      }
    }

    // 2. Real product action (strictly excluding install, import, env var, bare client init)
    let pageAction = null;
    if (!actionMatch || !resultMatch) {
      for (const block of blocks) {
        const lang = (block.language || block.rawLanguage || '').toLowerCase();
        const trimmed = block.text.trim();
        if (nonActionBlockLangRe.test(lang)) continue;
        if (/^[\[{]/.test(trimmed) || /^HTTP\/[12]/i.test(trimmed)) continue;

        const normalizedBlock = shellLangRe.test(lang)
          ? trimmed.replace(/\\\r?\n\s*/g, ' ')
          : trimmed;
        const lines = normalizedBlock.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        for (const line of lines) {
          if (/^(?:\/\/|#|\/\*|\*|--|<!--)/.test(line)) continue;
          if (setupOnlyLineRe.test(line) || bareClientInitRe.test(line)) continue;

          if (httpActionRe.test(line) || (curlCommandRe.test(line) && curlTargetRe.test(line) && !curlPipeShellRe.test(line))) {
            pageAction = {kind: 'API request', page: src.url, path: pagePath, snippet: line.slice(0, 120)};
            break;
          }

          sdkCallRe.lastIndex = 0;
          let m;
          while ((m = sdkCallRe.exec(line)) !== null) {
            const chain = m[1];
            const parts = chain.split('.');
            const root = parts[0].replace(/\(\)$/, '');
            const method = parts[parts.length - 1];
            if (/^(?:console|process|os|sys|json|JSON|Math|Object|Array|Promise|String|Number|Date|Buffer|fs|path|dotenv|env)$/i.test(root)) continue;
            if (/^(?:Deno|Bun)$/.test(root) && parts[1] === 'env') continue;
            if (nonActionMethods.has(method)) continue;
            if (parts.length === 2 && /^(?:axios|ky|got|ofetch|superagent|http|https)$/i.test(root) && /^(?:create|extend|defaults)$/i.test(method)) continue;
            if (method === 'get' && parts.length < 3 && !/^(?:axios|requests|httpx|http)$/i.test(root)) continue;
            pageAction = {kind: 'SDK call', page: src.url, path: pagePath, snippet: line.slice(0, 120)};
            break;
          }
          if (pageAction) break;

          if (shellLangRe.test(lang)) {
            const cleaned = line.replace(/^\$\s*/, '');
            const cliMatch = cleaned.match(/^(?:(?:npx|uvx|bunx|docker\s+run)\s+\S+|[a-z][a-z0-9_-]{1,24})\s+(?:[a-z][a-z0-9_.:/-]*|--[a-z0-9-]+)/);
            if (cliMatch) {
              const firstWord = cleaned.split(/\s+/)[0].toLowerCase();
              if (!nonProductBinaries.has(firstWord)) {
                pageAction = {kind: 'CLI command', page: src.url, path: pagePath, snippet: cleaned.slice(0, 120)};
                break;
              }
            }
          }
        }
        if (pageAction) break;
      }
    }

    // 3. Observable success result (must be on the same page as the matched product action;
    //    prefer a linked quickstart when it has both the action and its expected result)
    let pageResult = null;
    if (!resultMatch && pageAction) {
      const pageMentionsOutput = proseOutputRe.test(text);
      for (const block of blocks) {
        const lang = (block.language || block.rawLanguage || '').toLowerCase();
        const trimmed = block.text.trim();
        const firstLine = trimmed.split(/\r?\n/).map(l => l.trim()).find(Boolean) || '';
        const isJsonOrHttp = /^[\[{]/.test(trimmed) || /^HTTP\/[12]/i.test(trimmed) || /^(?:json|jsonc|http)$/.test(lang);
        if (isJsonOrHttp && !configJsonRe.test(trimmed) && !errorPayloadRe.test(trimmed) && (responseJsonFieldRe.test(trimmed) || httpSuccessRe.test(trimmed))) {
          pageResult = {kind: 'response body', page: src.url, path: pagePath, snippet: trimmed.replace(/\s+/g, ' ').slice(0, 120)};
          break;
        }
        if (terminalSuccessRe.test(trimmed) && !installLineRe.test(firstLine) && !httpActionRe.test(firstLine) && !curlCommandRe.test(firstLine)) {
          const hit = trimmed.split(/\r?\n/).map(l => l.trim()).find(l => terminalSuccessRe.test(l)) || firstLine;
          pageResult = {kind: 'terminal output', page: src.url, path: pagePath, snippet: hit.slice(0, 120)};
          break;
        }
        if (
          pageMentionsOutput &&
          /^(?:text|txt|plaintext|plain|output|console|log|)$/.test(lang) &&
          !installLineRe.test(trimmed) &&
          !httpActionRe.test(trimmed) &&
          !curlCommandRe.test(trimmed) &&
          !errorPayloadRe.test(trimmed) &&
          !/^import\s+|^from\s+\S+\s+import\s+|^export\s+[A-Z0-9_]+=/m.test(trimmed) &&
          trimmed.length >= 12
        ) {
          pageResult = {kind: 'expected output', page: src.url, path: pagePath, snippet: firstLine.slice(0, 120)};
          break;
        }
      }
      if (!pageResult) {
        const fileArtifact = sentences.find(s => /\b(?:creates?|writes?|generates?|outputs?)\s+(?:a\s+|the\s+)?(?:file\s+)?[`"']?(?:\.?\/)?[\w.-]+\.(?:json|yaml|yml|md|txt|html|js|ts|env|csv|log)[`"']?/i.test(s));
        if (fileArtifact) {
          pageResult = {kind: 'created file', page: src.url, path: pagePath, snippet: fileArtifact.slice(0, 140)};
        }
      }
    }

    if (pageAction && pageResult) {
      actionMatch = pageAction;
      resultMatch = pageResult;
    } else if (!actionMatch && pageAction) {
      actionMatch = pageAction;
    }

    // 4. Specific error recovery (concrete error + specific actionable fix; reject vague-only advice)
    if (!recoveryMatch) {
      for (let i = 0; i < sentences.length; i++) {
        const windowText = i + 1 < sentences.length ? `${sentences[i]} ${sentences[i + 1]}` : sentences[i];
        if (!concreteErrorRe.test(sentences[i])) continue;
        if (!errorContextRe.test(windowText)) continue;
        if (specificFixRe.test(windowText) || specificEnvFixRe.test(windowText)) {
          const snippet = (specificFixRe.test(sentences[i]) || specificEnvFixRe.test(sentences[i])) ? sentences[i] : windowText;
          recoveryMatch = {page: src.url, path: pagePath, snippet: snippet.slice(0, 160)};
          break;
        }
        // Explicitly ignore vague-only sentences like "Check your configuration"
        if (vagueOnlyRe.test(windowText)) continue;
      }
    }
  }

  return {
    installMatch,
    prereqMatch,
    credentialNeed,
    credentialSource,
    unexplainedCredential: Boolean(credentialNeed && !credentialSource),
    actionMatch,
    resultMatch: actionMatch ? resultMatch : null,
    recoveryMatch,
  };
}

function robotsRuleMatches(pattern, pathToCheck) {
  if (!pattern) return false;
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const escaped = body.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  const regex = new RegExp(`^${escaped}${anchored ? '$' : ''}`);
  return regex.test(pathToCheck);
}

function parseRobotsTxt(text, targetPath) {
  const lines = String(text || '').split(/\r?\n/);
  const groups = new Map();
  let currentAgents = [];
  let sawRuleInGroup = false;
  const sitemaps = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      const agent = value.toLowerCase();
      if (sawRuleInGroup) {
        currentAgents = [];
        sawRuleInGroup = false;
      }
      if (!currentAgents.includes(agent)) currentAgents.push(agent);
      if (!groups.has(agent)) groups.set(agent, {disallow: [], allow: []});
    } else if (key === 'disallow' && currentAgents.length) {
      sawRuleInGroup = true;
      for (const agent of currentAgents) groups.get(agent).disallow.push(value);
    } else if (key === 'allow' && currentAgents.length) {
      sawRuleInGroup = true;
      for (const agent of currentAgents) groups.get(agent).allow.push(value);
    } else if (key === 'sitemap' && value) {
      sitemaps.push(value);
    }
  }

  function isPathBlocked(agentKey, pathToCheck) {
    const rules = groups.get(agentKey);
    if (!rules) return false;
    let bestAllow = -1;
    let bestDisallow = -1;
    for (const rule of rules.allow) {
      if (rule && robotsRuleMatches(rule, pathToCheck)) {
        bestAllow = Math.max(bestAllow, rule.length);
      }
    }
    for (const rule of rules.disallow) {
      if (rule && robotsRuleMatches(rule, pathToCheck)) {
        bestDisallow = Math.max(bestDisallow, rule.length);
      }
    }
    return bestDisallow > bestAllow;
  }

  const blocksAll = isPathBlocked('*', targetPath);
  const blockedAiAgents = aiCrawlers.filter(name => isPathBlocked(name.toLowerCase(), targetPath));
  const allowedAiAgents = aiCrawlers.filter(name => {
    const key = name.toLowerCase();
    return groups.has(key) ? !isPathBlocked(key, targetPath) : !blocksAll;
  });
  return {blocksAll, blockedAiAgents, allowedAiAgents, sitemaps};
}

function pickQuickstartLink(links, finalUrl) {
  const origin = new URL(finalUrl).origin;
  const currentHref = finalUrl.replace(/#.*$/, '');
  let best = null;
  let bestScore = 0;

  for (const link of links) {
    let parsed;
    try { parsed = new URL(link.resolved); } catch { continue; }
    if (parsed.origin !== origin) continue;
    const clean = `${parsed.origin}${parsed.pathname}${parsed.search}`;
    if (clean === currentHref || clean === currentHref.replace(/\/$/, '') || `${clean}/` === currentHref) continue;
    if (/\.(?:png|jpe?g|svg|webp|pdf|zip|xml|json|css|js)$/i.test(parsed.pathname)) continue;
    const haystack = `${link.text} ${parsed.pathname}`.toLowerCase();
    let score = 0;
    if (/\bquick\s*-?\s*start\b/.test(haystack)) score += 10;
    else if (/\bget(?:ting)?\s*-?\s*started\b/.test(haystack)) score += 8;
    else if (/\binstall(?:ation)?\b/.test(haystack)) score += 6;
    else if (/\bsetup\b|\bfirst\s+app\b|\btutorial\b/.test(haystack)) score += 4;
    if (score > bestScore) {
      bestScore = score;
      best = {url: clean, label: link.text || parsed.pathname};
    }
  }
  return best;
}

function buildMarkdownCandidates(finalUrl) {
  const url = new URL(finalUrl);
  const path = url.pathname;
  const candidates = [];
  if (path.endsWith('.md')) return [url.href];
  if (path === '/' || path === '') {
    candidates.push(`${url.origin}/index.md`);
  } else if (path.endsWith('/')) {
    candidates.push(`${url.origin}${path.slice(0, -1)}.md`);
    candidates.push(`${url.origin}${path}index.md`);
  } else {
    candidates.push(`${url.origin}${path}.md`);
    candidates.push(`${url.origin}${path}/index.md`);
  }
  return candidates;
}

function estimateTokens(bytes) {
  return Math.max(0, Math.round(bytes / 4));
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function createDocsCheckHandler({
  env = process.env,
  fetch: fetchImpl = null,
  lookup = host => dnsLookup(host, {all: true}),
  now = Date.now,
} = {}) {
  const attempts = new Map();

  async function safeFetch(urlString, {accept = '*/*', timeoutMs = defaultTimeoutMs, maxBytes = maxResponseBytes} = {}) {
    let current = new URL(urlString);
    for (let hop = 0; hop <= maxRedirects; hop++) {
      if (!['http:', 'https:'].includes(current.protocol)) {
        throw new Error('Blocked non-HTTP redirect');
      }
      const records = await assertPublicHost(current, lookup);
      if (!fetchImpl) {
        const res = await pinnedHttpGet(current, records, {accept, timeoutMs, maxBytes});
        if (res.status >= 300 && res.status < 400) {
          if (!res.location) return res;
          current = new URL(res.location, current);
          continue;
        }
        return res;
      }
      const response = await fetchImpl(current.href, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': userAgent,
          Accept: accept,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return {ok: false, status: response.status, url: current.href, contentType: response.headers.get('content-type') || '', text: '', bytes: 0, truncated: false};
        }
        current = new URL(location, current);
        continue;
      }
      const contentType = response.headers.get('content-type') || '';
      const link = response.headers.get('link') || '';
      const {text, bytes, truncated} = await readBoundedText(response, maxBytes);
      return {
        ok: response.ok,
        status: response.status,
        url: current.href,
        contentType,
        link,
        text,
        bytes,
        truncated,
      };
    }
    throw new Error('Too many redirects');
  }

  async function probeUrl(probed, label, urlString, options = {}) {
    try {
      const res = await safeFetch(urlString, {timeoutMs: probeTimeoutMs, ...options});
      probed.push({
        label,
        url: res.url,
        status: res.status,
        contentType: res.contentType.split(';')[0].trim() || 'unknown',
        bytes: res.bytes,
        outcome: res.ok ? 'ok' : `HTTP ${res.status}`,
      });
      return res;
    } catch (error) {
      probed.push({
        label,
        url: urlString,
        status: 0,
        contentType: '',
        bytes: 0,
        outcome: error.name === 'TimeoutError' ? 'timeout' : 'unreachable',
      });
      return null;
    }
  }

  return async function docsCheck(request, response) {
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      return json(response, 405, {ok: false, error: 'Use POST to check a documentation URL.'});
    }
    if (request.headers['sec-fetch-site'] === 'cross-site') {
      return json(response, 403, {ok: false, error: 'Run checks from this website.'});
    }
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
      return json(response, 415, {ok: false, error: 'Send a JSON request with a url field.'});
    }
    let body;
    try {
      body = await readBody(request);
    } catch (error) {
      return json(response, error.status || 400, {ok: false, error: 'Invalid request payload.'});
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json(response, 400, {ok: false, error: 'Send a JSON object with a url field.'});
    }

    const normalized = normalizeTargetUrl(body.url);
    if (normalized.error) {
      return json(response, 400, {ok: false, error: normalized.error});
    }

    const timestamp = now();
    for (const [key, entry] of attempts) if (entry.expires <= timestamp) attempts.delete(key);
    const address = env.VERCEL === '1'
      ? String(request.headers['x-forwarded-for'] || request.socket?.remoteAddress || 'unknown').split(',')[0].trim()
      : request.socket?.remoteAddress || 'unknown';
    const rateKey = createHash('sha256').update(address).digest('hex');
    const entry = attempts.get(rateKey) || {count: 0, expires: timestamp + windowMs};
    if (entry.count >= maxChecksPerWindow || (!attempts.has(rateKey) && attempts.size >= 10000)) {
      response.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.expires - timestamp) / 1000))));
      return json(response, 429, {ok: false, error: 'Rate limit reached. Try again in a few minutes.'});
    }
    entry.count++;
    attempts.set(rateKey, entry);

    const probed = [];
    let mainRes;
    try {
      mainRes = await safeFetch(normalized.url.href, {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        timeoutMs: defaultTimeoutMs,
      });
      if (mainRes.status === 406) {
        mainRes = await safeFetch(normalized.url.href, {
          accept: 'text/markdown,text/plain;q=0.9,*/*;q=0.5',
          timeoutMs: defaultTimeoutMs,
        });
      }
      probed.push({
        label: 'Submitted page',
        url: mainRes.url,
        status: mainRes.status,
        contentType: mainRes.contentType.split(';')[0].trim() || 'unknown',
        bytes: mainRes.bytes,
        outcome: mainRes.ok ? 'ok' : `HTTP ${mainRes.status}`,
      });
    } catch (error) {
      const msg = error.message && /Blocked/.test(error.message)
        ? 'That address resolves to a private or local network and cannot be checked.'
        : error.name === 'TimeoutError'
          ? 'The docs site timed out before responding.'
          : 'Could not reach that URL. Check that it is public and spelled correctly.';
      return json(response, 422, {ok: false, error: msg});
    }

    const finalUrl = mainRes.url;
    const finalParsed = new URL(finalUrl);
    const origin = finalParsed.origin;
    const pathSegments = finalParsed.pathname.split('/').filter(Boolean);
    const subpathRoot = pathSegments.length ? `${origin}/${pathSegments[0]}` : null;

    const mainIsMarkdown = mainRes.ok && !isHtmlDocument(mainRes.text, mainRes.contentType) && (isMarkdownContentType(mainRes.contentType) || finalParsed.pathname.endsWith('.md') || (/^text\/plain\b/i.test(mainRes.contentType) && /^#\s+/m.test(mainRes.text)));
    const htmlInfo = mainIsMarkdown ? null : analyzeHtml(mainRes.text, finalUrl);
    const blocked = isBotChallenge(mainRes.status, mainRes.text, htmlInfo?.fullVisibleText.length || 0, htmlInfo?.title || '');
    if (!mainRes.ok && !blocked) {
      return json(response, 422, {
        ok: false,
        error: `That URL returned HTTP ${mainRes.status}. Check the path and try an existing public docs page.`,
      });
    }
    const mainMdInfo = mainIsMarkdown ? analyzeMarkdown(mainRes.text, finalUrl) : null;

    // Parallel probes for discovery, markdown, sitemap, and agent extras
    const mdCandidates = buildMarkdownCandidates(finalUrl);
    const [
      llmsRootRes,
      llmsSubRes,
      llmsFullRootRes,
      llmsFullSubRes,
      robotsRes,
      sitemapRootRes,
      acceptMdRes,
      mdDotRes,
      mdAltRes,
      openApiJsonRes,
      openApiYamlRes,
      mcpWellKnownRes,
      agentsMdRes,
    ] = await Promise.all([
      probeUrl(probed, 'llms.txt', `${origin}/llms.txt`, {accept: 'text/plain,text/markdown,*/*;q=0.5', maxBytes: 512 * 1024}),
      subpathRoot ? probeUrl(probed, `${pathSegments[0]}/llms.txt`, `${subpathRoot}/llms.txt`, {accept: 'text/plain,text/markdown,*/*;q=0.5', maxBytes: 512 * 1024}) : Promise.resolve(null),
      probeUrl(probed, 'llms-full.txt', `${origin}/llms-full.txt`, {accept: 'text/plain,text/markdown,*/*;q=0.5', maxBytes: 512 * 1024}),
      subpathRoot ? probeUrl(probed, `${pathSegments[0]}/llms-full.txt`, `${subpathRoot}/llms-full.txt`, {accept: 'text/plain,text/markdown,*/*;q=0.5', maxBytes: 512 * 1024}) : Promise.resolve(null),
      probeUrl(probed, 'robots.txt', `${origin}/robots.txt`, {accept: 'text/plain,*/*;q=0.5', maxBytes: 128 * 1024}),
      probeUrl(probed, 'sitemap.xml', `${origin}/sitemap.xml`, {accept: 'application/xml,text/xml,*/*;q=0.5', maxBytes: 256 * 1024}),
      mainIsMarkdown ? Promise.resolve(mainRes) : probeUrl(probed, 'Accept: text/markdown', finalUrl, {accept: 'text/markdown, text/plain;q=0.8', maxBytes: 512 * 1024}),
      mainIsMarkdown ? Promise.resolve(null) : probeUrl(probed, 'Markdown URL (.md)', mdCandidates[0], {accept: 'text/markdown,text/plain,*/*;q=0.5', maxBytes: 512 * 1024}),
      htmlInfo?.alternateMarkdown ? probeUrl(probed, 'Alternate Markdown link', htmlInfo.alternateMarkdown, {accept: 'text/markdown,text/plain,*/*;q=0.5', maxBytes: 512 * 1024}) : Promise.resolve(null),
      probeUrl(probed, 'openapi.json', `${origin}/openapi.json`, {accept: 'application/json,*/*;q=0.5', maxBytes: 256 * 1024}),
      probeUrl(probed, 'openapi.yaml', `${origin}/openapi.yaml`, {accept: 'application/yaml,text/yaml,text/plain,*/*;q=0.5', maxBytes: 256 * 1024}),
      probeUrl(probed, '.well-known/mcp.json', `${origin}/.well-known/mcp.json`, {accept: 'application/json,*/*;q=0.5', maxBytes: 128 * 1024}),
      probeUrl(probed, 'AGENTS.md', `${origin}/AGENTS.md`, {accept: 'text/markdown,text/plain,*/*;q=0.5', maxBytes: 256 * 1024}),
    ]);

    // Determine best markdown source (probe index.md fallback if .md sibling missed)
    const isUsableMarkdown = res => Boolean(res && res.ok && !isHtmlDocument(res.text, res.contentType) && res.text.trim().length > 80);
    let mdIndexRes = null;
    if (
      !mainIsMarkdown &&
      !isUsableMarkdown(mdAltRes) &&
      !(acceptMdRes && acceptMdRes.ok && !isHtmlDocument(acceptMdRes.text, acceptMdRes.contentType) && (isMarkdownContentType(acceptMdRes.contentType) || /^#\s+/m.test(acceptMdRes.text)) && acceptMdRes.text.trim().length > 80) &&
      !isUsableMarkdown(mdDotRes) &&
      mdCandidates.length > 1
    ) {
      mdIndexRes = await probeUrl(probed, 'Markdown URL (index.md)', mdCandidates[1], {
        accept: 'text/markdown,text/plain,*/*;q=0.5',
        maxBytes: 512 * 1024,
      });
    }

    const validMdResponse = [
      mainIsMarkdown ? {via: 'direct URL', res: mainRes} : null,
      isUsableMarkdown(mdAltRes) ? {via: 'alternate link', res: mdAltRes} : null,
      acceptMdRes && acceptMdRes.ok && !isHtmlDocument(acceptMdRes.text, acceptMdRes.contentType) && (isMarkdownContentType(acceptMdRes.contentType) || /^#\s+/m.test(acceptMdRes.text)) && acceptMdRes.text.trim().length > 80 ? {via: 'Accept: text/markdown', res: acceptMdRes} : null,
      isUsableMarkdown(mdDotRes) ? {via: '.md URL', res: mdDotRes} : null,
      isUsableMarkdown(mdIndexRes) ? {via: 'index.md URL', res: mdIndexRes} : null,
    ].find(Boolean) || null;

    const mdAnalysis = validMdResponse ? analyzeMarkdown(validMdResponse.res.text, validMdResponse.res.url) : mainMdInfo;

    // Optional 1-hop Quickstart discovery when entry page lacks complete first-task evidence
    let pageCodeBlocks = mdAnalysis?.codeBlocks.length ? mdAnalysis.codeBlocks : (htmlInfo?.codeBlocks || []);
    let quickstartHop = null;
    const entryText = [
      mainIsMarkdown ? mainRes.text : (htmlInfo?.proseText || htmlInfo?.fullVisibleText || ''),
      !mainIsMarkdown && validMdResponse ? validMdResponse.res.text : '',
    ].filter(Boolean).join('\n\n');
    const firstTaskSources = [
      {
        url: finalUrl,
        path: finalParsed.pathname,
        text: entryText,
        codeBlocks: pageCodeBlocks,
      },
    ];
    const entryLinks = [
      ...(htmlInfo?.links || []),
      ...(mdAnalysis?.links || []),
      ...(mainMdInfo?.links || []),
    ];
    const entryTaskPreview = analyzeFirstTask(firstTaskSources);
    const needsQuickstartHop = Boolean(
      pageCodeBlocks.length === 0 ||
      !entryTaskPreview.actionMatch ||
      !entryTaskPreview.resultMatch ||
      !entryTaskPreview.recoveryMatch ||
      entryTaskPreview.unexplainedCredential ||
      (!entryTaskPreview.installMatch && !entryTaskPreview.prereqMatch),
    );
    if (needsQuickstartHop && entryLinks.length > 0 && !blocked) {
      const candidate = pickQuickstartLink(entryLinks, finalUrl);
      if (candidate) {
        const qsRes = await probeUrl(probed, `Quickstart (${candidate.label.slice(0, 32)})`, candidate.url, {
          accept: 'text/markdown, text/html;q=0.9, */*;q=0.5',
          maxBytes: 512 * 1024,
        });
        if (qsRes && qsRes.ok) {
          let qsIsHtml = isHtmlDocument(qsRes.text, qsRes.contentType);
          let qsHtmlParsed = qsIsHtml ? analyzeHtml(qsRes.text, qsRes.url) : null;
          let qsMdParsed = !qsIsHtml ? analyzeMarkdown(qsRes.text, qsRes.url) : null;
          let qsBlocks = qsIsHtml ? qsHtmlParsed.codeBlocks : qsMdParsed.codeBlocks;
          let qsText = qsIsHtml ? (qsHtmlParsed.proseText || qsHtmlParsed.fullVisibleText) : qsRes.text;
          let qsFinalUrl = qsRes.url;
          if (!qsIsHtml && qsBlocks.length === 0) {
            const qsHtmlRes = await probeUrl(probed, `Quickstart HTML (${candidate.label.slice(0, 26)})`, candidate.url, {
              accept: 'text/html, */*;q=0.5',
              maxBytes: 512 * 1024,
            });
            if (qsHtmlRes && qsHtmlRes.ok && isHtmlDocument(qsHtmlRes.text, qsHtmlRes.contentType)) {
              const parsed = analyzeHtml(qsHtmlRes.text, qsHtmlRes.url);
              if (parsed.codeBlocks.length > 0) {
                qsBlocks = parsed.codeBlocks;
                qsText = `${qsText}\n\n${parsed.proseText || parsed.fullVisibleText}`;
                qsIsHtml = true;
                qsFinalUrl = qsHtmlRes.url;
              }
            }
          }
          if (qsBlocks.length > 0 || qsText.trim().length > 100) {
            if (pageCodeBlocks.length === 0 && qsBlocks.length > 0) {
              pageCodeBlocks = qsBlocks;
            }
            quickstartHop = {
              url: qsFinalUrl,
              path: new URL(qsFinalUrl).pathname,
              label: candidate.label,
              format: qsIsHtml ? 'HTML' : 'Markdown',
            };
            firstTaskSources.push({
              url: qsFinalUrl,
              path: quickstartHop.path,
              text: qsText,
              codeBlocks: qsBlocks,
            });
          }
        }
      }
    }

    const platform = mainIsMarkdown ? 'Direct Markdown' : detectDocsPlatform(mainRes.text, finalUrl);
    const agentRelSet = new Set([
      'llms-txt',
      'llms-full-txt',
      'api-catalog',
      'mcp-server-card',
      'agent-card',
      'agent-skills',
      'alternate',
      'describedby',
      'service-desc',
      'sitemap',
    ]);
    const agentLinkHeaders = [
      ...parseLinkHeaders(mainRes.link, finalUrl),
      ...parseLinkHeaders(acceptMdRes?.link, acceptMdRes?.url || finalUrl),
    ].filter(
      (item, idx, arr) =>
        agentRelSet.has(item.rel) &&
        arr.findIndex(x => x.rel === item.rel && x.url === item.url) === idx,
    );
    const hasAcceptMarkdown = Boolean(
      acceptMdRes &&
      acceptMdRes.ok &&
      !isHtmlDocument(acceptMdRes.text, acceptMdRes.contentType) &&
      (isMarkdownContentType(acceptMdRes.contentType) || /^#\s+/m.test(acceptMdRes.text)) &&
      acceptMdRes.text.trim().length > 80,
    );
    const hasAlternateMarkdown = Boolean(isUsableMarkdown(mdAltRes));
    const hasDotMd = Boolean(isUsableMarkdown(mdDotRes) || isUsableMarkdown(mdIndexRes));
    const mdBytes = validMdResponse ? validMdResponse.res.bytes : 0;
    const mdTokens = mdBytes ? estimateTokens(mdBytes) : 0;
    const tokenSavingsPct = !mainIsMarkdown && mdBytes > 0 && mainRes.bytes > mdBytes
      ? Math.round((1 - mdBytes / mainRes.bytes) * 100)
      : 0;

    // --- Discovery & Agent Index (10 pts) ---
    const llmsCandidate = [llmsRootRes, llmsSubRes].find(r => r && r.ok && !isHtmlDocument(r.text, r.contentType) && r.text.trim().length > 40) || null;
    const llmsSoft404 = !llmsCandidate && [llmsRootRes, llmsSubRes].find(r => r && r.ok && isHtmlDocument(r.text, r.contentType));
    const llmsInfo = llmsCandidate ? analyzeMarkdown(llmsCandidate.text) : null;
    const llmsHasH1 = Boolean(llmsInfo && llmsInfo.headings.some(h => h.level === 1));
    const llmsLinkCount = llmsInfo ? llmsInfo.links.length : 0;

    let llmsCheck;
    if (llmsCandidate && llmsHasH1 && llmsLinkCount >= 5) {
      llmsCheck = {
        id: 'llms-txt',
        title: 'llms.txt index',
        status: 'pass',
        points: 4,
        maxPoints: 4,
        evidence: `Valid ${new URL(llmsCandidate.url).pathname} (${formatBytes(llmsCandidate.bytes)}, ${llmsLinkCount} linked pages).`,
        why: 'Gives coding agents a fast map of your docs without crawling navigation chrome.',
      };
    } else if (llmsCandidate) {
      llmsCheck = {
        id: 'llms-txt',
        title: 'llms.txt index',
        status: 'warn',
        points: 2,
        maxPoints: 4,
        evidence: `Found ${new URL(llmsCandidate.url).pathname} (${formatBytes(llmsCandidate.bytes)}), but ${!llmsHasH1 ? 'missing an H1 title' : `only ${llmsLinkCount} markdown links`}.`,
        why: 'Agents rely on an H1 summary and structured markdown links to pick the right page.',
      };
    } else if (llmsSoft404) {
      llmsCheck = {
        id: 'llms-txt',
        title: 'llms.txt index',
        status: 'fail',
        points: 0,
        maxPoints: 4,
        evidence: `${new URL(llmsSoft404.url).pathname} returned HTTP 200 with HTML instead of plain text (soft 404).`,
        why: 'Soft-404 HTML traps agents into stuffing an error page or app shell into context.',
      };
    } else {
      llmsCheck = {
        id: 'llms-txt',
        title: 'llms.txt index',
        status: 'warn',
        points: 0,
        maxPoints: 4,
        evidence: `No /llms.txt found (HTTP ${llmsRootRes?.status || 'unreachable'}).`,
        why: 'Optional for plain-HTML guides, but helps Cursor and Claude Code map multi-page docs faster.',
      };
    }

    const isValidLlmsFull = res => Boolean(res && res.ok && !isHtmlDocument(res.text, res.contentType) && res.text.trim().length > 500);
    const llmsFullRes = [llmsFullRootRes, llmsFullSubRes].find(isValidLlmsFull) || llmsFullRootRes;
    const llmsFullValid = isValidLlmsFull(llmsFullRes);
    const llmsFullPath = llmsFullValid ? new URL(llmsFullRes.url).pathname : '/llms-full.txt';
    const llmsFullCheck = llmsFullValid
      ? {
          id: 'llms-full',
          title: 'llms-full.txt bundle',
          status: 'pass',
          points: 1,
          maxPoints: 1,
          evidence: `Found ${llmsFullPath} (${formatBytes(llmsFullRes.bytes)}, ~${estimateTokens(llmsFullRes.bytes).toLocaleString()} tokens).`,
          why: 'Lets agents load the entire docs corpus in one fetch when context allows.',
        }
      : {
          id: 'llms-full',
          title: 'llms-full.txt bundle',
          status: 'warn',
          points: 0,
          maxPoints: 1,
          evidence: llmsFullRes && llmsFullRes.ok && isHtmlDocument(llmsFullRes.text, llmsFullRes.contentType)
            ? '/llms-full.txt returned HTML (soft 404).'
            : 'No /llms-full.txt found.',
          why: 'Optional bonus for small-to-medium doc sets.',
        };

    const robotsTarget = `${finalParsed.pathname}${finalParsed.search}`;
    const robotsValid = Boolean(robotsRes && robotsRes.ok && !isHtmlDocument(robotsRes.text, robotsRes.contentType));
    const robotsParsed = robotsValid ? parseRobotsTxt(robotsRes.text, robotsTarget) : null;
    let robotsCheck;
    if (robotsParsed?.blocksAll) {
      robotsCheck = {
        id: 'robots-crawlers',
        title: 'Crawler access (robots.txt)',
        status: 'fail',
        points: 0,
        maxPoints: 5,
        evidence: `robots.txt disallows ${robotsTarget} for User-agent: *.`,
        why: 'Blocking crawlers stops documentation indexers and agent retrieval pipelines.',
      };
    } else if (robotsParsed?.blockedAiAgents.length) {
      robotsCheck = {
        id: 'robots-crawlers',
        title: 'Crawler access (robots.txt)',
        status: 'warn',
        points: 2,
        maxPoints: 5,
        evidence: `robots.txt blocks ${robotsParsed.blockedAiAgents.join(', ')} on ${finalParsed.pathname}.`,
        why: 'Blocking AI doc crawlers reduces how well coding assistants know your latest APIs.',
      };
    } else if (robotsValid) {
      robotsCheck = {
        id: 'robots-crawlers',
        title: 'Crawler access (robots.txt)',
        status: 'pass',
        points: 5,
        maxPoints: 5,
        evidence: `robots.txt allows doc crawlers${robotsParsed.sitemaps.length ? ` and lists ${robotsParsed.sitemaps.length} sitemap(s)` : ''}.`,
        why: 'Explicitly open robots.txt lets search and agent indexers fetch docs cleanly.',
      };
    } else {
      robotsCheck = {
        id: 'robots-crawlers',
        title: 'Crawler access (robots.txt)',
        status: 'warn',
        points: 4,
        maxPoints: 5,
        evidence: 'No /robots.txt found (crawlers allowed by default, no sitemap pointer).',
        why: 'Adding robots.txt with a Sitemap line helps doc crawlers discover every route.',
      };
    }

    // --- Readable Content & Low-Noise HTML (25 pts) ---
    let markdownCheck;
    if (validMdResponse) {
      markdownCheck = {
        id: 'markdown-version',
        title: 'Clean Markdown per page',
        status: 'pass',
        points: 4,
        maxPoints: 4,
        evidence: `Served clean Markdown via ${validMdResponse.via} (${formatBytes(validMdResponse.res.bytes)}, ~${estimateTokens(validMdResponse.res.bytes).toLocaleString()} tokens).`,
        why: 'Clean Markdown cuts token waste and eliminates sidebar/nav hallucinations.',
      };
    } else {
      const mdSoft404 = mdDotRes && mdDotRes.ok && isHtmlDocument(mdDotRes.text, mdDotRes.contentType);
      markdownCheck = {
        id: 'markdown-version',
        title: 'Clean Markdown per page',
        status: 'warn',
        points: 0,
        maxPoints: 4,
        evidence: mdSoft404
          ? `${new URL(mdDotRes.url).pathname} returned HTML instead of Markdown; Accept: text/markdown also returned HTML.`
          : 'No Markdown via Accept: text/markdown, <link rel="alternate" type="text/markdown">, or .md URL.',
        why: 'Optional when HTML is already clean, but cuts token waste on heavy doc sites.',
      };
    }

    const rawBytes = mainRes.bytes;
    const textBytes = mainIsMarkdown ? mainRes.bytes : (htmlInfo?.textBytes || 0);
    const signalRatio = rawBytes > 0 ? textBytes / rawBytes : 0;
    const rawTokens = estimateTokens(rawBytes);
    const cleanTokens = estimateTokens(textBytes);

    let ssrCheck;
    if (blocked) {
      ssrCheck = {
        id: 'ssr-content',
        title: 'Server-rendered content (no JS/WAF wall)',
        status: 'fail',
        points: 0,
        maxPoints: 11,
        evidence: `Request returned HTTP ${mainRes.status} or a bot/WAF challenge page on ${finalParsed.pathname}.`,
        why: 'If a plain HTTP GET is blocked, coding agents cannot read your docs at all.',
      };
    } else if (mainIsMarkdown || textBytes >= 600) {
      ssrCheck = {
        id: 'ssr-content',
        title: 'Server-rendered content (no JS/WAF wall)',
        status: 'pass',
        points: 11,
        maxPoints: 11,
        evidence: `Readable without JavaScript (${formatBytes(textBytes)} of main text, ~${cleanTokens.toLocaleString()} tokens).`,
        why: 'Most agent fetchers do not execute client-side JavaScript.',
      };
    } else if (textBytes >= 250 && !htmlInfo?.hasEmptySpaMount) {
      ssrCheck = {
        id: 'ssr-content',
        title: 'Server-rendered content (no JS/WAF wall)',
        status: 'warn',
        points: 6,
        maxPoints: 11,
        evidence: `Only ${formatBytes(textBytes)} of main text in initial HTML.`,
        why: 'Thin initial HTML may mean docs content loads lazily after JS hydration.',
      };
    } else {
      ssrCheck = {
        id: 'ssr-content',
        title: 'Server-rendered content (no JS/WAF wall)',
        status: 'fail',
        points: 0,
        maxPoints: 11,
        evidence: `Only ${formatBytes(textBytes)} of readable text in initial HTML${htmlInfo?.hasJsWallNoscript ? ' and a <noscript> JS requirement warning' : ''}${htmlInfo?.hasEmptySpaMount ? ' with an empty SPA root' : ''}.`,
        why: 'Client-side-only rendering makes your docs invisible to standard agent fetchers.',
      };
    }

    let noiseCheck;
    if (mainIsMarkdown) {
      noiseCheck = {
        id: 'signal-noise',
        title: 'Low-noise markup & token efficiency',
        status: 'pass',
        points: 10,
        maxPoints: 10,
        evidence: `Direct Markdown response (~${cleanTokens.toLocaleString()} tokens, minimal overhead).`,
        why: 'Low overhead preserves agent context for actual code and reasoning.',
      };
    } else if (blocked) {
      noiseCheck = {
        id: 'signal-noise',
        title: 'Low-noise markup & token efficiency',
        status: 'fail',
        points: 0,
        maxPoints: 10,
        evidence: 'Could not measure signal-to-noise because the page was blocked.',
        why: 'Blocked responses return challenge HTML instead of docs.',
      };
    } else {
      const pct = Math.round(signalRatio * 100);
      const scriptPct = rawBytes > 0 ? Math.round(((htmlInfo?.scriptBytes || 0) / rawBytes) * 100) : 0;
      const hydrationNote = htmlInfo?.hydrationBytes > 30000 ? ` (${formatBytes(htmlInfo.hydrationBytes)} hydration JSON)` : '';
      if (signalRatio >= 0.12 && scriptPct < 55) {
        noiseCheck = {
          id: 'signal-noise',
          title: 'Low-noise markup & token efficiency',
          status: 'pass',
          points: 10,
          maxPoints: 10,
          evidence: `${pct}% readable text (${formatBytes(textBytes)} text vs ${formatBytes(rawBytes)} raw HTML; ~${cleanTokens.toLocaleString()} vs ~${rawTokens.toLocaleString()} tokens).`,
          why: 'Clean HTML keeps token consumption predictable even when Markdown is not fetched.',
        };
      } else if (validMdResponse && mdTokens > 0 && tokenSavingsPct >= 75) {
        noiseCheck = {
          id: 'signal-noise',
          title: 'Low-noise markup & token efficiency',
          status: 'pass',
          points: 10,
          maxPoints: 10,
          evidence: `Clean Markdown cuts agent context by ${tokenSavingsPct}% (~${mdTokens.toLocaleString()} vs ~${rawTokens.toLocaleString()} raw HTML tokens).`,
          why: 'Agents requesting Markdown get a compact payload without HTML or hydration overhead.',
        };
      } else if (validMdResponse && mdTokens > 0 && tokenSavingsPct > 0) {
        noiseCheck = {
          id: 'signal-noise',
          title: 'Low-noise markup & token efficiency',
          status: 'warn',
          points: 5,
          maxPoints: 10,
          evidence: `HTML fallback is noisy (${pct}% text, ${formatBytes(rawBytes)} HTML, ${scriptPct}% scripts${hydrationNote}), but Markdown cuts agent context by ${tokenSavingsPct}% (~${mdTokens.toLocaleString()} vs ~${rawTokens.toLocaleString()} tokens).`,
          why: 'Agents that request Markdown avoid this bloat, but HTML-only scrapers still burn extra context.',
        };
      } else if (signalRatio >= 0.05) {
        noiseCheck = {
          id: 'signal-noise',
          title: 'Low-noise markup & token efficiency',
          status: 'warn',
          points: 5,
          maxPoints: 10,
          evidence: `Only ${pct}% readable text (${formatBytes(rawBytes)} raw HTML, ${scriptPct}% scripts${hydrationNote}); ~${rawTokens.toLocaleString()} raw tokens for ~${cleanTokens.toLocaleString()} text tokens.`,
          why: 'Heavy JS bundles and hydration blobs burn context window on every page fetch.',
        };
      } else {
        noiseCheck = {
          id: 'signal-noise',
          title: 'Low-noise markup & token efficiency',
          status: 'fail',
          points: 0,
          maxPoints: 10,
          evidence: `Only ${pct}% readable text (${formatBytes(rawBytes)} raw HTML, ${scriptPct}% scripts${hydrationNote}). Over 95% of the payload is non-doc overhead.`,
          why: 'Extreme HTML/script bloat causes agents to truncate or miss the actual instructions.',
        };
      }
    }

    // --- First Real Task (40 pts: 8 setup + 14 action + 10 result + 8 recovery) ---
    const codeStats = classifyCodeCommands(pageCodeBlocks);
    const firstTask = analyzeFirstTask(firstTaskSources);
    const inspectedPagesLabel = quickstartHop
      ? `${finalParsed.pathname} and linked quickstart ${quickstartHop.path}`
      : finalParsed.pathname;

    let setupCheck;
    const hasSetupPrereq = Boolean(firstTask.installMatch || firstTask.prereqMatch);
    if (hasSetupPrereq && !firstTask.unexplainedCredential) {
      const setupCite = firstTask.credentialSource || firstTask.installMatch || firstTask.prereqMatch;
      setupCheck = {
        id: 'task-setup',
        title: 'Setup & credential prerequisites',
        status: 'pass',
        points: 8,
        maxPoints: 8,
        evidence: firstTask.credentialSource
          ? `Explains setup and where to obtain required credentials on ${setupCite.path}: "${setupCite.snippet}".`
          : `Explains setup prerequisites on ${setupCite.path}: "${setupCite.snippet}".`,
        why: 'Developers and agents need exact prerequisites and where to obtain any required key before running code.',
      };
    } else if (firstTask.unexplainedCredential) {
      setupCheck = {
        id: 'task-setup',
        title: 'Setup & credential prerequisites',
        status: 'fail',
        points: hasSetupPrereq ? 3 : 0,
        maxPoints: 8,
        evidence: `Requires a credential on ${firstTask.credentialNeed.path} ("${firstTask.credentialNeed.snippet}") without explaining where to get it (caps score at 79).`,
        why: 'Unexplained API keys or tokens block first-run completion because agents cannot guess where to mint credentials.',
      };
    } else {
      setupCheck = {
        id: 'task-setup',
        title: 'Setup & credential prerequisites',
        status: 'fail',
        points: 0,
        maxPoints: 8,
        evidence: `No setup prerequisites or install command found on ${inspectedPagesLabel}.`,
        why: 'Spell out runtime versions, install commands, and where to get credentials before the first task.',
      };
    }

    let actionCheck;
    if (firstTask.actionMatch) {
      actionCheck = {
        id: 'task-action',
        title: 'Real product action',
        status: 'pass',
        points: 14,
        maxPoints: 14,
        evidence: `Found a concrete ${firstTask.actionMatch.kind} on ${firstTask.actionMatch.path}: "${firstTask.actionMatch.snippet}".`,
        why: 'Installing a package, importing it, or exporting an env var does not demonstrate using the product.',
      };
    } else {
      actionCheck = {
        id: 'task-action',
        title: 'Real product action',
        status: 'fail',
        points: 0,
        maxPoints: 14,
        evidence: hasSetupPrereq
          ? `Found setup steps on ${inspectedPagesLabel}, but no concrete API request, SDK call, or CLI command (caps score at 49).`
          : `No concrete API request, SDK call, or CLI command found on ${inspectedPagesLabel} (caps score at 49).`,
        why: 'Install, import, and env-var lines earn zero action points — docs must show one real task end to end.',
      };
    }

    let resultCheck;
    if (firstTask.resultMatch) {
      resultCheck = {
        id: 'task-result',
        title: 'Observable success result',
        status: 'pass',
        points: 10,
        maxPoints: 10,
        evidence: `Shows expected ${firstTask.resultMatch.kind} on ${firstTask.resultMatch.path}: "${firstTask.resultMatch.snippet}".`,
        why: 'Showing the exact response body, terminal output, or created file lets a developer or agent verify success.',
      };
    } else {
      resultCheck = {
        id: 'task-result',
        title: 'Observable success result',
        status: 'fail',
        points: 0,
        maxPoints: 10,
        evidence: firstTask.actionMatch
          ? `Action on ${firstTask.actionMatch.path} has no expected response body, terminal output, or created file on ${inspectedPagesLabel} (caps score at 79).`
          : `No observable success output found on ${inspectedPagesLabel}.`,
        why: 'Without an expected response or output, neither a developer nor an agent can tell whether the task succeeded.',
      };
    }

    let recoveryCheck;
    if (firstTask.recoveryMatch) {
      recoveryCheck = {
        id: 'task-recovery',
        title: 'Specific error recovery',
        status: 'pass',
        points: 8,
        maxPoints: 8,
        evidence: `Names a concrete error and specific fix on ${firstTask.recoveryMatch.path}: "${firstTask.recoveryMatch.snippet}".`,
        why: 'Pairing a real status code or exception with an exact fix prevents blind retries.',
      };
    } else {
      recoveryCheck = {
        id: 'task-recovery',
        title: 'Specific error recovery',
        status: 'fail',
        points: 0,
        maxPoints: 8,
        evidence: `No concrete error + specific fix found on ${inspectedPagesLabel} (generic advice like "check your configuration" earns 0).`,
        why: 'Name at least one likely failure (e.g. 401/403/429) and the exact permission, header, or command that resolves it.',
      };
    }

    // --- Page Structure & Stable URLs (20 pts) ---
    const headings = mainIsMarkdown ? (mainMdInfo?.headings || []) : (htmlInfo?.headings || []);
    const h1Count = headings.filter(h => h.level === 1).length;
    const subHeadings = headings.filter(h => h.level === 2 || h.level === 3);

    let landmarksCheck;
    if (mainIsMarkdown && h1Count === 1 && subHeadings.length >= 2) {
      landmarksCheck = {
        id: 'semantic-landmarks',
        title: 'Semantic structure & heading hierarchy',
        status: 'pass',
        points: 7,
        maxPoints: 7,
        evidence: `Clean Markdown with 1 H1 and ${subHeadings.length} H2/H3 sections.`,
        why: 'Predictable headings let agents chunk and navigate long guides reliably.',
      };
    } else if (htmlInfo && (htmlInfo.hasMain || htmlInfo.hasArticle) && h1Count === 1 && subHeadings.length >= 2) {
      landmarksCheck = {
        id: 'semantic-landmarks',
        title: 'Semantic structure & heading hierarchy',
        status: 'pass',
        points: 7,
        maxPoints: 7,
        evidence: `Uses ${htmlInfo.hasMain ? '<main>' : '<article>'}, 1 H1, and ${subHeadings.length} H2/H3 sections.`,
        why: 'Semantic landmarks let HTML-to-Markdown converters isolate docs from nav chrome.',
      };
    } else if (h1Count >= 1 || subHeadings.length >= 1) {
      const missing = [];
      if (htmlInfo && !htmlInfo.hasMain && !htmlInfo.hasArticle) missing.push('no <main>/<article> landmark');
      if (h1Count !== 1) missing.push(`${h1Count} H1 headings`);
      if (subHeadings.length < 2) missing.push(`only ${subHeadings.length} H2/H3 headings`);
      landmarksCheck = {
        id: 'semantic-landmarks',
        title: 'Semantic structure & heading hierarchy',
        status: 'warn',
        points: 4,
        maxPoints: 7,
        evidence: `Partial structure: ${missing.join(', ')}.`,
        why: 'Clear landmarks and a single H1 keep extractors from pulling in sidebars.',
      };
    } else {
      landmarksCheck = {
        id: 'semantic-landmarks',
        title: 'Semantic structure & heading hierarchy',
        status: 'fail',
        points: 0,
        maxPoints: 7,
        evidence: 'No H1 or section headings found in initial document.',
        why: 'Flat or empty markup gives agents no way to locate specific subsections.',
      };
    }

    const anchoredSubHeadings = mainIsMarkdown ? subHeadings.length : subHeadings.filter(h => h.hasAnchor).length;
    const anchorRatio = subHeadings.length > 0 ? anchoredSubHeadings / subHeadings.length : 0;
    const mdSubHeadings = (mdAnalysis?.headings || []).filter(h => h.level === 2 || h.level === 3);
    let anchorsCheck;
    if (subHeadings.length >= 2 && anchorRatio >= 0.6) {
      anchorsCheck = {
        id: 'section-anchors',
        title: 'Deep-linkable section anchors',
        status: 'pass',
        points: 7,
        maxPoints: 7,
        evidence: `${anchoredSubHeadings} of ${subHeadings.length} H2/H3 headings have stable #id anchors.`,
        why: 'Stable heading IDs let agents cite and return to exact sections.',
      };
    } else if (validMdResponse && mdSubHeadings.length >= 2) {
      anchorsCheck = {
        id: 'section-anchors',
        title: 'Deep-linkable section anchors',
        status: 'pass',
        points: 7,
        maxPoints: 7,
        evidence: `Clean Markdown exposes ${mdSubHeadings.length} structured H2/H3 section headings (HTML has ${anchoredSubHeadings} of ${subHeadings.length} #id anchors).`,
        why: 'Structured Markdown headings let agents navigate and cite exact sections without relying on HTML IDs.',
      };
    } else if (anchoredSubHeadings > 0) {
      anchorsCheck = {
        id: 'section-anchors',
        title: 'Deep-linkable section anchors',
        status: 'warn',
        points: 4,
        maxPoints: 7,
        evidence: `Only ${anchoredSubHeadings} of ${subHeadings.length} H2/H3 headings have #id anchors.`,
        why: 'Adding id attributes to every H2/H3 makes deep links reliable across edits.',
      };
    } else {
      anchorsCheck = {
        id: 'section-anchors',
        title: 'Deep-linkable section anchors',
        status: 'fail',
        points: 0,
        maxPoints: 7,
        evidence: subHeadings.length > 0
          ? `0 of ${subHeadings.length} H2/H3 headings have id attributes.`
          : 'No subheadings with anchors found.',
        why: 'Without heading IDs, agents cannot link users or follow-up steps to a specific section.',
      };
    }

    const isValidSitemap = res => Boolean(res && res.ok && /<urlset|<sitemapindex/i.test(res.text));
    let sitemapRes = sitemapRootRes;
    if (!isValidSitemap(sitemapRes) && robotsParsed?.sitemaps.length) {
      const altSitemapUrls = robotsParsed.sitemaps.filter(raw => {
        try {
          const parsed = new URL(raw);
          return parsed.origin === origin && parsed.href !== `${origin}/sitemap.xml`;
        } catch {
          return false;
        }
      }).slice(0, 3);
      for (const altSitemapUrl of altSitemapUrls) {
        const robotsSitemapRes = await probeUrl(probed, 'Sitemap (robots.txt)', altSitemapUrl, {
          accept: 'application/xml,text/xml,*/*;q=0.5',
          maxBytes: 256 * 1024,
        });
        if (isValidSitemap(robotsSitemapRes)) {
          sitemapRes = robotsSitemapRes;
          break;
        }
      }
    }
    const hasHashRoute = /^#\//.test(finalParsed.hash);
    const hasSitemap = isValidSitemap(sitemapRes);
    const sitemapPath = hasSitemap ? new URL(sitemapRes.url).pathname : '/sitemap.xml';
    const hasCanonical = Boolean(htmlInfo?.canonical);
    const hasTitleAndDesc = Boolean(htmlInfo?.title && htmlInfo?.description);
    let urlsCheck;
    if (!hasHashRoute && (mainIsMarkdown || (hasCanonical && hasTitleAndDesc)) && hasSitemap) {
      urlsCheck = {
        id: 'stable-urls',
        title: 'Stable URLs, canonical & sitemap',
        status: 'pass',
        points: 6,
        maxPoints: 6,
        evidence: `Clean path URL, canonical tag, page metadata, and valid ${sitemapPath}.`,
        why: 'Stable URLs and sitemaps prevent broken citations and duplicate-page confusion.',
      };
    } else if (!hasHashRoute && (hasSitemap || hasCanonical || hasTitleAndDesc)) {
      const missing = [];
      if (!mainIsMarkdown && !hasCanonical) missing.push('canonical link');
      if (!mainIsMarkdown && !hasTitleAndDesc) missing.push('title/meta description');
      if (!hasSitemap) missing.push('/sitemap.xml');
      urlsCheck = {
        id: 'stable-urls',
        title: 'Stable URLs, canonical & sitemap',
        status: 'warn',
        points: 4,
        maxPoints: 6,
        evidence: `Clean URL path, but missing ${missing.join(', ')}.`,
        why: 'Canonical links and a sitemap help agents and crawlers resolve the authoritative page.',
      };
    } else {
      urlsCheck = {
        id: 'stable-urls',
        title: 'Stable URLs, canonical & sitemap',
        status: 'fail',
        points: 0,
        maxPoints: 6,
        evidence: hasHashRoute
          ? 'URL relies on hash routing (#/...), which HTTP fetchers cannot address directly.'
          : 'Missing canonical URL, page metadata, and /sitemap.xml.',
        why: 'Fragile URLs break agent citations and prevent automated indexing.',
      };
    }

    // --- Agent Extras (5 pts) ---
    const combinedCorpus = `${htmlInfo?.fullVisibleText || mainRes.text || ''}\n${llmsCandidate?.text || ''}`;
    const allLinks = [
      ...(htmlInfo?.links || []).map(l => l.resolved),
      ...(mainMdInfo?.links || []).map(l => l.resolved),
      ...(llmsInfo?.links || []).map(l => l.href),
    ];

    const liveOpenApi = [openApiJsonRes, openApiYamlRes].find(
      r => r && r.ok && !isHtmlDocument(r.text, r.contentType) && /["']?(?:openapi|swagger)["']?\s*:/i.test(r.text.slice(0, 2000)),
    );
    const mentionsOpenApi = Boolean(
      htmlInfo?.openApiLink ||
      allLinks.some(u => /(?:openapi|swagger)\.(?:json|ya?ml)/i.test(u)) ||
      /\b(?:openapi|swagger)\s+(?:spec|schema|definition|json|yaml)\b/i.test(combinedCorpus),
    );
    let openApiCheck;
    if (liveOpenApi) {
      openApiCheck = {
        id: 'openapi-spec',
        title: 'OpenAPI / machine-readable spec',
        status: 'pass',
        points: 2,
        maxPoints: 2,
        evidence: `Verified machine-readable spec at ${new URL(liveOpenApi.url).pathname} (${formatBytes(liveOpenApi.bytes)}).`,
        why: 'Agents can generate exact typed requests and schemas straight from OpenAPI.',
      };
    } else if (mentionsOpenApi) {
      openApiCheck = {
        id: 'openapi-spec',
        title: 'OpenAPI / machine-readable spec',
        status: 'warn',
        points: 1,
        maxPoints: 2,
        evidence: 'OpenAPI/Swagger spec is referenced in the docs, though not at /openapi.json or /openapi.yaml.',
        why: 'Exposing the spec at a predictable URL (and linking it in llms.txt) makes it auto-discoverable.',
      };
    } else {
      openApiCheck = {
        id: 'openapi-spec',
        title: 'OpenAPI / machine-readable spec',
        status: 'warn',
        points: 0,
        maxPoints: 2,
        evidence: 'No /openapi.json, /openapi.yaml, or OpenAPI spec link found.',
        why: 'Optional bonus for API products — a machine-readable spec eliminates parameter guesswork.',
      };
    }

    const liveMcp = Boolean(mcpWellKnownRes && mcpWellKnownRes.ok && !isHtmlDocument(mcpWellKnownRes.text, mcpWellKnownRes.contentType) && mcpWellKnownRes.text.trim().startsWith('{'));
    const mentionsMcp = /\b(?:model context protocol|mcp server|docs mcp|mcp endpoint)\b/i.test(combinedCorpus) || allLinks.some(u => /\/mcp(?:\/|$|\.)/i.test(u));
    let mcpCheck;
    if (liveMcp || mentionsMcp) {
      mcpCheck = {
        id: 'mcp-support',
        title: 'MCP server or docs endpoint',
        status: 'pass',
        points: 2,
        maxPoints: 2,
        evidence: liveMcp
          ? 'Found /.well-known/mcp.json metadata.'
          : 'Docs reference an MCP server or docs MCP integration.',
        why: 'An MCP server lets Cursor and Claude Code search and query your docs live.',
      };
    } else {
      mcpCheck = {
        id: 'mcp-support',
        title: 'MCP server or docs endpoint',
        status: 'warn',
        points: 0,
        maxPoints: 2,
        evidence: 'No /.well-known/mcp.json or MCP server documentation found.',
        why: 'Optional bonus — a read-only docs MCP server gives agents direct search.',
      };
    }

    const liveAgentsMd = Boolean(agentsMdRes && agentsMdRes.ok && !isHtmlDocument(agentsMdRes.text, agentsMdRes.contentType) && agentsMdRes.text.trim().length > 40);
    const mentionsAgentFiles = /\b(?:AGENTS\.md|CLAUDE\.md|SKILL\.md|\.cursorrules|cursor rules)\b/i.test(combinedCorpus);
    const githubLink = allLinks.find(u => /^https?:\/\/github\.com\/[^/\s]+\/[^/\s#?]+/i.test(u)) || '';
    let extrasCheck;
    if (liveAgentsMd || (mentionsAgentFiles && githubLink) || githubLink) {
      extrasCheck = {
        id: 'agent-files-repo',
        title: 'AGENTS.md / agent rules & public repo',
        status: 'pass',
        points: 1,
        maxPoints: 1,
        evidence: liveAgentsMd
          ? `Found /AGENTS.md (${formatBytes(agentsMdRes.bytes)})${githubLink ? ' plus a public GitHub link' : ''}.`
          : githubLink
            ? `Links to a public GitHub repo (${githubLink.replace(/^https?:\/\//, '').slice(0, 60)}).`
            : 'References agent instruction files (AGENTS.md / CLAUDE.md / skills).',
        why: 'Agent rule files and public example repos help coding agents avoid common pitfalls.',
      };
    } else {
      extrasCheck = {
        id: 'agent-files-repo',
        title: 'AGENTS.md / agent rules & public repo',
        status: 'warn',
        points: 0,
        maxPoints: 1,
        evidence: 'No /AGENTS.md, agent rules mention, or public GitHub repository link found.',
        why: 'Optional bonus — give agents a place to check source examples and copy-paste project rules.',
      };
    }

    // Attach deep developer intel to each check
    const sitemapUrlCount = hasSitemap ? (sitemapRes.text.match(/<loc\b/gi) || []).length : 0;
    const missingAnchorHeadings = subHeadings.filter(h => !h.hasAnchor).map(h => h.text).slice(0, 5);
    const llmsSampleLinks = (llmsInfo?.links || []).slice(0, 5).map(l => `${l.text || l.href} (${l.href})`);
    const agentsMdInfo = liveAgentsMd ? analyzeMarkdown(agentsMdRes.text, agentsMdRes.url) : null;
    let mcpMeta = null;
    if (liveMcp) {
      try { mcpMeta = JSON.parse(mcpWellKnownRes.text); } catch { mcpMeta = null; }
    }
    const mcpEndpoint = mcpMeta?.url || mcpMeta?.servers?.[0]?.url || '';
    const mcpTransport = mcpMeta?.transport || mcpMeta?.servers?.[0]?.transport || '';
    const mcpAuth = mcpMeta?.authentication || mcpMeta?.servers?.[0]?.authentication || '';
    const openApiVersionMatch = liveOpenApi?.text.match(/["']?(?:openapi|swagger)["']?\s*:\s*["']?([0-9.]+)/i);

    llmsCheck.intel = [
      {label: 'Checked paths', value: subpathRoot ? `/llms.txt, ${pathSegments[0]}/llms.txt` : '/llms.txt'},
      ...(llmsCandidate ? [
        {label: 'File size', value: `${formatBytes(llmsCandidate.bytes)} (~${estimateTokens(llmsCandidate.bytes).toLocaleString()} tokens)`},
        {label: 'H1 title', value: llmsInfo?.headings.find(h => h.level === 1)?.text || 'Missing'},
        {label: 'Linked pages', value: String(llmsLinkCount)},
      ] : []),
      ...(llmsSampleLinks.length ? [{label: 'Sample index links', value: llmsSampleLinks.join(' · ')}] : []),
      ...(agentLinkHeaders.some(h => h.rel === 'llms-txt') ? [{label: 'HTTP Link header', value: 'rel="llms-txt" advertised'}] : []),
    ];

    llmsFullCheck.intel = [
      {label: 'Checked path', value: llmsFullValid ? llmsFullRes.url : `${origin}/llms-full.txt`},
      ...(llmsFullValid ? [
        {label: 'Payload size', value: `${formatBytes(llmsFullRes.bytes)}${llmsFullRes.truncated ? '+ (capped at 512 KB probe limit)' : ''}`},
        {label: 'Est. context window', value: `~${estimateTokens(llmsFullRes.bytes).toLocaleString()}${llmsFullRes.truncated ? '+' : ''} tokens (~${Math.min(100, Math.round((estimateTokens(llmsFullRes.bytes) / 200000) * 100))}% of 200K window)`},
      ] : [{label: 'Result', value: llmsFullRes ? `HTTP ${llmsFullRes.status}` : 'Not reachable'}]),
    ];

    const allowedAi = robotsParsed ? robotsParsed.allowedAiAgents : aiCrawlers;
    const effectiveBlockedAi = robotsParsed ? aiCrawlers.filter(n => !allowedAi.includes(n)) : [];
    robotsCheck.intel = [
      {label: 'Target path checked', value: robotsTarget},
      {label: 'User-agent: *', value: robotsParsed?.blocksAll ? 'Disallowed' : 'Allowed'},
      {label: 'AI crawlers allowed', value: allowedAi.join(', ') || 'None'},
      ...(effectiveBlockedAi.length ? [{label: 'AI crawlers blocked', value: effectiveBlockedAi.join(', ')}] : []),
      {label: 'Sitemaps in robots.txt', value: robotsParsed?.sitemaps.length ? robotsParsed.sitemaps.join(', ') : 'None listed'},
    ];

    markdownCheck.intel = [
      {label: 'Accept: text/markdown', value: mainIsMarkdown ? 'Direct Markdown URL' : (hasAcceptMarkdown ? `Supported (${formatBytes(acceptMdRes.bytes)})` : 'Returns HTML')},
      {label: '<link rel="alternate">', value: htmlInfo?.alternateMarkdown ? `${htmlInfo.alternateMarkdown} (${hasAlternateMarkdown ? 'valid' : 'invalid'})` : 'Not declared'},
      {label: '.md / index.md route', value: hasDotMd ? `Supported (${new URL((isUsableMarkdown(mdDotRes) ? mdDotRes : mdIndexRes).url).pathname})` : 'Not found'},
      ...(mdTokens > 0 && !mainIsMarkdown ? [{label: 'Agent token savings', value: `${tokenSavingsPct}% smaller than raw HTML (~${mdTokens.toLocaleString()} vs ~${rawTokens.toLocaleString()} tokens)`}] : []),
    ];

    ssrCheck.intel = [
      {label: 'HTTP status', value: `${mainRes.status} (${mainRes.contentType.split(';')[0] || 'unknown'})`},
      {label: 'Detected platform', value: platform},
      {label: 'Initial readable text', value: `${formatBytes(textBytes)} (~${cleanTokens.toLocaleString()} tokens)`},
      ...(htmlInfo ? [{label: 'JS / SPA wall signals', value: (htmlInfo.hasJsWallNoscript || htmlInfo.hasEmptySpaMount) ? 'Detected' : 'None'}] : []),
    ];

    const scriptPctIntel = rawBytes > 0 ? Math.round(((htmlInfo?.scriptBytes || 0) / rawBytes) * 100) : 0;
    noiseCheck.intel = [
      {label: 'Raw response size', value: `${formatBytes(rawBytes)} (~${rawTokens.toLocaleString()} tokens)`},
      {label: 'Readable text', value: `${formatBytes(textBytes)} (${Math.round(signalRatio * 100)}% of HTML)`},
      ...(htmlInfo ? [
        {label: 'Inline <script> bytes', value: `${formatBytes(htmlInfo.scriptBytes)} (${scriptPctIntel}%)`},
        {label: 'Hydration JSON', value: htmlInfo.hydrationBytes ? formatBytes(htmlInfo.hydrationBytes) : '0 B'},
      ] : []),
      ...(mdTokens > 0 && !mainIsMarkdown ? [{label: 'Markdown alternative', value: `${formatBytes(mdBytes)} (~${mdTokens.toLocaleString()} tokens · ${tokenSavingsPct}% saved)`}] : []),
    ];

    setupCheck.intel = [
      {label: 'Pages inspected', value: inspectedPagesLabel},
      {label: 'Install / prerequisite', value: firstTask.installMatch ? `${firstTask.installMatch.path}: ${firstTask.installMatch.snippet}` : (firstTask.prereqMatch ? `${firstTask.prereqMatch.path}: ${firstTask.prereqMatch.snippet}` : 'None found'), ...(firstTask.installMatch ? {kind: 'code'} : {})},
      {label: 'Required credential', value: firstTask.credentialNeed ? `${firstTask.credentialNeed.path}: ${firstTask.credentialNeed.snippet}` : 'None detected'},
      ...(firstTask.credentialNeed ? [{label: 'Where to obtain it', value: firstTask.credentialSource ? `${firstTask.credentialSource.path}: ${firstTask.credentialSource.snippet}` : 'Missing — unexplained credential caps score at 79'}] : []),
    ];

    actionCheck.intel = [
      {label: 'Pages inspected', value: inspectedPagesLabel},
      {label: 'Detected product action', value: firstTask.actionMatch ? `${firstTask.actionMatch.kind} on ${firstTask.actionMatch.path}` : 'None (install, import, and env-var lines earn 0)'},
      ...(firstTask.actionMatch ? [{label: 'Cited snippet', value: firstTask.actionMatch.snippet, kind: 'code'}] : []),
      ...(codeStats.previews.length ? [{label: 'Code blocks found', value: `${codeStats.total} (${codeStats.languages.join(', ') || 'untagged'})`}] : []),
    ];

    resultCheck.intel = [
      {label: 'Pages inspected', value: inspectedPagesLabel},
      {label: 'Expected outcome', value: firstTask.resultMatch ? `${firstTask.resultMatch.kind} on ${firstTask.resultMatch.path}` : 'None found — caps score at 79'},
      ...(firstTask.resultMatch ? [{label: 'Cited snippet', value: firstTask.resultMatch.snippet, kind: 'code'}] : []),
    ];

    recoveryCheck.intel = [
      {label: 'Pages inspected', value: inspectedPagesLabel},
      {label: 'Error + specific fix', value: firstTask.recoveryMatch ? `Found on ${firstTask.recoveryMatch.path}` : 'None found (vague advice earns 0)'},
      ...(firstTask.recoveryMatch ? [{label: 'Cited snippet', value: firstTask.recoveryMatch.snippet}] : []),
    ];

    landmarksCheck.intel = [
      {label: 'Landmarks', value: mainIsMarkdown ? 'Direct Markdown' : [htmlInfo?.hasMain ? '<main>' : null, htmlInfo?.hasArticle ? '<article>' : null].filter(Boolean).join(', ') || 'None'},
      {label: 'H1 heading', value: headings.find(h => h.level === 1)?.text || 'Missing'},
      {label: 'Section outline', value: subHeadings.length ? `${subHeadings.length} H2/H3 (${subHeadings.slice(0, 4).map(h => h.text).join(' · ')})` : 'No H2/H3 headings'},
    ];

    anchorsCheck.intel = [
      {label: 'Anchored H2/H3', value: `${anchoredSubHeadings} of ${subHeadings.length}`},
      ...(missingAnchorHeadings.length ? [{label: 'Headings missing #id', value: missingAnchorHeadings.join(' · ')}] : []),
    ];

    urlsCheck.intel = [
      {label: 'Canonical URL', value: htmlInfo?.canonical || (mainIsMarkdown ? finalUrl : 'Missing')},
      {label: 'Meta description', value: htmlInfo?.description ? htmlInfo.description.slice(0, 120) : 'Missing'},
      {label: 'Sitemap', value: hasSitemap ? `${sitemapPath} (${sitemapUrlCount} <loc> URLs)` : 'Missing or invalid'},
    ];

    openApiCheck.intel = [
      {label: 'Checked paths', value: '/openapi.json, /openapi.yaml, HTML & llms.txt links'},
      ...(liveOpenApi ? [{label: 'Detected spec', value: `${new URL(liveOpenApi.url).pathname}${openApiVersionMatch ? ` (OpenAPI ${openApiVersionMatch[1]})` : ''}`}] : []),
      ...(agentLinkHeaders.some(h => h.rel === 'api-catalog') ? [{label: 'HTTP Link header', value: 'rel="api-catalog" advertised'}] : []),
    ];

    mcpCheck.intel = [
      {label: '.well-known/mcp.json', value: liveMcp ? 'Found (HTTP 200)' : 'Not found'},
      ...(mcpEndpoint ? [{label: 'MCP endpoint', value: mcpEndpoint}] : []),
      ...(mcpTransport || mcpAuth ? [{label: 'Transport / Auth', value: [mcpTransport, mcpAuth ? `auth: ${mcpAuth}` : ''].filter(Boolean).join(' · ')}] : []),
      ...(agentLinkHeaders.some(h => h.rel === 'mcp-server-card') ? [{label: 'HTTP Link header', value: 'rel="mcp-server-card" advertised'}] : []),
    ];

    extrasCheck.intel = [
      {label: '/AGENTS.md', value: liveAgentsMd ? `Found (${formatBytes(agentsMdRes.bytes)}, ${agentsMdInfo?.headings.length || 0} headings)` : 'Not found'},
      {label: 'Public GitHub repo', value: githubLink || 'None linked'},
      ...(agentLinkHeaders.length ? [{label: 'Agent HTTP Link headers', value: agentLinkHeaders.map(h => h.rel).join(', ')}] : []),
    ];

    const categories = [
      {
        id: 'first-task',
        title: 'First real task',
        maxScore: 40,
        checks: [setupCheck, actionCheck, resultCheck, recoveryCheck],
      },
      {
        id: 'markdown',
        title: 'Readable content & low-noise HTML',
        maxScore: 25,
        checks: [ssrCheck, noiseCheck, markdownCheck],
      },
      {
        id: 'structure',
        title: 'Page structure & stable URLs',
        maxScore: 20,
        checks: [landmarksCheck, anchorsCheck, urlsCheck],
      },
      {
        id: 'discovery',
        title: 'Discovery & agent index',
        maxScore: 10,
        checks: [robotsCheck, llmsCheck, llmsFullCheck],
      },
      {
        id: 'extras',
        title: 'Agent extras (MCP, OpenAPI, rules)',
        maxScore: 5,
        checks: [openApiCheck, mcpCheck, extrasCheck],
      },
    ].map(cat => ({
      ...cat,
      score: cat.checks.reduce((sum, c) => sum + c.points, 0),
    }));

    const rawTotal = categories.reduce((sum, cat) => sum + cat.score, 0);

    // Hard score limits:
    // - Unreadable docs cap at 20
    // - Setup without a real product action caps at 49
    // - Action with no expected result OR an unexplained required credential caps at 79
    const unreadable = blocked || (ssrCheck.points === 0 && !validMdResponse);
    let scoreCap = null;
    if (unreadable) {
      scoreCap = {
        limit: 20,
        checkId: 'ssr-content',
        checkIds: ['ssr-content'],
        title: 'Unreadable docs score cap (max 20)',
        category: 'Readable content & low-noise HTML',
        evidence: blocked
          ? `Score capped at 20/100 (down from ${rawTotal}) because plain HTTP requests hit a bot challenge or auth wall on ${finalParsed.pathname}.`
          : `Score capped at 20/100 (down from ${rawTotal}) because ${finalParsed.pathname} has almost no server-rendered text without JavaScript.`,
      };
    } else if (!firstTask.actionMatch) {
      scoreCap = {
        limit: 49,
        checkId: 'task-action',
        checkIds: ['task-action'],
        title: 'No product action score cap (max 49)',
        category: 'First real task',
        evidence: `Score capped at 49/100 (down from ${rawTotal}) because ${inspectedPagesLabel} shows no concrete API request, SDK call, or CLI command.`,
      };
    } else if (!firstTask.resultMatch || firstTask.unexplainedCredential) {
      const reasons = [];
      const capIds = [];
      if (!firstTask.resultMatch) {
        reasons.push(`no expected output for "${firstTask.actionMatch.snippet}" on ${firstTask.actionMatch.path}`);
        capIds.push('task-result');
      }
      if (firstTask.unexplainedCredential) {
        reasons.push(`unexplained required credential ("${firstTask.credentialNeed.snippet}") on ${firstTask.credentialNeed.path}`);
        capIds.push('task-setup');
      }
      scoreCap = {
        limit: 79,
        checkId: capIds[0],
        checkIds: capIds,
        title: !firstTask.resultMatch && firstTask.unexplainedCredential
          ? 'Missing expected result & credential source cap (max 79)'
          : !firstTask.resultMatch
            ? 'No expected result score cap (max 79)'
            : 'Unexplained credential score cap (max 79)',
        category: 'First real task',
        evidence: `Score capped at 79/100 (down from ${rawTotal}) due to ${reasons.join(' and ')}.`,
      };
    }

    const totalScore = scoreCap ? Math.min(rawTotal, scoreCap.limit) : rawTotal;
    const capApplied = Boolean(scoreCap && rawTotal > totalScore);

    const deductions = [];
    if (capApplied) {
      deductions.push({
        id: scoreCap.checkId,
        title: scoreCap.title,
        category: scoreCap.category,
        lostPoints: rawTotal - totalScore,
        points: totalScore,
        maxPoints: rawTotal,
        status: 'fail',
        capped: true,
        capLimit: scoreCap.limit,
        evidence: scoreCap.evidence,
      });
    }
    const checkDeductions = [];
    for (const cat of categories) {
      for (const check of cat.checks) {
        const lostPoints = check.maxPoints - check.points;
        if (lostPoints <= 0) continue;
        checkDeductions.push({
          id: check.id,
          title: check.title,
          category: cat.title,
          lostPoints,
          points: check.points,
          maxPoints: check.maxPoints,
          status: check.status,
          evidence: check.evidence,
        });
      }
    }
    checkDeductions.sort((a, b) => b.lostPoints - a.lostPoints);
    deductions.push(...checkDeductions);

    const topLossesText = deductions
      .slice(0, 3)
      .map(d => `${d.title.toLowerCase()} (-${d.lostPoints})`)
      .join(', ');

    let grade;
    let verdict;
    if (blocked) {
      grade = 'Blocked';
      verdict = 'Plain HTTP requests hit a bot wall or auth gate, so coding agents cannot read these docs.';
    } else if (totalScore >= 85) {
      grade = 'Agent-ready';
      verdict = deductions.length
        ? `Agent-ready (${totalScore}/100) — a developer can follow one real task and verify it worked. Remaining deductions: ${topLossesText}.`
        : 'Every check passed. Coding agents can read the docs, complete a real task, and verify the result.';
    } else if (totalScore >= 65) {
      grade = 'Usable with friction';
      verdict = capApplied
        ? `Capped at ${totalScore}/100: ${scoreCap.evidence}`
        : `Usable by coding agents (${totalScore}/100), held back mainly by ${topLossesText}.`;
    } else if (totalScore >= 40) {
      grade = 'Needs work';
      verdict = capApplied
        ? `Capped at ${totalScore}/100: ${scoreCap.evidence}`
        : `Agents face high friction (${totalScore}/100). Biggest gaps: ${topLossesText}.`;
    } else {
      grade = 'Hostile to agents';
      verdict = capApplied
        ? `Capped at ${totalScore}/100: ${scoreCap.evidence}`
        : `Coding agents will struggle to parse or run anything here (${totalScore}/100). Top blockers: ${topLossesText}.`;
    }

    // Build prioritized fix list from every non-passing check (cap-causing issue always first)
    const fixCatalog = {
      'task-action': {
        impact: 'high',
        title: 'Show one concrete API request, SDK call, or CLI command',
        detail: 'Add a runnable product action (curl/HTTP request, SDK method call, or CLI command). Installing a package, importing it, or setting an environment variable earns zero action points and caps the score at 49.',
      },
      'task-result': {
        impact: 'high',
        title: 'Show the exact expected result for the first task',
        detail: 'Include the JSON response body, terminal output, or created file path produced by that action so a developer or agent can tell whether it worked (missing output caps the score at 79).',
      },
      'task-setup': {
        impact: 'high',
        title: firstTask.unexplainedCredential
          ? 'Explain where to obtain the required API key or token'
          : 'Document prerequisites and credential setup before the first task',
        detail: firstTask.unexplainedCredential
          ? 'Tell the reader exactly which dashboard, settings page, or CLI command creates the credential referenced in the snippet (unexplained credentials cap the score at 79).'
          : 'State runtime prerequisites, the exact install command, and where to get any required credentials.',
      },
      'task-recovery': {
        impact: 'medium',
        title: 'Add a concrete error and specific fix for the first task',
        detail: 'Name a likely failure (for example HTTP 401, 403, or 429) and the exact permission, header, or command that fixes it — generic advice like "check your configuration" earns zero points.',
      },
      'llms-txt': {
        impact: 'low',
        title: 'Publish a real /llms.txt index at the docs root',
        detail: 'Return plain text/markdown (never a 200 HTML soft-404) with an H1 name, a one-line summary, and grouped markdown links to your quickstart, core guides, and API reference.',
        snippet: `# Your Product Docs\n\n> One-sentence summary of what the product does.\n\n## Start here\n- [Quickstart](${origin}/docs/quickstart.md): Install and make your first call\n- [Authentication](${origin}/docs/auth.md): API keys and headers`,
      },
      'markdown-version': {
        impact: 'low',
        title: 'Serve clean Markdown for every docs page',
        detail: 'Support Accept: text/markdown content negotiation or a .md sibling URL for each page, and advertise it with <link rel="alternate" type="text/markdown" href="..."> so agents skip HTML chrome.',
      },
      'ssr-content': {
        impact: 'high',
        title: blocked ? 'Allow unauthenticated GET requests to public docs' : 'Pre-render docs HTML instead of relying on client-side JS',
        detail: blocked
          ? 'Exempt public documentation routes from bot challenges, WAF blocks, and login gates so agent fetchers can read them.'
          : 'Render documentation pages statically or on the server so the full text and code blocks appear in the initial HTTP response.',
      },
      'signal-noise': {
        impact: 'medium',
        title: 'Trim HTML and hydration payload bloat',
        detail: 'Keep inline script/hydration JSON out of docs pages or serve a Markdown route so agents do not burn thousands of tokens on layout chrome.',
      },
      'robots-crawlers': {
        impact: 'medium',
        title: 'Unblock documentation crawlers in /robots.txt',
        detail: 'Allow public docs paths in /robots.txt and point to your /sitemap.xml so agent indexers stay current.',
      },
      'semantic-landmarks': {
        impact: 'medium',
        title: 'Wrap docs content in <main> with a single H1 and clear H2/H3 sections',
        detail: 'Semantic landmarks let HTML-to-Markdown extractors drop navigation and footer noise cleanly.',
      },
      'section-anchors': {
        impact: 'medium',
        title: 'Add stable id attributes to every H2 and H3 heading',
        detail: 'Auto-generate slug IDs on section headings so coding agents can link and cite exact subsections.',
      },
      'stable-urls': {
        impact: 'medium',
        title: 'Add canonical tags, page metadata, and /sitemap.xml',
        detail: 'Use path-based URLs (never #/ hash routes), include <link rel="canonical"> and <meta name="description">, and publish /sitemap.xml.',
      },
      'language-tags': {
        impact: 'low',
        title: 'Tag every code block with its language',
        detail: 'Add language-bash, language-ts, language-python, or fenced info strings so agents distinguish commands from application code.',
      },
      'llms-full': {
        impact: 'low',
        title: 'Generate /llms-full.txt for single-fetch ingestion',
        detail: 'Concatenate your core docs Markdown into /llms-full.txt at build time so agents can pull the full guide in one request.',
      },
      'openapi-spec': {
        impact: 'low',
        title: 'Expose an OpenAPI spec at /openapi.json or /openapi.yaml',
        detail: 'Publish your OpenAPI schema at a stable URL and link it from /llms.txt so agents generate exact API payloads.',
      },
      'mcp-support': {
        impact: 'low',
        title: 'Add a read-only docs MCP server (or document it clearly)',
        detail: 'A hosted docs MCP endpoint lets Cursor and Claude Code search your docs directly inside the editor.',
      },
      'agent-files-repo': {
        impact: 'low',
        title: 'Publish an AGENTS.md or link a public examples repo',
        detail: 'Give coding agents a short AGENTS.md (or starter repo) listing SDK conventions, version pins, and common gotchas.',
      },
    };

    const capCheckIds = new Set(scoreCap ? scoreCap.checkIds : []);
    const impactOrder = {high: 0, medium: 1, low: 2};
    const fixes = [];
    for (const cat of categories) {
      for (const check of cat.checks) {
        if (check.status === 'pass') continue;
        const template = fixCatalog[check.id];
        if (!template) continue;
        const potentialPoints = Math.max(0, check.maxPoints - check.points);
        const isCapCause = capCheckIds.has(check.id);
        fixes.push({
          id: check.id,
          impact: isCapCause ? 'high' : (check.status === 'fail' ? template.impact : (template.impact === 'high' ? 'medium' : 'low')),
          potentialPoints,
          ...(isCapCause ? {capped: true, capLimit: scoreCap.limit} : {}),
          category: cat.title,
          title: template.title,
          detail: template.detail,
          evidence: check.evidence,
          ...(template.snippet ? {snippet: template.snippet} : {}),
        });
      }
    }
    fixes.sort((a, b) => {
      const aCap = a.capped ? 0 : 1;
      const bCap = b.capped ? 0 : 1;
      if (aCap !== bCap) return aCap - bCap;
      return (b.potentialPoints - a.potentialPoints) || (impactOrder[a.impact] - impactOrder[b.impact]);
    });

    const allChecks = categories.flatMap(c => c.checks);
    return json(response, 200, {
      ok: true,
      aiUsed: false,
      url: normalized.url.href,
      finalUrl,
      host: finalParsed.hostname,
      title: htmlInfo?.title || finalParsed.hostname,
      platform,
      checkedAt: new Date(timestamp).toISOString(),
      score: totalScore,
      rawScore: rawTotal,
      scoreCap: scoreCap ? {limit: scoreCap.limit, checkId: scoreCap.checkId, title: scoreCap.title, applied: capApplied} : null,
      grade,
      verdict,
      blocked,
      deductions,
      agentLinkHeaders,
      metrics: {
        rawBytes,
        textBytes,
        signalRatio: Math.round(signalRatio * 100),
        rawTokens,
        cleanTokens,
        markdownBytes: mdBytes,
        markdownTokens: mdTokens,
        tokenSavingsPct,
        checksPassed: allChecks.filter(c => c.status === 'pass').length,
        checksWarned: allChecks.filter(c => c.status === 'warn').length,
        checksFailed: allChecks.filter(c => c.status === 'fail').length,
        codeBlockCount: codeStats.total,
        headingCount: headings.length,
        llmsLinkCount,
      },
      categories,
      fixes,
      probed,
    });
  };
}

export default createDocsCheckHandler();
