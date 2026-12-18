import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fetchHistory, triggerCsvExport } from '@/api/endpoints';
import {
  DerivedComfortStrip,
  GasDynamicsAndReliabilitySection,
} from '@/components/analytics/DerivedAnalyticsPanels';
import { ExposureTimeline, TimeSeriesChart } from '@/components/charts/TimeSeriesChart';
import { BentoSkeleton } from '@/components/ui/Primitives';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import type { AnalyticsRange } from '@/types/telemetry';
import { cn } from '@/utils/cn';
import { computeAllDerivedAnalytics } from '@/utils/derivedAnalytics';

const RANGE_OPTIONS: Array<{ key: AnalyticsRange; label: string }> = [
  { key: '1H', label: '1H' },
  { key: '6H', label: '6H' },
  { key: '24H', label: '24H' },
  { key: '7D', label: '7D' },
  { key: 'CUSTOM', label: 'Custom' },
];

type SensorFilter = 'all' | 'temperature' | 'humidity' | 'pressure' | 'mq7' | 'mq135';

const SENSOR_FILTERS: Array<{ key: SensorFilter; label: string }> = [
  { key: 'all', label: 'All Sensors' },
  { key: 'temperature', label: 'Temperature' },
  { key: 'humidity', label: 'Humidity' },
  { key: 'pressure', label: 'Pressure' },
  { key: 'mq7', label: 'MQ-7' },
  { key: 'mq135', label: 'MQ-135' },
];

export function AnalyticsPage() {
  const range = useTelemetryStore((s) => s.analyticsRange);
  const setRange = useTelemetryStore((s) => s.setAnalyticsRange);
  const settings = useTelemetryStore((s) => s.settings);
  const latestReadings = useTelemetryStore((s) => s.latestReadings);
  const dataMode = useTelemetryStore((s) => s.dataMode);
  const simScenario = useTelemetryStore((s) => s.simScenario);

  const [sensorFilter, setSensorFilter] = useState<SensorFilter>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [appliedCustom, setAppliedCustom] = useState<{ start?: string; end?: string }>({});
  const [exportError, setExportError] = useState<string | null>(null);

  const historyQuery = useQuery({
    queryKey: ['history', range, appliedCustom.start, appliedCustom.end, dataMode, simScenario, settings.deviceName],
    queryFn: () => fetchHistory(range, settings, appliedCustom.start, appliedCustom.end),
  });

  const data = historyQuery.data;
  const series = data?.series ?? [];
  const markers = data?.alertMarkers ?? [];
  const downsampled = Boolean(data?.downsampled);

  const derived = useMemo(
    () => computeAllDerivedAnalytics(latestReadings, data, settings),
    [latestReadings, data, settings],
  );

  const toPoints = (getter: (p: (typeof series)[number]) => number | null): Array<[number, number | null]> =>
    series.map((p) => [Date.parse(p.timestamp), getter(p)]);

  const handleCsvExport = async () => {
    setExportError(null);
    try {
      await triggerCsvExport(range, settings, series);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold tracking-widest text-[var(--accent)] uppercase">
            Deep Time-Series Analytics
          </div>
          <h1 className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Analytics &amp; Trends
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Zoomable ECharts waveforms for all 6 hardware channels with authentic gap breaks (<code>connectNulls: false</code>) and vertical alarm markers.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCsvExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print PDF Report</span>
          </button>
        </div>
      </div>

      {exportError && (
        <div role="alert" className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-bg)] px-4 py-2.5 text-xs text-[var(--danger)]">
          {exportError}
        </div>
      )}

      {/* Range Selector Bar */}
      <div className="no-print bento-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-1">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setRange(opt.key)}
              className={cn(
                'rounded-xl px-3.5 py-1.5 text-xs font-semibold transition',
                range === opt.key
                  ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] p-1">
          {SENSOR_FILTERS.map((sf) => (
            <button
              key={sf.key}
              type="button"
              onClick={() => setSensorFilter(sf.key)}
              className={cn(
                'rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                sensorFilter === sf.key
                  ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {sf.label}
            </button>
          ))}
        </div>

        {range === 'CUSTOM' && (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedCustom({
                start: customStart ? new Date(customStart).toISOString() : undefined,
                end: customEnd ? new Date(customEnd).toISOString() : undefined,
              });
            }}
          >
            <input
              type="datetime-local"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              required
            />
            <input
              type="datetime-local"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              required
            />
            <button
              type="submit"
              className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Apply
            </button>
          </form>
        )}
      </div>

      {/* Persistence & Duration Strip */}
      <ExposureTimeline persistence={data?.persistence} series={series} />

      {historyQuery.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <BentoSkeleton className="h-80" />
          <BentoSkeleton className="h-80" />
        </div>
      ) : historyQuery.isError || series.length === 0 ? (
        <div className="bento-card p-10 text-center">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            No Historical Telemetry Loaded
          </h3>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Wait for ESP32 readings in Cloudflare D1 or toggle <strong>Preview Simulated Stream</strong> in the sidebar to inspect interactive ECharts time-series.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {(sensorFilter === 'all' || sensorFilter === 'temperature') && (
            <div className="grid gap-5 lg:grid-cols-2">
              <TimeSeriesChart
                title="BMP280 Temperature (°C)"
                subtitle="I2C barometric sensor temperature trace"
                unit="°C"
                yAxisTitle="°C"
                tag="BMP280"
                downsampled={downsampled}
                alertMarkers={markers}
                series={[
                  { name: 'BMP280 Temp', color: '#2D7A6E', data: toPoints((p) => p.bmp280_temp_c) },
                ]}
              />

              <TimeSeriesChart
                title="DHT11 Temperature (°C)"
                subtitle="Digital single-wire GPIO4 temperature trace"
                unit="°C"
                yAxisTitle="°C"
                tag="DHT11"
                downsampled={downsampled}
                alertMarkers={markers}
                series={[
                  { name: 'DHT11 Temp', color: '#D97706', data: toPoints((p) => p.dht11_temp_c) },
                ]}
              />
            </div>
          )}

          {(sensorFilter === 'all' || sensorFilter === 'humidity' || sensorFilter === 'pressure') && (
            <div
              className={cn(
                'grid gap-5',
                sensorFilter === 'all' ? 'lg:grid-cols-2' : 'grid-cols-1',
              )}
            >
              {(sensorFilter === 'all' || sensorFilter === 'humidity') && (
                <TimeSeriesChart
                  title="DHT11 Relative Humidity (% RH)"
                  subtitle="Sole humidity sensor (BMP280 does not measure humidity)"
                  unit="% RH"
                  yAxisTitle="% RH"
                  tag="DHT11"
                  downsampled={downsampled}
                  alertMarkers={markers}
                  series={[
                    {
                      name: 'DHT11 Humidity',
                      color: '#2D7A6E',
                      areaColor: 'rgba(45, 122, 110, 0.10)',
                      data: toPoints((p) => p.dht11_humidity_rh),
                    },
                  ]}
                />
              )}

              {(sensorFilter === 'all' || sensorFilter === 'pressure') && (
                <TimeSeriesChart
                  title="BMP280 Atmospheric Pressure (hPa)"
                  subtitle="Barometric pressure trend with pinch/slider zoom"
                  unit="hPa"
                  yAxisTitle="hPa"
                  tag="BMP280"
                  downsampled={downsampled}
                  alertMarkers={markers}
                  series={[
                    {
                      name: 'BMP280 Pressure',
                      color: '#4A6FA5',
                      areaColor: 'rgba(74, 111, 165, 0.10)',
                      data: toPoints((p) => p.bmp280_pressure_hpa),
                    },
                  ]}
                />
              )}
            </div>
          )}

          {(sensorFilter === 'all' || sensorFilter === 'mq7' || sensorFilter === 'mq135') && (
            <div
              className={cn(
                'grid gap-5',
                sensorFilter === 'all' ? 'lg:grid-cols-2' : 'grid-cols-1',
              )}
            >
              {(sensorFilter === 'all' || sensorFilter === 'mq7') && (
                <TimeSeriesChart
                  title="MQ-7 CO-Related Signal (GPIO34)"
                  subtitle="Raw sensor reading — not calibrated CO ppm"
                  unit="Raw ADC"
                  yAxisTitle="Raw ADC"
                  tag="RAW ADC"
                  downsampled={downsampled}
                  alertMarkers={markers}
                  series={[
                    {
                      name: 'MQ-7 Raw ADC',
                      color: '#7A5C7E',
                      areaColor: 'rgba(122, 92, 126, 0.10)',
                      data: toPoints((p) => p.mq7_raw_adc),
                    },
                  ]}
                />
              )}

              {(sensorFilter === 'all' || sensorFilter === 'mq135') && (
                <TimeSeriesChart
                  title="MQ-135 Air Quality Response (GPIO35)"
                  subtitle="Relative Raw ADC response (Not calibrated AQI)"
                  unit="Raw ADC"
                  yAxisTitle="Raw ADC"
                  tag="RAW ADC"
                  downsampled={downsampled}
                  alertMarkers={markers}
                  baselineValue={settings.mq135BaselineAdc}
                  series={[
                    {
                      name: 'MQ-135 Raw ADC',
                      color: '#516660',
                      areaColor: 'rgba(81, 102, 96, 0.10)',
                      data: toPoints((p) => p.mq135_raw_adc),
                    },
                  ]}
                />
              )}
            </div>
          )}
        </div>
      )}

      {!historyQuery.isLoading && !historyQuery.isError && series.length > 0 && (
        <div className="space-y-5">
          <DerivedComfortStrip derived={derived} />
          <GasDynamicsAndReliabilitySection derived={derived} rssi={latestReadings?.rssi} />
        </div>
      )}
    </div>
  );
}
