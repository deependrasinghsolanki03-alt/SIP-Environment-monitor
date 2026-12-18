import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, RefreshCw, Sparkles, X } from 'lucide-react';
import { BentoSkeleton, StatusBadge } from '@/components/ui/Primitives';
import type { AIReport } from '@/types/telemetry';
import { formatExactTimestamp, formatRelativeTime } from '@/utils/formatters';
import { hasTechnicalTerms } from '@/utils/healthImpact';

export function assessmentBadge(assessment: AIReport['assessment']) {
  if (assessment === 'Normal') return <StatusBadge tone="safe" label="Normal" />;
  if (assessment === 'Attention') return <StatusBadge tone="warning" label="Attention" />;
  if (assessment === 'Potential Concern') return <StatusBadge tone="danger" label="Potential Concern" />;
  return <StatusBadge tone="offline" label="Insufficient Data" />;
}

export function AIInsightCard({
  report,
  isGenerating,
  error,
  onGenerate,
  onOpenStudio,
}: {
  report: AIReport | null;
  isGenerating: boolean;
  error: string | null;
  onGenerate: () => void;
  onOpenStudio: () => void;
}) {
  return (
    <section
      aria-label="AI Snapshot Widget"
      className="bento-card flex flex-col justify-between gap-4 bg-gradient-to-br from-[var(--accent-soft)] via-[var(--bg-card)] to-[var(--bg-card)] p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              AI Environmental Insight
            </h3>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Environmental analysis and preventive guidance
          </p>
        </div>

        <div className="flex items-center gap-2">
          {report ? assessmentBadge(report.assessment) : <StatusBadge tone="offline" label="No Insight" />}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs text-[var(--danger)]">
          <strong>AI Service Notice:</strong> {error}
        </div>
      )}

      {isGenerating ? (
        <div className="space-y-2.5">
          <BentoSkeleton className="h-6 w-3/4" />
          <BentoSkeleton className="h-4 w-full" />
          <BentoSkeleton className="h-4 w-5/6" />
        </div>
      ) : report ? (
        <div className="space-y-2">
          <h4 className="font-[var(--font-display)] text-lg font-medium text-[var(--text-primary)]">
            {hasTechnicalTerms(report.headline) ? 'Room Health Summary' : report.headline}
          </h4>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {hasTechnicalTerms(report.summary)
              ? 'Open Insights Studio to see who is at risk, what can happen, and simple home steps.'
              : report.summary}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)]/60 p-4 text-sm text-[var(--text-muted)]">
          No AI insights loaded yet. Live sensor alerts continue independently without AI.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
        <div className="text-xs text-[var(--text-muted)]">
          {report ? (
            <span title={formatExactTimestamp(report.generatedAt)}>
              Updated {formatRelativeTime(report.generatedAt)}
            </span>
          ) : (
            <span>Home health guidance</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isGenerating}
            onClick={onGenerate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)]/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            <span>{isGenerating ? 'Analyzing…' : 'Generate Fresh Insight'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenStudio}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            <span>Open Insights Studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}

export function AIReportDrawer({
  report,
  open,
  onOpenChange,
}: {
  report: AIReport | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs" />
        <Dialog.Content className="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
            <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <Sparkles className="h-4.5 w-4.5 text-[var(--accent)]" />
              <span>AI Report {report?.id ?? ''}</span>
            </Dialog.Title>
            <Dialog.Close className="rounded-xl border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          {report && (
            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {assessmentBadge(report.assessment)}
              </div>

              <div>
                <h4 className="font-[var(--font-display)] text-xl font-medium text-[var(--text-primary)]">
                  {hasTechnicalTerms(report.headline) ? 'Room Health Summary' : report.headline}
                </h4>
                {!hasTechnicalTerms(report.summary) && (
                  <p className="mt-2 text-[var(--text-secondary)]">{report.summary}</p>
                )}
              </div>

              {report.vulnerableGroups && report.vulnerableGroups.some((g) => !hasTechnicalTerms(g)) && (
                <div>
                  <h5 className="text-xs font-bold tracking-wider text-[var(--text-muted)] uppercase">
                    Who Is At Risk
                  </h5>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[var(--text-secondary)]">
                    {report.vulnerableGroups
                      .filter((g) => !hasTechnicalTerms(g))
                      .slice(0, 4)
                      .map((group) => (
                        <li key={group}>{group}</li>
                      ))}
                  </ul>
                </div>
              )}

              {report.healthImplications && report.healthImplications.some((i) => !hasTechnicalTerms(i)) && (
                <div>
                  <h5 className="text-xs font-bold tracking-wider text-[var(--text-muted)] uppercase">
                    If You Stay Longer
                  </h5>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[var(--text-secondary)]">
                    {report.healthImplications
                      .filter((i) => !hasTechnicalTerms(i))
                      .slice(0, 4)
                      .map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                  </ul>
                </div>
              )}

              <div>
                <h5 className="text-xs font-bold tracking-wider text-[var(--text-muted)] uppercase">What To Do At Home</h5>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[var(--text-primary)]">
                  {report.recommendedActions.map((act) => (
                    <li key={act}>{act}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
