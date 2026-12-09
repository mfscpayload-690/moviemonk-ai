import { getPageMetadata, getSeoTags, NOINDEX, serializeJsonLd } from '../../lib/pageSeo';
import { parseAppRoute } from '../../lib/routeState';
import { buildMovieJsonLd, buildPersonJsonLd, SITE_URL } from '../../lib/seo';
import type { MovieData } from '../../types';

describe('route-level search metadata', () => {
  it('returns one homepage identity and ignores tracking parameters', () => {
    const tags = getSeoTags(getPageMetadata('/', '?utm_source=test'));
    expect(tags.filter(({ key }) => key === 'canonical')).toEqual([
      expect.objectContaining({ attrs: { rel: 'canonical', href: SITE_URL + '/' } }),
    ]);
    expect(tags.find(({ key }) => key === 'title')?.text).toMatch(/^MovieMonk AI/);
    expect(new Set(tags.map(({ key }) => key)).size).toBe(tags.length);
    const structuredData = JSON.parse(tags.find(({ key }) => key === 'jsonld-0')!.text!);
    expect(structuredData['@graph'].map((item: { '@type': string }) => item['@type']))
      .toEqual(['WebSite', 'WebApplication']);
  });

  it.each([
    ['/search', ''], ['/search', '?q=interstellar'], ['/', '?q=Interstellar'],
    ['/', '?q=Leonardo&type=person&id=6193'], ['/login', ''], ['/auth/callback', '?code=example'],
    ['/watchlists', ''], ['/watchlists/Drama%20%26%20TV', ''], ['/watchlists/watched', ''],
    ['/watchlists/share', '?token=example'], ['/watchlists/share/example', ''],
    ['/settings', ''], ['/settings/profile/', ''], ['/settings/preferences', ''], ['/onboarding', ''],
    ['/unknown', ''], ['/movie/-1', ''], ['/tv/0', ''], ['/person/9999999999999999', ''],
  ])('excludes utility or invalid URLs without a canonical for %s%s', (path, query) => {
    expect(getSeoTags(getPageMetadata(path, query)).map(({ key }) => key)).toEqual(['title', 'robots']);
    expect(getPageMetadata(path, query).robots).toBe(NOINDEX);
  });

  it.each(['/movie/157336', '/tv/1399', '/person/6193'])('only adds a canonical once details match %s', (path) => {
    expect(getPageMetadata(path, '')).toEqual({ title: 'MovieMonk AI' });
    expect(getPageMetadata(path, '', { title: 'Stale result', path: '/movie/2' }))
      .toEqual({ title: 'MovieMonk AI' });

    const tags = getSeoTags(getPageMetadata(path + '/', '?utm_source=tracking', { title: 'Verified', path }));
    for (const key of ['canonical', 'og:url', 'twitter:url']) {
      const tag = tags.find((entry) => entry.key === key)!;
      expect(tag.attrs.href ?? tag.attrs.content).toBe(SITE_URL + path);
    }
  });

  it('excludes only a confirmed missing entity and keeps warmup or failure without a finding neutral', () => {
    const path = '/movie/1234';
    expect(getPageMetadata(path, '', { title: 'Missing', path, missing: true })).toEqual({
      title: 'Missing', robots: NOINDEX,
    });
    expect(getSeoTags(getPageMetadata(path, '')).map(({ key }) => key)).toEqual(['title']);
  });

  it('retains one noindex directive for preview homepage, utility and entity renders', () => {
    for (const [path, details] of [
      ['/', undefined], ['/search', undefined],
      ['/movie/157336', { title: 'Interstellar', path: '/movie/157336' }],
    ] as const) {
      const robots = getSeoTags(getPageMetadata(path, '', details), true).filter(({ key }) => key === 'robots');
      expect(robots.map(({ attrs }) => attrs.content)).toEqual([NOINDEX]);
    }
  });

  it('preserves slash variants and validated legacy links', () => {
    expect(parseAppRoute('/tv/001399/', '?utm_source=example')).toEqual({ kind: 'tv', id: 1399 });
    expect(parseAppRoute('/', '?q=Leo&type=person&id=6193')).toEqual({ kind: 'person', id: 6193 });
    expect(parseAppRoute('/', '?q=Leo&type=person&id=invalid')).toEqual({ kind: 'search', query: 'Leo' });
  });
});

describe('public structured data', () => {
  it('escapes inline script delimiters without changing the data', () => {
    const data = { name: '</script><em>Title</em>' };
    const serialized = serializeJsonLd(data);
    expect(serialized).not.toContain('<');
    expect(JSON.parse(serialized)).toEqual(data);
  });

  it('describes a movie without presenting upstream ratings as its own aggregate', () => {
    const data = buildMovieJsonLd({
      title: 'Interstellar', tmdb_id: '157336', year: '2014', ratings: [{ source: 'IMDb', score: '8.7/10' }],
    } as MovieData);
    expect(data).toMatchObject({ '@type': 'Movie', '@id': SITE_URL + '/movie/157336#title' });
    expect(data).not.toHaveProperty('aggregateRating');
    expect(data).not.toHaveProperty('datePublished');
  });

  it('uses stable person identifiers and excludes malformed work links', () => {
    const data = buildPersonJsonLd({
      person: { id: 6193, name: 'Leonardo DiCaprio' },
      top_work: [{ id: 0, title: 'Invalid' }, { id: 27205, title: 'Inception', media_type: 'movie' }],
    });
    expect(data).toMatchObject({
      '@type': 'Person', '@id': SITE_URL + '/person/6193#person',
      notableWork: [{ '@type': 'Movie', url: SITE_URL + '/movie/27205' }],
    });
  });
});
