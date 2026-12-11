const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');

const source = readFileSync('docs-readiness.js', 'utf8');

function setupTool(respond) {
  const nodes = new Map();
  const requests = [];
  function element(id) {
    if (!nodes.has(id)) {
      nodes.set(id, {
        dataset: {},
        value: '',
        textContent: '',
        innerHTML: '',
        hidden: true,
        disabled: false,
        addEventListener(type, fn) { this[type] = fn; },
        setAttribute(k, v) { this[k] = v; },
        removeAttribute(k) { delete this[k]; },
        focus() { this.focused = true; },
        scrollIntoView() {},
        querySelectorAll() { return []; },
      });
    }
    return nodes.get(id);
  }
  runInNewContext(source, {
    URL,
    setTimeout,
    document: {getElementById: element, querySelector: element},
    navigator: {clipboard: {async writeText(text) { this.copied = text; }}},
    async fetch(url, options) {
      requests.push({url, options});
      const payload = await respond(url, options);
      return {ok: payload.ok !== false, json: async () => payload};
    },
  });
  async function submit(value) {
    element('docs-url').value = value;
    element('docs-form').submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
  }
  return {element, requests, submit};
}

test('example audit is opt-in, makes zero network calls, and rejects local URLs client-side', async () => {
  const {element, requests, submit} = setupTool();
  assert.equal(element('results').hidden, true);
  await submit('http://localhost:3000/docs');
  assert.equal(element('status').dataset.kind, 'error');
  assert.equal(requests.length, 0);

  element('example').click();
  assert.equal(element('results').hidden, false);
  assert.equal(element('report-label').textContent, 'Example audit');
  assert.match(element('score-badge').innerHTML, /49/);
  assert.match(element('report-note').textContent, /0 AI tokens/);
  assert.match(element('score-breakdown').innerHTML, /Why 49\/100/);
  assert.match(element('pane-scorecard').innerHTML, /Inspect data/);
  assert.match(element('pane-fixes').innerHTML, /Caps at 49/);
  assert.match(element('pane-fixes').innerHTML, /\+14 pts/);
  assert.equal(requests.length, 0);
});

test('renders live API responses safely without allowing markup injection', async () => {
  const {element, requests, submit} = setupTool(async () => ({
    ok: true,
    url: 'https://docs.example.com/',
    finalUrl: 'https://docs.example.com/',
    host: 'docs.example.com',
    title: 'Docs <img src=x onerror=alert(1)>',
    score: 76,
    grade: 'Usable with friction',
    verdict: 'Needs <script>alert(1)</script> markdown.',
    blocked: false,
    metrics: {rawBytes: 12000, textBytes: 4000, signalRatio: 33, rawTokens: 3000, cleanTokens: 1000, checksPassed: 10, checksWarned: 3, checksFailed: 2, codeBlockCount: 2, headingCount: 5, llmsLinkCount: 8},
    categories: [{id: 'discovery', title: 'Discovery', score: 20, maxScore: 25, checks: [{id: 'llms-txt', title: 'llms.txt', status: 'pass', points: 14, maxPoints: 14, evidence: 'Found <b>llms.txt</b>', why: 'Helps agents'}]}],
    fixes: [{id: 'markdown-version', impact: 'high', category: 'Markdown', title: 'Serve Markdown', detail: 'Add .md', evidence: 'Missing .md'}],
    probed: [{label: 'Submitted page', url: 'javascript:alert(1)', status: 200, contentType: 'text/html', bytes: 12000, outcome: 'ok'}],
  }));

  await submit('docs.example.com');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/api/docs-check');
  assert.equal(element('results').hidden, false);
  assert.doesNotMatch(element('pane-scorecard').innerHTML, /<b>/);
  assert.doesNotMatch(element('pane-probed').innerHTML, /href="javascript:/);
});

test('slow live response cannot overwrite a subsequently clicked example', async () => {
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const {element, submit} = setupTool(() => pending);
  await submit('https://docs.slow.example/');
  element('example').click();
  finish({
    ok: true, url: 'https://docs.slow.example/', finalUrl: 'https://docs.slow.example/',
    host: 'docs.slow.example', title: 'Slow Docs', score: 10, grade: 'Hostile to agents',
    verdict: 'Slow', blocked: false, metrics: {rawBytes: 10, textBytes: 1, signalRatio: 10, rawTokens: 3, cleanTokens: 1, checksPassed: 0, checksWarned: 0, checksFailed: 1, codeBlockCount: 0, headingCount: 0, llmsLinkCount: 0},
    categories: [], fixes: [], probed: [],
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element('report-label').textContent, 'Example audit');
});
