const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync('release-brief.js', 'utf8');

function tool(respond) {
  const nodes = new Map();
  const requests = [];
  function element(id) {
    if (!nodes.has(id)) nodes.set(id, {
      dataset:{}, value:'', hidden:true,
      addEventListener(type, fn) { this[type] = fn; },
      setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() {},
      querySelectorAll() { return []; }
    });
    return nodes.get(id);
  }
  runInNewContext(source, {
    URL, AbortSignal,
    document:{getElementById:element, querySelector:element},
    async fetch(url, options) {
      requests.push({url, options});
      return {ok:true, json:async () => respond(url)};
    }
  });
  async function submit(value) {
    element('github-url').value = value;
    element('github-form').submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
  }
  return {element, requests, submit};
}

test('the example is opt-in and invalid links never reach GitHub', async () => {
  const {element, requests, submit} = tool();
  assert.equal(element('github-url').value, '');
  await submit('https://github.com.example.org/org/project');
  assert.equal(element('status').dataset.kind, 'error');
  element('example').click();
  assert.equal(element('report-title').textContent, 'OpenCode 2.5.0');
  assert.equal(element('results').hidden, false);
  assert.equal(requests.length, 0);
});

test('release tags are encoded and the brief links back to the release', async () => {
  const url = 'https://github.com/org/project/releases/tag/sdk/v2';
  const {element, requests, submit} = tool(() => ({
    name:'SDK v2', tag_name:'sdk/v2', html_url:url, body:'- Add streaming support to the SDK'
  }));
  await submit(url);
  assert.equal(requests[0].url, 'https://api.github.com/repos/org/project/releases/tags/sdk%2Fv2');
  assert.equal(requests[0].options.credentials, 'omit');
  assert.equal(element('report-title').textContent, 'SDK v2');
  assert.ok(element('pane-sources').innerHTML.includes(url));
  assert.match(element('pane-brief').innerHTML, /streaming support/);
});

test('a pull request is distinguished from a release and untrusted titles cannot inject markup', async () => {
  const {element, submit} = tool(url => url.includes('/files?') ? [{filename:'docs/setup.md'}] : {
    title:'Add CLI support <img src=x onerror=alert(1)>', state:'open',
    html_url:'https://github.com/org/project/pull/7', changed_files:1
  });
  await submit('https://github.com/org/project/pull/7');
  assert.match(element('report-meta').innerHTML, /Open, not shipped/);
  assert.match(element('pane-plan').innerHTML, /docs\/setup.md/);
  assert.doesNotMatch(element('pane-brief').innerHTML, /<img/);
});

test('a slow repository lookup cannot overwrite a subsequently selected example', async () => {
  let finish;
  const release = new Promise(resolve => { finish = resolve; });
  const {element, submit} = tool(url => url.includes('/search/') ? {items:[]} : release);
  await submit('org/project');
  element('example').click();
  finish({name:'Older request', tag_name:'v1', html_url:'https://github.com/org/project/releases/tag/v1'});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element('report-title').textContent, 'OpenCode 2.5.0');
});
