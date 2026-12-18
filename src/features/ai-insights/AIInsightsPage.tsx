import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  HelpCircle,
  ListChecks,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useMemo } from 'react';
import { fetchAiReports, fetchHistory, requestAiAnalysisApi } from '@/api/endpoints';
import { assessmentBadge } from '@/components/ai/AIComponents';
import { BentoSkeleton, StatusBadge } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AIImpactMatrixItem } from '@/types/telemetry';
import { computeAllDerivedAnalytics } from '@/utils/derivedAnalytics';
import { formatExactTimestamp, formatRelativeTime } from '@/utils/formatters';
import { buildLiveHarmImpactBreakdown } from '@/utils/healthImpact';

function impactSeverityBadge(severity: AIImpactMatrixItem['severity']) {
  if (severity === 'high') return <StatusBadge tone="danger" label="High Risk" />;
  if (severity === 'moderate') return <StatusBadge tone="warning" label="Moderate" />;
  return <StatusBadge tone="safe" label="Normal" />;
}

function HarmBreakdownGrid({ items }: { items: AIImpactMatrixItem[] }) {
  if (items.length === 0) return null;

  return (
    <section className="bento-card p-5" aria-label="Harm & Risk Summary">
      <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
        <Shield className="h-4.5 w-4.5 text-[var(--accent)]" />
        <span>Key Risks &amp; Who Is Affected</span>
      </h3>

      <div className="mt-3 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const borderTone =
            item.severity === 'high'
              ? 'border-[var(--danger)]/40 bg-[var(--danger-bg)]/35'
              : item.severity === 'moderate'
                ? 'border-[var(--warning)]/40 bg-[var(--warning-bg)]/35'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]';

          return (
            <article key={item.factor} className={`rounded-2xl border p-3.5 space-y-2 ${borderTone}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">{item.factor}</h4>
                  {item.currentSignal && (
                    <div className="mono-tabular mt-0.5 font-mono text-xs text-[var(--text-secondary)]">
                      {item.currentSignal}
                    </div>
                  )}
                </div>
                {impactSeverityBadge(item.severity)}
              </div>

              <div className="space-y-1 text-xs leading-snug">
                {item.affectsWho && (
                  <p>
                    <strong className="text-[var(--text-primary)]">Affects: </strong>
                    <span className="text-[var(--text-secondary)]">{item.affectsWho}</span>
                  </p>
                )}
                {item.potentialHarm && (
                  <p>
                    <strong className="text-[var(--text-primary)]">Harm: </strong>
                    <span className="text-[var(--text-secondary)]">{item.potentialHarm}</span>
                  </p>
                )}
                {item.action && (
                  <p className="pt-0.5">
                    <strong className="text-[var(--accent)]">Fix: </strong>
                    <span className="text-[var(--text-primary)]">{item.action}</span>
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function AIInsightsPage() {
  const queryClient = useQueryClient();
  const settings = useTelemetryStore((s) => s.settings);
  const latestReadings = useTelemetryStore((s) => s.latestReadings);
  const selectedReportId = useTelemetryStore((s) => s.selectedReportId);
  const setSelectedReportId = useTelemetryStore((s) => s.setSelectedReportId);

  const reportsQuery = useQuery({
    queryKey: ['ai-reports', settings.deviceName],
    queryFn: () => fetchAiReports(settings),
  });

  const historyQuery = useQuery({
    queryKey: ['history', settings.deviceName, '6H', 'ai-insights'],
    queryFn: () => fetchHistory('6H', settings),
    staleTime: 30_000,
  });

  const analyzeMutation = useMutation({
    mutationFn: () => requestAiAnalysisApi(settings),
    onSuccess: (report) => {
      setSelectedReportId(report.id);
      queryClient.invalidateQueries({ queryKey: ['ai-reports'] });
    },
  });

  const reports = reportsQuery.data ?? [];
  const activeReport = reports.find((r) => r.id === selectedReportId) ?? reports[0] ?? null;

  const analytics = useMemo(
    () => computeAllDerivedAnalytics(latestReadings, historyQuery.data, settings),
    [latestReadings, historyQuery.data, settings],
  );

  const liveBreakdown = useMemo(
    () => buildLiveHarmImpactBreakdown(latestReadings, analytics, settings),
    [latestReadings, analytics, settings],
  );

  const matrixItems =
    activeReport?.impactMatrix && activeReport.impactMatrix.length > 0
      ? activeReport.impactMatrix.slice(0, 3)
      : liveBreakdown;

  const shortCauses = (
    activeReport?.possibleCauses?.length
      ? activeReport.possibleCauses
      : activeReport?.observations ?? []
  ).slice(0, 3);

  const shortActions = (activeReport?.recommendedActions ?? []).slice(0, 3);

  return (
    <div className="space-y-5">
      <div>
        <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
          AI Health Impact Advisor
        </div>
        <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Environmental Health Insights
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Quick summary of active risks, affected groups, and actions.
        </p>
      </div>

      {/* Studio Controls */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[var(--accent-soft)] to-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={analyzeMutation.isPending}
            onClick={() => analyzeMutation.mutate()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--accent-hover)] disabled:opacity-55"
          >
            {analyzeMutation.isPending ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{analyzeMutation.isPending ? 'Analyzing…' : 'Generate Fresh Insight'}</span>
          </button>

          {reports.length > 1 && (
            <select
              aria-label="Report history"
              value={activeReport?.id ?? ''}
              onChange={(e) => setSelectedReportId(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.assessment} ({formatRelativeTime(r.generatedAt)})
                </option>
              ))}
            </select>
          )}
        </div>

        {activeReport && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-mono">
              {activeReport.windowLabel}
            </span>
          </div>
        )}
      </section>

      {analyzeMutation.isError && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger)]">
          <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <strong>AI Analysis Failed:</strong>{' '}
            {analyzeMutation.error instanceof Error ? analyzeMutation.error.message : 'Unable to reach AI endpoint.'}
          </div>
        </div>
      )}

      {analyzeMutation.isPending || reportsQuery.isLoading ? (
        <div className="space-y-4">
          <BentoSkeleton className="h-32 w-full" />
          <div className="grid gap-4 md:grid-cols-2">
            <BentoSkeleton className="h-40" />
            <BentoSkeleton className="h-40" />
          </div>
        </div>
      ) : activeReport ? (
        <div className="space-y-4">
          {/* 1. Concise Summary */}
          <section className="bento-card bg-gradient-to-br from-[var(--accent-soft)] via-[var(--bg-card)] to-[var(--bg-card)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {assessmentBadge(activeReport.assessment)}
              <span className="mono-tabular text-xs text-[var(--text-muted)]">
                {formatExactTimestamp(activeReport.generatedAt)}
              </span>
            </div>
            <h2 className="mt-2.5 font-[var(--font-display)] text-xl font-medium text-[var(--text-primary)] sm:text-2xl">
              {activeReport.headline}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {activeReport.summary}
            </p>
          </section>

          {/* 2. Short Harm & Risk Highlights */}
          <HarmBreakdownGrid items={matrixItems} />

          {/* 3. Concise Causes & Quick Actions */}
          {(shortCauses.length > 0 || shortActions.length > 0) && (
            <div className="grid gap-4 md:grid-cols-2">
              {shortCauses.length > 0 && (
                <section className="bento-card p-5">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <HelpCircle className="h-4.5 w-4.5 text-[var(--accent)]" />
                    <span>Why It&apos;s Happening</span>
                  </h3>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-[var(--text-secondary)]">
                    {shortCauses.map((cause) => (
                      <li key={cause}>{cause}</li>
                    ))}
                  </ul>
                </section>
              )}

              {shortActions.length > 0 && (
                <section className="bento-card p-5">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <ListChecks className="h-4.5 w-4.5 text-[var(--accent)]" />
                    <span>What To Do</span>
                  </h3>
                  <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-sm text-[var(--text-primary)]">
                    {shortActions.map((act) => (
                      <li key={act}>{act}</li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <HarmBreakdownGrid items={liveBreakdown} />
        </div>
      )}
    </div>
  );
}
