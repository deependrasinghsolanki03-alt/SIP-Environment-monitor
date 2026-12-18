import type {
  AIImpactMatrixItem,
  DashboardSettings,
  LatestTelemetryPayload,
} from '@/types/telemetry';
import type { DerivedAnalyticsBundle } from './derivedAnalytics';
import { hasValidNumber } from './formatters';

function getLiveTempC(latest: LatestTelemetryPayload | null): number | null {
  if (!latest) return null;
  const bmp = latest.sensors.bmp280;
  const dht = latest.sensors.dht11;
  if ((bmp.status === 'online' || bmp.status === 'stale') && hasValidNumber(bmp.temperature_c)) {
    return bmp.temperature_c;
  }
  if ((dht.status === 'online' || dht.status === 'stale') && hasValidNumber(dht.temperature_c)) {
    return dht.temperature_c;
  }
  return null;
}

function getLiveHumidityRh(latest: LatestTelemetryPayload | null): number | null {
  if (!latest) return null;
  const dht = latest.sensors.dht11;
  if ((dht.status === 'online' || dht.status === 'stale') && hasValidNumber(dht.humidity_rh)) {
    return dht.humidity_rh;
  }
  return null;
}

/**
 * Returns short, scannable harm highlights — prioritizing active risks first
 * and capping normal-state items so the page stays concise.
 */
export function buildLiveHarmImpactBreakdown(
  latest: LatestTelemetryPayload | null,
  analytics: DerivedAnalyticsBundle,
  settings: DashboardSettings,
): AIImpactMatrixItem[] {
  const items: AIImpactMatrixItem[] = [];

  const tempC = getLiveTempC(latest);
  const rh = getLiveHumidityRh(latest);
  const heatIndexC = analytics.comfort.heatIndexC;
  const effectiveHeatC = heatIndexC !== null && tempC !== null ? Math.max(tempC, heatIndexC) : tempC;
  const pressureDelta = analytics.comfort.pressureDeltaHpa;

  const mq135Raw =
    latest?.sensors.mq135 && hasValidNumber(latest.sensors.mq135.raw_adc)
      ? latest.sensors.mq135.raw_adc
      : analytics.mq135.latestRaw;
  const mq7Raw =
    latest?.sensors.mq7 && hasValidNumber(latest.sensors.mq7.raw_adc)
      ? latest.sensors.mq7.raw_adc
      : analytics.mq7.latestRaw;

  const mq135Pct = analytics.mq135.pctAboveBaseline;
  const mq7Pct = analytics.mq7.pctAboveBaseline;
  const coElevated =
    ((mq7Raw !== null && mq7Raw >= settings.mq7WarningAdc) || (mq7Pct ?? 0) >= 35) &&
    ((mq135Raw !== null && mq135Raw >= settings.mq135WarningAdc) || (mq135Pct ?? 0) >= 35);

  if (mq7Raw !== null) {
    const isHigh = mq7Raw >= settings.mq7DangerAdc || coElevated;
    const isMod = !isHigh && (mq7Raw >= settings.mq7WarningAdc || (mq7Pct ?? 0) >= 30);
    if (isHigh || isMod) {
      items.push({
        factor: 'Combustion / Exhaust Signal (MQ-7)',
        severity: isHigh ? 'high' : 'moderate',
        currentSignal: `${mq7Raw} Raw ADC`,
        affectsWho: 'Everyone indoors (especially infants, elderly, heart/lung patients)',
        potentialHarm: 'Dizziness, headache, nausea, shortness of breath if unventilated.',
        action: 'Open windows immediately and step into fresh air.',
      });
    }
  }

  if (mq135Raw !== null) {
    const isHigh = mq135Raw >= settings.mq135DangerAdc;
    const isMod = !isHigh && (mq135Raw >= settings.mq135WarningAdc || (mq135Pct ?? 0) >= 35);
    if (isHigh || isMod) {
      items.push({
        factor: 'Indoor Air / Vapor Spike (MQ-135)',
        severity: isHigh ? 'high' : 'moderate',
        currentSignal: `${mq135Raw} Raw ADC`,
        affectsWho: 'Children, asthma/allergy patients, indoor occupants',
        potentialHarm: 'Eye/throat irritation, coughing, headache, drowsiness.',
        action: 'Turn on cross-ventilation or exhaust fan.',
      });
    }
  }

  if (tempC !== null) {
    const isHigh = tempC >= settings.tempDangerC || (effectiveHeatC !== null && effectiveHeatC >= 37);
    const isWarm = !isHigh && (tempC >= settings.tempWarningC || (effectiveHeatC !== null && effectiveHeatC >= 32));
    const isCold = !isHigh && !isWarm && tempC <= 15;
    if (isHigh || isWarm || isCold) {
      items.push({
        factor: isCold ? 'Cool Indoor Air' : 'Indoor Heat Stress',
        severity: isHigh ? 'high' : 'moderate',
        currentSignal: `${tempC.toFixed(1)} °C`,
        affectsWho: isCold
          ? 'Older adults, kids, asthma/joint sensitivity'
          : 'Kids, older adults, heart/BP patients',
        potentialHarm: isCold
          ? 'Airway irritation, dry cough, joint stiffness.'
          : 'Dehydration, fatigue, dizziness, poor sleep.',
        action: isCold ? 'Close cold drafts and layer up.' : 'Cool room, use fan, drink water.',
      });
    }
  }

  if (rh !== null) {
    const isHigh = rh >= 75 || analytics.comfort.moldRisk.level === 'High';
    const isHumid = !isHigh && (rh >= settings.humidityHighRh || analytics.comfort.moldRisk.level === 'Moderate');
    const isDry = !isHigh && !isHumid && rh <= settings.humidityLowRh;
    if (isHigh || isHumid || isDry) {
      items.push({
        factor: isDry ? 'Dry Indoor Air' : 'High Humidity & Mold Risk',
        severity: isHigh ? 'high' : 'moderate',
        currentSignal: `${rh.toFixed(0)}% RH`,
        affectsWho: isDry ? 'Sinus, dry skin & throat sensitivity' : 'Asthma, allergy & sinus patients, kids',
        potentialHarm: isDry
          ? 'Dry throat, irritated eyes/sinuses, cough.'
          : 'Mold/dust mites triggering congestion & wheezing.',
        action: isDry ? 'Hydrate and use light moisture.' : 'Run exhaust or dehumidify room.',
      });
    }
  }

  if (pressureDelta !== null && pressureDelta <= -1.5) {
    items.push({
      factor: 'Falling Air Pressure',
      severity: 'moderate',
      currentSignal: `${pressureDelta.toFixed(1)} hPa / 3h`,
      affectsWho: 'Migraine, sinus & joint-sensitive people',
      potentialHarm: 'Sinus pressure, headaches, mild fatigue.',
      action: 'Stay hydrated and monitor symptoms.',
    });
  }

  // If all readings are currently calm, return just 2 concise summary cards
  if (items.length === 0) {
    items.push(
      {
        factor: 'Thermal & Moisture Comfort',
        severity: 'normal',
        currentSignal: [
          tempC !== null ? `${tempC.toFixed(1)} °C` : null,
          rh !== null ? `${rh.toFixed(0)}% RH` : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Normal',
        affectsWho: 'Kids, elderly & asthma patients if extremes occur',
        potentialHarm: `Heat >= ${settings.tempWarningC.toFixed(0)} °C causes dehydration; RH >= ${settings.humidityHighRh}% promotes mold.`,
        action: 'Maintain normal airflow.',
      },
      {
        factor: 'Gas & Air-Response Channels',
        severity: 'normal',
        currentSignal: [
          mq7Raw !== null ? `MQ-7: ${mq7Raw}` : null,
          mq135Raw !== null ? `MQ-135: ${mq135Raw}` : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Steady',
        affectsWho: 'Asthma, infants & indoor occupants on spikes',
        potentialHarm: 'Fumes/smoke spikes cause headache, throat irritation & fatigue.',
        action: 'Keep fresh air circulation active.',
      },
    );
  }

  const rank: Record<AIImpactMatrixItem['severity'], number> = {
    high: 0,
    moderate: 1,
    normal: 2,
  };
  return items.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 3);
}
