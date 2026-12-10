const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { origin, featured } = require('../config/public-seo.json');
const { renderSitemap } = require('./generate-sitemap.js');

const outputDir = process.argv[2] || 'dist';
const read = (file) => readFileSync(join(outputDir, file), 'utf8');
const home = read('index.html');
const preview = Boolean(process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production');

test('homepage initial HTML contains the public introduction and one set of metadata', () => {
  assert.equal(home.includes('data-seo-preview'), preview);
  assert.match(home, /<main\b/);
  assert.match(home, /<h1\b[^>]*>MovieMonk AI<\/h1>/);
  assert.match(home, /AI-assisted recommendations/);
  assert.match(home, /href="\/search"/);
  for (const { type, id } of featured) assert.ok(home.includes(`href="/${type}/${id}"`));
  assert.ok(home.includes(`rel="canonical" href="${origin}/"`));
  for (const selector of ['<title', 'rel="canonical"', 'name="description"', 'name="robots"', 'property="og:url"', 'name="twitter:url"']) {
    assert.equal(home.split(selector).length - 1, 1, selector);
  }
  assert.match(home, preview ? /content="noindex, follow"/ : /content="index, follow, max-image-preview:large"/);
  assert.doesNotMatch(home, /<!--app-|%VITE_|<noscript\b/);
  if (preview) assert.doesNotMatch(home, /google-site-verification|msvalidate\.01/);
  const schema = home.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s);
  assert.deepEqual(JSON.parse(schema[1])['@graph'].map(item => item['@type']), ['WebSite', 'WebApplication']);
});

test('utility, entity and error documents have independent initial indexation signals', () => {
  for (const file of ['app-shell.html', 'utility-shell.html', '404.html']) {
    const html = read(file);
    assert.doesNotMatch(html, /rel="canonical"|og:url|application\/ld\+json|google-site-verification|msvalidate\.01|<h1[^>]*>MovieMonk AI/);
    if (file === 'app-shell.html' && !preview) {
      assert.doesNotMatch(html, /name="robots"/);
    } else {
      assert.match(html, /name="robots" content="noindex, follow"/);
    }
  }
  const notFound = read('404.html');
  assert.match(notFound, /<h1\b[^>]*>Page not found<\/h1>/i);
  assert.doesNotMatch(notFound, /<script\b|rel="modulepreload"/i);
  const stylesheets = [...notFound.matchAll(/<link rel="stylesheet" href="\/([^"]+\.css)">/g)];
  assert.ok(stylesheets.length > 0, 'The static 404 must load the application stylesheet.');
  for (const [, file] of stylesheets) assert.ok(read(file), file);
});

test('build serves the deterministic curated sitemap', () => {
  assert.equal(read('sitemap.xml'), renderSitemap());
});
