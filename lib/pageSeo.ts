import { normalizePathname, parseAppRoute } from './routeState';
import { buildAbsoluteUrl, buildPageTitle, DEFAULT_SOCIAL_IMAGE, safeImgUrl, SITE_NAME, toMetaDescription } from './seo';

export const NOINDEX = 'noindex, follow';

export interface PageMetadata {
  title: string;
  description?: string;
  canonical?: string;
  robots?: string;
  image?: string;
  type?: string;
  structuredData?: Record<string, unknown>[];
  preloadImage?: string;
}

export interface EntityMetadata extends Omit<PageMetadata, 'canonical' | 'robots'> {
  path: string;
  missing?: boolean;
}

const homeUrl = buildAbsoluteUrl('/');
const homeDescription = 'Discover movies, TV shows, actors, and directors with MovieMonk AI. Get AI-assisted recommendations, cast details, ratings, and streaming guides.';
const homeMetadata: PageMetadata = {
  title: 'MovieMonk AI — Discover Movies, TV Shows & AI Recommendations',
  description: homeDescription,
  canonical: homeUrl,
  robots: 'index, follow, max-image-preview:large',
  structuredData: [{
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': homeUrl + '#website', url: homeUrl, name: SITE_NAME, alternateName: 'MovieMonk', description: homeDescription, inLanguage: 'en' },
      {
        '@type': 'WebApplication',
        '@id': homeUrl + '#webapp',
        url: homeUrl,
        name: SITE_NAME,
        description: homeDescription,
        applicationCategory: 'EntertainmentApplication',
        operatingSystem: 'Any operating system with a web browser',
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      },
    ],
  }],
};

const utilityTitles = {
  login: 'Sign In',
  watchlists: 'My Watchlists',
  settings: 'Settings',
  'settings-profile': 'Profile',
  'settings-preferences': 'Preferences',
  'auth-callback': 'Signing In',
  onboarding: 'Welcome to MovieMonk',
  unknown: 'Page Not Found',
};

export function getPageMetadata(pathname: string, search: string, details?: EntityMetadata): PageMetadata {
  const route = parseAppRoute(pathname, search);
  if (route.kind === 'home') return homeMetadata;

  if (route.kind === 'search') {
    return { title: route.query?.trim() ? `Search results for "${route.query.trim()}"` : 'Search', robots: NOINDEX };
  }

  if (route.kind === 'movie' || route.kind === 'tv' || route.kind === 'person') {
    // Old root query links remain functional and excluded from indexing.
    if (normalizePathname(pathname) === '/') return { title: 'Search', robots: NOINDEX };

    const expectedPath = `/${route.kind}/${route.id}`;
    if (details?.path !== expectedPath) return { title: SITE_NAME };
    if (details.missing) return { title: details.title, robots: NOINDEX };
    return { ...details, canonical: buildAbsoluteUrl(expectedPath), robots: 'index, follow' };
  }

  return { title: utilityTitles[route.kind], robots: NOINDEX };
}

interface SeoTag {
  key: string;
  element: 'title' | 'meta' | 'link' | 'script';
  attrs: Record<string, string>;
  text?: string;
}

export function serializeJsonLd(data: Record<string, unknown>): string {
  // Prevent markup from closing a script element when emitting initial HTML.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function getSeoTags(page: PageMetadata, preview = false): SeoTag[] {
  const title = buildPageTitle(page.title);
  const tags: SeoTag[] = [{ key: 'title', element: 'title', attrs: {}, text: title }];
  const meta = (attribute: 'name' | 'property', key: string, content: string) => {
    tags.push({ key, element: 'meta', attrs: { [attribute]: key, content } });
  };

  const robots = preview ? NOINDEX : page.robots;
  if (robots) meta('name', 'robots', robots);
  if (!page.canonical) return tags;

  const description = toMetaDescription(page.description);
  const image = buildAbsoluteUrl(safeImgUrl(page.image, DEFAULT_SOCIAL_IMAGE));
  tags.push({ key: 'canonical', element: 'link', attrs: { rel: 'canonical', href: page.canonical } });
  meta('name', 'description', description);
  meta('property', 'og:site_name', SITE_NAME);
  meta('property', 'og:locale', 'en_US');
  meta('property', 'og:type', page.type || 'website');
  meta('property', 'og:url', page.canonical);
  meta('property', 'og:title', title);
  meta('property', 'og:description', description);
  meta('property', 'og:image', image);
  meta('name', 'twitter:card', 'summary_large_image');
  meta('name', 'twitter:url', page.canonical);
  meta('name', 'twitter:title', title);
  meta('name', 'twitter:description', description);
  meta('name', 'twitter:image', image);

  page.structuredData?.forEach((item, index) => tags.push({
    key: `jsonld-${index}`,
    element: 'script',
    attrs: { type: 'application/ld+json' },
    text: serializeJsonLd(item),
  }));

  const preload = safeImgUrl(page.preloadImage);
  if (preload) tags.push({ key: 'preload-image', element: 'link', attrs: { rel: 'preload', as: 'image', href: preload } });
  return tags;
}
