import LiquidGlass from './LiquidGlass';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { Logo } from '../icons';
import { SearchCapsule } from './SearchCapsule';
import { WatchlistHeaderButton } from './WatchlistHeaderButton';
import { UserProfileMenu } from './UserProfileMenu';
import { CommandPaletteModal } from './CommandPaletteModal';
import { QueryComplexity, SuggestionItem } from '../../types';
import { QuickSaveTitle } from '../../lib/quickSave';

interface DiscoveryHeaderProps {
  mode?: 'discovery';
  user: User | null;
  isCloud: boolean;
  isSyncing: boolean;
  canShare: boolean;
  totalWatchlistItems: number;
  initialQuery?: string;
  isLoading?: boolean;
  onGoHome: () => void;
  onSearch: (query: string, complexity: QueryComplexity) => void;
  onSuggestionSelect?: (suggestion: SuggestionItem) => void;
  onOpenWatchlists: () => void;
  onOpenSettings: () => void;
  onShare: () => void;
  onQuickSaveToWatchlist?: (title: QuickSaveTitle) => void;
  headerUtilityMenu?: React.ReactNode;
}

export type AppHeaderProps = DiscoveryHeaderProps | {
  mode: 'back';
  backTo?: string;
  backLabel?: string;
  showMobileWordmark?: boolean;
};

export const AppHeader: React.FC<AppHeaderProps> = (props) => {
  const discovery = props.mode === 'back' ? null : props;
  const hasSearch = discovery !== null;
  const [isScrolled, setIsScrolled] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [scrollbarOffset, setScrollbarOffset] = useState(0);

  // Measure main content scrollbar gutter to maintain perfect horizontal symmetry
  useEffect(() => {
    const measureScrollbar = () => {
      const mainEl = document.querySelector('.main-content') as HTMLElement | null;
      if (mainEl) {
        const offset = mainEl.offsetWidth - mainEl.clientWidth;
        setScrollbarOffset(offset > 0 ? offset : 0);
      }
    };

    measureScrollbar();
    window.addEventListener('resize', measureScrollbar, { passive: true });

    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(measureScrollbar)
      : null;
    const mainEl = document.querySelector('.main-content');
    if (mainEl && observer) {
      observer.observe(mainEl);
    }

    return () => {
      window.removeEventListener('resize', measureScrollbar);
      observer?.disconnect();
    };
  }, []);

  // Monitor scroll on .main-content (MovieMonk's actual scroll container) and window
  useEffect(() => {
    const mainEl = document.querySelector('.main-content');
    let previous: boolean | undefined;
    const handleScroll = () => {
      const scrollTop = Math.max(mainEl?.scrollTop ?? 0, window.scrollY);
      const scrolled = scrollTop > 24;
      if (previous === scrolled) return;
      previous = scrolled;
      setIsScrolled(scrolled);
    };

    if (mainEl) {
      mainEl.addEventListener('scroll', handleScroll, { passive: true });
    }
    window.addEventListener('scroll', handleScroll, { passive: true });

    handleScroll();

    return () => {
      if (mainEl) {
        mainEl.removeEventListener('scroll', handleScroll);
      }
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Global keyboard shortcut to open palette: ⌘K, Ctrl+K, or "/"
  useEffect(() => {
    if (!hasSearch) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen(true);
        return;
      }
      if (
        e.key === '/' &&
        !isPaletteOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setIsPaletteOpen(true);
      }
    };

    const handleCustomOpen = () => setIsPaletteOpen(true);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-command-palette', handleCustomOpen);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-command-palette', handleCustomOpen);
    };
  }, [hasSearch, isPaletteOpen]);

  const brandClassName = 'flex items-center gap-2 sm:gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50 rounded-lg flex-shrink-0';
  const brand = (
    <>
      <Logo className="w-8 h-8 sm:w-9 sm:h-9 text-primary drop-shadow-glow flex-shrink-0" />
      <span
        className={`brand-signature title-font text-lg sm:text-2xl font-bold tracking-tight select-none ${
          props.mode === 'back' && props.showMobileWordmark ? 'brand-signature--mobile' : ''
        }`}
        aria-label="MovieMonk"
      >
        <span className="brand-signature-movie">Movie</span>
        <span className="brand-signature-monk">Monk</span>
      </span>
    </>
  );

  return (
    <>
      <header
        style={{ right: `${scrollbarOffset}px` }}
        className={`app-header app-header--liquid sticky top-0 z-50 transition-all duration-300 ease-out flex shrink-0 items-center justify-between gap-2.5 sm:gap-4 mx-2.5 sm:mx-4 md:mx-5 mt-2 sm:mt-2.5 px-2.5 sm:px-4 rounded-2xl ${
          hasSearch ? 'md:grid md:grid-cols-[1fr_minmax(0,34rem)_1fr]' : ''
        } ${isScrolled ? 'is-scrolled' : ''}`}
      >
        <LiquidGlass />
        <div className="flex items-center justify-start flex-shrink-0">
          {props.mode === 'back' ? (
            <Link to="/" className={brandClassName} aria-label="Go to discovery home">
              {brand}
            </Link>
          ) : (
            <button type="button" className={brandClassName} onClick={props.onGoHome} aria-label="Go to discovery home">
              {brand}
            </button>
          )}
        </div>

        {props.mode === 'back' ? (
          <Link
            to={props.backTo ?? '/'}
            className="app-search-island group flex shrink-0 items-center gap-1.5 sm:gap-2 h-9 px-3 sm:px-3.5 rounded-full text-xs sm:text-sm font-medium text-white/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50"
          >
            <ArrowLeft aria-hidden="true" className="w-4 h-4" />
            {props.backLabel ?? 'Back to app'}
          </Link>
        ) : (
          <>
            <div className="flex-1 md:flex-initial w-full max-w-xl mx-auto flex justify-center min-w-0">
              <SearchCapsule
                query={props.initialQuery}
                analysisMode={QueryComplexity.SIMPLE}
                isOpen={isPaletteOpen}
                onClick={() => setIsPaletteOpen(true)}
              />
            </div>

            <div className="flex items-center justify-end gap-1.5 sm:gap-2 flex-shrink-0">
              <WatchlistHeaderButton
                className="app-search-island"
                totalCount={props.totalWatchlistItems}
                onOpenWatchlists={props.onOpenWatchlists}
              />

              <UserProfileMenu
                user={props.user}
                isCloud={props.isCloud}
                isSyncing={props.isSyncing}
                canShare={props.canShare}
                onOpenWatchlists={props.onOpenWatchlists}
                onOpenSettings={props.onOpenSettings}
                onShare={props.onShare}
              />
            </div>
          </>
        )}
      </header>

      {discovery && (
        <CommandPaletteModal
          isOpen={isPaletteOpen}
          onClose={() => setIsPaletteOpen(false)}
          initialQuery={discovery.initialQuery ?? ''}
          onSearch={discovery.onSearch}
          onSuggestionSelect={discovery.onSuggestionSelect}
          onQuickSaveToWatchlist={discovery.onQuickSaveToWatchlist}
          isLoading={discovery.isLoading ?? false}
        />
      )}
    </>
  );
};

export default AppHeader;
