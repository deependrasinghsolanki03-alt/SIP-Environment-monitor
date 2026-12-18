export type ThemeMode = 'light' | 'dark';

export type AppRoute =
  | 'overview'
  | 'analytics'
  | 'ai-insights'
  | 'alerts'
  | 'devices-settings';

export type WebSocketStatus =
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export type SensorStatus =
  | 'online'
  | 'stale'
  | 'warming_up'
  | 'error'
  | 'offline';

export interface BMP280Reading {
  status: SensorStatus;
  timestamp: string | null;
  temperature_c: number | null;
  pressure_hpa: number | null;
  delta_temp_c: number | null;
  delta_pressure_hpa: number | null;
  i2c_address: string;
}

export interface DHT11Reading {
  status: SensorStatus;
  timestamp: string | null;
  temperature_c: number | null;
  humidity_rh: number | null;
  delta_temp_c: number | null;
  delta_humidity_rh: number | null;
  gpio_pin: string;
}

export interface MQGasReading {
  status: SensorStatus;
  timestamp: string | null;
  raw_adc: number | null;
  baseline_adc: number | null;
  relative_index: number | null;
  calibrated: boolean;
  adc_channel: string;
}

export interface RemoteBuzzerState {
  active: boolean;
  mode: 'off' | 'pulse' | 'continuous';
  severity: AlertSeverity;
  reason: string | null;
  triggered_by: string | null;
  triggered_at: string | null;
  expires_at: string | null;
  remaining_sec: number | null;
}

export interface LatestTelemetryPayload {
  deviceId: string;
  timestamp: string;
  rssi: number | null;
  sensors: {
    bmp280: BMP280Reading;
    dht11: DHT11Reading;
    mq135: MQGasReading;
    mq7: MQGasReading;
  };
  remoteBuzzer?: RemoteBuzzerState;
}

export interface SparklineBuffers {
  temperature: Array<number | null>;
  humidity: Array<number | null>;
  pressure: Array<number | null>;
  mq135: Array<number | null>;
  mq7: Array<number | null>;
}

export type AnalyticsRange = '1H' | '6H' | '24H' | '7D' | 'CUSTOM';

export interface HistoryPoint {
  timestamp: string;
  bmp280_temp_c: number | null;
  dht11_temp_c: number | null;
  dht11_humidity_rh: number | null;
  bmp280_pressure_hpa: number | null;
  mq135_raw_adc: number | null;
  mq7_raw_adc: number | null;
  quality: 'valid' | 'disagreement' | 'gap';
}

export interface AlertMarker {
  id: string;
  timestamp: string;
  label: string;
  title: string;
  severity: AlertSeverity;
}

export interface PersistenceSummary {
  hasActiveTrend: boolean;
  trendLabel: string;
  startedAt: string | null;
  durationLabel: string;
}

export interface HistoryResponse {
  range: AnalyticsRange;
  start: string;
  end: string;
  downsampled: boolean;
  series: HistoryPoint[];
  alertMarkers: AlertMarker[];
  persistence: PersistenceSummary;
  reliability?: {
    sampleCount: number;
    gapCount: number;
    totalGapMinutes: number;
    uptimePercent: number | null;
  };
}

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

export interface AlertEvent {
  id: string;
  severity: AlertSeverity;
  status: AlertStatus;
  title: string;
  sensor: string;
  measuredValue: number | null;
  unit: string;
  rule: string;
  isPrototypeRule: boolean;
  timestamp: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  recommendedAction: string;
}

export interface ActiveDangerAlarm {
  id: string;
  sensor: string;
  readingLabel: string;
  actionText: string;
  severity: 'critical';
  triggeredAt: string;
  acknowledged: boolean;
}

export type AIAssessmentLevel =
  | 'Normal'
  | 'Attention'
  | 'Potential Concern'
  | 'Insufficient Data';

export interface AIImpactMatrixItem {
  factor: string;
  severity: 'normal' | 'moderate' | 'high';
  currentSignal: string;
  affectsWho: string;
  potentialHarm: string;
  action: string;
}

export interface AIReport {
  id: string;
  generatedAt: string;
  windowLabel: string;
  model: string;
  assessment: AIAssessmentLevel;
  confidence: 'High' | 'Medium' | 'Low' | 'Insufficient Data';
  headline: string;
  summary: string;
  observations: string[];
  possibleCauses: string[];
  healthImplications?: string[];
  vulnerableGroups?: string[];
  recommendedActions: string[];
  limitations: string[];
  persistenceSummary?: string;
  impactMatrix?: AIImpactMatrixItem[];
}

export interface HardwareModuleHealth {
  id: 'bmp280' | 'dht11' | 'mq135' | 'mq7' | 'buzzer';
  name: string;
  bus: string;
  status: SensorStatus;
  calibrationLabel: string;
  lastReadingAt: string | null;
  errorMessage: string | null;
}

export interface DeviceDiagnostics {
  deviceId: string;
  status: 'online' | 'offline';
  lastHeartbeat: string | null;
  lastUpload: string | null;
  wifiRssi: number | null;
  wifiSsid: string | null;
  uptimeSeconds: number | null;
  firmwareVersion: string | null;
  freeHeapKb: number | null;
  sensorsOnlineCount: number;
  sensorsTotalCount: number;
  hardware: HardwareModuleHealth[];
  remoteBuzzer?: RemoteBuzzerState;
}

export interface DashboardSettings {
  deviceName: string;
  apiBaseUrl: string;
  wsUrl: string;
  pollingIntervalSec: number;
  staleTimeoutSec: number;
  tempWarningC: number;
  tempDangerC: number;
  humidityHighRh: number;
  humidityLowRh: number;
  tempDisagreementToleranceC: number;
  humidityDisagreementToleranceRh: number;
  mq135BaselineAdc: number;
  mq135WarningAdc: number;
  mq135DangerAdc: number;
  mq7WarningAdc: number;
  mq7DangerAdc: number;
  alertCooldownMin: number;
  browserNotificationsEnabled: boolean;
  audioChimeEnabled: boolean;
  aiSchedule: 'manual' | 'every_1h' | 'every_6h' | 'every_24h';
}

export interface SensorDisagreementSummary {
  tempDiff: number | null;
  humDiff: number | null;
  tempDisagrees: boolean;
  humDisagrees: boolean;
  hasAnyDisagreement: boolean;
  tempTolerance: number;
  humTolerance: number;
}
