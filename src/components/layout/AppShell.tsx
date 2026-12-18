import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FlaskConical,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { DangerBanner } from '@/components/layout/DangerBanner';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AppRoute, SimulationScenario } from '@/types/telemetry';
import { cn } from '@/utils/cn';
import { formatRelativeTime } from '@/utils/formatters';
import { unlockAudioContext } from '@/utils/soundAlarm';

const NAV_ITEMS: Array<{ route: AppRoute; label: string; shortLabel: string; icon: ReactNode }> = [
  { route: 'overview', label: 'Overview', shortLabel: 'Overview', icon: <LayoutDashboard className="h-4.5 w-4.5" strokeWidth={1.75} /> },
  { route: 'analytics', label: 'Analytics & Trends', shortLabel: 'Analytics', icon: <LineChart className="h-4.5 w-4.5" strokeWidth={1.75} /> },
  { route: 'ai-insights', label: 'AI Insights Studio', shortLabel: 'AI Studio', icon: <Sparkles className="h-4.5 w-4.5" strokeWidth={1.75} /> },
  { route: 'alerts', label: 'Alerts & Alarm Centre', shortLabel: 'Alerts', icon: <Bell className="h-4.5 w-4.5" strokeWidth={1.75} /> },
  { route: 'devices-settings', label: 'Device Health & Settings', shortLabel: 'System', icon: <Cpu className="h-4.5 w-4.5" strokeWidth={1.75} /> },
];

export function AppShell({ children }: { children: ReactNode }) {
  const route = useTelemetryStore((s) => s.route);
  const setRoute = useTelemetryStore((s) => s.setRoute);
  const theme = useTelemetryStore((s) => s.theme);
  const toggleTheme = useTelemetryStore((s) => s.toggleTheme);
  const sidebarCollapsed = useTelemetryStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useTelemetryStore((s) => s.setSidebarCollapsed);
  const mobileMenuOpen = useTelemetryStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useTelemetryStore((s) => s.setMobileMenuOpen);
  const setAlertDrawerOpen = useTelemetryStore((s) => s.setAlertDrawerOpen);

  const dataMode = useTelemetryStore((s) => s.dataMode);
  const setDataMode = useTelemetryStore((s) => s.setDataMode);
  const simScenario = useTelemetryStore((s) => s.simScenario);
  const setSimScenario = useTelemetryStore((s) => s.setSimScenario);
  const wsStatus = useTelemetryStore((s) => s.wsStatus);
  const wsReconnectAttempt = useTelemetryStore((s) => s.wsReconnectAttempt);
  const latestReadings = useTelemetryStore((s) => s.latestReadings);
  const liveAlerts = useTelemetryStore((s) => s.liveAlerts);
  const audioMuted = useTelemetryStore((s) => s.audioMuted);
  const toggleAudioMute = useTelemetryStore((s) => s.toggleAudioMute);
  const settings = useTelemetryStore((s) => s.settings);

  const activeAlertsCount = liveAlerts.filter((a) => a.status === 'active').length;

  return (
    <div className="flex min-h-screen flex-col">
      <DangerBanner />

      <div className="flex min-h-0 flex-1">
        {/* Mobile Slide-Out Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/35 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Collapsible Sidebar */}
        <aside
          aria-label="Primary Navigation"
          className={cn(
            'no-print fixed inset-y-0 left-0 z-50 flex flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-screen',
            sidebarCollapsed ? 'lg:w-20' : 'lg:w-68',
            mobileMenuOpen ? 'w-72 translate-x-0' : 'w-72 -translate-x-full lg:translate-x-0',
          )}
        >
          <div className="flex flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <img src="/logo.svg" alt="SylvaMonitor logo" className="h-9 w-9 shrink-0" />
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <div className="truncate font-[var(--font-display)] text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                      SylvaMonitor
                    </div>
                    <div className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Nordic Air Suite
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="hidden rounded-xl border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-elevated)] lg:inline-flex"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] lg:hidden"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="space-y-1.5" aria-label="Views">
              {NAV_ITEMS.map((item) => {
                const active = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => setRoute(item.route)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition',
                      active
                        ? 'border border-[var(--accent)]/25 bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                        : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-card-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="shrink-0">{item.icon}</span>
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCollapsed && item.route === 'alerts' && activeAlertsCount > 0 && (
                      <span className="mono-tabular rounded-full bg-[var(--danger-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--danger)]">
                        {activeAlertsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Data Mode / Scenario Switcher */}
          {!sidebarCollapsed && (
            <div className="border-t border-[var(--border-subtle)] p-4">
              <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                  <span>Telemetry Stream</span>
                  <span className="rounded-md bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[10px] uppercase">
                    {dataMode === 'simulated' ? 'SIMULATED' : 'LIVE WS'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    setDataMode(dataMode === 'simulated' ? 'live' : 'simulated');
                  }}
                  className={cn(
                    'flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition',
                    dataMode === 'simulated'
                      ? 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                      : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]',
                  )}
                >
                  {dataMode === 'simulated' ? <Radio className="h-3.5 w-3.5" /> : <FlaskConical className="h-3.5 w-3.5" />}
                  <span>{dataMode === 'simulated' ? 'Return to Live Stream' : 'Preview Simulated Stream'}</span>
                </button>

                {dataMode === 'simulated' && (
                  <select
                    aria-label="Simulation scenario"
                    value={simScenario}
                    onChange={(e) => {
                      unlockAudioContext();
                      setSimScenario(e.target.value as SimulationScenario);
                    }}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <option value="calm">Scenario: Calm Indoor</option>
                    <option value="disagreement">Scenario: DHT11 Divergence</option>
                    <option value="danger_spike">Scenario: MQ-7 Danger Spike</option>
                    <option value="ai_outage">Scenario: AI Service Timeout</option>
                  </select>
                )}
              </div>
            </div>
          )}
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* TopBar */}
          <header className="no-print sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-app)]/85 px-4 py-2.5 backdrop-blur-md sm:px-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>

              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1 font-mono text-xs text-[var(--text-primary)]">
                <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{latestReadings?.deviceId ?? settings.deviceName}</span>
              </span>

              {dataMode === 'simulated' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--warning)]">
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Simulated Preview</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* WebSocket Status Pill */}
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1 text-xs font-semibold">
                {wsStatus === 'connected' || wsStatus === 'simulated' ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-[var(--safe)]" />
                    <span className="text-[var(--safe)]">{wsStatus === 'simulated' ? 'Live Preview' : 'Connected'}</span>
                  </>
                ) : wsStatus === 'reconnecting' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--warning)]" />
                    <span className="text-[var(--warning)]">
                      Reconnecting…{wsReconnectAttempt > 0 ? ` (#${wsReconnectAttempt})` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-[var(--offline)]" />
                    <span className="text-[var(--offline)]">Offline</span>
                  </>
                )}
              </div>

              <span className="mono-tabular hidden items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1 text-xs text-[var(--text-secondary)] sm:inline-flex">
                {formatRelativeTime(latestReadings?.timestamp)}
              </span>

              <button
                type="button"
                onClick={() => {
                  unlockAudioContext();
                  toggleAudioMute();
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                aria-label={audioMuted ? 'Unmute alarm chime' : 'Mute alarm chime'}
                title={audioMuted ? 'Alarm chime muted' : 'Alarm chime active'}
              >
                {audioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                title={`Theme: ${theme === 'light' ? 'Nordic Mist (Light)' : 'Deep Slate (Dark)'}`}
              >
                {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setAlertDrawerOpen(true)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                aria-label={`Open live alert drawer (${activeAlertsCount} active)`}
              >
                <Bell className="h-4 w-4" />
                {activeAlertsCount > 0 && (
                  <span className="mono-tabular absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold text-white">
                    {activeAlertsCount > 9 ? '9+' : activeAlertsCount}
                  </span>
                )}
              </button>
            </div>
          </header>

          {/* Page Content */}
          <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8">
            {dataMode === 'live' && wsStatus === 'reconnecting' && !latestReadings && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-4 py-3 text-sm text-[var(--text-primary)]">
                <div className="flex items-start gap-2.5">
                  <WifiOff className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--warning)]" />
                  <div>
                    <strong>Backend stream unreachable:</strong> Reconnecting with exponential backoff. Missing sensor values stay marked <em>Unavailable</em> (never 0).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    setDataMode('simulated');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>Preview Simulated Stream</span>
                </button>
              </div>
            )}

            {children}
          </main>

          {/* Subtle Safety Disclaimer Footer */}
          <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/70 px-4 py-3 pb-20 sm:px-6 lg:pb-3">
            <div className="mx-auto flex max-w-[1400px] items-start gap-2 text-xs text-[var(--text-muted)]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
              <span>
                Educational air-quality &amp; environmental prototype — does not replace a certified medical device or standalone life-safety CO alarm. If symptoms occur, move to fresh air immediately.
              </span>
            </div>
          </footer>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print fixed right-0 bottom-0 left-0 z-40 grid grid-cols-5 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-1 py-1.5 backdrop-blur-md lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const active = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => setRoute(item.route)}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition',
                active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]',
              )}
            >
              {item.icon}
              <span className="truncate">{item.shortLabel}</span>
              {item.route === 'alerts' && activeAlertsCount > 0 && (
                <span className="absolute top-1 right-3 h-2 w-2 rounded-full bg-[var(--danger)]" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
