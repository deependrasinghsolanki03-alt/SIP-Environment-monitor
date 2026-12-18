import type {
  ActiveDangerAlarm,
  DashboardSettings,
  LatestTelemetryPayload,
  MQGasReading,
  SensorDisagreementSummary,
  SensorStatus,
} from '@/types/telemetry';
import { hasValidNumber } from './formatters';

export type BadgeTone = 'safe' | 'warning' | 'danger' | 'offline' | 'accent';

export interface StatusInfo {
  tone: BadgeTone;
  label: string;
}

export function evaluateDisagreement(
  latest: LatestTelemetryPayload | null,
  settings: DashboardSettings,
): SensorDisagreementSummary {
  const bme = latest?.sensors.bme280;
  const dht = latest?.sensors.dht11;

  const bmeT = bme?.status === 'online' ? bme.temperature_c : null;
  const dhtT = dht?.status === 'online' ? dht.temperature_c : null;
  const bmeH = bme?.status === 'online' ? bme.humidity_rh : null;
  const dhtH = dht?.status === 'online' ? dht.humidity_rh : null;

  const tempDiff = hasValidNumber(bmeT) && hasValidNumber(dhtT) ? Math.abs(dhtT - bmeT) : null;
  const humDiff = hasValidNumber(bmeH) && hasValidNumber(dhtH) ? Math.abs(dhtH - bmeH) : null;

  const tempDisagrees = tempDiff !== null && tempDiff > settings.tempDisagreementToleranceC;
  const humDisagrees = humDiff !== null && humDiff > settings.humidityDisagreementToleranceRh;

  return {
    tempDiff,
    humDiff,
    tempDisagrees,
    humDisagrees,
    hasAnyDisagreement: tempDisagrees || humDisagrees,
    tempTolerance: settings.tempDisagreementToleranceC,
    humTolerance: settings.humidityDisagreementToleranceRh,
  };
}

export function evaluateClimateStatus(
  metric: 'temperature' | 'humidity' | 'pressure',
  value: number | null | undefined,
  status: SensorStatus,
  settings: DashboardSettings,
): StatusInfo {
  if (status === 'offline' || !hasValidNumber(value)) {
    return { tone: 'offline', label: 'Unavailable' };
  }
  if (status === 'stale') {
    return { tone: 'warning', label: 'Stale' };
  }
  if (status === 'error') {
    return { tone: 'danger', label: 'Error' };
  }
  if (metric === 'temperature') {
    if (value >= settings.tempDangerC) return { tone: 'danger', label: 'Danger Heat' };
    if (value >= settings.tempWarningC) return { tone: 'warning', label: 'Elevated' };
    return { tone: 'safe', label: 'Normal' };
  }
  if (metric === 'humidity') {
    if (value >= settings.humidityHighRh + 10) return { tone: 'danger', label: 'Excess Moisture' };
    if (value >= settings.humidityHighRh || value <= settings.humidityLowRh) {
      return { tone: 'warning', label: value >= settings.humidityHighRh ? 'Humid' : 'Dry Air' };
    }
    return { tone: 'safe', label: 'Normal' };
  }
  return { tone: 'safe', label: 'Nominal' };
}

/**
 * Enforces Honest Sensor Guardrails:
 * - MQ-7 never renders a green "CO Safe" badge when calibrated === false.
 * - MQ-135 stays tagged as Raw ADC / Relative Index unless calibrated.
 */
export function evaluateGasStatus(
  sensor: 'mq135' | 'mq7',
  reading: MQGasReading | null | undefined,
  settings: DashboardSettings,
): StatusInfo {
  if (!reading || reading.status === 'offline' || !hasValidNumber(reading.raw_adc)) {
    return { tone: 'offline', label: 'Unavailable' };
  }
  if (reading.status === 'stale') return { tone: 'warning', label: 'Stale' };
  if (reading.status === 'warming_up') return { tone: 'offline', label: 'Warming Up' };
  if (reading.status === 'error') return { tone: 'danger', label: 'Sensor Error' };

  const raw = reading.raw_adc;
  if (sensor === 'mq7') {
    if (raw >= settings.mq7DangerAdc) return { tone: 'danger', label: 'Critical Spike' };
    if (raw >= settings.mq7WarningAdc) return { tone: 'warning', label: 'Signal Rising' };
    if (!reading.calibrated) return { tone: 'offline', label: 'Uncalibrated Raw' };
    return { tone: 'safe', label: 'Calibrated Normal' };
  }

  if (raw >= settings.mq135DangerAdc) return { tone: 'danger', label: 'Hazardous Spike' };
  if (raw >= settings.mq135WarningAdc) return { tone: 'warning', label: 'Elevated Index' };
  return reading.calibrated
    ? { tone: 'safe', label: 'Calibrated Normal' }
    : { tone: 'offline', label: 'Relative Baseline' };
}

/**
 * Evaluates immediate human-safety danger alarms directly from live telemetry
 * (100% independent of AI API).
 */
export function detectDangerAlarms(
  latest: LatestTelemetryPayload | null,
  settings: DashboardSettings,
): ActiveDangerAlarm[] {
  if (!latest) return [];
  const alarms: ActiveDangerAlarm[] = [];
  const { bme280, dht11, mq135, mq7 } = latest.sensors;

  const activeTemp = bme280.status === 'online' ? bme280.temperature_c : dht11.temperature_c;
  if (hasValidNumber(activeTemp) && activeTemp >= settings.tempDangerC) {
    alarms.push({
      id: 'DANGER-TEMP',
      sensor: bme280.status === 'online' ? 'BME280' : 'DHT11',
      readingLabel: `Temperature: ${activeTemp.toFixed(1)} °C`,
      actionText: 'Extreme ambient heat detected. Cool the space and move occupants to a cooler area.',
      severity: 'critical',
      triggeredAt: latest.timestamp,
      acknowledged: false,
    });
  }

  if (mq7.status === 'online' && hasValidNumber(mq7.raw_adc) && mq7.raw_adc >= settings.mq7DangerAdc) {
    alarms.push({
      id: 'DANGER-MQ7',
      sensor: 'MQ-7',
      readingLabel: `MQ-7 Spike: ${mq7.raw_adc.toLocaleString('en-US')} ADC`,
      actionText: 'Ventilate the area immediately, check combustion appliances, and move to fresh air.',
      severity: 'critical',
      triggeredAt: latest.timestamp,
      acknowledged: false,
    });
  }

  if (mq135.status === 'online' && hasValidNumber(mq135.raw_adc) && mq135.raw_adc >= settings.mq135DangerAdc) {
    alarms.push({
      id: 'DANGER-MQ135',
      sensor: 'MQ-135',
      readingLabel: `MQ-135 Spike: ${mq135.raw_adc.toLocaleString('en-US')} ADC`,
      actionText: 'Strong airborne compound spike detected. Open windows immediately for cross-ventilation.',
      severity: 'critical',
      triggeredAt: latest.timestamp,
      acknowledged: false,
    });
  }

  return alarms;
}
