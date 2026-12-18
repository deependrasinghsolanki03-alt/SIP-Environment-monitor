import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Suspense, lazy, useEffect } from 'react';
import { acknowledgeAlertApi, fetchAlerts, fetchLatestReadings, fetchSettingsApi } from '@/api/endpoints';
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
  const setWsStatus = useTelemetryStore((s) => s.setWsStatus);
  const updateSettings = useTelemetryStore((s) => s.updateSettings);
  const liveAlerts = useTelemetryStore((s) => s.liveAlerts);
  const alertDrawerOpen = useTelemetryStore((s) => s.alertDrawerOpen);
  const setAlertDrawerOpen = useTelemetryStore((s) => s.setAlertDrawerOpen);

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

  // Manage optional WebSocket stream (Cloudflare Workers uses REST polling by default)
  useEffect(() => {
    if (dataMode === 'live') {
      clearTelemetry();
      if (settings.wsUrl.trim()) {
        telemetrySocket.connect(settings.wsUrl);
      } else {
        telemetrySocket.disconnect();
        setWsStatus('reconnecting', 0);
      }
    } else {
      telemetrySocket.disconnect();
      setWsStatus('simulated', 0);
    }
    return () => telemetrySocket.disconnect();
  }, [dataMode, settings.wsUrl, settings.apiBaseUrl, clearTelemetry, setWsStatus]);

  // Sync persisted thresholds from Cloudflare D1 when live
  const settingsQuery = useQuery({
    queryKey: ['remote-settings', dataMode, settings.deviceName],
    queryFn: () => fetchSettingsApi(settings),
    enabled: dataMode === 'live',
    staleTime: 60_000,
  });

  useEffect(() => {
    if (dataMode === 'live' && settingsQuery.data) {
      updateSettings({
        ...settingsQuery.data,
        apiBaseUrl: settings.apiBaseUrl,
        wsUrl: settings.wsUrl,
      });
    }
  }, [dataMode, settingsQuery.data, settings.apiBaseUrl, settings.wsUrl, updateSettings]);

  // Poll Cloudflare Worker / Vercel API proxy
  const latestQuery = useQuery({
    queryKey: ['latest-telemetry', dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchLatestReadings(settings),
    refetchInterval: Math.max(1500, settings.pollingIntervalSec * 1000),
  });

  useEffect(() => {
    if (latestQuery.data) {
      ingestLatestTelemetry(latestQuery.data);
      if (dataMode === 'live' && !settings.wsUrl.trim()) {
        setWsStatus('connected', 0);
      }
    } else if (dataMode === 'live' && !settings.wsUrl.trim() && latestQuery.isError) {
      setWsStatus('reconnecting', latestQuery.failureCount);
    }
  }, [
    latestQuery.data,
    latestQuery.isError,
    latestQuery.failureCount,
    dataMode,
    settings.wsUrl,
    ingestLatestTelemetry,
    setWsStatus,
  ]);

  const alertsQuery = useQuery({
    queryKey: ['alerts', dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchAlerts(settings),
    refetchInterval: Math.max(2500, settings.pollingIntervalSec * 1000),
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
