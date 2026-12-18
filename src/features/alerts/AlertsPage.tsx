import * as Tabs from '@radix-ui/react-tabs';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BellOff } from 'lucide-react';
import { useState } from 'react';
import { acknowledgeAlertApi, resolveAlertApi } from '@/api/endpoints';
import { AlarmModal, AlertRow } from '@/components/alerts/AlertComponents';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AlertEvent, AlertSeverity, AlertStatus } from '@/types/telemetry';
import { cn } from '@/utils/cn';

export function AlertsPage() {
  const queryClient = useQueryClient();
  const liveAlerts = useTelemetryStore((s) => s.liveAlerts);
  const setLiveAlerts = useTelemetryStore((s) => s.setLiveAlerts);
  const settings = useTelemetryStore((s) => s.settings);

  const [statusTab, setStatusTab] = useState<'all' | AlertStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [inspectedAlert, setInspectedAlert] = useState<AlertEvent | null>(null);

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

  const filtered = liveAlerts.filter((a) => {
    if (statusTab !== 'all' && a.status !== statusTab) return false;
    if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
          Real-Time Alarm Feed
        </div>
        <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Alerts &amp; Alarm Centre
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Independent rule-based threshold triage with audit timestamps and instant acknowledgement.
        </p>
      </div>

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
