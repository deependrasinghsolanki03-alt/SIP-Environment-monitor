import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Suspense, lazy, useEffect } from 'react';
import { acknowledgeAlertApi, fetchAlerts, fetchLatestReadings } from '@/api/endpoints';
import { telemetrySocket } from '@/api/socket';
import { AlertDrawer } from '@/components/alerts/AlertComponents';
import { AppShell } from '@/components/layout/AppShell';
import { BentoSkeleton } from '@/components/ui/Primitives';
import { AIInsightsPage } from '@/features/ai-insights/AIInsightsPage';
import { AlertsPage } from '@/features/alerts/AlertsPage';
import { DevicesSettingsPage } from '@/features/devices/DevicesSettingsPage';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AppRoute } from '@/types/telemetry';

const AnalyticsPage = lazy(() =>
  import('@/features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const VALID_ROUTES = new Set<AppRoute>([
  'overview',
  'analytics',
  'ai-insights',
  'alerts',
  'devices-settings',
]);

function DashboardRoot() {
  const qc = useQueryClient();
  const route = useTelemetryStore((s) => s.route);
  const setRoute = useTelemetryStore((s) => s.setRoute);
  const dataMode = useTelemetryStore((s) => s.dataMode);
  const simScenario = useTelemetryStore((s) => s.simScenario);
  const settings = useTelemetryStore((s) => s.settings);
  const ingestLatestTelemetry = useTelemetryStore((s) => s.ingestLatestTelemetry);
  const clearTelemetry = useTelemetryStore((s) => s.clearTelemetry);
  const setLiveAlerts = useTelemetryStore((s) => s.setLiveAlerts);
  const liveAlerts = useTelemetryStore((s) => s.liveAlerts);
  const alertDrawerOpen = useTelemetryStore((s) => s.alertDrawerOpen);
  const setAlertDrawerOpen = useTelemetryStore((s) => s.setAlertDrawerOpen);

  // Listen to browser hash navigation & keep hash synced
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#\/?/, '') as AppRoute;
      if (VALID_ROUTES.has(hash)) {
        setRoute(hash);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [setRoute]);

  useEffect(() => {
    if (window.location.hash !== `#${route}`) {
      window.location.hash = `#${route}`;
    }
  }, [route]);

  // Manage WebSocket stream lifecycle
  useEffect(() => {
    if (dataMode === 'live') {
      clearTelemetry();
      telemetrySocket.connect(settings.wsUrl);
    } else {
      telemetrySocket.disconnect();
    }
    return () => telemetrySocket.disconnect();
  }, [dataMode, settings.wsUrl, settings.apiBaseUrl, clearTelemetry]);

  // Poll REST fallback (or simulated stream cadence)
  const latestQuery = useQuery({
    queryKey: ['latest-telemetry', dataMode, simScenario],
    queryFn: () => fetchLatestReadings(settings),
    refetchInterval: Math.max(2000, settings.pollingIntervalSec * 1000),
  });

  useEffect(() => {
    if (latestQuery.data) {
      ingestLatestTelemetry(latestQuery.data);
    }
  }, [latestQuery.data, ingestLatestTelemetry]);

  const alertsQuery = useQuery({
    queryKey: ['alerts', dataMode, simScenario],
    queryFn: () => fetchAlerts(settings),
    refetchInterval: Math.max(4000, settings.pollingIntervalSec * 1000),
  });

  useEffect(() => {
    if (alertsQuery.data) {
      setLiveAlerts(alertsQuery.data);
    } else if (dataMode === 'live' && alertsQuery.isError) {
      setLiveAlerts([]);
    }
  }, [alertsQuery.data, alertsQuery.isError, dataMode, setLiveAlerts]);

  const drawerAckMutation = useMutation({
    mutationFn: (id: string) => acknowledgeAlertApi(id, settings),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
  });

  return (
    <AppShell>
      <AnimatePresence mode="wait">
        <motion.div
          key={route}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {route === 'overview' && <OverviewPage isInitialLoading={latestQuery.isLoading} />}
          {route === 'analytics' && (
            <Suspense fallback={<BentoSkeleton className="h-96 w-full" />}>
              <AnalyticsPage />
            </Suspense>
          )}
          {route === 'ai-insights' && <AIInsightsPage />}
          {route === 'alerts' && <AlertsPage />}
          {route === 'devices-settings' && <DevicesSettingsPage />}
        </motion.div>
      </AnimatePresence>

      <AlertDrawer
        open={alertDrawerOpen}
        onOpenChange={setAlertDrawerOpen}
        alerts={liveAlerts}
        onAcknowledge={(id) => drawerAckMutation.mutate(id)}
        onViewAll={() => setRoute('alerts')}
      />
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardRoot />
    </QueryClientProvider>
  );
}

export default App;
