import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import {
  fetchAiReports,
  fetchDeviceStatus,
  fetchHistory,
  requestAiAnalysisApi,
} from '@/api/endpoints';
import { AIInsightCard } from '@/components/ai/AIComponents';
import { DerivedComfortStrip } from '@/components/analytics/DerivedAnalyticsPanels';
import {
  BentoMetricCard,
  HeroAirStatusCard,
  SENSOR_ICONS,
  SensorComparisonCard,
} from '@/components/telemetry/TelemetryCards';
import { BentoSkeleton } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import { computeAllDerivedAnalytics } from '@/utils/derivedAnalytics';
import { formatRelativeTime, hasValidNumber } from '@/utils/formatters';
import {
  evaluateClimateStatus,
  evaluateDisagreement,
  evaluateGasStatus,
} from '@/utils/validators';

export function OverviewPage({ isInitialLoading }: { isInitialLoading: boolean }) {
  const queryClient = useQueryClient();
  const latestReadings = useTelemetryStore((s) => s.latestReadings);
  const sparklines = useTelemetryStore((s) => s.sparklines);
  const wsStatus = useTelemetryStore((s) => s.wsStatus);
  const liveAlerts = useTelemetryStore((s) => s.liveAlerts);
  const activeDangerAlarms = useTelemetryStore((s) => s.activeDangerAlarms);
  const settings = useTelemetryStore((s) => s.settings);
  const dataMode = useTelemetryStore((s) => s.dataMode);
  const simScenario = useTelemetryStore((s) => s.simScenario);
  const setRoute = useTelemetryStore((s) => s.setRoute);
  const setAlertDrawerOpen = useTelemetryStore((s) => s.setAlertDrawerOpen);
  const setSelectedReportId = useTelemetryStore((s) => s.setSelectedReportId);
  const seedSparklines = useTelemetryStore((s) => s.seedSparklines);

  const historySeedQuery = useQuery({
    queryKey: ['overview-sparkline-seed', dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchHistory('6H', settings),
  });

  useEffect(() => {
    const pts = historySeedQuery.data?.series;
    if (pts && pts.length > 0) {
      const tail = pts.slice(-26);
      seedSparklines({
        temperature: tail.map((p) => p.bmp280_temp_c ?? p.dht11_temp_c),
        humidity: tail.map((p) => p.dht11_humidity_rh),
        pressure: tail.map((p) => p.bmp280_pressure_hpa),
        mq135: tail.map((p) => p.mq135_raw_adc),
        mq7: tail.map((p) => p.mq7_raw_adc),
      });
    }
  }, [historySeedQuery.data, seedSparklines]);

  const reportsQuery = useQuery({
    queryKey: ['ai-reports', dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchAiReports(settings),
  });

  const deviceStatusQuery = useQuery({
    queryKey: ['device-status', dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchDeviceStatus(settings),
  });

  const generateMutation = useMutation({
    mutationFn: () => requestAiAnalysisApi(settings),
    onSuccess: (report) => {
      setSelectedReportId(report.id);
      queryClient.invalidateQueries({ queryKey: ['ai-reports'] });
    },
  });

  const handleManualRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['latest-telemetry'] });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    queryClient.invalidateQueries({ queryKey: ['overview-sparkline-seed'] });
  };

  if (isInitialLoading && !latestReadings && dataMode === 'simulated') {
    return (
      <div className="space-y-6">
        <BentoSkeleton className="h-40 w-full" />
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <BentoSkeleton className="h-56" />
          <BentoSkeleton className="h-56" />
          <BentoSkeleton className="h-56" />
        </div>
      </div>
    );
  }

  const sensors = latestReadings?.sensors;
  const bmp = sensors?.bmp280;
  const dht = sensors?.dht11;
  const mq135 = sensors?.mq135;
  const mq7 = sensors?.mq7;

  const disagreement = evaluateDisagreement(latestReadings, settings);
  const activeAlerts = liveAlerts.filter((a) => a.status === 'active');

  const tempVal =
    bmp?.status === 'online' || bmp?.status === 'stale'
      ? bmp.temperature_c
      : dht?.temperature_c;
  const tempSource =
    bmp?.status === 'online' || bmp?.status === 'stale'
      ? 'BMP280'
      : dht?.status === 'online' || dht?.status === 'stale'
        ? 'DHT11'
        : 'BMP280 / DHT11';
  const tempStatus = evaluateClimateStatus(
    'temperature',
    tempVal,
    bmp?.status === 'online' || bmp?.status === 'stale' ? bmp.status : dht?.status ?? 'offline',
    settings,
  );

  const humVal = dht?.humidity_rh;
  const humStatus = evaluateClimateStatus('humidity', humVal, dht?.status ?? 'offline', settings);

  const pressVal = bmp?.status === 'online' || bmp?.status === 'stale' ? bmp.pressure_hpa : null;
  const pressStatus = evaluateClimateStatus('pressure', pressVal, bmp?.status ?? 'offline', settings);
  const mq135Status = evaluateGasStatus('mq135', mq135, settings);
  const mq7Status = evaluateGasStatus('mq7', mq7, settings);

  const mq135BaselineInfo =
    hasValidNumber(mq135?.raw_adc) && hasValidNumber(mq135?.baseline_adc) && mq135.baseline_adc > 0
      ? `${mq135.raw_adc >= mq135.baseline_adc ? '+' : ''}${Math.round(mq135.raw_adc - mq135.baseline_adc)} vs ${mq135.baseline_adc}`
      : undefined;

  const latestReport = reportsQuery.data?.[0] ?? null;
  const sensorErrors = (deviceStatusQuery.data?.hardware ?? []).filter((hw) => hw.errorMessage);
  const derived = useMemo(
    () => computeAllDerivedAnalytics(latestReadings, historySeedQuery.data, settings),
    [latestReadings, historySeedQuery.data, settings],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
            Command Center
          </div>
          <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Environmental Overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
            Freshness: {formatRelativeTime(latestReadings?.timestamp)}
          </span>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)]/40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Now</span>
          </button>
        </div>
      </div>

      {/* Hero Air Status Card */}
      <HeroAirStatusCard
        latest={latestReadings}
        wsStatus={wsStatus}
        activeAlerts={activeAlerts}
        dangerAlarms={activeDangerAlarms}
        disagreement={disagreement}
        onOpenAlerts={() => setAlertDrawerOpen(true)}
      />

      {sensorErrors.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-[var(--warning)]/35 bg-[var(--warning-bg)] px-4 py-3 text-xs text-[var(--text-primary)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
          <div className="space-y-1">
            <div className="font-semibold">Sensor Error Diagnostics</div>
            {sensorErrors.map((hw) => (
              <div key={hw.id} className="font-mono">
                {hw.name}: {hw.errorMessage}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Primary Bento Telemetry Grid (3 columns on xl) */}
      <section aria-label="Measured Environmental Channels" className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <BentoMetricCard
          title="Temperature"
          icon={SENSOR_ICONS.temperature}
          sourceTag={tempSource}
          value={tempVal}
          unit="°C"
          decimals={2}
          delta={bmp?.delta_temp_c ?? dht?.delta_temp_c}
          status={tempStatus}
          sparklinePoints={sparklines.temperature}
          sparklineColor="var(--accent)"
          timestamp={bmp?.timestamp ?? latestReadings?.timestamp}
          comparisonBadge={
            disagreement.tempDiff !== null
              ? {
                  disagrees: disagreement.tempDisagrees,
                  text: disagreement.tempDisagrees
                    ? `DHT11 diverges (${dht?.temperature_c?.toFixed(1)} °C, Δ${disagreement.tempDiff.toFixed(1)}°)`
                    : `DHT11 agrees (${dht?.temperature_c?.toFixed(1)} °C)`,
                }
              : null
          }
        />

        <BentoMetricCard
          title="Relative Humidity"
          icon={SENSOR_ICONS.humidity}
          sourceTag="DHT11 · GPIO4"
          value={humVal}
          unit="% RH"
          decimals={1}
          delta={dht?.delta_humidity_rh}
          status={humStatus}
          sparklinePoints={sparklines.humidity}
          sparklineColor="var(--accent)"
          timestamp={dht?.timestamp ?? latestReadings?.timestamp}
          comparisonBadge={{ disagrees: false, text: 'Sole humidity sensor (BMP280 has no RH)' }}
        />

        <BentoMetricCard
          title="Atmospheric Pressure"
          icon={SENSOR_ICONS.pressure}
          sourceTag="BMP280"
          value={pressVal}
          unit="hPa"
          decimals={2}
          delta={bmp?.delta_pressure_hpa}
          status={pressStatus}
          sparklinePoints={sparklines.pressure}
          sparklineColor="#4A6FA5"
          timestamp={bmp?.timestamp ?? latestReadings?.timestamp}
          comparisonBadge={
            bmp?.i2c_address
              ? { disagrees: false, text: `I2C ${bmp.i2c_address}` }
              : null
          }
        />
      </section>

      {/* Gas-Response Row (Generous 2-Column Bento Cards) */}
      <section aria-label="Gas-Response Channels" className="grid gap-5 md:grid-cols-2">
        <BentoMetricCard
          title="Air Quality Response"
          icon={SENSOR_ICONS.mq135}
          sourceTag="MQ-135 · GPIO35"
          value={mq135?.status === 'online' || mq135?.status === 'warming_up' ? mq135.raw_adc : null}
          unit="Raw ADC"
          decimals={0}
          baselineInfo={mq135BaselineInfo}
          status={mq135Status}
          sparklinePoints={sparklines.mq135}
          sparklineColor="#5E746E"
          timestamp={mq135?.timestamp ?? latestReadings?.timestamp}
          isRawSignal
          rawGuardrailNote="Broad MOx air-response signal (Not calibrated AQI or PM2.5)."
        />

        <BentoMetricCard
          title="CO-Related Sensor"
          icon={SENSOR_ICONS.mq7}
          sourceTag={mq7?.calibrated ? 'MQ-7 · Calibrated' : 'MQ-7 · GPIO34 · Uncalibrated'}
          value={mq7?.status === 'online' || mq7?.status === 'warming_up' ? mq7.raw_adc : null}
          unit="Raw ADC"
          decimals={0}
          baselineInfo={
            hasValidNumber(mq7?.relative_index)
              ? `Index ${mq7.relative_index}%`
              : undefined
          }
          status={mq7Status}
          sparklinePoints={sparklines.mq7}
          sparklineColor="#7A5C7E"
          timestamp={mq7?.timestamp ?? latestReadings?.timestamp}
          isRawSignal
          rawGuardrailNote="Raw sensor reading — not CO ppm. Always pair with a certified standalone CO alarm."
        />
      </section>

      {/* Derived Climate Comfort, Psychrometrics & Adaptive MOx Pattern */}
      <DerivedComfortStrip derived={derived} />

      {/* AI Snapshot + Dual-Sensor Comparison Bento Split */}
      <section aria-label="AI Snapshot and Sensor Verification" className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <AIInsightCard
            report={latestReport}
            isGenerating={generateMutation.isPending}
            error={generateMutation.error instanceof Error ? generateMutation.error.message : null}
            onGenerate={() => generateMutation.mutate()}
            onOpenStudio={() => setRoute('ai-insights')}
          />
        </div>

        <div className="lg:col-span-7">
          <SensorComparisonCard
            latest={latestReadings}
            disagreement={disagreement}
            settings={settings}
          />
        </div>
      </section>
    </div>
  );
}
