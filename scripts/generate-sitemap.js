const fs = require('node:fs');
const path = require('node:path');
const publicSeo = require('../config/public-seo.json');

const entityTypes = new Set(['movie', 'tv', 'person']);

function renderSitemap({ origin, featured } = publicSeo) {
  const site = new URL(origin);
  if (site.protocol !== 'https:' || site.origin !== origin || !Array.isArray(featured) || featured.length === 0) {
    throw new Error('Sitemap requires a canonical HTTPS origin and a curated entity list.');
  }

  const paths = new Set(['/']);
  for (const { type, id, name } of featured) {
    if (!entityTypes.has(type) || !Number.isSafeInteger(id) || id <= 0 || typeof name !== 'string' || !name.trim()) {
      throw new Error('Invalid curated sitemap entity.');
    }
    const pathname = `/${type}/${id}`;
    if (paths.has(pathname)) throw new Error(`Duplicate sitemap path: ${pathname}`);
    paths.add(pathname);
  }

  const urls = Array.from(paths, (pathname) => `  <url><loc>${site.origin}${pathname}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

if (require.main === module) {
  const output = path.join(__dirname, '../public/sitemap.xml');
  fs.writeFileSync(output, renderSitemap());
  console.log('[SEO] Wrote the curated sitemap.');
}

module.exports = { renderSitemap };
