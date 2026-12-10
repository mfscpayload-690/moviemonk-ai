import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, startTransition } from 'react';
import { emitClientError } from './services/clientObservability';
import ErrorBanner from './components/ErrorBanner';
import AmbiguousModal, { Candidate as AmbiguousCandidate } from './components/AmbiguousModal';
import AppHeader from './components/header/AppHeader';
import AppFooter from './components/footer/AppFooter';
import DynamicSearchIsland from './components/DynamicSearchIsland';
import HeaderUtilityMenu from './components/HeaderUtilityMenu';
import ActionToast from './components/ActionToast';
import { AuthButton } from './components/AuthButton';
import { MigrationModal } from './components/MigrationModal';
import { NoticeDialog } from './components/BrandedDialogs';
import { MovieData, QueryComplexity, GroundingSource, AIProvider, SuggestionItem, WatchedTitle, WatchlistSaveReceipt, PersonProfile } from './types';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { ApiError, apiGet, apiPost } from './lib/apiClient';
import { CheckIcon, ClipboardIcon, EditIcon, Logo, TrashIcon, XMarkIcon, GithubIcon } from './components/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { track } from '@vercel/analytics/react';
import { useCloudWatchlists } from './hooks/useCloudWatchlists';
import { useAuth } from './contexts/AuthContext';
import { VirtualizedList } from './components/VirtualizedList';
import { initPerfDebug, useRenderCounter } from './lib/perfDebug';
import { parseAppRoute } from './lib/routeState';
import SeoHead from './components/SeoHead';
import { useWatched } from './hooks/useWatched';
import { cacheGet, cacheSet, movieCacheKey, personCacheKey } from './lib/sessionCache';
import { WatchlistIconPicker, WatchlistIconBadge, WATCHLIST_ICON_DEFAULT } from './components/WatchlistIconPicker';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SITE_NAME } from './lib/seo';
import { APP_VERSION } from './lib/appMeta';
import {
  QuickSaveTitle,
  QUICK_SAVE_DEFAULT_COLOR,
  buildQuickMovieData,
  canSubmitQuickSave,
  getClosedQuickSaveState,
  getOpenedQuickSaveState
} from './lib/quickSave';

const debugLog = (...args: any[]) => {
  if (import.meta.env.DEV) {
    console.log(...args);
  }
};

type AppView = 'discovery' | 'search' | 'movie' | 'person';
type EntityFailure = { path: string; missing: boolean };

function entityFailure(path: string, error: unknown): EntityFailure {
  // Untyped gateway and provider errors cannot establish that an entity is missing.
  const missing = error instanceof ApiError && error.status === 404 &&
    (error.code === 'entity_not_found' || error.code === 'not_found');
  return { path, missing };
}
const GLOBAL_LOADING_MIN_VISIBLE_MS = 300;
const ACTION_TOAST_MS = 4000;
const DiscoveryPage = lazy(() => import('./components/DiscoveryPage'));
const SearchResultsPage = lazy(() => import('./components/SearchResultsPage'));
const PersonDisplay = lazy(() => import('./components/PersonDisplay'));
const MovieDisplay = lazy(() => import('./components/MovieDisplay'));

type UndoToastState = {
  id: number;
  kind: 'watchlist' | 'watched';
  message: string;
  onUndo: () => Promise<void>;
};

const App: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeRoute = parseAppRoute(location.pathname, location.search);
  const activeEntityPath = activeRoute.id ? `/${activeRoute.kind}/${activeRoute.id}` : undefined;
  const { user } = useAuth();
  useRenderCounter('App');
  useEffect(() => {
    initPerfDebug('app-shell');
  }, []);

  const [movieData, setMovieData] = useState<MovieData | null>(null);
  const [personData, setPersonData] = useState<PersonProfile | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>('groq');
  const [isLoading, setIsLoading] = useState(Boolean(activeEntityPath));
  const [failedEntity, setFailedEntity] = useState<EntityFailure>();
  const [error, setError] = useState<string | null>(null);
  const [summaryModal, setSummaryModal] = useState<{ title: string; short?: string; long?: string } | null>(null);
  const [showCopyToast, setShowCopyToast] = useState(false);
  const [actionToast, setActionToast] = useState<UndoToastState | null>(null);
  const [undoingToastId, setUndoingToastId] = useState<number | null>(null);
  const [currentQuery, setCurrentQuery] = useState<string>('');
  const [currentView, setCurrentView] = useState<AppView>(() => {
    if (activeRoute.kind === 'movie' || activeRoute.kind === 'tv') return 'movie';
    if (activeRoute.kind === 'person' || activeRoute.kind === 'search') return activeRoute.kind;
    return 'discovery';
  });
  const [shortlistCandidates, setShortlistCandidates] = useState<AmbiguousCandidate[] | null>(null);
  const [quickSaveTarget, setQuickSaveTarget] = useState<QuickSaveTitle | null>(null);
  const [quickSaveFolderId, setQuickSaveFolderId] = useState('');
  const [quickSaveNewFolderName, setQuickSaveNewFolderName] = useState('');
  const [quickSaveNewFolderColor, setQuickSaveNewFolderColor] = useState(QUICK_SAVE_DEFAULT_COLOR);
  const [quickSaveNewFolderIcon, setQuickSaveNewFolderIcon] = useState(WATCHLIST_ICON_DEFAULT);
  const [quickSaveNewFolderPublic, setQuickSaveNewFolderPublic] = useState(false);
  const [shareFallbackLink, setShareFallbackLink] = useState<string | null>(null);
  const quickSaveDialogRef = useRef<HTMLDivElement | null>(null);
  const quickSavePreviousFocusRef = useRef<HTMLElement | null>(null);
  const lastHandledRouteRef = useRef<string>('');
  const entityRequestRef = useRef<AbortController | null>(null);
  const actionToastTimeoutRef = useRef<number | null>(null);
  const lastSearchQueryRef = useRef<string | null>(null);
  const {
    folders: watchlists,
    addFolder,
    saveToFolder,
    rollbackSave,
    purgeTitleFromWatchlists,
    isCloud,
    isSyncing
  } = useCloudWatchlists();

  const totalWatchlistItems = useMemo(
    () => watchlists.reduce((acc, folder) => acc + (folder.items?.length || 0), 0),
    [watchlists]
  );

  const closeQuickSaveModal = useCallback(() => {
    const next = getClosedQuickSaveState(WATCHLIST_ICON_DEFAULT);
    setQuickSaveTarget(next.target);
    setQuickSaveFolderId(next.folderId);
    setQuickSaveNewFolderName(next.newFolderName);
    setQuickSaveNewFolderColor(next.newFolderColor);
    setQuickSaveNewFolderIcon(next.newFolderIcon);
    setQuickSaveNewFolderPublic(false);
  }, []);

  // Lock body scroll when quick-save modal is open
  useEffect(() => {
    if (quickSaveTarget) {
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = previousOverflow;
      };
    }
  }, [quickSaveTarget]);

  useEffect(() => {
    if (!quickSaveTarget) return;

    quickSavePreviousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const modal = quickSaveDialogRef.current;
    const focusableSelector = [
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[href]',
      '[tabindex]:not([tabindex="-1"])'
    ].join(', ');

    const getFocusableElements = () => {
      if (!modal) return [] as HTMLElement[];
      return Array.from(modal.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (element) => element.tabIndex >= 0 && !element.hasAttribute('aria-hidden')
      );
    };

    const initialFocusableElements = getFocusableElements();
    if (initialFocusableElements.length > 0) {
      initialFocusableElements[0].focus();
    } else {
      modal?.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!quickSaveDialogRef.current) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeQuickSaveModal();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusableElements = getFocusableElements();
      if (focusableElements.length === 0) {
        event.preventDefault();
        quickSaveDialogRef.current.focus();
        return;
      }

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !quickSaveDialogRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
        return;
      }

      if (!active || active === last || !quickSaveDialogRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      quickSavePreviousFocusRef.current?.focus();
    };
  }, [closeQuickSaveModal, quickSaveTarget]);
  const { isWatched, toggle: toggleWatched, watchedCount } = useWatched();

  const dismissActionToast = useCallback(() => {
    if (actionToastTimeoutRef.current !== null) {
      window.clearTimeout(actionToastTimeoutRef.current);
      actionToastTimeoutRef.current = null;
    }
    setActionToast(null);
    setUndoingToastId(null);
  }, []);

  const showActionToast = useCallback((nextToast: Omit<UndoToastState, 'id'>) => {
    if (actionToastTimeoutRef.current !== null) {
      window.clearTimeout(actionToastTimeoutRef.current);
    }

    const toastWithId: UndoToastState = {
      ...nextToast,
      id: Date.now() + Math.floor(Math.random() * 1000)
    };

    setUndoingToastId(null);
    setActionToast(toastWithId);
    actionToastTimeoutRef.current = window.setTimeout(() => {
      setActionToast((current) => current?.id === toastWithId.id ? null : current);
      setUndoingToastId((current) => current === toastWithId.id ? null : current);
      actionToastTimeoutRef.current = null;
    }, ACTION_TOAST_MS);
  }, []);

  useEffect(() => () => {
    if (actionToastTimeoutRef.current !== null) {
      window.clearTimeout(actionToastTimeoutRef.current);
    }
  }, []);

  const buildWatchedEntry = useCallback((entry: Omit<WatchedTitle, 'id' | 'user_id' | 'watched_at'>) => ({
    tmdb_id: entry.tmdb_id,
    media_type: entry.media_type,
    title: entry.title,
    poster_url: entry.poster_url,
    year: entry.year,
  }), []);

  const runWatchedToggle = useCallback(async (
    entry: Omit<WatchedTitle, 'id' | 'user_id' | 'watched_at'>,
    options: { showUndo?: boolean } = {}
  ) => {
    const { showUndo = true } = options;

    try {
      const result = await toggleWatched(entry);

      // Auto-purge from watchlists when marked as watched
      let removedFromWatchlist: { folderId: string; item: any }[] = [];
      if (result.action === 'marked') {
        removedFromWatchlist = purgeTitleFromWatchlists(entry.tmdb_id, entry.media_type);
      }

      if (!showUndo) return result;

      const wasPurged = removedFromWatchlist.length > 0;
      showActionToast({
        kind: 'watched',
        message: result.action === 'marked'
          ? (wasPurged ? 'Marked as watched (removed from watchlist)' : 'Marked as watched')
          : 'Removed from watched',
        onUndo: async () => {
          try {
            await runWatchedToggle(buildWatchedEntry(result.entry), { showUndo: false });
            // Restore removed items back to their watchlist folders if undone
            if (wasPurged) {
              for (const { folderId, item } of removedFromWatchlist) {
                try {
                  await saveToFolder(folderId, item.movie, item.saved_title);
                } catch (err) {
                  console.warn('Failed to restore item to watchlist on undo', err);
                }
              }
            }
          } catch (undoErr) {
            console.warn('Failed to undo watched toggle', undoErr);
          }
        }
      });
      return result;
    } catch (error) {
      console.warn('Failed to update watched titles:', error);
    }
  }, [buildWatchedEntry, purgeTitleFromWatchlists, saveToFolder, showActionToast, toggleWatched]);

  const handleQuickSaveToWatchlist = useCallback((item: QuickSaveTitle) => {
    const next = getOpenedQuickSaveState(item, watchlists, WATCHLIST_ICON_DEFAULT);
    setQuickSaveTarget(next.target);
    setQuickSaveFolderId(next.folderId);
    setQuickSaveNewFolderName(next.newFolderName);
    setQuickSaveNewFolderColor(next.newFolderColor);
    setQuickSaveNewFolderIcon(next.newFolderIcon);
    setQuickSaveNewFolderPublic(false);
  }, [watchlists]);

  const handleConfirmQuickSave = useCallback(async () => {
    if (!quickSaveTarget) return;

    let folderId = quickSaveFolderId;
    if (!folderId && quickSaveNewFolderName.trim()) {
      folderId = addFolder(quickSaveNewFolderName, quickSaveNewFolderColor, quickSaveNewFolderIcon, quickSaveNewFolderPublic) || '';
    }

    if (!folderId) return;

    // ── Duplicate check: see if the title is already in this folder ──
    const targetFolder = watchlists.find((f) => f.id === folderId);
    if (targetFolder) {
      const movieData = buildQuickMovieData(quickSaveTarget);
      const targetKey = movieData.tmdb_id ? `tmdb:${movieData.tmdb_id}` : `${movieData.title}-${movieData.year}-${movieData.type}`.toLowerCase();
      const alreadyExists = targetFolder.items.some((existing) => {
        const existingKey = existing.movie?.tmdb_id ? `tmdb:${existing.movie.tmdb_id}` : `${existing.movie?.title}-${existing.movie?.year}-${existing.movie?.type}`.toLowerCase();
        return existingKey === targetKey;
      });
      if (alreadyExists) {
        showActionToast({
          kind: 'watchlist',
          message: `Already saved in "${targetFolder.name}"`,
          onUndo: async () => { /* no-op – nothing to undo */ }
        });
        closeQuickSaveModal();
        return;
      }
    }

    try {
      const receipt = await saveToFolder(folderId, buildQuickMovieData(quickSaveTarget), quickSaveTarget.title);
      showActionToast({
        kind: 'watchlist',
        message: 'Saved to Watchlist',
        onUndo: async () => {
          await rollbackSave(receipt);
        }
      });
      closeQuickSaveModal();
    } catch (error) {
      setError('Failed to save title to watchlist');
    }
  }, [
    addFolder,
    closeQuickSaveModal,
    quickSaveFolderId,
    quickSaveNewFolderColor,
    quickSaveNewFolderIcon,
    quickSaveNewFolderName,
    quickSaveTarget,
    rollbackSave,
    saveToFolder,
    showActionToast,
    watchlists
  ]);

  const scrollMainContentToTop = useCallback((behavior: ScrollBehavior | 'contextual' = 'contextual') => {
    const main = document.querySelector('.main-content');
    if (main instanceof HTMLElement) {
      let resolvedBehavior: ScrollBehavior;
      if (behavior === 'contextual') {
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const isMobileViewport = window.matchMedia('(max-width: 767px)').matches;
        const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
        resolvedBehavior = prefersReducedMotion || isMobileViewport || isCoarsePointer ? 'auto' : 'smooth';
      } else {
        resolvedBehavior = behavior;
      }

      main.scrollTo({ top: 0, behavior: resolvedBehavior });
    }
  }, []);

  const beginEntityLoad = useCallback(() => {
    entityRequestRef.current?.abort();
    const request = new AbortController();
    entityRequestRef.current = request;
    setFailedEntity(undefined);
    setError(null);
    return request;
  }, []);

  const finishEntityLoad = useCallback((request: AbortController) => {
    if (entityRequestRef.current !== request) return;
    entityRequestRef.current = null;
    setIsLoading(false);
  }, []);

  useEffect(() => () => {
    entityRequestRef.current?.abort();
    entityRequestRef.current = null;
    lastHandledRouteRef.current = '';
  }, []);

  const openPersonById = useCallback(async (
    personId: number,
    titleHint?: string,
    options: { skipNavigate?: boolean } = {}
  ) => {
    const path = `/person/${personId}`;
    const request = beginEntityLoad();
    const shouldNavigate = options.skipNavigate !== true;
    if (shouldNavigate) {
      navigate(path);
    }

    // ── Cache check ────────────────────────────────────────────────────────
    const cached = cacheGet<any>('person', personCacheKey(personId));
    if (cached) {
      debugLog('[cache] person hit', personId);
      startTransition(() => {
        setPersonData(cached);
        setMovieData(null);
        setCurrentView('person');
        if (titleHint || cached?.person?.name) {
          setCurrentQuery(titleHint || cached?.person?.name || '');
        }
      });
      scrollMainContentToTop();
      finishEntityLoad(request);
      return;
    }
    // ── Fetch ───────────────────────────────────────────────────────────────
    startTransition(() => {
      setPersonData(null);
      setMovieData(null);
      setCurrentView('person');
      if (titleHint) {
        setCurrentQuery(titleHint);
      }
    });
    scrollMainContentToTop();

    setIsLoading(true);
    try {
      const data = await apiGet<any>(`/api/person/${personId}`, undefined, request.signal);
      if (request.signal.aborted) return;
      cacheSet('person', personCacheKey(personId), data);
      startTransition(() => {
        setPersonData(data);
        if (titleHint || data?.person?.name) {
          setCurrentQuery(titleHint || data?.person?.name || '');
        }
      });
    } catch (e) {
      if (!request.signal.aborted) setFailedEntity(entityFailure(path, e));
    } finally {
      finishEntityLoad(request);
    }
  }, [beginEntityLoad, finishEntityLoad, navigate, scrollMainContentToTop]);

  const loadPersonFromShare = async (personId: number) => {
    await openPersonById(personId);
  };

  const handleShare = useCallback(async () => {
    let shareUrl = window.location.origin;

    if (movieData) {
      // Determine if this is a TV show using all available signals
      const isTvShow = Boolean(movieData.tvShow) || movieData.type === 'show' || movieData.media_type === 'tv';
      const routePrefix = isTvShow ? 'tv' : 'movie';

      // Build a proper deep link to this specific movie/show
      shareUrl = movieData.tmdb_id
        ? `${window.location.origin}/${routePrefix}/${movieData.tmdb_id}`
        : `${window.location.origin}?q=${encodeURIComponent(movieData.title)}&type=${isTvShow ? 'show' : 'movie'}&year=${movieData.year}`;
    } else if (personData) {
      const personName = personData?.person?.name || '';
      const personId = personData?.person?.id;
      shareUrl += `?q=${encodeURIComponent(personName)}&type=person&id=${personId}`;
    } else {
      return; // Only share when a specific title or person is open
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShowCopyToast(true);
      setTimeout(() => setShowCopyToast(false), 3000);

      track('share_link_copied', {
        type: movieData ? 'movie' : 'person',
        title: movieData?.title || personData?.person?.name || ''
      });
    } catch (err) {
      emitClientError(err, { context: 'copy_share_link' });
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setShowCopyToast(true);
        setTimeout(() => setShowCopyToast(false), 3000);
      } catch (e) {
        setShareFallbackLink(shareUrl);
      }
      document.body.removeChild(textarea);
    }
  }, [movieData, personData]);

  const handleGoHome = useCallback(() => {
    navigate('/');
    startTransition(() => {
      setCurrentView('discovery');
      setMovieData(null);
      setPersonData(null);
      setCurrentQuery('');
    });
    scrollMainContentToTop();
  }, [navigate, scrollMainContentToTop]);

  const handleOpenWatchlists = useCallback(() => {
    navigate('/watchlists');
  }, [navigate]);


  const handleOpenSettings = useCallback(() => {
    navigate('/settings');
  }, [navigate]);

  const handleOpenTitle = useCallback(async (
    item: { id: number; mediaType: 'movie' | 'tv' },
    provider?: AIProvider,
    options: { skipNavigate?: boolean } = {}
  ) => {
    const path = `/${item.mediaType}/${item.id}`;
    const request = beginEntityLoad();
    if (!options.skipNavigate) {
      navigate(path);
    }
    scrollMainContentToTop();

    const activeProvider = provider || selectedProvider || 'groq';
    setSelectedProvider(activeProvider);

    const normalizeTvShow = (data: any) => {
      if (!data) return data;
      const rawTvShow = data.tvShow || data.tv_show;
      if (rawTvShow) {
        data.tvShow = {
          status: rawTvShow.status || '',
          premiered: rawTvShow.premiered || rawTvShow.premiere_date || null,
          ended: rawTvShow.ended || rawTvShow.end_date || null,
          totalSeasons: typeof rawTvShow.totalSeasons === 'number' ? rawTvShow.totalSeasons : typeof rawTvShow.total_seasons === 'number' ? rawTvShow.total_seasons : 0,
          totalEpisodes: typeof rawTvShow.totalEpisodes === 'number' ? rawTvShow.totalEpisodes : typeof rawTvShow.total_episodes === 'number' ? rawTvShow.total_episodes : 0,
          network: rawTvShow.network || '',
          language: rawTvShow.language || '',
          officialSite: rawTvShow.officialSite || rawTvShow.official_site || null,
          seasons: (Array.isArray(rawTvShow.seasons) ? rawTvShow.seasons : []).map((s: any) => ({
            number: s.number ?? 0,
            name: s.name ?? '',
            episodeCount: typeof s.episodeCount === 'number' ? s.episodeCount : typeof s.episode_count === 'number' ? s.episode_count : 0,
            premiereDate: s.premiereDate || s.premiere_date || null,
            endDate: s.endDate || s.end_date || null,
            image: s.image,
            summary: s.summary
          })),
          episodes: (Array.isArray(rawTvShow.episodes) ? rawTvShow.episodes : []).map((e: any) => ({
            id: e.id ?? 0,
            season: e.season ?? 0,
            episode: typeof e.episode === 'number' ? e.episode : typeof e.number === 'number' ? e.number : 0,
            name: e.name ?? '',
            airdate: e.airdate ?? e.air_date ?? '',
            runtime: e.runtime ?? null,
            rating: e.rating ?? null,
            image: e.image,
            summary: e.summary
          }))
        };
      }
      return data;
    };

    // ── Cache check ────────────────────────────────────────────────────────
    const cKey = movieCacheKey(item.id, item.mediaType === 'tv');
    const cached = cacheGet<any>('movie', cKey);
    if (cached) {
      debugLog('[cache] movie hit', item.id, item.mediaType);
      // Migration: Handle legacy cache format where the entire response envelope was cached
      const rawActual = (cached.ok === true && cached.data) ? cached.data : cached;
      const actualData = normalizeTvShow(rawActual);
      const actualSources = (cached.ok === true && cached.sources) ? cached.sources : null;

      // Start loading LCP images immediately before React re-renders
      if (actualData.poster_url) { const img = new Image(); img.src = actualData.poster_url; }
      if (actualData.backdrop_url) { const img = new Image(); img.src = actualData.backdrop_url; }
      startTransition(() => {
        setMovieData(actualData);
        setPersonData(null);
        setCurrentView('movie');
        setCurrentQuery(actualData?.title || '');
      });
      finishEntityLoad(request);
      return;
    }
    // ── Fetch ───────────────────────────────────────────────────────────────
    startTransition(() => {
      setMovieData(null);
      setPersonData(null);
      setCurrentView('movie');
    });
    setIsLoading(true);
    try {
      const response = await apiGet<any>(`/api/details/${item.mediaType}/${item.id}`, undefined, request.signal);
      if (request.signal.aborted) return;
      const detailsData = normalizeTvShow(response.data);
      cacheSet('movie', cKey, detailsData);
      startTransition(() => {
        setMovieData(detailsData);
        setCurrentQuery(detailsData?.title || '');
      });
    } catch (err: any) {
      if (request.signal.aborted) return;
      emitClientError(err, { context: 'open_title', itemId: item.id });
      setFailedEntity(entityFailure(path, err));
    } finally {
      finishEntityLoad(request);
    }
  }, [beginEntityLoad, finishEntityLoad, navigate, scrollMainContentToTop, selectedProvider]);

  const handleSendMessage = useCallback(async (
    message: string,
    _complexity: QueryComplexity,
    _provider: AIProvider = 'groq',
    options: { skipNavigate?: boolean } = {}
  ) => {
    const normalizedMessage = message.trim();
    if (!normalizedMessage) return;

    setError(null);
    setCurrentQuery(normalizedMessage);
    startTransition(() => {
      setCurrentView('search');
      setMovieData(null);
      setPersonData(null);
      setShortlistCandidates(null);
    });
    if (!options.skipNavigate) {
      navigate(`/search?q=${encodeURIComponent(normalizedMessage)}`);
    }
    scrollMainContentToTop('auto');

    if (user?.id && isSupabaseConfigured && supabase && lastSearchQueryRef.current !== normalizedMessage) {
      lastSearchQueryRef.current = normalizedMessage;
      try {
        const { error } = await supabase.from('search_history').insert({
          user_id: user.id,
          query: normalizedMessage
        });
        if (error) {
           emitClientError(error, { context: 'supabase_insert_search_history', query: normalizedMessage });
        }
      } catch (err) {
        emitClientError(err, { context: 'search_history_insert_exception', query: normalizedMessage });
      }
    }
  }, [navigate, scrollMainContentToTop, user?.id]);

  const handleQuickSearch = useCallback((title: string) => {
    handleSendMessage(title, QueryComplexity.SIMPLE, 'groq');
  }, [handleSendMessage]);

  const handleSaveMovieToWatchlist = useCallback(async (
    folderId: string,
    movie: MovieData,
    savedTitle?: string
  ) => {
    // ── Duplicate check ──
    const targetFolder = watchlists.find((f) => f.id === folderId);
    if (targetFolder) {
      const targetKey = movie.tmdb_id ? `tmdb:${movie.tmdb_id}` : `${movie.title}-${movie.year}-${movie.type}`.toLowerCase();
      const alreadyExists = targetFolder.items.some((existing) => {
        const existingKey = existing.movie?.tmdb_id ? `tmdb:${existing.movie.tmdb_id}` : `${existing.movie?.title}-${existing.movie?.year}-${existing.movie?.type}`.toLowerCase();
        return existingKey === targetKey;
      });
      if (alreadyExists) {
        showActionToast({
          kind: 'watchlist',
          message: `Already saved in "${targetFolder.name}"`,
          onUndo: async () => { /* no-op */ }
        });
        return;
      }
    }

    try {
      const receipt = await saveToFolder(folderId, movie, savedTitle);
      showActionToast({
        kind: 'watchlist',
        message: 'Saved to Watchlist',
        onUndo: async () => {
          await rollbackSave(receipt);
        }
      });
    } catch (error) {
      setError('Failed to save title to watchlist');
      throw error;
    }
  }, [rollbackSave, saveToFolder, showActionToast, watchlists]);

  const handleBriefMe = useCallback(async (name: string) => {
    try {
      setIsLoading(true);
      const json = await apiPost<any>('/api/query', { q: name, mode: 'detailed' });
      
      if (json?.ok && json?.summary) {
        startTransition(() => {
          setSummaryModal({ title: name, short: json?.summary?.summary_short, long: json?.summary?.summary_long });
        });
      } else {
        emitClientError(new Error(json?.error || 'Brief Me returned ok: false'), { context: 'brief_me', titleName: name });
        setError('Failed to summarize title. Please try again.');
      }
    } catch (e: any) {
      emitClientError(e, { context: 'brief_me_exception', titleName: name });
      setError('Failed to summarize title. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleSuggestionSelect = useCallback(async (suggestion: SuggestionItem) => {
    setCurrentQuery(suggestion.title);

    try {
      if (suggestion.type === 'person') {
        await openPersonById(Number(suggestion.id), suggestion.title);
      } else {
        const mediaType = suggestion.media_type === 'tv' ? 'tv' : 'movie';
        await handleOpenTitle({ id: suggestion.id, mediaType }, selectedProvider);
      }
    } catch (err: any) {
      emitClientError(err, { context: 'suggestion_select', suggestion });
      setError('Failed to load the selected item. Please try again.');
    }
  }, [handleOpenTitle, openPersonById, selectedProvider]);

  const handleShortlistSelect = useCallback(async (candidate: AmbiguousCandidate) => {
    setShortlistCandidates(null);
    if (candidate.type === 'person') {
      await openPersonById(candidate.id, candidate.title);
      return;
    }

    const mediaType = candidate.media_type === 'tv' ? 'tv' : 'movie';
    await handleOpenTitle({ id: candidate.id, mediaType });
  }, [handleOpenTitle, openPersonById]);



  useEffect(() => {
    const routeKey = `${location.pathname}${location.search}`;
    if (lastHandledRouteRef.current === routeKey) {
      return;
    }
    lastHandledRouteRef.current = routeKey;

    const route = parseAppRoute(location.pathname, location.search);

    if (route.kind === 'home' || route.kind === 'search') {
      const request = entityRequestRef.current;
      if (request) {
        request.abort();
        finishEntityLoad(request);
      }
    }

    if (route.kind === 'home') {
      setCurrentView('discovery');
      return;
    }

    if (route.kind === 'search') {
      setCurrentQuery(route.query || '');
      setCurrentView('search');
      setMovieData(null);
      setPersonData(null);
      if (route.query) {
        track('shared_link_opened', { query: route.query, type: 'search-route' });
      }
      return;
    }

    if ((route.kind === 'movie' || route.kind === 'tv') && route.id) {
      const mediaType = route.kind === 'tv' ? 'tv' : 'movie';
      void handleOpenTitle({ id: route.id, mediaType }, selectedProvider, { skipNavigate: true });
      return;
    }

    if (route.kind === 'person' && route.id) {
      void openPersonById(route.id, undefined, { skipNavigate: true });
      return;
    }

  }, [
    location.pathname,
    location.search,
    finishEntityLoad,
    navigate,
    openPersonById,
    handleOpenTitle,
    selectedProvider
  ]);

  const failure = failedEntity?.path === activeEntityPath ? failedEntity : undefined;
  const retryEntity = () => {
    if (activeRoute.kind === 'person' && activeRoute.id) {
      void openPersonById(activeRoute.id, undefined, { skipNavigate: true });
    } else if ((activeRoute.kind === 'movie' || activeRoute.kind === 'tv') && activeRoute.id) {
      void handleOpenTitle({ id: activeRoute.id, mediaType: activeRoute.kind }, selectedProvider, { skipNavigate: true });
    }
  };

  return (
    <>
      <div className="app-container has-overlay-header">
        {/* Revamped Adaptive Floating Glass Island Header */}
        <AppHeader
          user={user}
          isCloud={isCloud}
          isSyncing={isSyncing}
          canShare={Boolean(movieData || personData)}
          totalWatchlistItems={totalWatchlistItems}
          initialQuery={currentQuery || new URLSearchParams(location.search).get('q') || ''}
          isLoading={isLoading}
          onGoHome={handleGoHome}
          onSearch={handleSendMessage}
          onSuggestionSelect={handleSuggestionSelect}
          onOpenWatchlists={handleOpenWatchlists}
          onOpenSettings={handleOpenSettings}
          onShare={handleShare}
          onQuickSaveToWatchlist={handleQuickSaveToWatchlist}
          headerUtilityMenu={
            <HeaderUtilityMenu
              user={user}
              isCloud={isCloud}
              isSyncing={isSyncing}
              canShare={Boolean(movieData || personData)}
              onOpenWatchlists={handleOpenWatchlists}
              onOpenSettings={handleOpenSettings}
              onShare={handleShare}
            />
          }
        />

        {quickSaveTarget && (
          <div className="fixed inset-0 z-[10001] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="quick-save-title" onClick={closeQuickSaveModal}>
            <div
              ref={quickSaveDialogRef}
              tabIndex={-1}
              className="w-full max-w-xl bg-brand-surface border border-white/10 rounded-2xl shadow-2xl overflow-hidden h-[92dvh] max-h-[92dvh] sm:h-[88dvh] sm:max-h-[88dvh] flex flex-col min-h-0 animate-scale-up"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/10 flex-shrink-0">
                <div>
                  <h3 id="quick-save-title" className="text-lg font-bold text-white">Save to watchlist</h3>
                  <p className="text-sm text-brand-text-dark mt-1 line-clamp-1">{quickSaveTarget.title}</p>
                </div>
                <button type="button" onClick={closeQuickSaveModal} className="p-2 rounded-lg hover:bg-white/10 text-white" aria-label="Close save dialog">
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-5 overflow-y-auto overscroll-contain flex-1 min-h-0 min-w-0">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-brand-text-dark mb-3">Choose a folder</p>
                  <div className="grid gap-2 max-h-56 overflow-y-auto pr-1">
                    {watchlists.length > 0 ? watchlists.map((folder) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => setQuickSaveFolderId(folder.id)}
                        className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors ${quickSaveFolderId === folder.id ? 'border-brand-primary bg-brand-primary/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/8 border border-white/10 text-white">
                            <WatchlistIconBadge iconKey={folder.icon} className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-white font-semibold truncate">{folder.name}</div>
                            <div className="text-xs text-brand-text-dark">{folder.items.length} titles</div>
                          </div>
                        </div>
                      </button>
                    )) : (
                      <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-brand-text-light">
                        No watchlists yet. Create one below to save this title.
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-widest text-brand-text-dark">Or create a new folder</div>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <input
                      value={quickSaveNewFolderName}
                      onChange={(event) => setQuickSaveNewFolderName(event.target.value)}
                      placeholder="New folder name"
                      className="w-full rounded-lg bg-black/30 border border-white/10 px-4 py-3 text-white placeholder:text-brand-text-dark focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
                  <WatchlistIconPicker selectedIcon={quickSaveNewFolderIcon} onSelect={setQuickSaveNewFolderIcon} compactLabel="Pick a folder icon" />
                  <div className="flex items-center gap-3 py-1">
                    <label className="flex items-center gap-2.5 cursor-pointer group">
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={quickSaveNewFolderPublic}
                        onChange={(e) => setQuickSaveNewFolderPublic(e.target.checked)}
                      />
                      <div 
                        className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${quickSaveNewFolderPublic ? 'bg-brand-primary border-brand-primary' : 'border-white/20 group-hover:border-white/40'}`}
                        aria-hidden="true"
                      >
                        {quickSaveNewFolderPublic && <CheckIcon className="w-3.5 h-3.5 text-white" />}
                      </div>
                      <span className="text-sm text-brand-text-light font-medium select-none">Make this watchlist public</span>
                    </label>
                  </div>
                  <p className="text-xs text-brand-text-dark">If you type a new folder name, it will be created when you save.</p>
                </div>

              </div>

              <div className="flex-shrink-0 flex items-center justify-end gap-3 px-4 sm:px-6 py-4 border-t border-white/10 bg-brand-surface/50 backdrop-blur-sm">
                <button type="button" onClick={closeQuickSaveModal} className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-colors">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmQuickSave}
                  className="px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-secondary text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  disabled={!canSubmitQuickSave({
                    target: quickSaveTarget,
                    folderId: quickSaveFolderId,
                    newFolderName: quickSaveNewFolderName,
                    newFolderColor: quickSaveNewFolderColor,
                    newFolderIcon: quickSaveNewFolderIcon
                  })}
                >
                  Save Title
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Copy Toast Notification */}
        {
          showCopyToast && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[10000] animate-fade-in">
              <div className="bg-brand-primary text-white px-6 py-3 rounded-lg shadow-2xl flex items-center gap-3 border border-brand-primary/50">
                <ClipboardIcon className="w-5 h-5" />
                <span className="font-semibold">Link copied to clipboard!</span>
              </div>
            </div>
          )
        }

        {actionToast && (
          <div className="mm-action-toast-shell z-[10000]">
            <ActionToast
              kind={actionToast.kind}
              message={actionToast.message}
              isUndoing={undoingToastId === actionToast.id}
              onDismiss={dismissActionToast}
              onUndo={() => {
                if (undoingToastId === actionToast.id) return;
                setUndoingToastId(actionToast.id);
                void actionToast.onUndo()
                  .then(() => dismissActionToast())
                  .catch(() => {
                    setError('Failed to undo that action');
                    dismissActionToast();
                  });
              }}
            />
          </div>
        )}

        {/* Error Banner */}
        {
          error && (
            <div className="flex-shrink-0 px-3 md:px-6 py-2">
              <ErrorBanner message={error} onClose={() => setError(null)} />
            </div>
          )
        }

        {/* Main Content Area - Full width Featured UI */}
        <main className="main-content">
          <Suspense
            fallback={
              <div className="w-full flex items-center justify-center py-10 text-sm text-brand-text-light/80">
                Loading content…
              </div>
            }
          >
            {failure ? (
              <div className="flex min-h-[60vh] items-center justify-center p-6 text-center">
                <div>
                  {failure.missing && <SeoHead title="Title Not Found" path={failure.path} missing />}
                  <h1 className="text-xl font-bold text-brand-text-light">
                    {failure.missing ? 'Details not found' : 'Details temporarily unavailable'}
                  </h1>
                  <div className="mt-4 flex justify-center gap-4 text-sm">
                    {!failure.missing && <button type="button" className="underline" onClick={retryEntity}>Try again</button>}
                    <a className="underline" href="/search">Search instead</a>
                    <a className="underline" href="/">Go home</a>
                  </div>
                </div>
              </div>
            ) : currentView === 'discovery' ? (
              <ErrorBoundary key="discovery">
                <DiscoveryPage
                  onOpenTitle={(item) => handleOpenTitle(item)}
                  onRunQuery={(nextQuery) => handleSendMessage(nextQuery, QueryComplexity.SIMPLE, 'groq')}
                  isWatched={(id, mediaType) => isWatched(String(id), mediaType)}
                  onToggleWatched={(item) => { void runWatchedToggle({
                    tmdb_id: String(item.id),
                    media_type: item.media_type,
                    title: item.title,
                    poster_url: item.poster_url ?? undefined,
                    year: item.year ?? undefined,
                  }); }}
                  onQuickSaveToWatchlist={handleQuickSaveToWatchlist}
                  watchlists={watchlists}
                />
              </ErrorBoundary>
            ) : currentView === 'search' ? (
              <ErrorBoundary key={`search-${currentQuery}`}>
                <SearchResultsPage
                  query={new URLSearchParams(location.search).get('q') || currentQuery}
                  onSearchQuery={(nextQuery) => handleSendMessage(nextQuery, QueryComplexity.SIMPLE)}
                  onOpenTitle={(item) => handleOpenTitle(item)}
                  onOpenPerson={(personId, name) => {
                    void openPersonById(personId, name);
                  }}
                  isWatched={(id, mediaType) => isWatched(String(id), mediaType)}
                  onToggleWatched={(item) => { void runWatchedToggle({
                    tmdb_id: String(item.id),
                    media_type: item.media_type,
                    title: item.title,
                    poster_url: item.poster_url ?? undefined,
                    year: item.year ?? undefined,
                  }); }}
                  onQuickSaveToWatchlist={handleQuickSaveToWatchlist}
                />
              </ErrorBoundary>
            ) : currentView === 'person' ? (
              <ErrorBoundary key={`person-${personData?.person?.id || 'empty'}`}>
                <PersonDisplay
                  data={personData}
                  isLoading={isLoading}
                  onQuickSearch={handleQuickSearch}
                  onBriefMe={handleBriefMe}
                  onOpenTitle={(item) => handleOpenTitle(item, selectedProvider)}
                  onOpenPerson={(personId, name) => {
                    void openPersonById(personId, name);
                  }}
                  isWatched={(id, mediaType) => isWatched(String(id), mediaType)}
                  onToggleWatched={(item) => { void runWatchedToggle({
                    tmdb_id: String(item.id),
                    media_type: item.media_type,
                    title: item.title,
                    poster_url: item.poster_url ?? undefined,
                    year: item.year ?? undefined,
                  }); }}
                  onQuickSaveToWatchlist={handleQuickSaveToWatchlist}
                  watchlists={watchlists}
                />
              </ErrorBoundary>
            ) : (
              <ErrorBoundary key={`movie-${movieData?.tmdb_id || 'empty'}`}>
                <MovieDisplay
                  movie={movieData}
                  isLoading={isLoading}
                  selectedProvider={selectedProvider}
                  onFetchFullPlot={async (title: string, year: string, type: string) => {
                    const cleanTitle = title.trim();
                    const normalizedType = type === 'show' ? 'tv' : (type || (movieData?.tvShow ? 'tv' : 'movie'));
                    const res = await apiPost<any>('/api/query', {
                      q: cleanTitle,
                      id: movieData?.tmdb_id,
                      type: normalizedType,
                      mode: 'full_plot',
                    });
                    return res?.summary?.summary_long || "Plot details unavailable";
                  }}
                  onQuickSearch={handleQuickSearch}
                  onOpenSearch={() => navigate('/search')}
                  onGoHome={handleGoHome}
                  onOpenPerson={(personId, name) => {
                    void openPersonById(personId, name);
                  }}
                  onOpenTitle={(item) => handleOpenTitle(item, selectedProvider)}
                watchlists={watchlists}
                onCreateWatchlist={addFolder}
                onSaveToWatchlist={handleSaveMovieToWatchlist}
                isWatched={movieData ? isWatched(
                  String(movieData.tmdb_id || ''),
                  movieData.tvShow ? 'tv' : 'movie'
                ) : false}
                onToggleWatched={() => {
                  if (!movieData) return;
                  void runWatchedToggle({
                    tmdb_id: String(movieData.tmdb_id || ''),
                    media_type: movieData.tvShow ? 'tv' : 'movie',
                    title: movieData.title,
                    poster_url: movieData.poster_url,
                    year: movieData.year,
                  });
                }}
                onToggleRelatedWatched={(entry) => {
                  void runWatchedToggle({
                    tmdb_id: entry.tmdb_id,
                    media_type: entry.media_type,
                    title: entry.title,
                    poster_url: entry.poster_url ?? undefined,
                    year: entry.year ?? undefined,
                  });
                }}
                isRelatedWatched={(tmdbId, mediaType) => isWatched(tmdbId, mediaType)}
                onQuickSaveToWatchlist={handleQuickSaveToWatchlist}
              />
              </ErrorBoundary>
            )}
          </Suspense>

          {/* Revamped Floating Cinematic Footer Island */}
          <AppFooter />
        </main>

      </div >
      {/* Summary Modal */}
      {
        summaryModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-2xl bg-brand-surface border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl p-4 sm:p-5 modal-mobile-slide">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-semibold">Brief: {summaryModal.title}</h3>
                <button onClick={() => setSummaryModal(null)} className="p-2.5 rounded-lg hover:bg-white/10 touch-target" aria-label="Close">
                  <XMarkIcon className="w-4 h-4" />
                </button>
              </div>
              {summaryModal.short && (
                <div className="mb-3 text-sm text-brand-text-light">{summaryModal.short}</div>
              )}
              {summaryModal.long && (
                <div className="text-sm whitespace-pre-wrap text-brand-text-light max-h-[60vh] overflow-y-auto">{summaryModal.long}</div>
              )}
            </div>
          </div>
        )
      }

      {/* Watchlists Modal */}


      {shortlistCandidates && shortlistCandidates.length > 0 && (
        <AmbiguousModal
          mode="person-shortlist"
          candidates={shortlistCandidates}
          onSelect={handleShortlistSelect}
          onClose={() => setShortlistCandidates(null)}
        />
      )}

      <NoticeDialog
        open={Boolean(shareFallbackLink)}
        title="Copy this link to share"
        description={shareFallbackLink || undefined}
        onClose={() => setShareFallbackLink(null)}
      />

      <MigrationModal />

    </>
  );
};

export default App;
