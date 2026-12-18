import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  ClipboardList,
  HeartPulse,
  HelpCircle,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { fetchAiReports, requestAiAnalysisApi } from '@/api/endpoints';
import { assessmentBadge } from '@/components/ai/AIComponents';
import { BentoSkeleton, StatusBadge } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import { formatExactTimestamp, formatRelativeTime } from '@/utils/formatters';

export function AIInsightsPage() {
  const queryClient = useQueryClient();
  const settings = useTelemetryStore((s) => s.settings);
  const dataMode = useTelemetryStore((s) => s.dataMode);
  const simScenario = useTelemetryStore((s) => s.simScenario);
  const selectedReportId = useTelemetryStore((s) => s.selectedReportId);
  const setSelectedReportId = useTelemetryStore((s) => s.setSelectedReportId);

  const reportsQuery = useQuery({
    queryKey: ['ai-reports', dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchAiReports(settings),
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
            Structured server-side AI explanations via Cloudflare Worker — zero API keys stored in browser.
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
                <StatusBadge tone="accent" label={`Confidence: ${activeReport.confidence}`} />
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                  Informational — Not a Medical Diagnosis
                </span>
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
          {(activeReport.healthImplications?.length || activeReport.vulnerableGroups?.length) ? (
            <div className="grid gap-5 md:grid-cols-2">
              {activeReport.healthImplications && activeReport.healthImplications.length > 0 && (
                <section className="bento-card p-6">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <HeartPulse className="h-4.5 w-4.5 text-[var(--accent)]" />
                    <span>Potential Health Implications</span>
                  </h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
                    {activeReport.healthImplications.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              )}

              {activeReport.vulnerableGroups && activeReport.vulnerableGroups.length > 0 && (
                <section className="bento-card p-6">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <Users className="h-4.5 w-4.5 text-[var(--accent)]" />
                    <span>Potentially Vulnerable Groups</span>
                  </h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
                    {activeReport.vulnerableGroups.map((group) => (
                      <li key={group}>{group}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          ) : null}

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

          {/* 7. Confidence & Sensor Limitations */}
          <section className="rounded-[20px] border border-[var(--warning)]/35 bg-[var(--warning-bg)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--warning)]">
                <ShieldAlert className="h-4.5 w-4.5" />
                <span>Confidence &amp; Sensor Limitations</span>
              </h3>
              <StatusBadge tone="warning" label={`Confidence: ${activeReport.confidence}`} />
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-[var(--text-primary)]">
              {activeReport.limitations.map((lim) => (
                <li key={lim}>{lim}</li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <div className="bento-card p-10 text-center text-sm text-[var(--text-muted)]">
          No AI insights reports available yet. Click <strong>Generate Fresh Insight</strong> once connected.
        </div>
      )}
    </div>
  );
}
