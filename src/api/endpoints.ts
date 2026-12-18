import type {
  AIReport,
  AlertEvent,
  AlertSeverity,
  AnalyticsRange,
  DashboardSettings,
  DeviceDiagnostics,
  HistoryPoint,
  HistoryResponse,
  LatestTelemetryPayload,
  RemoteBuzzerState,
  SimulationScenario,
} from '@/types/telemetry';
import { useTelemetryStore } from '@/store/useTelemetryStore';
import { apiRequest, buildApiUrl } from './client';

/**
 * Isolated Simulation Engine used strictly when dataMode === 'simulated'.
 */
class SimulationState {
  tick = 0;
  alerts: AlertEvent[] = [];
  reports: AIReport[] = [];
  lastScenario: SimulationScenario = 'calm';
  remoteBuzzer: RemoteBuzzerState = {
    active: false,
    mode: 'off',
    severity: 'info',
    reason: null,
    triggered_by: null,
    triggered_at: null,
    expires_at: null,
    remaining_sec: 0,
  };

  constructor() {
    this.resetForScenario('calm');
  }

  resetForScenario(scenario: SimulationScenario) {
    this.lastScenario = scenario;
    const now = Date.now();

    if (scenario === 'danger_spike') {
      this.alerts = [
        {
          id: 'ALT-312',
          severity: 'critical',
          status: 'active',
          title: 'MQ-7 Critical Signal Spike (2,840 Raw ADC)',
          sensor: 'MQ-7',
          measuredValue: 2840,
          unit: 'Raw ADC',
          rule: 'Raw ADC >= 2,200 Danger Threshold',
          isPrototypeRule: true,
          timestamp: new Date(now - 90_000).toISOString(),
          acknowledgedAt: null,
          resolvedAt: null,
          recommendedAction: 'Ventilate the area immediately, check combustion appliances, and verify with a certified CO alarm.',
        },
        {
          id: 'ALT-311',
          severity: 'warning',
          status: 'active',
          title: 'MQ-135 Broad Gas-Response Elevation',
          sensor: 'MQ-135',
          measuredValue: 2040,
          unit: 'Raw ADC',
          rule: 'Raw ADC >= 1,900 Danger Threshold',
          isPrototypeRule: true,
          timestamp: new Date(now - 140_000).toISOString(),
          acknowledgedAt: null,
          resolvedAt: null,
          recommendedAction: 'Open windows for immediate cross-ventilation.',
        },
      ];
    } else if (scenario === 'disagreement') {
      this.alerts = [
        {
          id: 'ALT-308',
          severity: 'warning',
          status: 'active',
          title: 'DHT11 vs. BMP280 Temperature Divergence Beyond Tolerance',
          sensor: 'DHT11 / BMP280',
          measuredValue: 3.4,
          unit: '°C delta',
          rule: '|DHT11 - BMP280| > 1.5 °C',
          isPrototypeRule: false,
          timestamp: new Date(now - 4 * 60_000).toISOString(),
          acknowledgedAt: null,
          resolvedAt: null,
          recommendedAction: 'Inspect DHT11 placement near airflow or heat sources; never average diverging sensors.',
        },
      ];
    } else {
      this.alerts = [
        {
          id: 'ALT-304',
          severity: 'warning',
          status: 'active',
          title: 'MQ-135 Mild Morning Cooking Response',
          sensor: 'MQ-135',
          measuredValue: 1385,
          unit: 'Raw ADC',
          rule: 'Raw ADC >= 1,350 Relative Index',
          isPrototypeRule: true,
          timestamp: new Date(now - 26 * 60_000).toISOString(),
          acknowledgedAt: null,
          resolvedAt: null,
          recommendedAction: 'Ensure kitchen exhaust is active; monitor baseline recovery.',
        },
        {
          id: 'ALT-301',
          severity: 'info',
          status: 'acknowledged',
          title: 'Overnight Relative Humidity Reached Upper Margin',
          sensor: 'DHT11',
          measuredValue: 67.4,
          unit: '% RH',
          rule: 'Approaching 68.0 % RH warning',
          isPrototypeRule: false,
          timestamp: new Date(now - 115 * 60_000).toISOString(),
          acknowledgedAt: new Date(now - 90 * 60_000).toISOString(),
          resolvedAt: null,
          recommendedAction: 'Crack window trickle vent during sleep hours.',
        },
        {
          id: 'ALT-297',
          severity: 'info',
          status: 'resolved',
          title: 'Brief ESP32 Wi-Fi Roaming Gap',
          sensor: 'ESP32 Node',
          measuredValue: 110,
          unit: 's offline',
          rule: 'Heartbeat gap > 60s',
          isPrototypeRule: false,
          timestamp: new Date(now - 185 * 60_000).toISOString(),
          acknowledgedAt: new Date(now - 180 * 60_000).toISOString(),
          resolvedAt: new Date(now - 172 * 60_000).toISOString(),
          recommendedAction: 'Connection restored cleanly.',
        },
      ];
    }

    this.reports = [
      {
        id: 'RPT-104',
        generatedAt: new Date(now - 14 * 60_000).toISOString(),
        windowLabel: 'Last 6H · 2,160 samples',
        model: 'gemini-2.5-flash (Cloudflare Proxy)',
        assessment: scenario === 'danger_spike' ? 'Potential Concern' : scenario === 'disagreement' ? 'Attention' : 'Normal',
        confidence: scenario === 'danger_spike' || scenario === 'disagreement' ? 'Low' : 'Medium',
        headline:
          scenario === 'danger_spike'
            ? 'Sharp uncalibrated MQ-7 & MQ-135 raw ADC elevation requires immediate ventilation.'
            : scenario === 'disagreement'
              ? 'BMP280 and DHT11 temperatures diverge beyond tolerance; inspect physical placement.'
              : 'Measured indoor temperature, humidity, and barometric pressure are steady within typical ranges.',
        summary:
          scenario === 'danger_spike'
            ? 'Both MQ-7 (2,840 ADC) and MQ-135 (2,040 ADC) rose well above baseline in the trailing window. Because MOx ADC readings are uncalibrated, verify with a certified standalone alarm while ventilating immediately.'
            : 'BMP280 temperature (20.1 °C) and pressure (993.8 hPa) align closely with DHT11 (20.3 °C, 56.0 % RH). A brief earlier MQ-135 elevation returned toward baseline without sustained persistence.',
        observations: [
          'BMP280 Temperature tracked 19.7–21.4 °C across the 6H window with 993.8 hPa pressure.',
          'DHT11 Humidity averaged 55.8 % RH (BMP280 does not measure humidity).',
          scenario === 'danger_spike'
            ? 'MQ-7 surged to 2,840 Raw ADC alongside MQ-135 at 2,040 Raw ADC.'
            : 'MQ-135 peaked briefly at 1,385 Raw ADC ~26m ago before settling near baseline.',
        ],
        possibleCauses: [
          scenario === 'danger_spike'
            ? 'Possible unvented combustion exhaust, dense smoke, or concentrated solvent/cleaning vapors.'
            : 'Routine indoor cooking vapors or reduced passive ventilation.',
        ],
        healthImplications:
          scenario === 'danger_spike'
            ? [
                'Elevated combustion or irritant vapors may trigger headaches, throat/eye irritation, or respiratory discomfort if exposure continues.',
              ]
            : ['Current climate conditions fall within comfortable indoor thermal and humidity bands.'],
        vulnerableGroups: [
          'Infants and young children',
          'Older adults and pregnant individuals',
          'People with asthma, COPD, or cardiovascular sensitivity',
        ],
        recommendedActions:
          scenario === 'danger_spike'
            ? [
                'Open windows and exterior doors immediately for cross-ventilation.',
                'Move vulnerable occupants to fresh air.',
                'Inspect gas/combustion appliances and verify with a certified CO alarm.',
              ]
            : [
                'Maintain routine cross-ventilation during cooking or cleaning.',
                'Keep a certified UL/EN carbon monoxide alarm operational near living/sleeping spaces.',
              ],
        limitations: [
          'MQ-7 is uncalibrated (calibrated: false); raw ADC cannot confirm exact CO ppm.',
          'MQ-135 responds broadly to multiple VOCs/gases and is not a calibrated AQI or PM2.5 sensor.',
          'BMP280 provides temperature and barometric pressure only; humidity is measured solely by DHT11.',
        ],
        persistenceSummary:
          scenario === 'danger_spike' ? 'Elevated raw MOx response persisted ~14 minutes.' : 'No sustained anomaly active.',
      },
    ];
  }

  getLatest(settings: DashboardSettings): LatestTelemetryPayload {
    this.tick += 1;
    const scenario = useTelemetryStore.getState().simScenario;
    if (scenario !== this.lastScenario) {
      this.resetForScenario(scenario);
    }

    const now = Date.now();
    const t = this.tick * 0.45;
    const isDanger = scenario === 'danger_spike';
    const isDisagree = scenario === 'disagreement';

    const bmpTemp = Number((19.7 + Math.sin(t) * 0.25 + (isDanger ? 2.1 : 0)).toFixed(2));
    const dhtTemp = Number((bmpTemp + (isDisagree ? 3.4 : 0.3)).toFixed(1));
    const dhtHum = Number((56.0 + Math.cos(t * 0.7) * 0.8 - (isDanger ? 4.2 : 0)).toFixed(1));
    const press = Number((993.8 + Math.sin(t * 0.25) * 0.35).toFixed(2));

    const mq135Raw = isDanger
      ? Math.round(2040 + Math.sin(t * 1.4) * 35)
      : Math.round(300 + Math.sin(t * 0.8) * 14);
    const mq7Raw = isDanger
      ? Math.round(2840 + Math.cos(t * 1.2) * 30)
      : Math.round(284 + Math.cos(t * 0.6) * 8);

    const ts = new Date(now - 2000).toISOString();

    return {
      deviceId: settings.deviceName || 'esp32-environment-01',
      timestamp: ts,
      rssi: -57 + Math.round(Math.sin(t) * 2),
      sensors: {
        bmp280: {
          status: 'online',
          timestamp: ts,
          temperature_c: bmpTemp,
          pressure_hpa: press,
          delta_temp_c: Number((Math.sin(t) * 0.3).toFixed(2)),
          delta_pressure_hpa: Number((Math.sin(t * 0.3) * 0.2).toFixed(2)),
          i2c_address: '0x76',
        },
        dht11: {
          status: isDanger ? 'stale' : 'online',
          timestamp: isDanger ? new Date(now - 46_000).toISOString() : ts,
          temperature_c: isDanger ? null : dhtTemp,
          humidity_rh: isDanger ? null : dhtHum,
          delta_temp_c: isDanger ? null : Number((Math.sin(t) * 0.3).toFixed(1)),
          delta_humidity_rh: isDanger ? null : Number((Math.cos(t) * 0.6).toFixed(1)),
          gpio_pin: 'GPIO4',
        },
        mq135: {
          status: 'online',
          timestamp: ts,
          raw_adc: mq135Raw,
          baseline_adc: settings.mq135BaselineAdc,
          relative_index: Number(((mq135Raw / Math.max(1, settings.mq135BaselineAdc)) * 100).toFixed(0)),
          calibrated: false,
          adc_channel: 'ADC1_CH7 (GPIO35)',
        },
        mq7: {
          status: 'online',
          timestamp: ts,
          raw_adc: mq7Raw,
          baseline_adc: 310,
          relative_index: Number(((mq7Raw / 310) * 100).toFixed(0)),
          calibrated: false,
          adc_channel: 'ADC1_CH6 (GPIO34)',
        },
      },
      remoteBuzzer: this.remoteBuzzer,
    };
  }

  getHistory(range: AnalyticsRange, customStart?: string, customEnd?: string): HistoryResponse {
    const scenario = useTelemetryStore.getState().simScenario;
    if (scenario !== this.lastScenario) {
      this.resetForScenario(scenario);
    }

    const nowMs = Date.now();
    const hoursMap: Record<Exclude<AnalyticsRange, 'CUSTOM'>, number> = {
      '1H': 1,
      '6H': 6,
      '24H': 24,
      '7D': 168,
    };

    let endMs = customEnd ? Date.parse(customEnd) : nowMs;
    let startMs = customStart
      ? Date.parse(customStart)
      : endMs - (range === 'CUSTOM' ? 6 : hoursMap[range]) * 3600_000;
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs >= endMs) {
      endMs = nowMs;
      startMs = nowMs - 6 * 3600_000;
    }

    const downsampled = range === '7D' || endMs - startMs > 48 * 3600_000;
    const pointsCount = downsampled ? 110 : 68;
    const stepMs = (endMs - startMs) / pointsCount;
    const isDanger = scenario === 'danger_spike';
    const isDisagree = scenario === 'disagreement';

    const series: HistoryPoint[] = [];
    for (let i = 0; i <= pointsCount; i += 1) {
      const ts = new Date(Math.round(startMs + i * stepMs)).toISOString();
      const frac = i / pointsCount;

      if (i >= Math.floor(pointsCount * 0.44) && i <= Math.floor(pointsCount * 0.49)) {
        series.push({
          timestamp: ts,
          bmp280_temp_c: null,
          dht11_temp_c: null,
          dht11_humidity_rh: null,
          bmp280_pressure_hpa: null,
          mq135_raw_adc: null,
          mq7_raw_adc: null,
          quality: 'gap',
        });
        continue;
      }

      const wave = Math.sin(frac * Math.PI * 3.1);
      const humLift = 7.2 * Math.exp(-Math.pow((frac - 0.14) / 0.14, 2));
      const bmpT = Number((19.7 + wave * 0.9 + (isDanger && frac > 0.8 ? 2.0 : 0)).toFixed(2));
      const dhtT = isDanger && frac > 0.88 ? null : Number((bmpT + (isDisagree ? 3.2 : 0.3)).toFixed(1));
      const dhtH = isDanger && frac > 0.88 ? null : Number((56.0 - wave * 3.2 + humLift).toFixed(1));
      const press = Number((993.8 + Math.cos(frac * Math.PI * 2) * 1.2).toFixed(2));

      let mq135 = Math.round(300 + Math.sin(frac * 9) * 20);
      if (frac > 0.72 && frac < 0.82) mq135 += 180;
      if (isDanger && frac > 0.84) mq135 = Math.round(1980 + Math.sin(frac * 22) * 85);

      let mq7 = Math.round(284 + Math.cos(frac * 7) * 12);
      if (isDanger && frac > 0.85) mq7 = Math.round(2790 + Math.cos(frac * 20) * 65);

      series.push({
        timestamp: ts,
        bmp280_temp_c: bmpT,
        dht11_temp_c: dhtT,
        dht11_humidity_rh: dhtH,
        bmp280_pressure_hpa: press,
        mq135_raw_adc: mq135,
        mq7_raw_adc: mq7,
        quality: isDisagree ? 'disagreement' : 'valid',
      });
    }

    return {
      range,
      start: new Date(startMs).toISOString(),
      end: new Date(endMs).toISOString(),
      downsampled,
      series,
      alertMarkers: this.alerts
        .filter((a) => {
          const t = Date.parse(a.timestamp);
          return t >= startMs && t <= endMs;
        })
        .map((a) => ({
          id: a.id,
          timestamp: a.timestamp,
          label: a.id,
          title: a.title,
          severity: a.severity,
        })),
      persistence: {
        hasActiveTrend: isDanger || isDisagree,
        trendLabel: isDanger
          ? 'Critical MQ-7 & MQ-135 Signal Escalation'
          : isDisagree
            ? 'DHT11 vs. BMP280 Temperature Divergence Beyond Tolerance'
            : 'No sustained anomaly active',
        startedAt: isDanger
          ? new Date(nowMs - 14 * 60_000).toISOString()
          : isDisagree
            ? new Date(nowMs - 19 * 60_000).toISOString()
            : null,
        durationLabel: isDanger ? '14m active' : isDisagree ? '19m active' : '0m active',
      },
    };
  }

  getDeviceStatus(settings: DashboardSettings): DeviceDiagnostics {
    const scenario = useTelemetryStore.getState().simScenario;
    const now = Date.now();
    const isDanger = scenario === 'danger_spike';

    return {
      deviceId: settings.deviceName || 'esp32-environment-01',
      status: 'online',
      lastHeartbeat: new Date(now - 2000).toISOString(),
      lastUpload: new Date(now - 2000).toISOString(),
      wifiRssi: -57,
      wifiSsid: 'Simulated-Lab-2.4G',
      uptimeSeconds: 5 * 86400 + 7 * 3600 + 41 * 60 + this.tick * 5,
      firmwareVersion: 'v2.2.0-cf',
      freeHeapKb: 192,
      sensorsOnlineCount: isDanger ? 3 : 4,
      sensorsTotalCount: 4,
      hardware: [
        {
          id: 'bmp280',
          name: 'BMP280 Barometric & Temp Sensor',
          bus: 'I2C (0x76) · GPIO21/22',
          status: 'online',
          calibrationLabel: 'Factory Calibrated Trim (Temp & Pressure only)',
          lastReadingAt: new Date(now - 2000).toISOString(),
          errorMessage: null,
        },
        {
          id: 'dht11',
          name: 'DHT11 Humidity & Temp Sensor',
          bus: 'Single-Wire GPIO4',
          status: isDanger ? 'stale' : 'online',
          calibrationLabel: isDanger ? 'Stale (>30s no checksum)' : 'Active Digital Polling',
          lastReadingAt: new Date(now - (isDanger ? 46_000 : 2000)).toISOString(),
          errorMessage: isDanger ? 'ERR_DHT_TIMEOUT: No pulse ACK in trailing 46s window.' : null,
        },
        {
          id: 'mq7',
          name: 'MQ-7 CO-Related MOx Sensor',
          bus: 'ADC1_CH6 (GPIO34)',
          status: 'online',
          calibrationLabel: 'Uncalibrated Raw ADC (Not CO ppm)',
          lastReadingAt: new Date(now - 2000).toISOString(),
          errorMessage: null,
        },
        {
          id: 'mq135',
          name: 'MQ-135 Broad Gas-Response Sensor',
          bus: 'ADC1_CH7 (GPIO35)',
          status: 'online',
          calibrationLabel: 'Uncalibrated Raw ADC (Not AQI)',
          lastReadingAt: new Date(now - 2000).toISOString(),
          errorMessage: null,
        },
        {
          id: 'buzzer',
          name: 'Audible Buzzer Actuator',
          bus: 'Digital Output GPIO25',
          status: 'online',
          calibrationLabel: this.remoteBuzzer.active ? `Remote Alert (${this.remoteBuzzer.mode})` : 'Standby (Silent)',
          lastReadingAt: new Date(now - 2000).toISOString(),
          errorMessage: null,
        },
      ],
      remoteBuzzer: this.remoteBuzzer,
    };
  }
}

export const simEngine = new SimulationState();

function withDeviceQuery(path: string, settings: DashboardSettings, extra?: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  qs.set('device_id', settings.deviceName || 'esp32-environment-01');
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
  }
  return `${path}?${qs.toString()}`;
}

export async function fetchLatestReadings(settings: DashboardSettings): Promise<LatestTelemetryPayload> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    return simEngine.getLatest(settings);
  }
  return apiRequest<LatestTelemetryPayload>(withDeviceQuery('/api/v1/readings/latest', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function fetchHistory(
  range: AnalyticsRange,
  settings: DashboardSettings,
  customStart?: string,
  customEnd?: string,
): Promise<HistoryResponse> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    return simEngine.getHistory(range, customStart, customEnd);
  }
  return apiRequest<HistoryResponse>(
    withDeviceQuery('/api/v1/readings/history', settings, {
      range,
      start: customStart,
      end: customEnd,
    }),
    { baseUrl: settings.apiBaseUrl },
  );
}

export async function fetchAlerts(settings: DashboardSettings): Promise<AlertEvent[]> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    return simEngine.alerts.map((a) => ({ ...a }));
  }
  return apiRequest<AlertEvent[]>(withDeviceQuery('/api/v1/alerts', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function acknowledgeAlertApi(id: string, settings: DashboardSettings): Promise<AlertEvent> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    const found = simEngine.alerts.find((a) => a.id === id);
    if (!found) throw new Error('Alert not found');
    found.status = 'acknowledged';
    found.acknowledgedAt = new Date().toISOString();
    return { ...found };
  }
  return apiRequest<AlertEvent>(
    withDeviceQuery(`/api/v1/alerts/${encodeURIComponent(id)}/acknowledge`, settings),
    {
      method: 'POST',
      baseUrl: settings.apiBaseUrl,
    },
  );
}

export async function resolveAlertApi(id: string, settings: DashboardSettings): Promise<AlertEvent> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    const found = simEngine.alerts.find((a) => a.id === id);
    if (!found) throw new Error('Alert not found');
    found.status = 'resolved';
    found.resolvedAt = new Date().toISOString();
    return { ...found };
  }
  return apiRequest<AlertEvent>(
    withDeviceQuery(`/api/v1/alerts/${encodeURIComponent(id)}/resolve`, settings),
    {
      method: 'POST',
      baseUrl: settings.apiBaseUrl,
    },
  );
}

export interface TriggerBuzzerRequest {
  active: boolean;
  mode?: 'off' | 'pulse' | 'continuous';
  severity?: AlertSeverity;
  reason?: string;
  duration_sec?: number;
}

export async function triggerDeviceBuzzerApi(
  req: TriggerBuzzerRequest,
  settings: DashboardSettings,
): Promise<RemoteBuzzerState> {
  const deviceId = settings.deviceName || 'esp32-environment-01';
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    const now = Date.now();
    const dur = Math.min(300, Math.max(5, req.duration_sec ?? 20));
    simEngine.remoteBuzzer = req.active
      ? {
          active: true,
          mode: req.mode === 'continuous' ? 'continuous' : 'pulse',
          severity: req.severity ?? 'warning',
          reason: req.reason || 'Dashboard alert triggered (Simulated)',
          triggered_by: 'dashboard',
          triggered_at: new Date(now).toISOString(),
          expires_at: new Date(now + dur * 1000).toISOString(),
          remaining_sec: dur,
        }
      : {
          active: false,
          mode: 'off',
          severity: 'info',
          reason: null,
          triggered_by: 'dashboard',
          triggered_at: new Date(now).toISOString(),
          expires_at: new Date(now).toISOString(),
          remaining_sec: 0,
        };
    return { ...simEngine.remoteBuzzer };
  }

  const resp = await apiRequest<{ success: boolean; remote_alert: RemoteBuzzerState }>(
    withDeviceQuery('/api/v1/device/buzzer', settings),
    {
      method: 'POST',
      baseUrl: settings.apiBaseUrl,
      body: JSON.stringify({
        device_id: deviceId,
        ...req,
      }),
    },
  );
  return resp.remote_alert;
}

export async function fetchAiReports(settings: DashboardSettings): Promise<AIReport[]> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    return simEngine.reports.map((r) => ({ ...r }));
  }
  return apiRequest<AIReport[]>(withDeviceQuery('/api/v1/ai/reports', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function requestAiAnalysisApi(settings: DashboardSettings): Promise<AIReport> {
  const { dataMode, simScenario } = useTelemetryStore.getState();
  if (dataMode === 'simulated') {
    await new Promise((resolve) => setTimeout(resolve, 650));
    if (simScenario === 'ai_outage') {
      throw new Error('Backend AI inference timed out (503). Rule-based alarms and hardware streams remain unaffected.');
    }
    const latest = simEngine.getLatest(settings);
    const report: AIReport = {
      id: `RPT-${105 + simEngine.reports.length}`,
      generatedAt: new Date().toISOString(),
      windowLabel: 'Last 6H · Fresh Snapshot',
      model: 'gemini-2.5-flash (Cloudflare Proxy)',
      assessment: simScenario === 'danger_spike' ? 'Potential Concern' : simScenario === 'disagreement' ? 'Attention' : 'Normal',
      confidence: simScenario === 'danger_spike' || simScenario === 'disagreement' ? 'Low' : 'Medium',
      headline:
        simScenario === 'danger_spike'
          ? 'Critical MQ-7 & MQ-135 spikes observed — ventilate space immediately.'
          : 'Live climate & gas-response telemetry generated fresh insight.',
      summary: `BMP280 reads ${latest.sensors.bmp280.temperature_c ?? 'Unavailable'} °C and ${latest.sensors.bmp280.pressure_hpa ?? 'Unavailable'} hPa. DHT11 humidity is ${latest.sensors.dht11.humidity_rh ?? 'Unavailable'} % RH. MQ-7 is ${latest.sensors.mq7.raw_adc ?? 'Unavailable'} ADC; MQ-135 is ${latest.sensors.mq135.raw_adc ?? 'Unavailable'} ADC (uncalibrated).`,
      observations: [
        `BMP280: ${latest.sensors.bmp280.temperature_c ?? 'Unavailable'} °C, ${latest.sensors.bmp280.pressure_hpa ?? 'Unavailable'} hPa.`,
        `DHT11: ${latest.sensors.dht11.temperature_c ?? 'Unavailable'} °C, ${latest.sensors.dht11.humidity_rh ?? 'Unavailable'} % RH.`,
        `MQ-7 Raw ADC: ${latest.sensors.mq7.raw_adc ?? 'Unavailable'} ADC (not CO ppm) | MQ-135 Raw ADC: ${latest.sensors.mq135.raw_adc ?? 'Unavailable'} ADC.`,
      ],
      possibleCauses: [
        simScenario === 'danger_spike'
          ? 'Possible combustion exhaust, smoke, or elevated airborne VOCs.'
          : 'Typical occupied room ventilation dynamics.',
      ],
      healthImplications: [
        simScenario === 'danger_spike'
          ? 'Sustained unvented combustion or irritant exposure can cause respiratory irritation or dizziness.'
          : 'Current measured temperature and humidity are within typical indoor comfort ranges.',
      ],
      vulnerableGroups: ['Children, older adults, and individuals with asthma or respiratory sensitivity.'],
      recommendedActions:
        simScenario === 'danger_spike'
          ? ['Open exterior ventilation immediately.', 'Verify with a certified CO alarm.']
          : ['Continue normal room airflow.'],
      limitations: [
        'MQ-7 and MQ-135 are uncalibrated raw ADC outputs.',
        'BMP280 measures temperature and pressure only; DHT11 measures humidity.',
        'AI synthesis is informational and not a medical diagnosis.',
      ],
      persistenceSummary: simScenario === 'danger_spike' ? 'Active spike observed.' : 'Conditions steady.',
    };
    simEngine.reports.unshift(report);
    return report;
  }

  return apiRequest<AIReport>(withDeviceQuery('/api/v1/ai/analyze', settings), {
    method: 'POST',
    baseUrl: settings.apiBaseUrl,
    timeoutMs: 22000,
  });
}

export async function fetchDeviceStatus(settings: DashboardSettings): Promise<DeviceDiagnostics> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    return simEngine.getDeviceStatus(settings);
  }
  return apiRequest<DeviceDiagnostics>(withDeviceQuery('/api/v1/device/status', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function fetchSettingsApi(
  settings: DashboardSettings,
): Promise<DashboardSettings> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    return settings;
  }
  return apiRequest<DashboardSettings>(withDeviceQuery('/api/v1/settings', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function saveSettingsApi(
  next: DashboardSettings,
): Promise<DashboardSettings> {
  if (useTelemetryStore.getState().dataMode === 'simulated') {
    return next;
  }
  return apiRequest<DashboardSettings>(withDeviceQuery('/api/v1/settings', next), {
    method: 'PUT',
    baseUrl: next.apiBaseUrl,
    body: JSON.stringify(next),
  });
}

export async function triggerCsvExport(
  range: AnalyticsRange,
  settings: DashboardSettings,
  series: HistoryPoint[],
): Promise<void> {
  if (useTelemetryStore.getState().dataMode === 'live') {
    const url = buildApiUrl(
      withDeviceQuery('/api/v1/export/csv', settings, { range }),
      settings.apiBaseUrl,
    );
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`CSV export failed (HTTP ${resp.status})`);
    }
    const blob = await resp.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `sylvamonitor-${range.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    return;
  }

  const header = 'timestamp,bmp280_temp_c,dht11_temp_c,dht11_humidity_rh,bmp280_pressure_hpa,mq7_raw_adc,mq135_raw_adc,quality';
  const rows = series.map((p) =>
    [
      p.timestamp,
      p.bmp280_temp_c ?? 'Unavailable',
      p.dht11_temp_c ?? 'Unavailable',
      p.dht11_humidity_rh ?? 'Unavailable',
      p.bmp280_pressure_hpa ?? 'Unavailable',
      p.mq7_raw_adc ?? 'Unavailable',
      p.mq135_raw_adc ?? 'Unavailable',
      p.quality,
    ].join(','),
  );
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `sylvamonitor-simulated-${range.toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
