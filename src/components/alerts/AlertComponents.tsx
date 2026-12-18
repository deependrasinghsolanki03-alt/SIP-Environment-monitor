import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  Info,
  X,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/Primitives';
import type { AlertEvent } from '@/types/telemetry';
import { formatExactTimestamp, formatMetric, formatRelativeTime } from '@/utils/formatters';

function getSeverityBadge(severity: AlertEvent['severity']) {
  if (severity === 'critical') return <StatusBadge tone="danger" label="Critical" />;
  if (severity === 'warning') return <StatusBadge tone="warning" label="Warning" />;
  return <StatusBadge tone="accent" label="Info" icon={<Info className="h-3.5 w-3.5" />} />;
}

function getStatusBadge(status: AlertEvent['status']) {
  if (status === 'resolved') return <StatusBadge tone="safe" label="Resolved" />;
  if (status === 'acknowledged') return <StatusBadge tone="accent" label="Acknowledged" />;
  return <StatusBadge tone="warning" label="Active" />;
}

export function AlertRow({
  alert,
  onAcknowledge,
  onResolve,
  onInspect,
  compact = false,
}: {
  alert: AlertEvent;
  onAcknowledge?: (id: string) => void;
  onResolve?: (id: string) => void;
  onInspect?: (alert: AlertEvent) => void;
  compact?: boolean;
}) {
  const valFmt = formatMetric(alert.measuredValue, Number.isInteger(alert.measuredValue) ? 0 : 1, 'Unavailable');

  return (
    <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-4 transition hover:border-[var(--border-strong)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
              {alert.id}
            </span>
            {getSeverityBadge(alert.severity)}
            {getStatusBadge(alert.status)}
            {alert.isPrototypeRule && (
              <span className="rounded-md bg-[var(--warning-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warning)]">
                Prototype Rule
              </span>
            )}
          </div>

          <h4 className="text-sm font-semibold text-[var(--text-primary)]">{alert.title}</h4>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
            <span className="font-mono font-medium">{alert.sensor}</span>
            <span>·</span>
            <span className="mono-tabular font-semibold">
              {valFmt.text} {valFmt.available ? alert.unit : ''}
            </span>
            <span>·</span>
            <span title={formatExactTimestamp(alert.timestamp)}>{formatRelativeTime(alert.timestamp)}</span>
          </div>

          {!compact && (
            <p className="pt-1 text-xs text-[var(--text-secondary)]">
              <strong>Recommended Action:</strong> {alert.recommendedAction}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onInspect && (
            <button
              type="button"
              onClick={() => onInspect(alert)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              Details
            </button>
          )}
          {onAcknowledge && alert.status === 'active' && (
            <button
              type="button"
              onClick={() => onAcknowledge(alert.id)}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--accent-soft)]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Acknowledge</span>
            </button>
          )}
          {onResolve && alert.status !== 'resolved' && (
            <button
              type="button"
              onClick={() => onResolve(alert.id)}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Resolve</span>
            </button>
          )}
        </div>
      </div>

      {!compact && (alert.acknowledgedAt || alert.resolvedAt) && (
        <div className="mt-3 flex flex-wrap gap-4 border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[11px] text-[var(--text-muted)]">
          {alert.acknowledgedAt && <span>Acknowledged: {formatExactTimestamp(alert.acknowledgedAt)}</span>}
          {alert.resolvedAt && <span>Resolved: {formatExactTimestamp(alert.resolvedAt)}</span>}
        </div>
      )}
    </article>
  );
}

export function AlertDrawer({
  open,
  onOpenChange,
  alerts,
  onAcknowledge,
  onViewAll,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  alerts: AlertEvent[];
  onAcknowledge: (id: string) => void;
  onViewAll: () => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs" />
        <Dialog.Content className="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
            <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <Bell className="h-4.5 w-4.5 text-[var(--accent)]" />
              <span>Live Alert Feed</span>
            </Dialog.Title>
            <Dialog.Close className="rounded-xl border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-elevated)]">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {alerts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-muted)]">
                No recorded alerts in the current stream.
              </div>
            ) : (
              alerts.slice(0, 8).map((alert) => (
                <AlertRow
                  key={alert.id}
                  alert={alert}
                  compact
                  onAcknowledge={onAcknowledge}
                />
              ))
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-5 py-3.5">
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onViewAll();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              <span>Open Alerts &amp; Alarm Centre</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AlarmModal({
  alert,
  onClose,
  onAcknowledge,
  onResolve,
}: {
  alert: AlertEvent | null;
  onClose: () => void;
  onAcknowledge: (id: string) => void;
  onResolve: (id: string) => void;
}) {
  return (
    <Dialog.Root open={Boolean(alert)} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
          {alert && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  {alert.severity === 'critical' ? (
                    <AlertOctagon className="h-5 w-5 text-[var(--danger)]" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-[var(--warning)]" />
                  )}
                  <Dialog.Title className="text-base font-semibold text-[var(--text-primary)]">
                    {alert.title}
                  </Dialog.Title>
                </div>
                <Dialog.Close className="rounded-xl border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]">
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-4 text-xs">
                <div>
                  <div className="text-[var(--text-muted)] uppercase">Sensor</div>
                  <div className="mono-tabular mt-1 font-semibold text-[var(--text-primary)]">{alert.sensor}</div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)] uppercase">Triggering Value</div>
                  <div className="mono-tabular mt-1 font-semibold text-[var(--text-primary)]">
                    {formatMetric(alert.measuredValue, Number.isInteger(alert.measuredValue) ? 0 : 1).text} {alert.unit}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-[var(--text-muted)] uppercase">Rule Expression</div>
                  <div className="mono-tabular mt-1 font-medium text-[var(--text-primary)]">{alert.rule}</div>
                </div>
              </div>

              <p className="text-sm text-[var(--text-secondary)]">{alert.recommendedAction}</p>

              <div className="flex justify-end gap-2 pt-2">
                {alert.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => {
                      onAcknowledge(alert.id);
                      onClose();
                    }}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Acknowledge
                  </button>
                )}
                {alert.status !== 'resolved' && (
                  <button
                    type="button"
                    onClick={() => {
                      onResolve(alert.id);
                      onClose();
                    }}
                    className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Resolve Alarm
                  </button>
                )}
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
