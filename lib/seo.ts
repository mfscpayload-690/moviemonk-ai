import type { MovieData } from '../types';
import publicSeo from '../config/public-seo.json';

type SeoPersonPayload = {
  person: {
    id: number;
    name: string;
    birthday?: string;
    place_of_birth?: string;
    profile_url?: string;
    known_for_department?: string;
  };
  top_work?: Array<{
    id: number;
    title: string;
    media_type?: 'movie' | 'tv';
  }>;
};

export const SITE_NAME = 'MovieMonk AI';
export const SITE_URL = publicSeo.origin;
export const DEFAULT_DESCRIPTION = 'Discover trending movies and TV shows, then dive deeper with MovieMonk AI\'s intelligent recommendations, cast details, ratings, and streaming guides.';
export const DEFAULT_SOCIAL_IMAGE = `${SITE_URL}/asset/android-chrome-512x512.png`;

export function buildAbsoluteUrl(path = '/'): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return new URL(normalizedPath, SITE_URL).toString();
}

export function buildPageTitle(title: string): string {
  const normalized = String(title || '').trim();
  if (!normalized) return SITE_NAME;
  if (normalized.toLowerCase().includes(SITE_NAME.toLowerCase())) return normalized;
  return `${normalized} | ${SITE_NAME}`;
}

export function toMetaDescription(value?: string | null, fallback = DEFAULT_DESCRIPTION): string {
  const normalized = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return fallback;
  if (normalized.length <= 160) return normalized;
  return `${normalized.slice(0, 157).trimEnd()}...`;
}

export function stripHtmlTags(value?: string | null): string {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildMovieJsonLd(movie: MovieData): Record<string, unknown> {
  const isTv = Boolean(movie.tvShow);
  const description = toMetaDescription(stripHtmlTags(movie.summary_short || movie.summary_medium), `${movie.title} on ${SITE_NAME}.`);
  const directorName = movie.crew?.director?.trim();
  const writerName = movie.crew?.writer?.trim();
  const url = buildAbsoluteUrl(`/${isTv ? 'tv' : 'movie'}/${movie.tmdb_id || ''}`);
  const image = safeImgUrl(movie.poster_url) || safeImgUrl(movie.backdrop_url);

  const baseData: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': isTv ? 'TVSeries' : 'Movie',
    name: movie.title,
    description,
    '@id': `${url}#title`,
    image: image ? buildAbsoluteUrl(image) : undefined,
    url,
    genre: Array.isArray(movie.genres) ? movie.genres : undefined,
    inLanguage: movie.language || undefined
  };

  if (isTv && movie.tvShow?.premiered && /^\d{4}-\d{2}-\d{2}$/.test(movie.tvShow.premiered)) {
    baseData.datePublished = movie.tvShow.premiered;
  }

  if (movie.cast?.length) {
    baseData.actor = movie.cast.slice(0, 6).map((member) => ({
      '@type': 'Person',
      name: member.name
    }));
  }

  if (directorName) {
    baseData.director = {
      '@type': 'Person',
      name: directorName
    };
  }

  if (writerName) {
    baseData.creator = {
      '@type': 'Person',
      name: writerName
    };
  }

  return baseData;
}

export function personSeoDescription(person: SeoPersonPayload['person']): string {
  return `Explore ${person.name}’s biography, filmography, and credits on ${SITE_NAME}.`;
}

export function buildPersonJsonLd(data: SeoPersonPayload): Record<string, unknown> {
  const url = buildAbsoluteUrl(`/person/${data.person.id}`);
  const image = safeImgUrl(data.person.profile_url);
  const notableWork = (data.top_work || []).filter((credit) =>
    Number.isSafeInteger(credit.id) && credit.id > 0 && Boolean(credit.title)
  ).slice(0, 6).map((credit) => ({
    '@type': credit.media_type === 'tv' ? 'TVSeries' : 'Movie',
    name: credit.title,
    url: buildAbsoluteUrl(`/${credit.media_type === 'tv' ? 'tv' : 'movie'}/${credit.id}`)
  }));

  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: data.person.name,
    '@id': `${url}#person`,
    description: personSeoDescription(data.person),
    image: image ? buildAbsoluteUrl(image) : undefined,
    url,
    birthDate: data.person.birthday || undefined,
    birthPlace: data.person.place_of_birth
      ? {
          '@type': 'Place',
          name: data.person.place_of_birth
        }
      : undefined,
    jobTitle: data.person.known_for_department || undefined,
    notableWork: notableWork.length > 0 ? notableWork : undefined
  };
}

export const SAFE_URL_PATTERN = /^(?:https?:\/\/(?:image\.tmdb\.org|static\.tvmaze\.com|images\.unsplash\.com|(?:[a-zA-Z0-9-]+\.)*googleusercontent\.com|graph\.facebook\.com|(?:[a-zA-Z0-9-]+\.)*githubusercontent\.com|moviemonk-ai\.vercel.app|(?:[a-zA-Z0-9-]+\.)*supabase\.co|localhost|127\.0\.0\.1)(?::\d+)?\/|\/(?!\/))/i;
export const SAFE_DATA_URL_PATTERN = /^data:image\/(?:jpeg|png|webp|gif|svg\+xml);base64,[a-zA-Z0-9+/=]+$/i;
export const SAFE_IMAGE_PATTERN = /^(?:https?:\/\/(?:(?:[a-zA-Z0-9-]+\.)*(?:githubusercontent\.com|googleusercontent\.com|supabase\.co|tmdb\.org|unsplash\.com|tvmaze\.com|vercel\.app)|localhost|127\.0\.0\.1)(?::\d+)?\/[a-zA-Z0-9_.\/&=%?#+-]*|\/[a-zA-Z0-9_.\/&=%?#+-]*)$/i;

export function safeImgUrl(url: string | null | undefined, fallback = ''): string {
  if (!url) return fallback;
  const trimmed = url.trim();

  // Reject strings containing dangerous HTML meta-characters
  if (/[<>"']/.test(trimmed)) {
    return fallback;
  }

  // Handle data URLs
  if (trimmed.toLowerCase().startsWith('data:')) {
    if (SAFE_DATA_URL_PATTERN.test(trimmed)) {
      return trimmed;
    }
    return fallback;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      const hostname = parsed.hostname.toLowerCase();
      const isAllowedHost = 
        hostname === 'image.tmdb.org' ||
        hostname === 'static.tvmaze.com' ||
        hostname === 'images.unsplash.com' ||
        hostname === 'graph.facebook.com' ||
        hostname === 'githubusercontent.com' ||
        hostname.endsWith('.githubusercontent.com') ||
        hostname === 'moviemonk-ai.vercel.app' ||
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === 'googleusercontent.com' ||
        hostname.endsWith('.googleusercontent.com') ||
        hostname === 'supabase.co' ||
        hostname.endsWith('.supabase.co');

      if (isAllowedHost) {
        // Reconstruct URL from safe parts to clear taint
        const safePath = parsed.pathname.replace(/[<>"']/g, '');
        const safeSearch = parsed.search.replace(/[<>"']/g, '');
        const reconstructed = `${parsed.protocol}//${parsed.host}${safePath}${safeSearch}`;
        if (SAFE_IMAGE_PATTERN.test(reconstructed)) {
          return reconstructed;
        }
      }
    }
  } catch {
    // Relative path fallback
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      const pathPattern = /^\/[a-zA-Z0-9_./-]+$/;
      if (pathPattern.test(trimmed)) {
        return trimmed;
      }
    }
  }

  return fallback;
}

export function sanitizeImgUrl(url: string | null | undefined, fallback = ''): string {
  const clean = safeImgUrl(url, fallback);
  return clean ? clean.replace(/[<>"']/g, '') : fallback;
}

