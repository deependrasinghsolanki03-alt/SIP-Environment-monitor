import { LineChart, type LineSeriesOption } from 'echarts/charts';
import {
  DataZoomComponent,
  type DataZoomComponentOption,
  GridComponent,
  type GridComponentOption,
  LegendComponent,
  type LegendComponentOption,
  MarkLineComponent,
  type MarkLineComponentOption,
  TooltipComponent,
  type TooltipComponentOption,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { Timer } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { StatusBadge } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AlertMarker, HistoryPoint, PersistenceSummary } from '@/types/telemetry';
import { formatExactTimestamp, hasValidNumber } from '@/utils/formatters';

echarts.use([
  LineChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

type ChartOption = echarts.ComposeOption<
  | LineSeriesOption
  | GridComponentOption
  | TooltipComponentOption
  | LegendComponentOption
  | DataZoomComponentOption
  | MarkLineComponentOption
>;

export interface ChartSeriesConfig {
  name: string;
  color: string;
  areaColor?: string;
  data: Array<[number, number | null]>;
  dashed?: boolean;
}

export function TimeSeriesChart({
  title,
  subtitle,
  unit,
  yAxisTitle,
  series,
  alertMarkers = [],
  baselineValue,
  downsampled = false,
  tag,
}: {
  title: string;
  subtitle: string;
  unit: string;
  yAxisTitle: string;
  series: ChartSeriesConfig[];
  alertMarkers?: AlertMarker[];
  baselineValue?: number;
  downsampled?: boolean;
  tag?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const theme = useTelemetryStore((s) => s.theme);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (!chartRef.current) {
      chartRef.current = echarts.init(el);
    }
    const chart = chartRef.current;

    const isDark = theme === 'dark';
    const textMuted = isDark ? '#9BB0AA' : '#516660';
    const gridColor = isDark ? 'rgba(230, 244, 240, 0.08)' : 'rgba(24, 39, 34, 0.08)';
    const tooltipBg = isDark ? '#1C2926' : '#14221E';

    const markLineData = alertMarkers.map((m) => ({
      xAxis: Date.parse(m.timestamp),
      name: m.label,
      lineStyle: {
        color: m.severity === 'critical' ? '#DC2626' : m.severity === 'warning' ? '#D97706' : '#2D7A6E',
        type: 'dashed' as const,
        width: 1.5,
      },
      label: {
        formatter: m.label,
        color: '#FFFFFF',
        backgroundColor: m.severity === 'critical' ? '#DC2626' : m.severity === 'warning' ? '#D97706' : '#2D7A6E',
        padding: [3, 6],
        borderRadius: 4,
        fontSize: 10,
        fontFamily: 'JetBrains Mono, monospace',
      },
    }));

    const echartsSeries: LineSeriesOption[] = series.map((s, idx) => ({
      name: s.name,
      type: 'line',
      showSymbol: !downsampled,
      symbolSize: 5,
      smooth: 0.2,
      connectNulls: false, // Mandatory data honesty rule: gaps stay broken
      sampling: downsampled ? 'lttb' : undefined,
      lineStyle: {
        width: 2.2,
        color: s.color,
        type: s.dashed ? 'dashed' : 'solid',
      },
      itemStyle: {
        color: s.color,
      },
      areaStyle: s.areaColor ? { color: s.areaColor } : undefined,
      data: s.data,
      markLine:
        idx === 0 && (markLineData.length > 0 || hasValidNumber(baselineValue))
          ? {
              silent: true,
              symbol: ['none', 'none'],
              data: [
                ...markLineData,
                ...(hasValidNumber(baselineValue)
                  ? [
                      {
                        yAxis: baselineValue,
                        lineStyle: { color: '#829690', type: 'dashed' as const, width: 1.4 },
                        label: {
                          formatter: `Baseline ${baselineValue}`,
                          color: textMuted,
                          fontSize: 10,
                          fontFamily: 'JetBrains Mono, monospace',
                        },
                      },
                    ]
                  : []),
              ],
            }
          : undefined,
    }));

    const option: ChartOption = {
        animationDuration: 320,
        grid: {
          top: 44,
          right: 18,
          bottom: 52,
          left: 56,
        },
        tooltip: {
          trigger: 'axis',
          backgroundColor: tooltipBg,
          borderWidth: 0,
          textStyle: {
            color: '#FFFFFF',
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: 12,
          },
          axisPointer: {
            type: 'cross',
            lineStyle: { color: textMuted, type: 'dashed' },
          },
          formatter(params: unknown) {
            const list = Array.isArray(params) ? params : [];
            if (!list.length) return '';
            const first = list[0] as { axisValue: number };
            const timeStr = new Date(first.axisValue).toLocaleString();
            const lines = list.map((item) => {
              const p = item as { marker: string; seriesName: string; value: [number, number | null] };
              const val = p.value?.[1];
              return `${p.marker} <strong>${p.seriesName}</strong>: <span style="font-family:JetBrains Mono,monospace">${val === null || val === undefined ? 'Unavailable' : `${val} ${unit}`}</span>`;
            });
            return `<div style="font-family:JetBrains Mono,monospace;font-size:11px;margin-bottom:4px;opacity:0.85">${timeStr}</div>${lines.join('<br/>')}`;
          },
        },
        legend: {
          top: 0,
          right: 12,
          textStyle: { color: textMuted, fontSize: 11.5 },
        },
        dataZoom: [
          {
            type: 'inside',
            xAxisIndex: 0,
            filterMode: 'none',
          },
          {
            type: 'slider',
            xAxisIndex: 0,
            height: 18,
            bottom: 8,
            borderColor: gridColor,
            fillerColor: isDark ? 'rgba(69,168,152,0.18)' : 'rgba(45,122,110,0.15)',
            handleStyle: { color: isDark ? '#45A898' : '#2D7A6E' },
            textStyle: { color: textMuted, fontSize: 10 },
          },
        ],
        xAxis: {
          type: 'time',
          axisLine: { lineStyle: { color: gridColor } },
          axisLabel: {
            color: textMuted,
            fontSize: 10.5,
            fontFamily: 'JetBrains Mono, monospace',
          },
          splitLine: { show: false },
        },
        yAxis: {
          type: 'value',
          scale: true,
          name: yAxisTitle,
          nameGap: 14,
          nameTextStyle: {
            color: textMuted,
            fontSize: 10.5,
            fontFamily: 'JetBrains Mono, monospace',
          },
          axisLabel: {
            color: textMuted,
            fontSize: 10.5,
            fontFamily: 'JetBrains Mono, monospace',
          },
          splitLine: { lineStyle: { color: gridColor } },
        },
        series: echartsSeries,
      };

    chart.setOption(option, true);

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [series, alertMarkers, baselineValue, downsampled, theme, unit, yAxisTitle]);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  return (
    <article className="bento-card p-6">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
          <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {downsampled && (
            <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
              LTTB 60fps
            </span>
          )}
          {tag && (
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
              {tag}
            </span>
          )}
        </div>
      </div>
      <div ref={containerRef} className="h-[280px] w-full" />
    </article>
  );
}

function statsFor(series: HistoryPoint[], getter: (p: HistoryPoint) => number | null) {
  const vals = series.map(getter).filter((v): v is number => hasValidNumber(v));
  if (!vals.length) return { peak: 'Unavailable', avg: 'Unavailable' };
  const peak = Math.max(...vals);
  const avg = vals.reduce((acc, v) => acc + v, 0) / vals.length;
  return { peak: peak.toFixed(1), avg: avg.toFixed(1) };
}

export function ExposureTimeline({
  persistence,
  series,
}: {
  persistence: PersistenceSummary | undefined;
  series: HistoryPoint[];
}) {
  const tempStats = statsFor(series, (p) => p.bme280_temp_c ?? p.dht11_temp_c);
  const mqStats = statsFor(series, (p) => p.mq135_raw_adc);

  return (
    <section className="bento-card p-6" aria-label="Persistence & Duration Strip">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Timer className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Condition Persistence &amp; Duration Strip
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {persistence?.trendLabel ?? 'Tracks environmental duration, not personal inhaled dose.'}
            </p>
          </div>
        </div>
        <StatusBadge
          tone={persistence?.hasActiveTrend ? 'warning' : 'safe'}
          label={persistence?.hasActiveTrend ? persistence.durationLabel : 'No Active Anomaly'}
        />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Start Time</div>
          <div className="mono-tabular mt-1 text-xs font-medium text-[var(--text-primary)]">
            {persistence?.startedAt ? formatExactTimestamp(persistence.startedAt) : 'None active'}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Duration</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {persistence?.durationLabel ?? 'Unavailable'}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Temp Peak / Avg</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {tempStats.peak === 'Unavailable' ? 'Unavailable' : `${tempStats.peak} / ${tempStats.avg} °C`}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">MQ-135 Peak Raw ADC</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {mqStats.peak === 'Unavailable' ? 'Unavailable' : `${Math.round(Number(mqStats.peak))} ADC`}
          </div>
        </div>
      </div>
    </section>
  );
}
