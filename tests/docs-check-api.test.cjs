const {test} = require('node:test');
const assert = require('node:assert/strict');

async function loadApi() {
  return await import('../api/docs-check.mjs');
}

function mockRes() {
  const headers = {};
  let raw = '';
  return {
    statusCode: 200,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    end(chunk = '') { raw += chunk; },
    get headers() { return headers; },
    json() { return JSON.parse(raw); },
  };
}

function mockReq(body, {method = 'POST', headers = {}, ip = '203.0.113.10'} = {}) {
  return {
    method,
    headers: {'content-type': 'application/json', ...headers},
    body,
    socket: {remoteAddress: ip},
  };
}

function fakeResponse(text, {status = 200, contentType = 'text/html; charset=utf-8', location = null} = {}) {
  const map = new Map([['content-type', contentType]]);
  if (location) map.set('location', location);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {get: k => map.get(k.toLowerCase()) || null},
    async text() { return text; },
  };
}

test('rejects localhost, private IPs, and DNS rebinding to loopback', async () => {
  const {createDocsCheckHandler, isPrivateIp} = await loadApi();
  assert.equal(isPrivateIp('127.0.0.1'), true);
  assert.equal(isPrivateIp('10.0.0.5'), true);
  assert.equal(isPrivateIp('169.254.169.254'), true);
  assert.equal(isPrivateIp('172.16.0.1'), true);
  assert.equal(isPrivateIp('192.168.1.1'), true);
  assert.equal(isPrivateIp('::1'), true);
  assert.equal(isPrivateIp('fe80::1'), true);
  assert.equal(isPrivateIp('93.184.216.34'), false);

  let fetched = 0;
  const handler = createDocsCheckHandler({
    fetch: async () => { fetched++; return fakeResponse('ok'); },
    lookup: async (host) => host === 'rebind.example.com' ? [{address: '127.0.0.1'}] : [{address: '93.184.216.34'}],
  });

  for (const bad of ['http://localhost:3000', 'http://127.0.0.1/docs', 'http://169.254.169.254/latest', 'ftp://docs.example.com']) {
    const res = mockRes();
    await handler(mockReq({url: bad}), res);
    assert.equal(res.statusCode, 400);
  }
  const rebindRes = mockRes();
  await handler(mockReq({url: 'https://rebind.example.com/docs'}), rebindRes);
  assert.equal(rebindRes.statusCode, 422);
  assert.equal(fetched, 0);
});

test('blocks redirects to private addresses', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const handler = createDocsCheckHandler({
    lookup: async (host) => host === 'docs.example.com' ? [{address: '93.184.216.34'}] : [{address: '10.0.0.1'}],
    fetch: async () => fakeResponse('', {status: 302, location: 'http://169.254.169.254/latest/meta-data/'}),
  });
  const res = mockRes();
  await handler(mockReq({url: 'https://docs.example.com/start'}), res);
  assert.equal(res.statusCode, 422);
  assert.match(res.json().error, /private or local/i);
});

test('scores an agent-ready docs site high across all five categories', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const goodHtml = `<!doctype html><html><head>
    <title>Quickstart — GoodDocs</title>
    <meta name="description" content="Install and call GoodDocs in two minutes.">
    <link rel="canonical" href="https://docs.good.example/quickstart">
    <link rel="alternate" type="text/markdown" href="https://docs.good.example/quickstart.md">
  </head><body><main>
    <h1>Quickstart</h1>
    <p>${'Install the SDK and make your first authenticated request in under a minute. '.repeat(15)}</p>
    <h2 id="install">Install</h2>
    <pre><code class="language-bash">npm install @good/sdk</code></pre>
    <h2 id="first-call">First call</h2>
    <pre><code class="language-ts">import { Client } from '@good/sdk';\nconst client = new Client({ apiKey: process.env.API_KEY });\nawait client.ping();</code></pre>
    <p>See our <a href="https://github.com/good/sdk">GitHub repo</a> and MCP server docs.</p>
  </main></body></html>`;

  const goodMd = `# Quickstart\n\n## Install\n\`\`\`bash\nnpm install @good/sdk\n\`\`\`\n\n## First call\n\`\`\`ts\nimport { Client } from '@good/sdk';\nconst client = new Client({ apiKey: process.env.API_KEY });\nawait client.ping();\n\`\`\`\n`;
  const llms = `# GoodDocs\n\n> Developer docs.\n\n- [Quickstart](https://docs.good.example/quickstart.md)\n- [Auth](https://docs.good.example/auth.md)\n- [API](https://docs.good.example/api.md)\n- [SDK](https://docs.good.example/sdk.md)\n- [MCP](https://docs.good.example/mcp.md)\n`;

  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url, opts) => {
      if (url === 'https://docs.good.example/quickstart' && /text\/markdown/.test(opts.headers.Accept)) {
        return fakeResponse(goodMd, {contentType: 'text/markdown; charset=utf-8'});
      }
      if (url === 'https://docs.good.example/quickstart') return fakeResponse(goodHtml);
      if (url === 'https://docs.good.example/quickstart.md') return fakeResponse(goodMd, {contentType: 'text/markdown'});
      if (url === 'https://docs.good.example/llms.txt') return fakeResponse(llms, {contentType: 'text/plain'});
      if (url === 'https://docs.good.example/llms-full.txt') return fakeResponse('# Full docs\n' + 'content '.repeat(120), {contentType: 'text/plain'});
      if (url === 'https://docs.good.example/robots.txt') return fakeResponse('User-agent: *\nAllow: /\nSitemap: https://docs.good.example/sitemap.xml\n', {contentType: 'text/plain'});
      if (url === 'https://docs.good.example/sitemap.xml') return fakeResponse('<urlset><url><loc>https://docs.good.example/quickstart</loc></url></urlset>', {contentType: 'application/xml'});
      if (url === 'https://docs.good.example/openapi.json') return fakeResponse('{"openapi":"3.1.0","info":{"title":"Good"}}', {contentType: 'application/json'});
      if (url === 'https://docs.good.example/.well-known/mcp.json') return fakeResponse('{"name":"good-docs"}', {contentType: 'application/json'});
      if (url === 'https://docs.good.example/AGENTS.md') return fakeResponse('# Agent rules\nAlways use v2 endpoints and pin SDK versions.', {contentType: 'text/markdown'});
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });

  const res = mockRes();
  await handler(mockReq({url: 'https://docs.good.example/quickstart'}), res);
  assert.equal(res.statusCode, 200);
  const data = res.json();
  assert.equal(data.ok, true);
  assert.equal(data.score, 100);
  assert.equal(data.grade, 'Agent-ready');
  assert.equal(data.fixes.length, 0);
});

test('catches soft-404 llms.txt, JS-only SPA shells, and blocked AI crawlers aggressively', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const spaShell = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div><noscript>Please enable JavaScript to view docs.</noscript><script>var data = "${'x'.repeat(80000)}";</script></body></html>`;

  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      if (url === 'https://spa.example.com/robots.txt') {
        return fakeResponse('User-agent: ClaudeBot\nDisallow: /\nUser-agent: GPTBot\nDisallow: /\n', {contentType: 'text/plain'});
      }
      if (url === 'https://spa.example.com/llms.txt') {
        return fakeResponse(spaShell, {status: 200, contentType: 'text/html'});
      }
      if (url === 'https://spa.example.com/docs') return fakeResponse(spaShell);
      return fakeResponse(spaShell, {status: 404, contentType: 'text/html'});
    },
  });

  const res = mockRes();
  await handler(mockReq({url: 'https://spa.example.com/docs'}), res);
  assert.equal(res.statusCode, 200);
  const data = res.json();
  assert.ok(data.score < 20, `Expected harsh score for JS shell, got ${data.score}`);
  assert.equal(data.grade, 'Hostile to agents');
  const llms = data.categories[0].checks.find(c => c.id === 'llms-txt');
  assert.equal(llms.status, 'fail');
  assert.match(llms.evidence, /soft 404/i);
  const robots = data.categories[0].checks.find(c => c.id === 'robots-crawlers');
  assert.equal(robots.status, 'warn');
  assert.match(robots.evidence, /ClaudeBot/);
  assert.match(robots.evidence, /GPTBot/);
  assert.ok(data.fixes.some(f => f.id === 'llms-txt' && f.impact === 'high'));
  assert.ok(data.fixes.some(f => f.id === 'ssr-content' && f.impact === 'high'));
});

test('follows a linked Quickstart page when the entry page has no code blocks', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const homeHtml = `<!doctype html><html><head><title>Docs Home</title><meta name="description" content="Docs"><link rel="canonical" href="https://docs.hop.example/"></head><body><main><h1>Docs</h1><p>${'Welcome to our developer platform documentation. '.repeat(20)}</p><h2 id="start">Start</h2><a href="/quickstart">Quickstart guide</a><h2 id="more">More</h2></main></body></html>`;
  const qsHtml = `<!doctype html><html><body><main><h1>Quickstart</h1><pre><code class="language-bash">pip install hop-sdk</code></pre><pre><code class="language-python">from hop import Client\nClient().run()</code></pre></main></body></html>`;

  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      if (url === 'https://docs.hop.example/') return fakeResponse(homeHtml);
      if (url === 'https://docs.hop.example/quickstart') return fakeResponse(qsHtml);
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });

  const res = mockRes();
  await handler(mockReq({url: 'https://docs.hop.example/'}), res);
  const data = res.json();
  const codeCheck = data.categories.find(c => c.id === 'quickstart').checks.find(c => c.id === 'code-examples');
  assert.equal(codeCheck.status, 'warn');
  assert.match(codeCheck.evidence, /\/quickstart/);
  assert.equal(data.metrics.codeBlockCount, 2);
});
