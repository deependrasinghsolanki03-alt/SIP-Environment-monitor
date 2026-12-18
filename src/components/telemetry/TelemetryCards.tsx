import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Cpu,
  Droplets,
  Flame,
  Gauge,
  Info,
  Minus,
  Radio,
  ShieldCheck,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { InfoTooltip, StatusBadge } from '@/components/ui/Primitives';
import type {
  ActiveDangerAlarm,
  AlertEvent,
  DashboardSettings,
  LatestTelemetryPayload,
  SensorDisagreementSummary,
  WebSocketStatus,
} from '@/types/telemetry';
import { cn } from '@/utils/cn';
import {
  formatDelta,
  formatExactTimestamp,
  formatMetric,
  formatRelativeTime,
  hasValidNumber,
} from '@/utils/formatters';
import type { StatusInfo } from '@/utils/validators';

export function LiveSparkline({
  points,
  stroke = 'var(--accent)',
}: {
  points: Array<number | null>;
  stroke?: string;
}) {
  const valid = points.filter((v): v is number => hasValidNumber(v));
  if (valid.length < 2) {
    return (
      <div className="flex h-11 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] text-xs text-[var(--text-muted)]">
        Awaiting trend buffer
      </div>
    );
  }

  const width = 280;
  const height = 44;
  const padY = 6;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const span = max - min || 1;

  let d = '';
  let drawing = false;
  points.forEach((v, idx) => {
    if (!hasValidNumber(v)) {
      drawing = false;
      return;
    }
    const x = (idx / Math.max(1, points.length - 1)) * width;
    const y = height - padY - ((v - min) / span) * (height - padY * 2);
    d += `${drawing ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `;
    drawing = true;
  });

  let lastIdx = -1;
  for (let i = points.length - 1; i >= 0; i -= 1) {
    if (hasValidNumber(points[i])) {
      lastIdx = i;
      break;
    }
  }
  const lastX = (lastIdx / Math.max(1, points.length - 1)) * width;
  const lastY = height - padY - ((points[lastIdx]! - min) / span) * (height - padY * 2);

  return (
    <div className="h-11 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
        <path
          d={d.trim()}
          fill="none"
          stroke={stroke}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={lastX.toFixed(1)} cy={lastY.toFixed(1)} r={3.2} fill={stroke} />
      </svg>
    </div>
  );
}

export function HeroAirStatusCard({
  latest,
  wsStatus,
  activeAlerts,
  dangerAlarms,
  disagreement,
  onOpenAlerts,
}: {
  latest: LatestTelemetryPayload | null;
  wsStatus: WebSocketStatus;
  activeAlerts: AlertEvent[];
  dangerAlarms: ActiveDangerAlarm[];
  disagreement: SensorDisagreementSummary;
  onOpenAlerts: () => void;
}) {
  const sensors = latest?.sensors;
  const onlineCount = sensors
    ? (['bmp280', 'dht11', 'mq135', 'mq7'] as const).filter(
        (k) => sensors[k].status === 'online' || sensors[k].status === 'warming_up',
      ).length
    : 0;

  const hasDanger = dangerAlarms.length > 0;
  const hasStaleOnly = Boolean(latest) && onlineCount === 0;
  const hasWarning = activeAlerts.some((a) => a.severity === 'warning' || a.severity === 'critical') || disagreement.hasAnyDisagreement;

  const heroStatus: StatusInfo = !latest
    ? { tone: 'offline', label: wsStatus === 'reconnecting' ? 'Reconnecting Stream' : 'Awaiting Telemetry' }
    : hasDanger
      ? { tone: 'danger', label: 'Immediate Ventilation Advised' }
      : hasStaleOnly
        ? { tone: 'warning', label: 'Device Offline / Stale' }
        : hasWarning
          ? { tone: 'warning', label: 'Elevated Readings Observed' }
          : { tone: 'safe', label: 'Indoor Environment Calm' };

  return (
    <section
      aria-label="Hero Air Status Summary"
      className={cn(
        'bento-card relative overflow-hidden p-6',
        hasDanger && 'border-[var(--danger)]/40 bg-gradient-to-br from-[var(--danger-bg)] via-[var(--bg-card)] to-[var(--bg-card)]',
        !hasDanger && 'bg-gradient-to-br from-[var(--accent-soft)] via-[var(--bg-card)] to-[var(--bg-card)]',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={heroStatus.tone} label={heroStatus.label} />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
              <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              <span>{latest?.deviceId ?? 'esp32-environment-01'}</span>
            </span>
          </div>

          <h2 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {hasDanger
              ? 'Hazardous signal spike detected around monitored space.'
              : hasStaleOnly
                ? 'ESP32 telemetry is stale — awaiting fresh upload.'
                : latest
                  ? 'Ambient climate & air-response channels are streaming live.'
                  : 'Awaiting live telemetry from Cloudflare D1 API.'}
          </h2>

          <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
            {hasDanger
              ? 'Rule-based alarms escalated immediately without waiting for AI inference. Review live channels or acknowledge after ventilating.'
              : 'Measured physical climate sensors (BMP280 / DHT11) are displayed cleanly alongside uncalibrated MOx gas-response indices.'}
          </p>
        </div>

        <div className="grid w-full grid-cols-3 gap-3 sm:w-auto sm:min-w-[330px]">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 p-3.5">
            <div className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Sensors Online
            </div>
            <div className="mono-tabular mt-1 text-xl font-semibold text-[var(--text-primary)]">
              {latest ? `${onlineCount}/4` : 'Unavailable'}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 p-3.5">
            <div className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Stream Link
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
              <Radio className={cn('h-4 w-4', wsStatus === 'connected' || wsStatus === 'simulated' ? 'text-[var(--safe)]' : 'text-[var(--warning)]')} />
              <span className="capitalize">{wsStatus === 'simulated' ? 'Preview' : wsStatus}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAlerts}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 p-3.5 text-left transition hover:border-[var(--accent)]/40"
          >
            <div className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Active Alarms
            </div>
            <div className="mono-tabular mt-1 flex items-center gap-1.5 text-xl font-semibold text-[var(--text-primary)]">
              <Bell className={cn('h-4 w-4', activeAlerts.length > 0 ? 'text-[var(--warning)]' : 'text-[var(--safe)]')} />
              <span>{activeAlerts.length}</span>
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}

export function BentoMetricCard({
  title,
  icon,
  sourceTag,
  value,
  unit,
  decimals = 1,
  delta,
  status,
  sparklinePoints,
  sparklineColor,
  timestamp,
  comparisonBadge,
  rawGuardrailNote,
  baselineInfo,
  isRawSignal = false,
}: {
  title: string;
  icon: ReactNode;
  sourceTag: string;
  value: number | null | undefined;
  unit: string;
  decimals?: number;
  delta?: number | null;
  status: StatusInfo;
  sparklinePoints: Array<number | null>;
  sparklineColor?: string;
  timestamp: string | null | undefined;
  comparisonBadge?: { disagrees: boolean; text: string } | null;
  rawGuardrailNote?: string;
  baselineInfo?: string;
  isRawSignal?: boolean;
}) {
  const formatted = formatMetric(value, decimals, 'Unavailable');
  const trend = formatDelta(delta, unit, decimals);

  return (
    <article
      className={cn(
        'bento-card flex flex-col justify-between gap-4 p-6',
        isRawSignal && 'bg-[var(--bg-card-elevated)]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              {icon}
            </span>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
              {sourceTag}
            </span>
            {isRawSignal && (
              <InfoTooltip content="Uncalibrated metal-oxide (MOx) voltage response. Not a certified gas concentration in ppm or AQI.">
                <span className="inline-flex cursor-help items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--offline-bg)] px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide text-[var(--text-secondary)] uppercase">
                  <span>Raw ADC</span>
                  <Info className="h-3 w-3" />
                </span>
              </InfoTooltip>
            )}
          </div>
        </div>

        <StatusBadge tone={status.tone} label={status.label} />
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span
            className={cn(
              'mono-tabular text-3xl font-semibold tracking-tight',
              formatted.available ? 'text-[var(--text-primary)]' : 'font-sans text-xl text-[var(--text-muted)]',
            )}
          >
            {formatted.text}
          </span>
          {formatted.available && (
            <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">{unit}</span>
          )}
        </div>

        {baselineInfo ? (
          <span className="mono-tabular rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]">
            {baselineInfo}
          </span>
        ) : (
          <span className="mono-tabular inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]">
            {trend.direction === 'up' && <ArrowUpRight className="h-3.5 w-3.5 text-[var(--warning)]" />}
            {trend.direction === 'down' && <ArrowDownRight className="h-3.5 w-3.5 text-[var(--accent)]" />}
            {trend.direction === 'flat' && <Minus className="h-3.5 w-3.5 text-[var(--text-muted)]" />}
            <span>{trend.text}</span>
          </span>
        )}
      </div>

      <LiveSparkline points={sparklinePoints} stroke={sparklineColor} />

      {rawGuardrailNote && (
        <div className="flex items-start gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <span>{rawGuardrailNote}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
        <span title={formatExactTimestamp(timestamp)}>Updated {formatRelativeTime(timestamp)}</span>
        {comparisonBadge && (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium',
              comparisonBadge.disagrees
                ? 'bg-[var(--warning-bg)] text-[var(--warning)]'
                : 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]',
            )}
          >
            {comparisonBadge.disagrees && <AlertTriangle className="h-3 w-3" />}
            <span>{comparisonBadge.text}</span>
          </span>
        )}
      </div>
    </article>
  );
}

export function SensorComparisonCard({
  latest,
  disagreement,
  settings,
}: {
  latest: LatestTelemetryPayload | null;
  disagreement: SensorDisagreementSummary;
  settings: DashboardSettings;
}) {
  const bmp = latest?.sensors.bmp280;
  const dht = latest?.sensors.dht11;

  const bmpT = formatMetric(bmp?.status === 'online' ? bmp.temperature_c : null, 2, 'Unavailable');
  const dhtT = formatMetric(dht?.status === 'online' ? dht.temperature_c : null, 1, dht?.status === 'stale' ? 'Stale' : 'Unavailable');
  const dhtH = formatMetric(dht?.status === 'online' ? dht.humidity_rh : null, 1, dht?.status === 'stale' ? 'Stale' : 'Unavailable');
  const bmpP = formatMetric(bmp?.status === 'online' ? bmp.pressure_hpa : null, 2, 'Unavailable');

  return (
    <section className="bento-card p-6" aria-label="Dual-Sensor Verification Panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <ShieldCheck className="h-4.5 w-4.5 text-[var(--accent)]" />
            <span>Dual-Sensor Truth Check (BMP280 vs. DHT11)</span>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Independent temperature channels are never silently averaged—divergences beyond ±{settings.tempDisagreementToleranceC} °C trigger a notice. BMP280 measures temperature &amp; pressure only; DHT11 provides humidity.
          </p>
        </div>
        <StatusBadge
          tone={disagreement.hasAnyDisagreement ? 'warning' : 'safe'}
          label={disagreement.hasAnyDisagreement ? 'Disagreement Detected' : 'Within Tolerance'}
        />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5"><Thermometer className="h-3.5 w-3.5" />Temperature Comparison</span>
            <span className="mono-tabular">
              Δ = {disagreement.tempDiff !== null ? `${disagreement.tempDiff.toFixed(2)} °C` : 'Unavailable'}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">BMP280 ({bmp?.i2c_address ?? 'I2C'})</div>
              <div className="mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                {bmpT.text}{bmpT.available ? ' °C' : ''}
              </div>
            </div>
            <div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">DHT11 (GPIO4)</div>
              <div className="mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                {dhtT.text}{dhtT.available ? ' °C' : ''}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5"><Droplets className="h-3.5 w-3.5" />Dedicated Channels</span>
            <span className="mono-tabular text-[11px] text-[var(--text-muted)]">Single-Sensor Authority</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">DHT11 Humidity</div>
              <div className="mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                {dhtH.text}{dhtH.available ? ' % RH' : ''}
              </div>
            </div>
            <div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">BMP280 Pressure</div>
              <div className="mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                {bmpP.text}{bmpP.available ? ' hPa' : ''}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export const SENSOR_ICONS = {
  temperature: <Thermometer className="h-4 w-4" strokeWidth={1.75} />,
  humidity: <Droplets className="h-4 w-4" strokeWidth={1.75} />,
  pressure: <Gauge className="h-4 w-4" strokeWidth={1.75} />,
  mq135: <Wind className="h-4 w-4" strokeWidth={1.75} />,
  mq7: <Flame className="h-4 w-4" strokeWidth={1.75} />,
  activity: <Activity className="h-4 w-4" strokeWidth={1.75} />,
};
