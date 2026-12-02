export type RouteKind =
  | 'home'
  | 'search'
  | 'movie'
  | 'tv'
  | 'person'
  | 'login'
  | 'watchlists'
  | 'settings'
  | 'settings-profile'
  | 'settings-preferences'
  | 'auth-callback'
  | 'onboarding'
  | 'unknown';

export type ParsedRoute = {
  kind: RouteKind;
  id?: number;
  query?: string;
};

export function normalizePathname(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

function parseEntityId(value: string): number | undefined {
  const id = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function parseAppRoute(pathname: string, search: string): ParsedRoute {
  const normalizedPath = normalizePathname(pathname).toLowerCase();
  const params = new URLSearchParams(search);

  if (normalizedPath === '/') {
    const query = params.get('q');
    if (!query) return { kind: 'home' };

    // Older share links can address a person directly or run a title search.
    const id = parseEntityId(params.get('id') || '');
    return params.get('type') === 'person' && id
      ? { kind: 'person', id }
      : { kind: 'search', query };
  }

  if (normalizedPath === '/search') return { kind: 'search', query: params.get('q') || '' };
  if (normalizedPath === '/login') return { kind: 'login' };
  if (/^\/watchlists(?:\/[^/]+|\/share\/[^/]+)?$/.test(normalizedPath)) return { kind: 'watchlists' };
  if (normalizedPath === '/settings') return { kind: 'settings' };
  if (normalizedPath === '/settings/profile') return { kind: 'settings-profile' };
  if (normalizedPath === '/settings/preferences') return { kind: 'settings-preferences' };
  if (normalizedPath === '/auth/callback') return { kind: 'auth-callback' };
  if (normalizedPath === '/onboarding') return { kind: 'onboarding' };

  const entity = normalizedPath.match(/^\/(movie|tv|person)\/(\d+)$/);
  if (entity) {
    const id = parseEntityId(entity[2]);
    if (id) return { kind: entity[1] as 'movie' | 'tv' | 'person', id };
  }

  return { kind: 'unknown' };
}
