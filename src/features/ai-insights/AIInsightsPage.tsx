import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertOctagon,
  ClipboardList,
  HeartPulse,
  HelpCircle,
  ListChecks,
  RefreshCw,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import { useMemo } from 'react';
import { fetchAiReports, fetchHistory, requestAiAnalysisApi } from '@/api/endpoints';
import { assessmentBadge } from '@/components/ai/AIComponents';
import { BentoSkeleton, StatusBadge } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AIImpactMatrixItem } from '@/types/telemetry';
import { computeAllDerivedAnalytics } from '@/utils/derivedAnalytics';
import { formatExactTimestamp, formatRelativeTime } from '@/utils/formatters';
import {
  buildLiveHarmImpactBreakdown,
  getEnrichedHealthNarratives,
} from '@/utils/healthImpact';

function impactSeverityBadge(severity: AIImpactMatrixItem['severity']) {
  if (severity === 'high') return <StatusBadge tone="danger" label="High Impact Risk" />;
  if (severity === 'moderate') return <StatusBadge tone="warning" label="Elevated Watch" />;
  return <StatusBadge tone="safe" label="Normal Band" />;
}

function HarmBreakdownGrid({
  items,
  sourceLabel,
}: {
  items: AIImpactMatrixItem[];
  sourceLabel: string;
}) {
  if (items.length === 0) return null;

  return (
    <section className="bento-card p-6" aria-label="Harm & Health Impact Breakdown">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <Shield className="h-4.5 w-4.5 text-[var(--accent)]" />
            <span>What Can Harm Whom &amp; Expected Effects</span>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Factor-by-factor breakdown showing current sensor status, high-risk groups, possible health effects, and immediate steps.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
          <Activity className="h-3 w-3 text-[var(--accent)]" />
          <span>{sourceLabel}</span>
        </span>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {items.map((item) => {
          const borderTone =
            item.severity === 'high'
              ? 'border-[var(--danger)]/40 bg-[var(--danger-bg)]/35'
              : item.severity === 'moderate'
                ? 'border-[var(--warning)]/40 bg-[var(--warning-bg)]/35'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]';

          return (
            <article key={item.factor} className={`rounded-2xl border p-4 space-y-3 ${borderTone}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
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

              <div className="space-y-2 text-xs leading-relaxed">
                {item.affectsWho && (
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">Who faces higher risk: </span>
                    <span className="text-[var(--text-secondary)]">{item.affectsWho}</span>
                  </div>
                )}
                {item.potentialHarm && (
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">What can happen: </span>
                    <span className="text-[var(--text-secondary)]">{item.potentialHarm}</span>
                  </div>
                )}
                {item.action && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/85 px-3 py-2">
                    <span className="font-semibold text-[var(--accent)]">What to do: </span>
                    <span className="text-[var(--text-primary)]">{item.action}</span>
                  </div>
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

  const hasAiMatrix = Boolean(activeReport?.impactMatrix && activeReport.impactMatrix.length > 0);
  const matrixItems = hasAiMatrix ? activeReport!.impactMatrix! : liveBreakdown;
  const enrichedHealth = useMemo(
    () =>
      getEnrichedHealthNarratives(
        matrixItems,
        activeReport?.healthImplications,
        activeReport?.vulnerableGroups,
      ),
    [matrixItems, activeReport?.healthImplications, activeReport?.vulnerableGroups],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
            AI Health Impact Advisor
          </div>
          <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Environmental Health Insights
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Automated analysis of environmental readings, trends, and recommended actions.
          </p>
        </div>
      </div>

      {/* Studio Controls */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[var(--accent-soft)] to-[var(--bg-card)] p-5">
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
            <span>{analyzeMutation.isPending ? 'Running Backend Analysis…' : 'Generate Fresh Insight'}</span>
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
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-mono">
              {activeReport.model}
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
            <p className="mt-1 text-xs opacity-90">
              Hardware streams and rule-based alarms remain fully operational.
            </p>
          </div>
        </div>
      )}

      {analyzeMutation.isPending || reportsQuery.isLoading ? (
        <div className="space-y-4">
          <BentoSkeleton className="h-36 w-full" />
          <div className="grid gap-5 md:grid-cols-2">
            <BentoSkeleton className="h-52" />
            <BentoSkeleton className="h-52" />
          </div>
        </div>
      ) : activeReport ? (
        <div className="space-y-5">
          {/* 1. Status & Summary */}
          <section className="bento-card bg-gradient-to-br from-[var(--accent-soft)] via-[var(--bg-card)] to-[var(--bg-card)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {assessmentBadge(activeReport.assessment)}
              </div>
              <span className="mono-tabular text-xs text-[var(--text-muted)]">
                {formatExactTimestamp(activeReport.generatedAt)}
              </span>
            </div>
            <h2 className="mt-3 font-[var(--font-display)] text-2xl font-medium text-[var(--text-primary)]">
              {activeReport.headline}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {activeReport.summary}
            </p>
            {activeReport.persistenceSummary && (
              <p className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/70 px-3 py-2 text-xs text-[var(--text-secondary)]">
                <strong>Condition Persistence:</strong> {activeReport.persistenceSummary}
              </p>
            )}
          </section>

          {/* Factor-by-Factor Harm & Health Risk Breakdown */}
          <HarmBreakdownGrid
            items={matrixItems}
            sourceLabel={hasAiMatrix ? 'AI Risk Matrix' : 'Live Telemetry Guide'}
          />

          {/* 2 & 3. Key Observations vs Possible Causes */}
          <div className="grid gap-5 md:grid-cols-2">
            <section className="bento-card p-6">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                <ClipboardList className="h-4.5 w-4.5 text-[var(--accent)]" />
                <span>Verified Sensor Observations</span>
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
                {activeReport.observations.map((obs) => (
                  <li key={obs}>{obs}</li>
                ))}
              </ul>
            </section>

            <section className="bento-card p-6">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                <HelpCircle className="h-4.5 w-4.5 text-[var(--accent)]" />
                <span>Possible Explanations &amp; Context</span>
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
                {activeReport.possibleCauses.map((cause) => (
                  <li key={cause}>{cause}</li>
                ))}
              </ul>
            </section>
          </div>

          {/* 4 & 5. Health Implications & Vulnerable Groups */}
          {(enrichedHealth.implications.length > 0 || enrichedHealth.vulnerableGroups.length > 0) && (
            <div className="grid gap-5 md:grid-cols-2">
              {enrichedHealth.implications.length > 0 && (
                <section className="bento-card p-6">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <HeartPulse className="h-4.5 w-4.5 text-[var(--accent)]" />
                    <span>Potential Health Implications</span>
                  </h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
                    {enrichedHealth.implications.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              )}

              {enrichedHealth.vulnerableGroups.length > 0 && (
                <section className="bento-card p-6">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <Users className="h-4.5 w-4.5 text-[var(--accent)]" />
                    <span>Potentially Vulnerable Groups</span>
                  </h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
                    {enrichedHealth.vulnerableGroups.map((group) => (
                      <li key={group}>{group}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* 6. Recommended Actions */}
          <section className="bento-card p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <ListChecks className="h-4.5 w-4.5 text-[var(--accent)]" />
              <span>Recommended Preventive Actions</span>
            </h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[var(--text-primary)]">
              {activeReport.recommendedActions.map((act) => (
                <li key={act}>{act}</li>
              ))}
            </ol>
          </section>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bento-card p-6 text-center text-sm text-[var(--text-muted)]">
            No AI insights reports available yet. Click <strong>Generate Fresh Insight</strong> once connected — live harm and risk guidance is shown below from your current readings.
          </div>
          <HarmBreakdownGrid items={liveBreakdown} sourceLabel="Live Telemetry Guide" />
        </div>
      )}
    </div>
  );
}
