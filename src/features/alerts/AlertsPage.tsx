import * as Tabs from '@radix-ui/react-tabs';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BellOff, Megaphone, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { acknowledgeAlertApi, resolveAlertApi, triggerDeviceBuzzerApi } from '@/api/endpoints';
import { AlarmModal, AlertRow } from '@/components/alerts/AlertComponents';
import { StatusBadge } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AlertEvent, AlertSeverity, AlertStatus } from '@/types/telemetry';
import { cn } from '@/utils/cn';

export function AlertsPage() {
  const queryClient = useQueryClient();
  const liveAlerts = useTelemetryStore((s) => s.liveAlerts);
  const setLiveAlerts = useTelemetryStore((s) => s.setLiveAlerts);
  const settings = useTelemetryStore((s) => s.settings);
  const remoteBuzzer = useTelemetryStore((s) => s.remoteBuzzer);
  const setRemoteBuzzer = useTelemetryStore((s) => s.setRemoteBuzzer);

  const [statusTab, setStatusTab] = useState<'all' | AlertStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [inspectedAlert, setInspectedAlert] = useState<AlertEvent | null>(null);
  const [buzzerMode, setBuzzerMode] = useState<'pulse' | 'continuous'>('pulse');
  const [buzzerDuration, setBuzzerDuration] = useState(60);
  const [buzzerReason, setBuzzerReason] = useState('Manual alert from dashboard');

  const ackMutation = useMutation({
    mutationFn: (id: string) => acknowledgeAlertApi(id, settings),
    onMutate: async (id) => {
      const prev = liveAlerts;
      setLiveAlerts(
        liveAlerts.map((a) =>
          a.id === id ? { ...a, status: 'acknowledged', acknowledgedAt: new Date().toISOString() } : a,
        ),
      );
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) setLiveAlerts(ctx.prev);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  const resolveMutation = useMutation({
    mutationFn: (id: string) => resolveAlertApi(id, settings),
    onMutate: async (id) => {
      const prev = liveAlerts;
      setLiveAlerts(
        liveAlerts.map((a) =>
          a.id === id ? { ...a, status: 'resolved', resolvedAt: new Date().toISOString() } : a,
        ),
      );
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) setLiveAlerts(ctx.prev);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  const buzzerMutation = useMutation({
    mutationFn: (active: boolean) =>
      triggerDeviceBuzzerApi(
        active
          ? {
              active: true,
              mode: buzzerMode,
              severity: 'warning',
              reason: buzzerReason.trim() || 'Manual alert from dashboard',
              duration_sec: buzzerDuration,
            }
          : { active: false, mode: 'off' },
        settings,
      ),
    onSuccess: (nextState) => {
      setRemoteBuzzer(nextState);
      queryClient.invalidateQueries({ queryKey: ['latest-telemetry'] });
      queryClient.invalidateQueries({ queryKey: ['device-status'] });
    },
  });

  const filtered = liveAlerts.filter((a) => {
    if (statusTab !== 'all' && a.status !== statusTab) return false;
    if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
    return true;
  });

  const isBuzzerActive = Boolean(remoteBuzzer?.active);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
          Real-Time Alarm Feed &amp; ESP32 Buzzer Relay
        </div>
        <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Alerts &amp; Alarm Centre
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Independent rule-based threshold triage with cooldown, hysteresis, and remote ESP32 GPIO 25 buzzer control.
        </p>
      </div>

      {/* Remote ESP32 Buzzer Control Panel */}
      <section className="bento-card p-5" aria-label="Remote ESP32 Buzzer Control">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Megaphone className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                ESP32 Physical Buzzer Control (GPIO 25)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Sends command via Cloudflare D1 relay — ESP32 picks it up on its next 2–5s upload cycle.
              </p>
            </div>
          </div>

          <StatusBadge
            tone={isBuzzerActive ? 'danger' : 'safe'}
            label={
              isBuzzerActive
                ? `Active (${remoteBuzzer?.mode ?? 'pulse'}${remoteBuzzer?.remaining_sec ? ` · ${remoteBuzzer.remaining_sec}s` : ''})`
                : 'Standby (Silent)'
            }
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            <span>Buzzer Pattern</span>
            <select
              value={buzzerMode}
              onChange={(e) => setBuzzerMode(e.target.value as 'pulse' | 'continuous')}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="pulse">Pulse Beep (Recommended)</option>
              <option value="continuous">Continuous Tone</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            <span>Auto-Stop Duration (sec)</span>
            <input
              type="number"
              min={5}
              max={300}
              value={buzzerDuration}
              onChange={(e) => setBuzzerDuration(Math.min(300, Math.max(5, Number(e.target.value) || 20)))}
              className="mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)] lg:col-span-2">
            <span>Alert Reason / Note</span>
            <input
              type="text"
              maxLength={200}
              value={buzzerReason}
              onChange={(e) => setBuzzerReason(e.target.value)}
              placeholder="Manual dashboard alert"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {buzzerMutation.isError ? (
            <span className="text-xs text-[var(--danger)]">
              {buzzerMutation.error instanceof Error ? buzzerMutation.error.message : 'Failed to send buzzer command'}
            </span>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">
              Target Device: <code>{settings.deviceName}</code>
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={buzzerMutation.isPending}
              onClick={() => buzzerMutation.mutate(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
            >
              <VolumeX className="h-3.5 w-3.5" />
              <span>Silence Buzzer</span>
            </button>

            <button
              type="button"
              disabled={buzzerMutation.isPending}
              onClick={() => buzzerMutation.mutate(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{buzzerMutation.isPending ? 'Sending…' : 'Trigger ESP32 Buzzer'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Radix Tabs & Severity Filter */}
      <Tabs.Root value={statusTab} onValueChange={(v) => setStatusTab(v as 'all' | AlertStatus)}>
        <div className="bento-card flex flex-wrap items-center justify-between gap-3 p-4">
          <Tabs.List className="inline-flex flex-wrap gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-1">
            {(
              [
                { val: 'all', label: 'All' },
                { val: 'active', label: 'Active' },
                { val: 'acknowledged', label: 'Acknowledged' },
                { val: 'resolved', label: 'Resolved' },
              ] as const
            ).map((t) => (
              <Tabs.Trigger
                key={t.val}
                value={t.val}
                className={cn(
                  'rounded-xl px-3.5 py-1.5 text-xs font-semibold transition',
                  statusTab === t.val
                    ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {t.label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | AlertSeverity)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
            <span className="mono-tabular rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
              {filtered.length} shown
            </span>
          </div>
        </div>
      </Tabs.Root>

      {/* Alert List */}
      {filtered.length === 0 ? (
        <div className="bento-card flex flex-col items-center justify-center p-10 text-center">
          <BellOff className="h-7 w-7 text-[var(--text-muted)]" />
          <h3 className="mt-2 text-base font-semibold text-[var(--text-primary)]">No Matching Alerts</h3>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Adjust status or severity filters, or test a danger spike via Simulated Stream.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((alert) => (
            <AlertRow
              key={alert.id}
              alert={alert}
              onAcknowledge={(id) => ackMutation.mutate(id)}
              onResolve={(id) => resolveMutation.mutate(id)}
              onInspect={(a) => setInspectedAlert(a)}
            />
          ))}
        </div>
      )}

      <AlarmModal
        alert={inspectedAlert}
        onClose={() => setInspectedAlert(null)}
        onAcknowledge={(id) => ackMutation.mutate(id)}
        onResolve={(id) => resolveMutation.mutate(id)}
      />
    </div>
  );
}
