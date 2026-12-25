import { lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { Map } from './components/Map/Map';
import { Toaster } from '@/components/ui/sonner';
import { useIsMobile } from '@/hooks/useIsMobile';
import { MotionConfig } from 'framer-motion';
import { Switch, Route } from 'wouter';
import { usePWALifecycle } from './hooks/features/usePWALifecycle';
import { useEnrichmentChannel } from './hooks/features/useEnrichmentChannel';
import { DisruptionPushSync } from '@/components/Alerts/DisruptionPushSync';
import { useCityConfig } from './hooks/data/useCities';
import { useOpenedCity } from './hooks/useOpenedCity';
import { pushChannelOf } from '@/domain/cities';
import { SITE } from '@shared/site';
import { cityNames } from '@shared/cities';
import { BOARD_ROUTE, decodeRouteParam, paths } from './lib/routes';

const TOASTER_MOBILE_OFFSET = { top: 'calc(env(safe-area-inset-top, 0px) + var(--top-controls-gap))' };

const AdminRoutes = lazy(() => import('./pages/admin/AdminRoutes'));
const BoardPage = lazy(() => import('./pages/board/BoardPage'));
const LegalPage = lazy(() => import('./pages/legal/LegalPage'));
const LicensesPage = lazy(() => import('./pages/legal/LicensesPage'));

function App() {
  const isMobile = useIsMobile();
  usePWALifecycle();

  // One socket: the open trip's network when it has a push channel, else the selected region's.
  const region = useCityConfig();
  const opened = useCityConfig(useOpenedCity());
  const pushed = pushChannelOf(opened) ? opened : region;
  useEnrichmentChannel(pushed.slug, pushChannelOf(pushed));

  return (
    <MotionConfig reducedMotion="user">
      <DisruptionPushSync />
      <Switch>
        <Route path="/admin/*?">
          <Suspense fallback={null}>
            <AdminRoutes />
          </Suspense>
        </Route>
        <Route path={BOARD_ROUTE}>
          {(params) => (
            <Suspense fallback={null}>
              <BoardPage city={params.city.toLowerCase()} stopId={decodeRouteParam(params.stopId)} />
            </Suspense>
          )}
        </Route>
        <Route path={paths.privacy}>
          <Suspense fallback={null}>
            <LegalPage doc="privacy" />
          </Suspense>
        </Route>
        <Route path={paths.terms}>
          <Suspense fallback={null}>
            <LegalPage doc="terms" />
          </Suspense>
        </Route>
        <Route path={paths.licenses}>
          <Suspense fallback={null}>
            <LicensesPage />
          </Suspense>
        </Route>
        <Route>
          {/* Visually hidden SEO content; the other pages have their own heading. */}
          <div className="sr-only">
            <h1 lang="cs">{SITE.TITLE}</h1>
            <p lang="cs">
              Sledujte polohu vozidel MHD v reálném čase.
              Aktuální odjezdy ze všech zastávek, informace o zpoždění a interaktivní mapa spojů: {cityNames('a')}.
            </p>
            <p lang="en">
              Real-time visualization of public transport in {cityNames('and')}. Track live locations of vehicles,
              view upcoming departures, and check current delays on an interactive map.
            </p>
          </div>
          <Map />
        </Route>
      </Switch>
      {/* On a phone at the top, where the sheet and its search never are; clear of the status bar. */}
      {createPortal(<Toaster position={isMobile ? 'top-center' : 'bottom-center'} mobileOffset={TOASTER_MOBILE_OFFSET} />, document.body)}
    </MotionConfig>
  );
}

export default App;
