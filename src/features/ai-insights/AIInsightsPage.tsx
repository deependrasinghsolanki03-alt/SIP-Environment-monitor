import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  Clock,
  Home,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useMemo } from 'react';
import { fetchAiReports, fetchHistory, requestAiAnalysisApi } from '@/api/endpoints';
import { assessmentBadge } from '@/components/ai/AIComponents';
import { BentoSkeleton, StatusBadge } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import { computeAllDerivedAnalytics } from '@/utils/derivedAnalytics';
import { formatRelativeTime } from '@/utils/formatters';
import {
  buildSimpleHomeGuidance,
  cleanNonTechnicalList,
  hasTechnicalTerms,
} from '@/utils/healthImpact';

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

  const liveGuidance = useMemo(
    () => buildSimpleHomeGuidance(latestReadings, analytics, settings),
    [latestReadings, analytics, settings],
  );

  const aiAtRisk = cleanNonTechnicalList(activeReport?.vulnerableGroups, 4);
  const aiIfStayLonger = cleanNonTechnicalList(activeReport?.healthImplications, 4);
  const aiActions = cleanNonTechnicalList(activeReport?.recommendedActions, 5);

  const headline =
    activeReport && !hasTechnicalTerms(activeReport.headline)
      ? activeReport.headline
      : liveGuidance.headline;

  const summary =
    activeReport && !hasTechnicalTerms(activeReport.summary)
      ? activeReport.summary
      : liveGuidance.summary;

  const atRiskList = aiAtRisk.length > 0 ? aiAtRisk : liveGuidance.atRisk;
  const stayLongerList = aiIfStayLonger.length > 0 ? aiIfStayLonger : liveGuidance.ifStayLonger;
  const homeActionList = aiActions.length > 0 ? aiActions : liveGuidance.homeActions;

  return (
    <div className="space-y-5">
      <div>
        <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
          Home Health Guide
        </div>
        <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Environmental Health Insights
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Simple guidance on who faces risk, what happens if you stay longer, and what to do at home.
        </p>
      </div>

      {/* Controls */}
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
            <span>{analyzeMutation.isPending ? 'Checking Room…' : 'Generate Fresh Insight'}</span>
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
                  {r.assessment} · {formatRelativeTime(r.generatedAt)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {liveGuidance.conditionTags.map((tag) => (
            <StatusBadge key={tag.label} tone={tag.tone} label={tag.label} />
          ))}
        </div>
      </section>

      {analyzeMutation.isError && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger)]">
          <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <strong>Could not refresh AI summary:</strong> Showing live home guidance below instead.
          </div>
        </div>
      )}

      {analyzeMutation.isPending || reportsQuery.isLoading ? (
        <div className="space-y-4">
          <BentoSkeleton className="h-28 w-full" />
          <div className="grid gap-4 md:grid-cols-3">
            <BentoSkeleton className="h-44" />
            <BentoSkeleton className="h-44" />
            <BentoSkeleton className="h-44" />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Plain Summary */}
          <section className="bento-card bg-gradient-to-br from-[var(--accent-soft)] via-[var(--bg-card)] to-[var(--bg-card)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {activeReport ? assessmentBadge(activeReport.assessment) : (
                <StatusBadge
                  tone={liveGuidance.conditionTags[0]?.tone ?? 'safe'}
                  label={liveGuidance.conditionTags[0]?.label ?? 'Live Room Check'}
                />
              )}
              {activeReport && (
                <span className="text-xs text-[var(--text-muted)]">
                  Updated {formatRelativeTime(activeReport.generatedAt)}
                </span>
              )}
            </div>
            <h2 className="mt-2.5 font-[var(--font-display)] text-xl font-medium text-[var(--text-primary)] sm:text-2xl">
              {headline}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {summary}
            </p>
          </section>

          {/* 3-Card Home Guidance */}
          <div className="grid gap-4 md:grid-cols-3">
            <section className="bento-card p-5">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                <Users className="h-4.5 w-4.5 text-[var(--warning)]" />
                <span>Who Is At Risk</span>
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {atRiskList.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>

            <section className="bento-card p-5">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                <Clock className="h-4.5 w-4.5 text-[var(--danger)]" />
                <span>If You Stay Longer</span>
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {stayLongerList.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>

            <section className="bento-card border-[var(--accent)]/25 bg-[var(--accent-soft)]/35 p-5">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                <Home className="h-4.5 w-4.5 text-[var(--accent)]" />
                <span>What To Do At Home</span>
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--text-primary)]">
                {homeActionList.map((act) => (
                  <li key={act}>{act}</li>
                ))}
              </ul>
            </section>
          </div>

          {liveGuidance.conditionTags.some((t) => t.tone === 'danger') && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-bg)] px-4 py-3 text-sm font-medium text-[var(--danger)]">
              <ShieldAlert className="h-4.5 w-4.5 shrink-0" />
              <span>If anyone feels dizzy, sick, or short of breath, step outside into fresh air immediately.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
