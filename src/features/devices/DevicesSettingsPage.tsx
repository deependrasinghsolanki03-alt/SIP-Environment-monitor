import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircuitBoard,
  Cpu,
  Lock,
  Save,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchDeviceStatus, saveSettingsApi } from '@/api/endpoints';
import { RadixSwitch, StatusBadge } from '@/components/ui/Primitives';
import { DEFAULT_SETTINGS, useTelemetryStore } from '@/store/useTelemetryStore';
import type { DashboardSettings, SensorStatus } from '@/types/telemetry';
import {
  formatDurationSeconds,
  formatRelativeTime,
  hasValidNumber,
} from '@/utils/formatters';
import { playDangerChime, unlockAudioContext } from '@/utils/soundAlarm';

function moduleBadge(status: SensorStatus) {
  if (status === 'online') return <StatusBadge tone="safe" label="Online" />;
  if (status === 'stale') return <StatusBadge tone="warning" label="Stale" />;
  if (status === 'warming_up') return <StatusBadge tone="offline" label="Warming Up" />;
  if (status === 'error') return <StatusBadge tone="danger" label="Error" />;
  return <StatusBadge tone="offline" label="Offline" />;
}

export function DevicesSettingsPage() {
  const queryClient = useQueryClient();
  const settings = useTelemetryStore((s) => s.settings);
  const updateSettings = useTelemetryStore((s) => s.updateSettings);
  const theme = useTelemetryStore((s) => s.theme);
  const setTheme = useTelemetryStore((s) => s.setTheme);
  const dataMode = useTelemetryStore((s) => s.dataMode);
  const simScenario = useTelemetryStore((s) => s.simScenario);

  const [draft, setDraft] = useState<DashboardSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const deviceQuery = useQuery({
    queryKey: ['device-status', dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchDeviceStatus(settings),
  });

  const saveMutation = useMutation({
    mutationFn: (next: DashboardSettings) => saveSettingsApi(next),
    onSuccess: (saved) => {
      updateSettings(saved);
      queryClient.invalidateQueries({ queryKey: ['remote-settings'] });
      setSavedNotice('Configuration saved.');
      setTimeout(() => setSavedNotice(null), 3200);
    },
    onError: () => {
      updateSettings(draft);
      setSavedNotice('Saved locally (backend unreachable).');
      setTimeout(() => setSavedNotice(null), 3200);
    },
  });

  const dev = deviceQuery.data;
  const rssi = dev?.wifiRssi;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
          Hardware &amp; Preferences
        </div>
        <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Device Health &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          ESP32 diagnostics, sensor calibration flags, alarm thresholds, notifications, and Light/Dark theme.
        </p>
      </div>

      {/* ESP32 Diagnostics Card */}
      <section className="bento-card p-6" aria-label="ESP32 Hardware Diagnostics">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Cpu className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                ESP32 Diagnostics ({dev?.deviceId ?? settings.deviceName})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {dev?.wifiSsid ? `SSID: ${dev.wifiSsid}` : 'Hardware gateway telemetry'}
              </p>
            </div>
          </div>
          <StatusBadge
            tone={dev?.status === 'online' ? 'safe' : 'offline'}
            label={dev?.status === 'online' ? 'Online' : 'Offline'}
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Last Heartbeat</div>
            <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
              {formatRelativeTime(dev?.lastHeartbeat)}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Wi-Fi RSSI</div>
            <div className="mono-tabular mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
              <Wifi className="h-4 w-4 text-[var(--accent)]" />
              <span>{hasValidNumber(rssi) ? `${rssi} dBm` : 'Unavailable'}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Uptime</div>
            <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
              {formatDurationSeconds(dev?.uptimeSeconds)}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Firmware / Heap</div>
            <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
              {dev?.firmwareVersion ?? 'Unavailable'} {hasValidNumber(dev?.freeHeapKb) ? `· ${dev.freeHeapKb}KB` : ''}
            </div>
          </div>
        </div>

        {/* Per-Sensor Health Grid */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {(dev?.hardware ?? []).map((hw) => (
            <div
              key={hw.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    <CircuitBoard className="h-4 w-4 text-[var(--accent)]" />
                    <span>{hw.name}</span>
                  </div>
                  <div className="mt-1 font-mono text-xs text-[var(--text-muted)]">{hw.bus}</div>
                </div>
                {moduleBadge(hw.status)}
              </div>
              <div className="mt-3 text-xs text-[var(--text-secondary)]">
                <strong>State:</strong> {hw.calibrationLabel}
              </div>
              {hw.errorMessage && (
                <div className="mt-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-1.5 font-mono text-[11px] text-[var(--danger)]">
                  {hw.errorMessage}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Zero Frontend Secrets Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] p-4 text-xs text-[var(--text-primary)]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>
          <strong>Backend-Only Secrets:</strong> AI API keys, notification tokens, and <code>DEVICE_TOKEN</code> live exclusively on the Cloudflare Worker and Vercel server proxy over HTTPS and are never stored or exposed in browser JavaScript.
        </span>
      </div>

      {/* Settings Form */}
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate(draft);
        }}
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="bento-card space-y-4 p-6">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Appearance &amp; Alerts</h3>

            <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">Deep Slate Dark Mode</div>
                <div className="text-xs text-[var(--text-secondary)]">24/7 low-glare atmospheric monitoring</div>
              </div>
              <RadixSwitch
                checked={theme === 'dark'}
                onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
                ariaLabel="Toggle Dark Mode"
              />
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">Danger Audio Chime</div>
                <div className="text-xs text-[var(--text-secondary)]">Non-jarring Web Audio pulse on critical spikes</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    playDangerChime();
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                >
                  Test Chime
                </button>
                <RadixSwitch
                  checked={draft.audioChimeEnabled}
                  onCheckedChange={(checked) => setDraft({ ...draft, audioChimeEnabled: checked })}
                  ariaLabel="Toggle Alarm Audio Chime"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">Browser OS Notifications</div>
                <div className="text-xs text-[var(--text-secondary)]">Fires background OS alerts on danger triggers</div>
              </div>
              <RadixSwitch
                checked={draft.browserNotificationsEnabled}
                onCheckedChange={async (checked) => {
                  if (checked && typeof Notification !== 'undefined') {
                    const perm = await Notification.requestPermission();
                    setDraft({ ...draft, browserNotificationsEnabled: perm === 'granted' });
                  } else {
                    setDraft({ ...draft, browserNotificationsEnabled: false });
                  }
                }}
                ariaLabel="Toggle Browser Notifications"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Device ID</span>
                <input
                  type="text"
                  value={draft.deviceName}
                  onChange={(e) => setDraft({ ...draft, deviceName: e.target.value })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Alert Cooldown (min)</span>
                <input
                  type="number"
                  min={1}
                  value={draft.alertCooldownMin}
                  onChange={(e) => setDraft({ ...draft, alertCooldownMin: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Polling Interval (sec)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={draft.pollingIntervalSec}
                  onChange={(e) =>
                    setDraft({ ...draft, pollingIntervalSec: Math.max(1, Number(e.target.value) || 2) })
                  }
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Offline Stale Timeout (sec)</span>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={draft.staleTimeoutSec}
                  onChange={(e) =>
                    setDraft({ ...draft, staleTimeoutSec: Math.max(10, Number(e.target.value) || 30) })
                  }
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
          </section>

          <section className="bento-card space-y-4 p-6">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Warning &amp; Danger Thresholds</h3>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Temp Warning (°C)</span>
                <input
                  type="number"
                  step="0.5"
                  value={draft.tempWarningC}
                  onChange={(e) => setDraft({ ...draft, tempWarningC: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Temp Danger (°C)</span>
                <input
                  type="number"
                  step="0.5"
                  value={draft.tempDangerC}
                  onChange={(e) => setDraft({ ...draft, tempDangerC: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>MQ-135 Warning (ADC)</span>
                <input
                  type="number"
                  value={draft.mq135WarningAdc}
                  onChange={(e) => setDraft({ ...draft, mq135WarningAdc: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>MQ-135 Danger (ADC)</span>
                <input
                  type="number"
                  value={draft.mq135DangerAdc}
                  onChange={(e) => setDraft({ ...draft, mq135DangerAdc: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>MQ-7 Warning (ADC)</span>
                <input
                  type="number"
                  value={draft.mq7WarningAdc}
                  onChange={(e) => setDraft({ ...draft, mq7WarningAdc: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>MQ-7 Danger (ADC)</span>
                <input
                  type="number"
                  value={draft.mq7DangerAdc}
                  onChange={(e) => setDraft({ ...draft, mq7DangerAdc: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>DHT11/BMP280 ΔT (°C)</span>
                <input
                  type="number"
                  step="0.1"
                  value={draft.tempDisagreementToleranceC}
                  onChange={(e) => setDraft({ ...draft, tempDisagreementToleranceC: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Humidity High (% RH)</span>
                <input
                  type="number"
                  step="1"
                  value={draft.humidityHighRh}
                  onChange={(e) => setDraft({ ...draft, humidityHighRh: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Humidity Low (% RH)</span>
                <input
                  type="number"
                  step="1"
                  value={draft.humidityLowRh}
                  onChange={(e) => setDraft({ ...draft, humidityLowRh: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>MQ-135 Baseline (ADC)</span>
                <input
                  type="number"
                  value={draft.mq135BaselineAdc}
                  onChange={(e) => setDraft({ ...draft, mq135BaselineAdc: Number(e.target.value) })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Backend API Base URL</span>
                <input
                  type="url"
                  placeholder="Leave blank for Vercel / Vite proxy"
                  value={draft.apiBaseUrl}
                  onChange={(e) => setDraft({ ...draft, apiBaseUrl: e.target.value })}
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Polling Interval (sec)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={draft.pollingIntervalSec}
                  onChange={(e) =>
                    setDraft({ ...draft, pollingIntervalSec: Math.max(1, Number(e.target.value) || 2) })
                  }
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                <span>Offline Stale Timeout (sec)</span>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={draft.staleTimeoutSec}
                  onChange={(e) =>
                    setDraft({ ...draft, staleTimeoutSec: Math.max(10, Number(e.target.value) || 30) })
                  }
                  className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {savedNotice && (
            <span className="rounded-xl bg-[var(--safe-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--safe)]">
              {savedNotice}
            </span>
          )}
          <button
            type="button"
            onClick={() => setDraft(DEFAULT_SETTINGS)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
          >
            Reset Defaults
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Configuration</span>
          </button>
        </div>
      </form>
    </div>
  );
}
