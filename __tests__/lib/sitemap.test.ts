import { readFileSync } from 'node:fs';
import publicSeo from '../../config/public-seo.json';
import { renderSitemap } from '../../scripts/generate-sitemap';

describe('build sitemap', () => {
  it('matches the checked-in sitemap and the public discovery manifest', () => {
    const xml = renderSitemap();
    const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => url);
    expect(xml).toBe(readFileSync('public/sitemap.xml', 'utf8'));
    expect(xml).toBe(renderSitemap());
    expect(urls).toEqual([
      publicSeo.origin + '/',
      ...publicSeo.featured.map(({ type, id }) => `${publicSeo.origin}/${type}/${id}`),
    ]);
    expect(new Set(urls).size).toBe(urls.length);
    expect(xml).not.toMatch(/<(?:priority|changefreq|lastmod)>/);
    expect(readFileSync('public/robots.txt', 'utf8')).toContain(`Sitemap: ${publicSeo.origin}/sitemap.xml`);
  });

  it.each([
    { type: 'settings', id: 1, name: 'Private' },
    { type: 'movie', id: 0, name: 'Invalid' },
    { type: 'person', id: Number.MAX_SAFE_INTEGER + 1, name: 'Unsafe' },
    { type: 'tv', id: 1, name: '' },
  ])('rejects an invalid curated entry %#', (item) => {
    expect(() => renderSitemap({ ...publicSeo, featured: [item] })).toThrow('Invalid curated sitemap entity');
  });

  it('rejects duplicate canonical routes', () => {
    const [first] = publicSeo.featured;
    expect(() => renderSitemap({ ...publicSeo, featured: [first, first] })).toThrow('Duplicate sitemap path');
  });
});
