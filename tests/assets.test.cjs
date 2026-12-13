const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');

test('every generated page versions its stylesheets, scripts, brand images and icons with their current contents', () => {
  for (const page of ['index.html','work/index.html','work/release-brief/index.html','writing/index.html','work-with-us/index.html','work/docs-readiness/index.html']) {
    const html = readFileSync(page, 'utf8');
    const assets = [...html.matchAll(/(?:src|href)="\/([^"?#]+\.(?:css|js|png|svg|ico))\?v=([a-f0-9]{12})"/g)];
    const tool = page.match(/^work\/(release-brief|docs-readiness)\//)?.[1];
    const routeAssets = tool ? [`${tool}.css`, `${tool}.js`] : ['navigation.js'];
    for (const name of ['release-brief', 'docs-readiness']) {
      assert.equal(assets.some(([, path]) => path === `${name}.js`), name === tool);
    }
    for (const required of ['styles.css','gallery.js',...routeAssets,'motion.js','assets/logos/push-to-prod-wordmark.png','assets/logos/push-to-prod-wordmark-light.png','favicon.svg','favicon.ico','favicon-16x16.png','favicon-32x32.png','apple-touch-icon.png']) {
      assert.ok(assets.some(([, path]) => path === required), `${page}: missing versioned ${required}`);
    }
    assert.doesNotMatch(html, /(?:src|href)="\/[^"?#]+\.(?:css|js)"/);
    for (const [, path, version] of assets) {
      const expected = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 12);
      assert.equal(version, expected, `${page}: stale cache version for ${path}`);
    }
  }
});

test('the PNG favicon fallbacks and touch icon have the advertised dimensions', () => {
  for (const [name, size] of [['favicon-16x16.png', 16], ['favicon-32x32.png', 32], ['apple-touch-icon.png', 180]]) {
    const png = readFileSync(name);
    assert.equal(png.toString('ascii', 12, 16), 'IHDR', name);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], name);
  }
});

test('the shared home link exposes the studio name and a logo for each theme', () => {
  for (const page of ['index.html','work/index.html','work/release-brief/index.html','writing/index.html','work-with-us/index.html','work/docs-readiness/index.html']) {
    const html = readFileSync(page, 'utf8');
    const [, wordmark] = html.match(/<a class="name" href="\/" aria-label="Push to Prod Studio — Home">([^]*?)<\/a>/);
    assert.match(wordmark, /class="brand-wordmark brand-wordmark-light" src="\/assets\/logos\/push-to-prod-wordmark\.png\?/);
    assert.match(wordmark, /class="brand-wordmark brand-wordmark-dark" src="\/assets\/logos\/push-to-prod-wordmark-light\.png\?/);
  }
});

test('every generated page credits Push to Prod Studio in its footer', () => {
  const year = new Date().getUTCFullYear();
  for (const page of ['index.html','work/index.html','work/release-brief/index.html','writing/index.html','work-with-us/index.html','work/docs-readiness/index.html']) {
    const html = readFileSync(page, 'utf8');
    assert.ok(html.includes(`<p class="footer-credit">© ${year} Push to Prod Studio</p>`), page);
  }
});
