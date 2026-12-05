import React, { Suspense, lazy } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import UserPreferenceEffects from './components/UserPreferenceEffects';
import ClientObservabilityEffects from './components/ClientObservabilityEffects';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomePrerender, NotFoundPage } from './components/PublicPageContent';
import { RouteSeo } from './components/SeoHead';
import { parseAppRoute } from './lib/routeState';

const App = lazy(() => import('./App-Responsive'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const WatchlistsDashboard = lazy(() =>
  import('./pages/WatchlistsDashboard').then((module) => ({ default: module.WatchlistsDashboard }))
);
const SharedWatchlistView = lazy(() =>
  import('./components/SharedWatchlistView').then((module) => ({ default: module.SharedWatchlistView }))
);
const SettingsHubPage = lazy(() =>
  import('./pages/SettingsPages').then((module) => ({ default: module.SettingsHubPage }))
);
const ProfileSettingsPage = lazy(() =>
  import('./pages/SettingsPages').then((module) => ({ default: module.ProfileSettingsPage }))
);
const PreferenceSettingsPage = lazy(() =>
  import('./pages/SettingsPages').then((module) => ({ default: module.PreferenceSettingsPage }))
);
const AuthCallbackPage = lazy(() =>
  import('./pages/SettingsPages').then((module) => ({ default: module.AuthCallbackPage }))
);
const OnboardingPage = lazy(() =>
  import('./pages/SettingsPages').then((module) => ({ default: module.OnboardingPage }))
);

export default function AppRoutes() {
  const location = useLocation();
  const route = parseAppRoute(location.pathname, location.search);
  const appView = <ErrorBoundary key={location.pathname}><App /></ErrorBoundary>;

  return (
    <RouteSeo pathname={location.pathname} search={location.search}>
      <Suspense
        fallback={route.kind === 'home' ? <HomePrerender /> : (
          <div className="min-h-screen bg-brand-bg text-brand-text-light flex items-center justify-center text-sm">
            Loading…
          </div>
        )}
      >
        <UserPreferenceEffects />
        <ClientObservabilityEffects />
        <Routes>
          <Route path="/" element={appView} />
          <Route path="/search" element={appView} />
          <Route path="/movie/:id" element={route.kind === 'movie' ? appView : <NotFoundPage />} />
          <Route path="/tv/:id" element={route.kind === 'tv' ? appView : <NotFoundPage />} />
          <Route path="/person/:id" element={route.kind === 'person' ? appView : <NotFoundPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/watchlists" element={<ErrorBoundary key={location.pathname}><WatchlistsDashboard /></ErrorBoundary>} />
          <Route path="/watchlists/watched" element={<ErrorBoundary key={location.pathname}><WatchlistsDashboard /></ErrorBoundary>} />
          <Route path="/watchlists/:folderName" element={<ErrorBoundary key={location.pathname}><WatchlistsDashboard /></ErrorBoundary>} />
          <Route path="/watchlists/share" element={<SharedWatchlistView />} />
          <Route path="/watchlists/share/:token" element={<SharedWatchlistView />} />
          <Route path="/settings" element={<ErrorBoundary key={location.pathname}><SettingsHubPage /></ErrorBoundary>} />
          <Route path="/settings/profile" element={<ErrorBoundary key={location.pathname}><ProfileSettingsPage /></ErrorBoundary>} />
          <Route path="/settings/preferences" element={<ErrorBoundary key={location.pathname}><PreferenceSettingsPage /></ErrorBoundary>} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </RouteSeo>
  );
}
