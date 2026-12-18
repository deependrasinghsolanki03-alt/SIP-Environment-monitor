import type {
  DashboardSettings,
  LatestTelemetryPayload,
} from '@/types/telemetry';
import type { DerivedAnalyticsBundle } from './derivedAnalytics';
import { hasValidNumber } from './formatters';

export interface SimpleHomeGuidance {
  conditionTags: Array<{ label: string; tone: 'safe' | 'warning' | 'danger' }>;
  headline: string;
  summary: string;
  atRisk: string[];
  ifStayLonger: string[];
  homeActions: string[];
}

const TECHNICAL_PATTERN =
  /raw\s*adc|adc1?|gpio|bmp280|dht11|mq-?7|mq-?135|uncalibrated|percentile|p15|i2c|z-?score|\bhpa\b|calibration|telemetry/i;

export function hasTechnicalTerms(text: string | null | undefined): boolean {
  if (!text) return false;
  return TECHNICAL_PATTERN.test(text);
}

export function cleanNonTechnicalList(items: string[] | undefined, limit = 4): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && !hasTechnicalTerms(s))
    .slice(0, limit);
}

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
 * Produces plain, non-technical home health guidance answering strictly:
 * 1. Who is at risk
 * 2. What happens if people stay longer in this condition
 * 3. What practical steps to take at home
 */
export function buildSimpleHomeGuidance(
  latest: LatestTelemetryPayload | null,
  analytics: DerivedAnalyticsBundle,
  settings: DashboardSettings,
): SimpleHomeGuidance {
  const conditionTags: SimpleHomeGuidance['conditionTags'] = [];
  const atRisk: string[] = [];
  const ifStayLonger: string[] = [];
  const homeActions: string[] = [];

  const tempC = getLiveTempC(latest);
  const rh = getLiveHumidityRh(latest);
  const heatIndexC = analytics.comfort.heatIndexC;
  const effectiveHeatC = heatIndexC !== null && tempC !== null ? Math.max(tempC, heatIndexC) : tempC;

  const mq135Raw =
    latest?.sensors.mq135 && hasValidNumber(latest.sensors.mq135.raw_adc)
      ? latest.sensors.mq135.raw_adc
      : analytics.mq135.latestRaw;
  const mq7Raw =
    latest?.sensors.mq7 && hasValidNumber(latest.sensors.mq7.raw_adc)
      ? latest.sensors.mq7.raw_adc
      : analytics.mq7.latestRaw;

  const mq135High = mq135Raw !== null && mq135Raw >= settings.mq135DangerAdc;
  const mq135Mod =
    !mq135High &&
    ((mq135Raw !== null && mq135Raw >= settings.mq135WarningAdc) ||
      (analytics.mq135.pctAboveBaseline ?? 0) >= 35);

  const mq7High = mq7Raw !== null && mq7Raw >= settings.mq7DangerAdc;
  const mq7Mod =
    !mq7High &&
    ((mq7Raw !== null && mq7Raw >= settings.mq7WarningAdc) ||
      (analytics.mq7.pctAboveBaseline ?? 0) >= 30);

  if (mq7High || mq7Mod) {
    conditionTags.push({
      label: mq7High ? 'Smoke / Gas Fumes Alert' : 'Elevated Exhaust / Fumes',
      tone: mq7High ? 'danger' : 'warning',
    });
    atRisk.push('Everyone inside the room — especially babies, pregnant women, elderly people, and heart or lung patients');
    ifStayLonger.push('Headache, dizziness, nausea, weakness, and difficulty breathing if air is not cleared');
    homeActions.push('Open all windows and doors wide right away for fresh air');
    homeActions.push('Switch off gas stoves, heaters, incense, or any burning smoke source');
    homeActions.push('Step outside into fresh open air immediately if anyone feels dizzy');
  }

  if (mq135High || mq135Mod) {
    conditionTags.push({
      label: mq135High ? 'Strong Fumes / Poor Air' : 'Stuffy Indoor Air',
      tone: mq135High ? 'danger' : 'warning',
    });
    atRisk.push('Children, older adults, and people with asthma, allergies, or sinus sensitivity');
    ifStayLonger.push('Eye, nose & throat irritation, coughing, drowsiness, headache, and poor focus');
    homeActions.push('Open windows on opposite sides for cross-ventilation and turn on exhaust fan');
    homeActions.push('Stop using room sprays, strong chemical cleaners, or smoke inside');
  }

  const isHotHigh =
    tempC !== null && (tempC >= settings.tempDangerC || (effectiveHeatC !== null && effectiveHeatC >= 37));
  const isHotMod =
    tempC !== null &&
    !isHotHigh &&
    (tempC >= settings.tempWarningC || (effectiveHeatC !== null && effectiveHeatC >= 32));
  const isCold = tempC !== null && tempC <= 15;

  if (isHotHigh || isHotMod) {
    conditionTags.push({
      label: isHotHigh ? 'Very Hot Room' : 'Warm Indoor Heat',
      tone: isHotHigh ? 'danger' : 'warning',
    });
    atRisk.push('Infants, young children, elderly adults, and heart or blood-pressure patients');
    ifStayLonger.push('Heavy sweating, dehydration, dizziness, weakness, heat fatigue, and poor sleep');
    homeActions.push('Turn on ceiling fan, cooler, or AC and keep air moving across the room');
    homeActions.push('Drink water regularly and close curtains on sunlit windows');
  } else if (isCold) {
    conditionTags.push({ label: 'Cold Indoor Air', tone: 'warning' });
    atRisk.push('Older adults, small children, asthma patients, and people with joint stiffness');
    ifStayLonger.push('Throat irritation, coughing in sensitive airways, body chill, and joint stiffness');
    homeActions.push('Close cold window drafts, wear warm layers, and drink warm fluids');
  }

  const isHumidHigh = rh !== null && (rh >= 75 || analytics.comfort.moldRisk.level === 'High');
  const isHumidMod =
    rh !== null && !isHumidHigh && (rh >= settings.humidityHighRh || analytics.comfort.moldRisk.level === 'Moderate');
  const isDry = rh !== null && rh <= settings.humidityLowRh;

  if (isHumidHigh || isHumidMod) {
    conditionTags.push({
      label: isHumidHigh ? 'Very Damp / Humid' : 'High Moisture',
      tone: isHumidHigh ? 'danger' : 'warning',
    });
    atRisk.push('People with asthma, dust allergies, sinus trouble, and young children');
    ifStayLonger.push('Heavy sticky discomfort, blocked nose, wheezing, and dampness or mold growth');
    homeActions.push('Run exhaust fan in kitchen/bathroom and avoid drying wet clothes inside');
  } else if (isDry) {
    conditionTags.push({ label: 'Dry Air', tone: 'warning' });
    atRisk.push('People with dry cough, sinus irritation, dry skin/eczema, and kids');
    ifStayLonger.push('Scratchy throat, dry cough, irritated eyes, and dry lips or skin');
    homeActions.push('Keep a clean bowl of water or humidifier in the bedroom and drink more water');
  }

  if (conditionTags.length === 0) {
    conditionTags.push({ label: 'Comfortable Room', tone: 'safe' });
    return {
      conditionTags,
      headline: 'Room air and temperature feel comfortable right now',
      summary: 'No major heat, dampness, or air-stuffiness concern is active at the moment.',
      atRisk: [
        'No one is at immediate risk right now — babies, elderly family members, and asthma patients stay comfortable when air stays fresh.',
      ],
      ifStayLonger: [
        'Even in normal weather, sitting in a tightly closed room for many hours makes air stuffy and can cause tiredness or a mild headache.',
      ],
      homeActions: [
        'Open a window briefly every few hours to let fresh outside air in',
        'Run the exhaust fan while cooking or taking hot showers',
        'Keep drinking water steadily throughout the day',
      ],
    };
  }

  const hasDanger = conditionTags.some((t) => t.tone === 'danger');
  const tagNames = conditionTags.map((t) => t.label).join(' · ');

  return {
    conditionTags,
    headline: hasDanger
      ? 'Action needed — freshen and cool the room right away'
      : 'Room conditions need fresh air or comfort adjustment',
    summary: `Active room conditions: ${tagNames}. Follow the home steps below if people will stay in this room.`,
    atRisk: Array.from(new Set(atRisk)).slice(0, 4),
    ifStayLonger: Array.from(new Set(ifStayLonger)).slice(0, 4),
    homeActions: Array.from(new Set(homeActions)).slice(0, 5),
  };
}
