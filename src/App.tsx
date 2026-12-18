import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Component, type ErrorInfo, type ReactNode, Suspense, lazy, useEffect } from 'react';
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

  const wsUrl = (settings.wsUrl ?? '').trim();

  // Manage optional WebSocket stream (Cloudflare Workers uses live REST polling by default)
  useEffect(() => {
    clearTelemetry();
    if (wsUrl) {
      telemetrySocket.connect(wsUrl);
    } else {
      telemetrySocket.disconnect();
      setWsStatus('reconnecting', 0);
    }
    return () => telemetrySocket.disconnect();
  }, [wsUrl, settings.apiBaseUrl, clearTelemetry, setWsStatus]);

  // Sync persisted thresholds from Cloudflare D1
  const settingsQuery = useQuery({
    queryKey: ['remote-settings', settings.deviceName],
    queryFn: () => fetchSettingsApi(settings),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (settingsQuery.data) {
      updateSettings({
        ...settingsQuery.data,
        apiBaseUrl: settings.apiBaseUrl,
        wsUrl: settings.wsUrl,
      });
    }
  }, [settingsQuery.data, settings.apiBaseUrl, settings.wsUrl, updateSettings]);

  // Poll Cloudflare Worker / Vercel API proxy for real ESP32 data
  const latestQuery = useQuery({
    queryKey: ['latest-telemetry', settings.deviceName],
    queryFn: () => fetchLatestReadings(settings),
    refetchInterval: Math.max(1500, settings.pollingIntervalSec * 1000),
  });

  useEffect(() => {
    if (latestQuery.data) {
      ingestLatestTelemetry(latestQuery.data);
      if (!wsUrl) {
        setWsStatus('connected', 0);
      }
    } else if (!wsUrl && latestQuery.isError) {
      setWsStatus('reconnecting', latestQuery.failureCount);
    }
  }, [
    latestQuery.data,
    latestQuery.isError,
    latestQuery.failureCount,
    wsUrl,
    ingestLatestTelemetry,
    setWsStatus,
  ]);

  const alertsQuery = useQuery({
    queryKey: ['alerts', settings.deviceName],
    queryFn: () => fetchAlerts(settings),
    refetchInterval: Math.max(2500, settings.pollingIntervalSec * 1000),
  });

  useEffect(() => {
    if (alertsQuery.data) {
      setLiveAlerts(alertsQuery.data);
    } else if (alertsQuery.isError) {
      setLiveAlerts([]);
    }
  }, [alertsQuery.data, alertsQuery.isError, setLiveAlerts]);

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

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class DashboardErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Dashboard render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center p-6 text-[var(--text-primary)]">
          <div className="bento-card max-w-md space-y-3 p-6 text-center">
            <h2 className="text-lg font-semibold">Display Recovery Needed</h2>
            <p className="text-xs text-[var(--text-secondary)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('sylvamonitor.v2.settings');
                } catch {
                  // ignore
                }
                window.location.reload();
              }}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
            >
              Reload Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardErrorBoundary>
        <DashboardRoot />
      </DashboardErrorBoundary>
    </QueryClientProvider>
  );
}

export default App;
