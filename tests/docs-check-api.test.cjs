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

test('rejects branded 404 pages with 422 instead of grading them as docs', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const branded404 = `<!doctype html><html><head><title>404 Not Found</title></head><body><main><h1>Page not found</h1><p>${'Sorry, this documentation page does not exist. '.repeat(25)}</p></main></body></html>`;
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async () => fakeResponse(branded404, {status: 404, contentType: 'text/html'}),
  });
  const res = mockRes();
  await handler(mockReq({url: 'https://docs.missing.example/nope'}), res);
  assert.equal(res.statusCode, 422);
  assert.match(res.json().error, /HTTP 404/);
});

test('does not misclassify a readable troubleshooting guide mentioning checking your browser as blocked', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const guideHtml = `<!doctype html><html><head><title>Troubleshooting Proxy Errors</title></head><body><main><h1>Troubleshooting Proxy Errors</h1><p>If users report a "Checking your browser" screen from a corporate proxy, verify your TLS settings. ${'Detailed remediation guidance for enterprise proxies and allowlists. '.repeat(35)}</p><h2 id="steps">Steps</h2><pre><code class="language-bash">curl -I https://api.example.com/health</code></pre></main></body></html>`;
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      if (url === 'https://docs.guide.example/troubleshooting') return fakeResponse(guideHtml);
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });
  const res = mockRes();
  await handler(mockReq({url: 'https://docs.guide.example/troubleshooting'}), res);
  assert.equal(res.statusCode, 200);
  const data = res.json();
  assert.equal(data.blocked, false);
  const ssr = data.categories[1].checks.find(c => c.id === 'ssr-content');
  assert.equal(ssr.status, 'pass');
});

test('handles robots.txt group scoping, wildcards, and $ end-anchors accurately', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const robotsTxt = [
    'User-agent: *',
    '# Allow docs except PDF downloads',
    'Disallow: /docs/*.pdf$',
    'Disallow: /docs/exact$',
    'User-agent: GPTBot',
    'Disallow: /private/',
    'User-agent: ClaudeBot',
    '# comment between agent and rule',
    'Disallow: /docs/',
  ].join('\n');
  const docsHtml = `<!doctype html><html><head><title>Docs</title></head><body><main><h1>Docs</h1><p>${'Readable guide text. '.repeat(40)}</p></main></body></html>`;
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      if (url === 'https://docs.robots.example/robots.txt') return fakeResponse(robotsTxt, {contentType: 'text/plain'});
      if (url === 'https://docs.robots.example/docs/intro') return fakeResponse(docsHtml);
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });
  const res = mockRes();
  await handler(mockReq({url: 'https://docs.robots.example/docs/intro'}), res);
  const data = res.json();
  const robots = data.categories[0].checks.find(c => c.id === 'robots-crawlers');
  assert.equal(robots.status, 'warn');
  assert.match(robots.evidence, /ClaudeBot/);
  assert.doesNotMatch(robots.evidence, /GPTBot/);
});

test('probes index.md fallback for trailing-slash docs and preserves Quickstart query params', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const docsHtml = `<!doctype html><html><head><title>Docs</title></head><body><main><h1>Docs</h1><p>${'Readable guide text. '.repeat(30)}</p><a href="/quickstart?version=2">Quickstart v2</a></main></body></html>`;
  const indexMd = '# Docs\n\n## Overview\n\nClean markdown served at index.md with enough content to pass the length threshold easily.\n\n## Next\n\nSee the [Quickstart](/quickstart?version=2).\n';
  const qsV2 = '<!doctype html><html><body><main><h1>Quickstart v2</h1><pre><code class="language-bash">npm install acme-v2</code></pre><pre><code class="language-js">import {v2} from "acme-v2";\nv2.run();</code></pre></main></body></html>';
  const seenUrls = [];
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      seenUrls.push(url);
      if (url === 'https://docs.idx.example/guide/') return fakeResponse(docsHtml);
      if (url === 'https://docs.idx.example/guide/index.md') return fakeResponse(indexMd, {contentType: 'text/markdown'});
      if (url === 'https://docs.idx.example/quickstart?version=2') return fakeResponse(qsV2);
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });
  const res = mockRes();
  await handler(mockReq({url: 'https://docs.idx.example/guide/'}), res);
  const data = res.json();
  const mdCheck = data.categories[1].checks.find(c => c.id === 'markdown-version');
  assert.equal(mdCheck.status, 'pass');
  assert.match(mdCheck.evidence, /index\.md/);
  assert.ok(seenUrls.includes('https://docs.idx.example/quickstart?version=2'));
  assert.equal(data.metrics.codeBlockCount, 2);
});

test('parses tilde fences, ignores code comments as headings, and follows links on direct Markdown pages', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const directMd = [
    '# Direct Guide',
    '',
    'See the [Quickstart](./quickstart.md) and our [GitHub repo](https://github.com/acme/sdk).',
    '',
    '## Overview',
    '',
    '## Usage',
  ].join('\n');
  const qsMd = [
    '# Quickstart',
    '',
    '~~~bash',
    '# Install the CLI',
    '# Not a markdown heading',
    'npm install acme-cli',
    '~~~',
    '',
    '```python',
    '# Run an API call',
    'from acme import Client',
    'Client().run()',
    '```',
  ].join('\n');
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      if (url === 'https://docs.md.example/guide.md') return fakeResponse(directMd, {contentType: 'text/markdown'});
      if (url === 'https://docs.md.example/quickstart.md') return fakeResponse(qsMd, {contentType: 'text/markdown'});
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });
  const res = mockRes();
  await handler(mockReq({url: 'https://docs.md.example/guide.md'}), res);
  const data = res.json();
  assert.equal(data.metrics.codeBlockCount, 2);
  const repoCheck = data.categories[4].checks.find(c => c.id === 'agent-files-repo');
  assert.equal(repoCheck.status, 'warn');
  assert.match(repoCheck.evidence, /GitHub/i);

  // Direct quickstart page should have only 1 H1 (not the # comments inside code fences)
  const res2 = mockRes();
  await handler(mockReq({url: 'https://docs.md.example/quickstart.md'}), res2);
  const data2 = res2.json();
  assert.equal(data2.metrics.headingCount, 1);
  assert.equal(data2.metrics.codeBlockCount, 2);
});

test('counts indented code fences nested in Markdown lists and respects query strings for robots.txt $ rules', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const listMd = [
    '# Setup',
    '',
    '1. Install the CLI:',
    '',
    '    ```bash',
    '    npm install nested-cli',
    '    ```',
    '',
    '2. Run the API call:',
    '',
    '    ```js',
    '    import {run} from "nested-cli";',
    '    run();',
    '    ```',
  ].join('\n');
  const robotsTxt = 'User-agent: *\nDisallow: /docs$\n';
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      if (url === 'https://docs.nested.example/robots.txt') return fakeResponse(robotsTxt, {contentType: 'text/plain'});
      if (url === 'https://docs.nested.example/docs?lang=en') return fakeResponse(listMd, {contentType: 'text/markdown'});
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });
  const res = mockRes();
  await handler(mockReq({url: 'https://docs.nested.example/docs?lang=en'}), res);
  assert.equal(res.statusCode, 200);
  const data = res.json();
  assert.equal(data.metrics.codeBlockCount, 2);
  const robots = data.categories[0].checks.find(c => c.id === 'robots-crawlers');
  assert.equal(robots.status, 'pass');
});

test('closes quoted code fences when blockquote ends and ignores 4-space-indented literal fences inside top-level code blocks', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const quotedMd = [
    '# Quoted Guide',
    '',
    '> ```bash',
    '> echo hello',
    '',
    '## Next Steps',
    '',
    'Follow the [Quickstart](./quickstart.md).',
  ].join('\n');
  const literalFenceMd = [
    '# Markdown Example',
    '',
    '```markdown',
    'Example fence inside code:',
    '    ```',
    'still inside the outer block',
    '```',
    '',
    '## After Code',
    '',
    'See our [GitHub repo](https://github.com/acme/literal).',
  ].join('\n');
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url) => {
      if (url === 'https://docs.fence.example/quoted.md') return fakeResponse(quotedMd, {contentType: 'text/markdown'});
      if (url === 'https://docs.fence.example/literal.md') return fakeResponse(literalFenceMd, {contentType: 'text/markdown'});
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });

  const res1 = mockRes();
  await handler(mockReq({url: 'https://docs.fence.example/quoted.md'}), res1);
  assert.equal(res1.json().metrics.headingCount, 2);

  const res2 = mockRes();
  await handler(mockReq({url: 'https://docs.fence.example/literal.md'}), res2);
  const data2 = res2.json();
  assert.equal(data2.metrics.headingCount, 2);
  assert.equal(data2.metrics.codeBlockCount, 1);
  const repoCheck = data2.categories[4].checks.find(c => c.id === 'agent-files-repo');
  assert.equal(repoCheck.status, 'warn');
  assert.match(repoCheck.evidence, /GitHub/i);
});

test('returns platform, deductions, per-check intel, agent Link headers, and fair Markdown noise partial credit', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const noisyHtml = `<!doctype html><html><head><title>Hyperlane-style Docs</title><meta name="description" content="Mintlify docs"><link rel="canonical" href="https://docs.mint.example/"><link rel="alternate" type="text/markdown" href="/index.md"><script>window.__MINTLIFY__="${'x'.repeat(25000)}";</script></head><body><main><h1>Introduction</h1><p>Welcome to Mintlify docs for agents.</p><pre language="text"><code language="text">cli init</code></pre><h2 id="start">Start</h2><h2>Unanchored</h2></main></body></html>`;
  const cleanMd = '# Introduction\n\nWelcome to Mintlify docs for agents.\n\n```bash\nnpm install my-sdk\n```\n\n```ts\nimport { client } from "my-sdk";\nclient.run();\n```\n';
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url, opts) => {
      if (url === 'https://docs.mint.example/' && /^text\/markdown/i.test(opts?.headers?.Accept || opts?.headers?.accept || '')) {
        return {
          ok: true,
          status: 200,
          headers: new Map([
            ['content-type', 'text/markdown; charset=utf-8'],
            ['link', '<https://docs.mint.example/llms.txt>; rel="llms-txt", <https://docs.mint.example/style.css>; rel="preload"'],
          ]),
          text: async () => cleanMd,
        };
      }
      if (url === 'https://docs.mint.example/') return fakeResponse(noisyHtml);
      if (url === 'https://docs.mint.example/index.md') return fakeResponse(cleanMd, {contentType: 'text/markdown'});
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });

  const res = mockRes();
  await handler(mockReq({url: 'https://docs.mint.example/'}), res);
  assert.equal(res.statusCode, 200);
  const data = res.json();
  assert.equal(data.aiUsed, false);
  assert.equal(data.platform, 'Mintlify');
  assert.equal(data.agentLinkHeaders.length, 1);
  assert.equal(data.agentLinkHeaders[0].rel, 'llms-txt');
  assert.ok(data.metrics.markdownTokens > 0);
  assert.ok(data.metrics.tokenSavingsPct >= 90);
  const noise = data.categories[1].checks.find(c => c.id === 'signal-noise');
  assert.equal(noise.status, 'pass');
  assert.equal(noise.points, 6);
  assert.ok(Array.isArray(noise.intel) && noise.intel.length >= 3);
  assert.ok(Array.isArray(data.deductions) && data.deductions.length > 0);
  assert.ok(data.deductions[0].lostPoints >= data.deductions[data.deductions.length - 1].lostPoints);
  assert.ok(data.fixes.every(f => typeof f.potentialPoints === 'number'));
  for (const cat of data.categories) {
    for (const check of cat.checks) {
      for (const item of check.intel || []) {
        assert.doesNotMatch(String(item.value), /\b(?:undefined|NaN)\b/);
      }
    }
  }
});

test('follows robots.txt Sitemap fallback and subpath llms-full.txt', async () => {
  const {createDocsCheckHandler} = await loadApi();
  const handler = createDocsCheckHandler({
    lookup: async () => [{address: '93.184.216.34'}],
    fetch: async (url, opts) => {
      const accept = String(opts?.headers?.Accept || opts?.headers?.accept || '');
      if (url === 'https://docs.sub.example/docs/overview' && accept.includes('text/markdown')) {
        return fakeResponse('# Overview\n\n## Install\n\n```bash\nnpm install sub-sdk\n```\n\n## Usage\n\n```ts\nimport {run} from "sub-sdk";\nawait run();\n```\n', {contentType: 'text/markdown'});
      }
      if (url === 'https://docs.sub.example/docs/overview') {
        return fakeResponse('<!doctype html><html><head><title>Sub Docs</title><meta name="description" content="Docs"><link rel="canonical" href="https://docs.sub.example/docs/overview"></head><body><main><h1>Overview</h1><h2>Install</h2><h2>Usage</h2></main></body></html>');
      }
      if (url === 'https://docs.sub.example/docs/llms.txt') {
        return fakeResponse('# Sub Docs\n- [Overview](https://docs.sub.example/docs/overview.md)\n', {contentType: 'text/plain'});
      }
      if (url === 'https://docs.sub.example/docs/llms-full.txt') {
        return fakeResponse('# Sub Docs Full\n\n' + 'Documentation paragraph content. '.repeat(30), {contentType: 'text/plain'});
      }
      if (url === 'https://docs.sub.example/robots.txt') {
        return fakeResponse('User-agent: *\nAllow: /\nSitemap: https://docs.sub.example/sitemap-index.xml\n', {contentType: 'text/plain'});
      }
      if (url === 'https://docs.sub.example/sitemap-index.xml') {
        return fakeResponse('<sitemapindex><sitemap><loc>https://docs.sub.example/sitemap-0.xml</loc></sitemap></sitemapindex>', {contentType: 'application/xml'});
      }
      return fakeResponse('Not found', {status: 404, contentType: 'text/plain'});
    },
  });

  const res = mockRes();
  await handler(mockReq({url: 'https://docs.sub.example/docs/overview'}), res);
  assert.equal(res.statusCode, 200);
  const data = res.json();
  const llmsFull = data.categories[0].checks.find(c => c.id === 'llms-full');
  const stableUrls = data.categories[3].checks.find(c => c.id === 'stable-urls');
  const anchors = data.categories[3].checks.find(c => c.id === 'section-anchors');
  assert.equal(llmsFull.status, 'pass');
  assert.match(llmsFull.evidence, /\/docs\/llms-full\.txt/);
  assert.equal(stableUrls.status, 'pass');
  assert.match(stableUrls.evidence, /\/sitemap-index\.xml/);
  assert.equal(anchors.status, 'pass');
});
