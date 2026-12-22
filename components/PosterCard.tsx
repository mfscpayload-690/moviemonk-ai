import type { FC, MouseEvent } from 'react';
import { memo, useCallback, useEffect, useRef } from 'react';
import { DiscoveryItem } from '../types';
import RatingDisplay from './RatingDisplay';
import { TagIcon, WatchedIcon } from './icons';
import { useActionFeedback } from '../hooks/useActionFeedback';
import { buildRevealStyle, getRevealClassName, useScrollReveal } from '../hooks/useScrollReveal';

interface PosterCardProps {
  item: DiscoveryItem;
  sectionKey?: string;
  position?: number;
  eager?: boolean;
  onView?: (item: DiscoveryItem, sectionKey: string, position: number) => void;
  onOpen?: (item: DiscoveryItem, sectionKey: string, position: number) => void;
  onOpenTitle: (item: { id: number; mediaType: 'movie' | 'tv' }) => void;
  isWatched?: boolean;
  onToggleWatched?: (item: DiscoveryItem) => void;
  onQuickSaveToWatchlist?: (item: DiscoveryItem) => void;
}

// Discovery posters come from these two CDNs. Never use a response-provided origin.
function posterSource(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  try {
    const url = new URL(value);
    if (url.username || url.password) return undefined;
    if (url.origin === 'https://image.tmdb.org' && url.pathname.startsWith('/t/p/')) {
      return `https://image.tmdb.org${url.pathname}`;
    }
    if (url.origin === 'https://static.tvmaze.com' && url.pathname.startsWith('/uploads/images/')) {
      return `https://static.tvmaze.com${url.pathname}`;
    }
  } catch {
    // Malformed provider data uses the existing poster placeholder.
  }
  return undefined;
}

const formatRating = (rating: number | null) => (
  typeof rating === 'number' && Number.isFinite(rating) ? rating.toFixed(1) : 'N/A'
);

const PosterCard: FC<PosterCardProps> = ({
  item,
  sectionKey = 'unknown',
  position = -1,
  eager = false,
  onView,
  onOpen,
  onOpenTitle,
  isWatched = false,
  onToggleWatched,
  onQuickSaveToWatchlist
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const { ref: revealRef, isRevealed } = useScrollReveal<HTMLDivElement>({ initialVisible: eager });
  const { triggerFeedback, isFeedbackActive } = useActionFeedback();
  const posterUrl = posterSource(item.poster_url);
  const id = typeof item.id === 'number' ? Number(item.id) : NaN;
  const mediaType = item.media_type === 'tv' ? 'tv' : item.media_type === 'movie' ? 'movie' : undefined;
  const href = mediaType && Number.isSafeInteger(id) && id > 0
    ? (mediaType === 'tv' ? '/tv/' : '/movie/') + encodeURIComponent(id)
    : undefined;

  const setCardRefs = useCallback((node: HTMLDivElement | null) => {
    cardRef.current = node;
    revealRef(node);
  }, [revealRef]);

  const handleOpen = () => {
    if (!href || !mediaType) return;
    onOpen?.(item, sectionKey, position);
    onOpenTitle({ id, mediaType });
  };

  const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    handleOpen();
  };

  useEffect(() => {
    if (!cardRef.current || typeof IntersectionObserver === 'undefined' || !onView) return;

    let hasReportedView = false;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || hasReportedView) return;
        hasReportedView = true;
        onView(item, sectionKey, position);
        observer.disconnect();
      },
      { threshold: 0.55 }
    );

    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [item, onView, position, sectionKey]);

  return (
    <div
      ref={setCardRefs}
      className={getRevealClassName(isRevealed, 'rise-up', 'discovery-poster-card group')}
      data-reveal-variant="rise-up"
      style={buildRevealStyle(Math.max(0, Math.min(position, 8)) * 60, 420)}
    >
      <div className="discovery-poster-frame relative">
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={`${item.title} poster`}
            className="discovery-poster-image"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            sizes="(max-width: 640px) 42vw, (max-width: 1024px) 28vw, 190px"
          />
        ) : (
          <div className="discovery-poster-empty">
            <span>{item.media_type === 'tv' ? 'Show' : 'Movie'}</span>
          </div>
        )}
        {!(onQuickSaveToWatchlist || onToggleWatched) && (
          <span className="discovery-poster-plus" aria-hidden="true">+</span>
        )}
        {onQuickSaveToWatchlist && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); triggerFeedback('save'); onQuickSaveToWatchlist(item); }}
            aria-label={`Save ${item.title} to watchlist`}
            title="Save to watchlist"
            className={`absolute top-1.5 left-1.5 z-10 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 shadow-lg bg-black/50 text-white/70 hover:bg-violet-500/90 hover:text-white hover:scale-110 border border-white/20 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 mm-action-feedback ${isFeedbackActive('save') ? 'is-feedback-active' : ''}`}
          >
            <TagIcon className="w-3.5 h-3.5" />
          </button>
        )}
        {onToggleWatched && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); triggerFeedback('watch'); onToggleWatched(item); }}
            aria-label={isWatched ? 'Mark as unwatched' : 'Mark as watched'}
            title={isWatched ? 'Watched' : 'Mark as watched'}
            className={`absolute top-1.5 right-1.5 z-10 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 shadow-lg opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 mm-action-feedback ${isFeedbackActive('watch') ? 'is-feedback-active' : ''} ${isWatched
                ? 'bg-green-500 text-white scale-100'
                : 'bg-black/50 text-white/60 hover:bg-green-500/90 hover:text-white hover:scale-110 border border-white/20'
              }`}
          >
            <WatchedIcon className="w-3.5 h-3.5" filled={isWatched} />
          </button>
        )}
      </div>
      {href ? (
        <a
          className="discovery-poster-title discovery-poster-link"
          href={href}
          onClick={handleLinkClick}
          aria-label={`Open ${item.title}${item.year ? ` (${item.year})` : ''}`}
        >
          {item.title}
        </a>
      ) : (
        <span className="discovery-poster-title">{item.title}</span>
      )}
      <div className="discovery-poster-meta flex items-center justify-between">
        <span>{item.year || 'TBA'}</span>
        <RatingDisplay score={item.rating} size="sm" compact={true} />
      </div>
    </div>
  );
};

export default memo(PosterCard);
