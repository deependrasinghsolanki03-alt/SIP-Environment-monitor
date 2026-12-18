import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type {
  ActiveDangerAlarm,
  AlertEvent,
  AnalyticsRange,
  AppRoute,
  DashboardSettings,
  LatestTelemetryPayload,
  RemoteBuzzerState,
  SparklineBuffers,
  ThemeMode,
  WebSocketStatus,
} from '@/types/telemetry';
import { playDangerChime, triggerOsNotification } from '@/utils/soundAlarm';
import { detectDangerAlarms } from '@/utils/validators';

export const DEFAULT_SETTINGS: DashboardSettings = {
  deviceName: 'esp32-environment-01',
  apiBaseUrl: '',
  wsUrl: '',
  pollingIntervalSec: 2,
  staleTimeoutSec: 30,
  tempWarningC: 29.0,
  tempDangerC: 36.0,
  humidityHighRh: 68.0,
  humidityLowRh: 30.0,
  tempDisagreementToleranceC: 1.5,
  humidityDisagreementToleranceRh: 6.0,
  mq135BaselineAdc: 920,
  mq135WarningAdc: 1350,
  mq135DangerAdc: 1900,
  mq7WarningAdc: 1400,
  mq7DangerAdc: 2200,
  alertCooldownMin: 15,
  browserNotificationsEnabled: false,
  audioChimeEnabled: true,
  aiSchedule: 'every_6h',
};

const SETTINGS_KEY = 'sylvamonitor.v2.settings';
const THEME_KEY = 'sylvamonitor.theme';

function sanitizeSettings(raw: Partial<DashboardSettings> | null | undefined): DashboardSettings {
  const merged = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
  return {
    ...merged,
    deviceName:
      typeof merged.deviceName === 'string' && merged.deviceName.trim()
        ? merged.deviceName.trim()
        : DEFAULT_SETTINGS.deviceName,
    apiBaseUrl: typeof merged.apiBaseUrl === 'string' ? merged.apiBaseUrl : '',
    wsUrl: typeof merged.wsUrl === 'string' ? merged.wsUrl : '',
    pollingIntervalSec:
      typeof merged.pollingIntervalSec === 'number' && Number.isFinite(merged.pollingIntervalSec) && merged.pollingIntervalSec > 0
        ? merged.pollingIntervalSec
        : DEFAULT_SETTINGS.pollingIntervalSec,
  };
}

function loadInitialSettings(): DashboardSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(raw) as Partial<DashboardSettings>);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadInitialTheme(): ThemeMode {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'dark' || t === 'light') return t;
  } catch {
    // Ignore storage restriction
  }
  return 'light';
}

const VALID_ROUTES = new Set<AppRoute>([
  'overview',
  'analytics',
  'ai-insights',
  'alerts',
  'devices-settings',
]);

function getInitialRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return 'overview';
  }
  const hash = window.location.hash.replace(/^#\/?/, '') as AppRoute;
  return VALID_ROUTES.has(hash) ? hash : 'overview';
}

function appendPoint(buf: Array<number | null>, val: number | null, max = 28): Array<number | null> {
  const next = [...buf, val];
  return next.length > max ? next.slice(next.length - max) : next;
}

export interface TelemetryState {
  route: AppRoute;
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  alertDrawerOpen: boolean;
  aiReportDrawerOpen: boolean;

  wsStatus: WebSocketStatus;
  wsReconnectAttempt: number;

  latestReadings: LatestTelemetryPayload | null;
  remoteBuzzer: RemoteBuzzerState | null;
  sparklines: SparklineBuffers;
  liveAlerts: AlertEvent[];
  activeDangerAlarms: ActiveDangerAlarm[];
  acknowledgedDangerIds: Record<string, boolean>;
  audioMuted: boolean;

  analyticsRange: AnalyticsRange;
  selectedReportId: string | null;
  settings: DashboardSettings;
}

export interface TelemetryActions {
  setRoute: (route: AppRoute) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setAlertDrawerOpen: (open: boolean) => void;
  setAiReportDrawerOpen: (open: boolean) => void;

  setWsStatus: (status: WebSocketStatus, attempt?: number) => void;
  ingestLatestTelemetry: (payload: LatestTelemetryPayload) => void;
  setRemoteBuzzer: (state: RemoteBuzzerState | null) => void;
  seedSparklines: (buffers: SparklineBuffers) => void;
  clearTelemetry: () => void;
  setLiveAlerts: (alerts: AlertEvent[]) => void;

  acknowledgeDangerAlarm: (id: string) => void;
  toggleAudioMute: () => void;
  setAnalyticsRange: (range: AnalyticsRange) => void;
  setSelectedReportId: (id: string | null) => void;
  updateSettings: (next: DashboardSettings) => void;
}

export type TelemetryStore = TelemetryState & TelemetryActions;

const EMPTY_SPARKLINES: SparklineBuffers = {
  temperature: [],
  humidity: [],
  pressure: [],
  mq135: [],
  mq7: [],
};

export const useTelemetryStore = create<TelemetryStore>()(
  subscribeWithSelector((set, get) => ({
    route: getInitialRoute(),
    theme: loadInitialTheme(),
    sidebarCollapsed: false,
    mobileMenuOpen: false,
    alertDrawerOpen: false,
    aiReportDrawerOpen: false,

    wsStatus: 'reconnecting',
    wsReconnectAttempt: 0,

    latestReadings: null,
    remoteBuzzer: null,
    sparklines: EMPTY_SPARKLINES,
    liveAlerts: [],
    activeDangerAlarms: [],
    acknowledgedDangerIds: {},
    audioMuted: false,

    analyticsRange: '6H',
    selectedReportId: null,
    settings: loadInitialSettings(),

    setRoute: (route) => set({ route, mobileMenuOpen: false }),

    toggleTheme: () => {
      const next: ThemeMode = get().theme === 'light' ? 'dark' : 'light';
      get().setTheme(next);
    },

    setTheme: (theme) => {
      document.documentElement.classList.add('theme-switching');
      document.documentElement.setAttribute('data-theme', theme);
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // Ignore storage error
      }
      set({ theme });
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.documentElement.classList.remove('theme-switching');
        });
      });
    },

    setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
    setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
    setAlertDrawerOpen: (alertDrawerOpen) => set({ alertDrawerOpen }),
    setAiReportDrawerOpen: (aiReportDrawerOpen) => set({ aiReportDrawerOpen }),

    setWsStatus: (wsStatus, attempt = 0) => set({ wsStatus, wsReconnectAttempt: attempt }),

    ingestLatestTelemetry: (payload) => {
      const state = get();
      const { bmp280, dht11, mq135, mq7 } = payload.sensors;
      const tempVal = bmp280.status === 'online' ? bmp280.temperature_c : dht11.temperature_c;
      const humVal = dht11.status === 'online' || dht11.status === 'stale' ? dht11.humidity_rh : null;
      const pressVal = bmp280.status === 'online' ? bmp280.pressure_hpa : null;

      const prevAlarmIds = new Set(state.activeDangerAlarms.map((a) => a.id));
      const detected = detectDangerAlarms(payload, state.settings).map((alarm) => ({
        ...alarm,
        acknowledged: Boolean(state.acknowledgedDangerIds[alarm.id]),
      }));

      const newlyTriggered = detected.filter((a) => !prevAlarmIds.has(a.id) && !a.acknowledged);
      if (newlyTriggered.length > 0) {
        if (state.settings.audioChimeEnabled && !state.audioMuted) {
          playDangerChime();
        }
        if (state.settings.browserNotificationsEnabled) {
          triggerOsNotification(
            `SylvaMonitor Danger: ${newlyTriggered[0].readingLabel}`,
            newlyTriggered[0].actionText,
          );
        }
      }

      set({
        latestReadings: payload,
        remoteBuzzer: payload.remoteBuzzer ?? state.remoteBuzzer,
        activeDangerAlarms: detected,
        sparklines: {
          temperature: appendPoint(state.sparklines.temperature, tempVal),
          humidity: appendPoint(state.sparklines.humidity, humVal),
          pressure: appendPoint(state.sparklines.pressure, pressVal),
          mq135: appendPoint(
            state.sparklines.mq135,
            mq135.status === 'online' || mq135.status === 'warming_up' ? mq135.raw_adc : null,
          ),
          mq7: appendPoint(
            state.sparklines.mq7,
            mq7.status === 'online' || mq7.status === 'warming_up' ? mq7.raw_adc : null,
          ),
        },
      });
    },

    setRemoteBuzzer: (remoteBuzzer) => set({ remoteBuzzer }),

    seedSparklines: (buffers) =>
      set((state) => ({
        sparklines:
          state.sparklines.temperature.length >= 4
            ? state.sparklines
            : buffers,
      })),

    clearTelemetry: () =>
      set({
        latestReadings: null,
        remoteBuzzer: null,
        sparklines: EMPTY_SPARKLINES,
        activeDangerAlarms: [],
      }),

    setLiveAlerts: (liveAlerts) => set({ liveAlerts }),

    acknowledgeDangerAlarm: (id) =>
      set((state) => ({
        acknowledgedDangerIds: { ...state.acknowledgedDangerIds, [id]: true },
        activeDangerAlarms: state.activeDangerAlarms.map((a) =>
          a.id === id ? { ...a, acknowledged: true } : a,
        ),
      })),

    toggleAudioMute: () => set((state) => ({ audioMuted: !state.audioMuted })),

    setAnalyticsRange: (analyticsRange) => set({ analyticsRange }),

    setSelectedReportId: (selectedReportId) => set({ selectedReportId }),

    updateSettings: (next) => {
      const clean = sanitizeSettings(next);
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
      } catch {
        // Ignore storage errors
      }
      set({ settings: clean });
    },
  })),
);
