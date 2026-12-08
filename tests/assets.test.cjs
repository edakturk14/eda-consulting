const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');

test('every generated page versions its stylesheets, scripts, brand images and icons with their current contents', () => {
  for (const page of ['index.html','work/index.html','writing/index.html','work-with-me/index.html','experience/index.html']) {
    const html = readFileSync(page, 'utf8');
    const assets = [...html.matchAll(/(?:src|href)="\/([^"?#]+\.(?:css|js|png|svg|ico))\?v=([a-f0-9]{12})"/g)];
    for (const required of ['styles.css','gallery.js','navigation.js','motion.js','assets/logos/push-to-prod-wordmark.png','assets/logos/push-to-prod-wordmark-light.png','favicon.svg','favicon.ico','apple-touch-icon.png']) {
      assert.ok(assets.some(([, path]) => path === required), `${page}: missing versioned ${required}`);
    }
    assert.doesNotMatch(html, /(?:src|href)="\/[^"?#]+\.(?:css|js)"/);
    for (const [, path, version] of assets) {
      const expected = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 12);
      assert.equal(version, expected, `${page}: stale cache version for ${path}`);
    }
  }
});

test('the shared home link exposes the studio name and a logo for each theme', () => {
  for (const page of ['index.html','work/index.html','writing/index.html','work-with-me/index.html','experience/index.html']) {
    const html = readFileSync(page, 'utf8');
    const [, wordmark] = html.match(/<a class="name" href="\/" aria-label="Push to Prod Studio — Home">([^]*?)<\/a>/);
    assert.match(wordmark, /class="brand-wordmark brand-wordmark-light" src="\/assets\/logos\/push-to-prod-wordmark\.png\?/);
    assert.match(wordmark, /class="brand-wordmark brand-wordmark-dark" src="\/assets\/logos\/push-to-prod-wordmark-light\.png\?/);
  }
});

test('every generated page credits Push to Prod Studio in its footer', () => {
  const year = new Date().getUTCFullYear();
  for (const page of ['index.html','work/index.html','writing/index.html','work-with-me/index.html','experience/index.html']) {
    const html = readFileSync(page, 'utf8');
    assert.ok(html.includes(`<p class="footer-credit">© ${year} Push to Prod Studio</p>`), page);
  }
});
