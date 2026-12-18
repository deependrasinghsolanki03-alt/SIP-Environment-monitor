export function hasValidNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Enforces strict No Zero-Substitution: missing/null/stale values render as
 * "Unavailable" (or "Stale") — never 0.
 */
export function formatMetric(
  value: number | null | undefined,
  decimals = 1,
  fallback = 'Unavailable',
): { text: string; available: boolean } {
  if (!hasValidNumber(value)) {
    return { text: fallback, available: false };
  }
  const formatted = decimals === 0 ? Math.round(value).toLocaleString('en-US') : value.toFixed(decimals);
  return { text: formatted, available: true };
}

export function formatDelta(
  delta: number | null | undefined,
  unit = '',
  decimals = 1,
): { text: string; direction: 'up' | 'down' | 'flat'; available: boolean } {
  if (!hasValidNumber(delta)) {
    return { text: 'No baseline', direction: 'flat', available: false };
  }
  const absVal = Math.abs(delta);
  const threshold = decimals === 0 ? 1 : 0.05;
  if (absVal < threshold) {
    return { text: `0${unit ? ` ${unit}` : ''}`, direction: 'flat', available: true };
  }
  const formatted = decimals === 0 ? Math.round(absVal).toString() : absVal.toFixed(decimals);
  const sign = delta > 0 ? '+' : '−';
  return {
    text: `${sign}${formatted}${unit ? ` ${unit}` : ''}`,
    direction: delta > 0 ? 'up' : 'down',
    available: true,
  };
}

export function formatRelativeTime(isoString: string | null | undefined, nowMs = Date.now()): string {
  if (!isoString) return 'Unavailable';
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return 'Unavailable';

  const diffSec = Math.max(0, Math.round((nowMs - parsed) / 1000));
  if (diffSec < 4) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h ago`;
}

export function formatExactTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return 'Unavailable';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).format(d);
}

export function formatDurationSeconds(totalSec: number | null | undefined): string {
  if (!hasValidNumber(totalSec) || totalSec < 0) return 'Unavailable';
  const secs = Math.floor(totalSec);
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${secs % 60}s`;
  return `${secs}s`;
}
