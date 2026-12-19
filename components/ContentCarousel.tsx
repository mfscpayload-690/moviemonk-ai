import { memo, useState } from 'react';
import type { FC, KeyboardEvent } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { DiscoveryItem } from '../types';
import PosterCard, { posterTarget } from './PosterCard';
import SkeletonCard from './SkeletonCard';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

const INITIAL_POSTER_COUNT = 3;

interface ContentCarouselProps {
  lowPower: boolean;
  belowFold: boolean;
  sectionKey: string;
  title: string;
  items: DiscoveryItem[];
  isLoading?: boolean;
  draggable?: boolean;
  dragHandleLabel?: string;
  isDropTarget?: boolean;
  headerActions?: React.ReactNode;
  onDragStart?: (sectionKey: string) => void;
  onDragOver?: (sectionKey: string) => void;
  onDrop?: (sectionKey: string) => void;
  onSectionVisible?: (sectionKey: string, title: string, itemCount: number) => void;
  onSectionSkipped?: (sectionKey: string, title: string, itemCount: number) => void;
  onCardView?: (item: DiscoveryItem, sectionKey: string, position: number) => void;
  onCardOpen?: (item: DiscoveryItem, sectionKey: string, position: number) => void;
  onOpenTitle: (item: { id: number; mediaType: 'movie' | 'tv' }) => void;
  isWatched?: (id: number, mediaType: 'movie' | 'tv') => boolean;
  onToggleWatched?: (item: DiscoveryItem) => void;
  onQuickSaveToWatchlist?: (item: DiscoveryItem) => void;
}

const ContentCarousel: FC<ContentCarouselProps> = ({
  lowPower,
  belowFold,
  sectionKey,
  title,
  items,
  isLoading = false,
  draggable = false,
  dragHandleLabel = 'Reorder section',
  isDropTarget = false,
  headerActions,
  onDragStart,
  onDragOver,
  onDrop,
  onSectionVisible,
  onSectionSkipped,
  onCardView,
  onCardOpen,
  onOpenTitle,
  isWatched,
  onToggleWatched,
  onQuickSaveToWatchlist
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const [range, setRange] = useState({ start: 0, end: INITIAL_POSTER_COUNT + 2 });
  const [keyboardMode, setKeyboardMode] = useState(false);
  const windowed = lowPower && !keyboardMode && items.length > INITIAL_POSTER_COUNT + 2;
  const viewed = useRef(new Set<string>());
  const reportView = useCallback((item: DiscoveryItem, section: string, position: number) => {
    // A swipe can remount a poster several times in the same rail.
    const key = `${item.media_type}-${item.id}`;
    if (viewed.current.has(key)) return;
    viewed.current.add(key);
    onCardView?.(item, section, position);
  }, [onCardView]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || isLoading) return;

    let stride = 0;
    let frame = 0;
    let lastColumn = -1;
    let left: boolean | undefined;
    let right: boolean | undefined;

    const updateBounds = () => {
      frame = 0;
      const { scrollLeft, scrollWidth, clientWidth } = scroller;
      const nextLeft = scrollLeft > 8;
      const nextRight = scrollLeft + clientWidth < scrollWidth - 8;
      if (left !== nextLeft || right !== nextRight) {
        left = nextLeft;
        right = nextRight;
        setCanScrollLeft(left);
        setCanScrollRight(right);
      }
      const column = stride ? Math.floor(Math.max(0, scrollLeft) / stride) : 0;
      if (column === lastColumn) return;
      lastColumn = column;
      if (windowed && stride) {
        const start = Math.max(0, column - 2);
        const end = column + Math.ceil(clientWidth / stride) + 2;
        setRange(current => current.start === start && current.end === end ? current : { start, end });
      }
    };

    const measure = () => {
      const first = scroller.firstElementChild;
      if (windowed && first) {
        stride = first.getBoundingClientRect().width + parseFloat(getComputedStyle(scroller).columnGap);
      }
      cancelAnimationFrame(frame);
      lastColumn = -1;
      updateBounds();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(updateBounds);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(scroller);
    if (windowed && scroller.firstElementChild) observer?.observe(scroller.firstElementChild);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [items, isLoading, windowed]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!lowPower || !scroller || isLoading || keyboardMode || typeof IntersectionObserver === 'undefined') return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;

    // Warm only the mounted window and only as this row approaches the viewport.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      for (const image of scroller.querySelectorAll<HTMLImageElement>('img.discovery-poster-image')) {
        if (image.complete || image.loading === 'eager') continue;
        image.loading = 'eager';
        image.decode?.().catch(() => {
          // Normal image loading still handles a cancelled or unavailable poster.
        });
      }
    }, { rootMargin: '250px 0px' });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [lowPower, isLoading, items, range, keyboardMode]);

  useEffect(() => {
    if (!sectionRef.current || typeof IntersectionObserver === 'undefined') return;

    let hasBeenVisible = false;
    let hasSkipBeenReported = false;
    let sectionEngaged = false;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;

        if (entry.isIntersecting) {
          hasBeenVisible = true;
          onSectionVisible?.(sectionKey, title, items.length);
          return;
        }

        if (hasBeenVisible && !sectionEngaged && !hasSkipBeenReported) {
          hasSkipBeenReported = true;
          onSectionSkipped?.(sectionKey, title, items.length);
        }
      },
      { threshold: 0.35 }
    );

    observer.observe(sectionRef.current);

    const setEngaged = () => {
      sectionEngaged = true;
    };

    const scroller = scrollerRef.current;
    scroller?.addEventListener('pointerdown', setEngaged, { passive: true });
    scroller?.addEventListener('keydown', setEngaged);

    return () => {
      observer.disconnect();
      scroller?.removeEventListener('pointerdown', setEngaged);
      scroller?.removeEventListener('keydown', setEngaged);
    };
  }, [items.length, onSectionSkipped, onSectionVisible, sectionKey, title]);

  const scrollByAmount = (direction: 'left' | 'right') => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const amount = Math.max(scroller.clientWidth * 0.82, 280);
    scroller.scrollBy({
      left: direction === 'left' ? -amount : amount,
      behavior: 'smooth'
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      scrollByAmount('left');
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      scrollByAmount('right');
    }
  };

  return (
    <section
      ref={sectionRef}
      className={`discovery-section ${lowPower && belowFold ? 'defer-carousel' : ''} ${isDropTarget ? 'mm-drop-target' : ''}`}
      aria-label={title}
      draggable={draggable}
      onDragStart={() => onDragStart?.(sectionKey)}
      onDragOver={(event) => {
        if (!draggable) return;
        event.preventDefault();
        onDragOver?.(sectionKey);
      }}
      onDrop={(event) => {
        if (!draggable) return;
        event.preventDefault();
        onDrop?.(sectionKey);
      }}
    >
      <div className="discovery-section-heading">
        <div>
          <h2 className="discovery-section-title">{title}</h2>
        </div>
        <div className="mm-section-toolbar">
          {draggable && (
            <span className="mm-chip-button cursor-grab" aria-label={dragHandleLabel} title={dragHandleLabel}>
              Drag
            </span>
          )}
          {headerActions}
        </div>
      </div>

      <div className="discovery-carousel-wrapper">
        {canScrollLeft && (
          <div className="discovery-carousel-paddle discovery-carousel-paddle-left">
            <button
              type="button"
              className="discovery-carousel-overlay-arrow"
              onClick={() => scrollByAmount('left')}
              aria-label={`Scroll ${title} left`}
              tabIndex={0}
            >
              <ChevronLeftIcon className="w-5 h-5" />
            </button>
          </div>
        )}

        <div
          ref={scrollerRef}
          className="discovery-carousel"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onFocusCapture={(event) => {
            if (windowed && event.target.matches(':focus-visible')) setKeyboardMode(true);
          }}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardMode(false);
          }}
        >
          {isLoading
            ? Array.from({ length: 6 }).map((_, index) => <SkeletonCard key={index} />)
            : items.map((item, index) => {
              const key = `${item.media_type}-${item.id}`;
              if (windowed && (index < range.start || index >= range.end)) {
                // Keep native snap points, link discovery and the row's title height.
                return (
                  <div key={key} className="discovery-poster-card poster-placeholder">
                    <a className="discovery-poster-title" href={posterTarget(item).href}>{item.title}</a>
                  </div>
                );
              }
              return (
                <PosterCard
                  key={key}
                  item={item}
                  sectionKey={sectionKey}
                  position={index}
                  lowPower={lowPower}
                  eager={index < INITIAL_POSTER_COUNT && !(lowPower && belowFold)}
                  onView={onCardView ? reportView : undefined}
                  onOpen={onCardOpen}
                  onOpenTitle={onOpenTitle}
                  isWatched={isWatched?.(item.id, item.media_type)}
                  onToggleWatched={onToggleWatched}
                  onQuickSaveToWatchlist={onQuickSaveToWatchlist}
                />
              );
            })}
        </div>

        {canScrollRight && (
          <div className="discovery-carousel-paddle discovery-carousel-paddle-right">
            <button
              type="button"
              className="discovery-carousel-overlay-arrow"
              onClick={() => scrollByAmount('right')}
              aria-label={`Scroll ${title} right`}
              tabIndex={0}
            >
              <ChevronRightIcon className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

export default memo(ContentCarousel);
