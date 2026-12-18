import { BarChart, type BarSeriesOption, LineChart, type LineSeriesOption } from 'echarts/charts';
import {
  GridComponent,
  type GridComponentOption,
  LegendComponent,
  type LegendComponentOption,
  TooltipComponent,
  type TooltipComponentOption,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import {
  Activity,
  Clock,
  CloudRain,
  Droplet,
  Gauge,
  Radio,
  ShieldCheck,
  ThermometerSun,
  Wind,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { StatusBadge } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { DerivedAnalyticsBundle, GasChannelAnalytics } from '@/utils/derivedAnalytics';
import { hasValidNumber } from '@/utils/formatters';

echarts.use([
  BarChart,
  LineChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
]);

type HourlyChartOption = echarts.ComposeOption<
  BarSeriesOption | LineSeriesOption | GridComponentOption | TooltipComponentOption | LegendComponentOption
>;

export function DerivedComfortStrip({ derived }: { derived: DerivedAnalyticsBundle }) {
  const { comfort, crossSensorPattern, mq7, mq135 } = derived;

  const pressureTone =
    comfort.pressureTrendLabel === 'Falling'
      ? 'warning'
      : comfort.pressureTrendLabel === 'Rising'
        ? 'accent'
        : comfort.pressureTrendLabel === 'Steady'
          ? 'safe'
          : 'offline';

  return (
    <section aria-label="Derived Climate Comfort and Gas Pattern" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="bento-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <Droplet className="h-4 w-4 text-[var(--accent)]" />
              <span>Dew Point &amp; Mold Risk</span>
            </span>
            <StatusBadge tone={comfort.moldRisk.tone} label={comfort.moldRisk.level} />
          </div>
          <div className="mono-tabular mt-2.5 text-2xl font-semibold text-[var(--text-primary)]">
            {comfort.dewPointC !== null ? `${comfort.dewPointC.toFixed(1)} °C` : 'Unavailable'}
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">{comfort.moldRisk.reason}</p>
        </article>

        <article className="bento-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <ThermometerSun className="h-4 w-4 text-[var(--accent)]" />
              <span>Heat Index (Feels Like)</span>
            </span>
            <StatusBadge
              tone={
                comfort.heatIndexC === null
                  ? 'offline'
                  : comfort.isHeatStressActive
                    ? 'warning'
                    : 'safe'
              }
              label={
                comfort.heatIndexC === null
                  ? 'Unavailable'
                  : comfort.isHeatStressActive
                    ? 'Warm Stress'
                    : 'Comfortable'
              }
            />
          </div>
          <div className="mono-tabular mt-2.5 text-2xl font-semibold text-[var(--text-primary)]">
            {comfort.heatIndexC !== null ? `${comfort.heatIndexC.toFixed(1)} °C` : 'Unavailable'}
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            NOAA apparent temperature combining BMP280/DHT11 heat and humidity.
          </p>
        </article>

        <article className="bento-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <CloudRain className="h-4 w-4 text-[var(--accent)]" />
              <span>Absolute Humidity</span>
            </span>
            <StatusBadge
              tone={comfort.absoluteHumidityGm3 !== null ? 'accent' : 'offline'}
              label={comfort.absoluteHumidityGm3 !== null ? 'True Moisture' : 'Unavailable'}
            />
          </div>
          <div className="mono-tabular mt-2.5 text-2xl font-semibold text-[var(--text-primary)]">
            {comfort.absoluteHumidityGm3 !== null
              ? `${comfort.absoluteHumidityGm3.toFixed(2)} g/m³`
              : 'Unavailable'}
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            Actual air water mass — remains accurate even when temperature swings.
          </p>
        </article>

        <article className="bento-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <Gauge className="h-4 w-4 text-[var(--accent)]" />
              <span>Barometric Tendency</span>
            </span>
            <StatusBadge tone={pressureTone} label={comfort.pressureTrendLabel} />
          </div>
          <div className="mono-tabular mt-2.5 text-2xl font-semibold text-[var(--text-primary)]">
            {comfort.pressureDeltaHpa !== null
              ? `${comfort.pressureDeltaHpa >= 0 ? '+' : ''}${comfort.pressureDeltaHpa.toFixed(2)} hPa`
              : 'Unavailable'}
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            {comfort.pressureWindowHours !== null
              ? `Measured across trailing ${comfort.pressureWindowHours}h BMP280 window.`
              : 'Needs at least 3 minutes of BMP280 history.'}
          </p>
        </article>
      </div>

      {/* Dynamic Gas Pattern Banner */}
      <div className="bento-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Wind className="h-4.5 w-4.5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Adaptive MOx Pattern (Rolling Baseline)
              </span>
              <StatusBadge tone={crossSensorPattern.tone} label={crossSensorPattern.label} />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{crossSensorPattern.detail}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-1.5 text-[var(--text-secondary)]">
            MQ-7 15p Base:{' '}
            <strong className="text-[var(--text-primary)]">
              {mq7.dynamicBaseline15p ?? 'Unavailable'}
            </strong>
            {mq7.pctAboveBaseline !== null
              ? ` (${mq7.pctAboveBaseline >= 0 ? '+' : ''}${mq7.pctAboveBaseline}%)`
              : ''}
          </span>
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-1.5 text-[var(--text-secondary)]">
            MQ-135 15p Base:{' '}
            <strong className="text-[var(--text-primary)]">
              {mq135.dynamicBaseline15p ?? 'Unavailable'}
            </strong>
            {mq135.pctAboveBaseline !== null
              ? ` (${mq135.pctAboveBaseline >= 0 ? '+' : ''}${mq135.pctAboveBaseline}%)`
              : ''}
          </span>
        </div>
      </div>
    </section>
  );
}

function GasDetailCard({ gas }: { gas: GasChannelAnalytics }) {
  return (
    <article className="bento-card space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--accent)]" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {gas.sensorName} Dynamic Signal Analytics (Raw ADC)
          </h3>
        </div>
        <StatusBadge
          tone={
            gas.activeSpikeDurationMin !== null
              ? 'warning'
              : gas.spikeEventCount > 0
                ? 'accent'
                : 'safe'
          }
          label={
            gas.activeSpikeDurationMin !== null
              ? `Elevated (${gas.activeSpikeDurationMin}m)`
              : gas.spikeEventCount > 0
                ? `${gas.spikeEventCount} event(s)`
                : 'Steady'
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3">
          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">15p Baseline</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {gas.dynamicBaseline15p ?? 'Unavailable'}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3">
          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Δ vs Baseline</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {gas.pctAboveBaseline !== null
              ? `${gas.pctAboveBaseline >= 0 ? '+' : ''}${gas.pctAboveBaseline}%`
              : 'Unavailable'}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3">
          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Z-Score</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {gas.zScore !== null ? `${gas.zScore >= 0 ? '+' : ''}${gas.zScore}σ` : 'Nominal'}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3">
          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Spike Velocity</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {gas.velocityPerMin !== null
              ? `${gas.velocityPerMin >= 0 ? '+' : ''}${gas.velocityPerMin} /min`
              : 'Unavailable'}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3">
          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Last Recovery</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {gas.lastRecoveryMin !== null
              ? `${gas.lastRecoveryMin}m`
              : gas.activeSpikeDurationMin !== null
                ? 'Active'
                : 'None'}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3">
          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">RH Drift Corr (r)</div>
          <div className="mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {gas.humidityCorrelationR !== null ? gas.humidityCorrelationR.toFixed(2) : 'Unavailable'}
          </div>
        </div>
      </div>
    </article>
  );
}

export function HourlyProfileChart({ derived }: { derived: DerivedAnalyticsBundle }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const theme = useTelemetryStore((s) => s.theme);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || derived.hourly.length === 0) return;

    if (!chartRef.current) {
      chartRef.current = echarts.init(el);
    }
    const chart = chartRef.current;
    const isDark = theme === 'dark';
    const textMuted = isDark ? '#9BB0AA' : '#516660';
    const gridColor = isDark ? 'rgba(230, 244, 240, 0.08)' : 'rgba(24, 39, 34, 0.08)';
    const tooltipBg = isDark ? '#1C2926' : '#14221E';

    const labels = derived.hourly.map((b) => b.hourLabel);
    const option: HourlyChartOption = {
      animationDuration: 280,
      grid: { top: 42, right: 54, bottom: 32, left: 50 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderWidth: 0,
        textStyle: { color: '#FFFFFF', fontSize: 12 },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: { color: textMuted, fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: gridColor } },
        axisLabel: { color: textMuted, fontSize: 10.5, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: [
        {
          type: 'value',
          name: '°C / %',
          nameTextStyle: { color: textMuted, fontSize: 10 },
          axisLabel: { color: textMuted, fontSize: 10 },
          splitLine: { lineStyle: { color: gridColor } },
        },
        {
          type: 'value',
          name: 'ADC',
          nameTextStyle: { color: textMuted, fontSize: 10 },
          axisLabel: { color: textMuted, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Avg Temp (°C)',
          type: 'line',
          yAxisIndex: 0,
          smooth: 0.2,
          itemStyle: { color: '#2D7A6E' },
          data: derived.hourly.map((b) => b.avgTempC),
        },
        {
          name: 'Avg Humidity (%)',
          type: 'line',
          yAxisIndex: 0,
          smooth: 0.2,
          itemStyle: { color: '#4A6FA5' },
          data: derived.hourly.map((b) => b.avgHumidityRh),
        },
        {
          name: 'MQ-135 (ADC)',
          type: 'bar',
          yAxisIndex: 1,
          itemStyle: { color: 'rgba(81, 102, 96, 0.45)', borderRadius: [4, 4, 0, 0] },
          data: derived.hourly.map((b) => b.avgMq135),
        },
        {
          name: 'MQ-7 (ADC)',
          type: 'bar',
          yAxisIndex: 1,
          itemStyle: { color: 'rgba(122, 92, 126, 0.45)', borderRadius: [4, 4, 0, 0] },
          data: derived.hourly.map((b) => b.avgMq7),
        },
      ],
    };

    chart.setOption(option, true);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    return () => observer.disconnect();
  }, [derived.hourly, theme]);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  return (
    <article className="bento-card p-6">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <Clock className="h-4.5 w-4.5 text-[var(--accent)]" />
            <span>Time-of-Day Hourly Pattern</span>
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Hourly averages across your selected time range to spot cooking, night moisture, or ventilation peaks.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 font-mono text-[11px]">
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1 text-[var(--text-secondary)]">
            Peak Temp: <strong>{derived.peakHours.tempHour ?? 'N/A'}</strong>
          </span>
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1 text-[var(--text-secondary)]">
            Peak RH: <strong>{derived.peakHours.humidityHour ?? 'N/A'}</strong>
          </span>
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-2.5 py-1 text-[var(--text-secondary)]">
            Peak MQ-135: <strong>{derived.peakHours.mq135Hour ?? 'N/A'}</strong>
          </span>
        </div>
      </div>

      {derived.hourly.length === 0 ? (
        <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
          Insufficient samples for hourly aggregation.
        </div>
      ) : (
        <div ref={containerRef} className="h-[260px] w-full" />
      )}
    </article>
  );
}

export function GasDynamicsAndReliabilitySection({
  derived,
  rssi,
}: {
  derived: DerivedAnalyticsBundle;
  rssi: number | null | undefined;
}) {
  const { reliability } = derived;

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <GasDetailCard gas={derived.mq7} />
        <GasDetailCard gas={derived.mq135} />
      </div>

      <HourlyProfileChart derived={derived} />

      <section className="bento-card p-6" aria-label="Sensor Agreement and Link Reliability">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <ShieldCheck className="h-4.5 w-4.5 text-[var(--accent)]" />
              <span>Dual-Sensor Drift &amp; Telemetry Reliability</span>
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Tracks BMP280 vs DHT11 temperature consistency, Wi-Fi upload continuity, and gap minutes in D1.
            </p>
          </div>
          <span className="mono-tabular inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)]">
            <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{hasValidNumber(rssi) ? `Live RSSI: ${rssi} dBm` : 'RSSI Unavailable'}</span>
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Samples Stored</div>
            <div className="mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
              {reliability.sampleCount.toLocaleString('en-US')}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Stream Uptime</div>
            <div className="mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
              {reliability.uptimePercent !== null ? `${reliability.uptimePercent}%` : 'Unavailable'}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Outage Gaps</div>
            <div className="mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
              {reliability.gapCount} ({reliability.totalGapMinutes}m)
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Mean / Max ΔT</div>
            <div className="mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
              {reliability.meanTempDiffC !== null
                ? `${reliability.meanTempDiffC.toFixed(2)} / ${reliability.maxTempDiffC?.toFixed(2)} °C`
                : 'Unavailable'}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-3.5">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">Within Tolerance</div>
            <div className="mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
              {reliability.agreementPercent !== null ? `${reliability.agreementPercent}%` : 'Unavailable'}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
