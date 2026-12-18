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
  if (
    (bmp.status === 'online' || bmp.status === 'stale') &&
    hasValidNumber(bmp.temperature_c)
  ) {
    return bmp.temperature_c;
  }
  if (
    (dht.status === 'online' || dht.status === 'stale') &&
    hasValidNumber(dht.temperature_c)
  ) {
    return dht.temperature_c;
  }
  return null;
}

function getLiveHumidityRh(latest: LatestTelemetryPayload | null): number | null {
  if (!latest) return null;
  const dht = latest.sensors.dht11;
  if (
    (dht.status === 'online' || dht.status === 'stale') &&
    hasValidNumber(dht.humidity_rh)
  ) {
    return dht.humidity_rh;
  }
  return null;
}

/**
 * Translates live hardware readings + derived metrics into plain-language
 * factor -> affected group -> potential harm -> mitigation action cards.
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
  const pressureHpa =
    latest?.sensors.bmp280 && hasValidNumber(latest.sensors.bmp280.pressure_hpa)
      ? latest.sensors.bmp280.pressure_hpa
      : null;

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

  // 1. MQ-7 Combustion / Exhaust-Related Gas Signal
  if (mq7Raw !== null) {
    const isHigh = mq7Raw >= settings.mq7DangerAdc || coElevated;
    const isModerate = !isHigh && (mq7Raw >= settings.mq7WarningAdc || (mq7Pct ?? 0) >= 30);
    items.push({
      factor: isHigh || isModerate
        ? 'Elevated Gas / Combustion-Related Signal (MQ-7)'
        : 'Combustion & Exhaust Watch (MQ-7)',
      severity: isHigh ? 'high' : isModerate ? 'moderate' : 'normal',
      currentSignal:
        mq7Pct !== null
          ? `${mq7Raw} Raw ADC (${mq7Pct >= 0 ? '+' : ''}${mq7Pct}% vs baseline)`
          : `${mq7Raw} Raw ADC`,
      affectsWho:
        'Everyone indoors — highest immediate risk for infants, pregnant individuals, older adults, and people with heart or lung conditions.',
      potentialHarm: isHigh || isModerate
        ? 'Rising MQ-7 gas response (especially alongside MQ-135) may indicate smoke, stove fumes, or engine exhaust. Exposure can trigger throbbing headache, dizziness, nausea, shortness of breath, chest tightness, and confusion if the room remains unventilated.'
        : `Currently near baseline (alert threshold ${settings.mq7WarningAdc} Raw ADC). If fuel burning, smoke, or exhaust enters a closed room, oxygen-carrying comfort drops rapidly and causes dizziness, fatigue, and headache.`,
      action: isHigh || isModerate
        ? 'Open windows and doors immediately, step into fresh air if feeling dizzy or nauseated, shut off gas/fuel appliances, and verify with a standalone CO alarm.'
        : 'Keep kitchen/heater vents unobstructed and maintain a dedicated certified CO detector near sleeping and fuel-burning areas.',
    });
  }

  // 2. MQ-135 Broad Air Quality / VOC & Odor Response
  if (mq135Raw !== null) {
    const isHigh = mq135Raw >= settings.mq135DangerAdc;
    const isModerate = !isHigh && (mq135Raw >= settings.mq135WarningAdc || (mq135Pct ?? 0) >= 35);
    items.push({
      factor: isHigh || isModerate
        ? 'Poor Indoor Air / Vapor & Odor Spike (MQ-135)'
        : 'Indoor Air Freshness & VOC Watch (MQ-135)',
      severity: isHigh ? 'high' : isModerate ? 'moderate' : 'normal',
      currentSignal:
        mq135Pct !== null
          ? `${mq135Raw} Raw ADC (${mq135Pct >= 0 ? '+' : ''}${mq135Pct}% vs baseline)`
          : `${mq135Raw} Raw ADC`,
      affectsWho:
        'Children, people with asthma, sinusitis, allergies, migraine triggers, and anyone working or sleeping long hours in closed rooms.',
      potentialHarm: isHigh || isModerate
        ? 'Elevated fumes from cooking smoke, chemical cleaners, sprays, or stale poorly ventilated air can irritate the eyes, nose, and throat, trigger coughing or wheezing, worsen asthma sensitivity, and cause headache, drowsiness, or sluggish focus.'
        : `Currently within calm air baseline (warning threshold ${settings.mq135WarningAdc} Raw ADC). If stagnant room air, aerosols, smoke, or chemical vapors accumulate, occupants commonly experience dry throat, eye irritation, headaches, and fatigue.`,
      action: isHigh || isModerate
        ? 'Start cross-ventilation or exhaust fans right away, stop spraying aerosols or strong cleaners indoors, and avoid lingering until ADC drops back toward baseline.'
        : 'Air out closed rooms periodically during cooking, cleaning, or crowded occupancy so indoor vapors do not build up.',
    });
  }

  // 3. Temperature & Heat Stress
  if (tempC !== null) {
    const isHigh = tempC >= settings.tempDangerC || (effectiveHeatC !== null && effectiveHeatC >= 37);
    const isWarmMod =
      !isHigh && (tempC >= settings.tempWarningC || (effectiveHeatC !== null && effectiveHeatC >= 32));
    const isColdMod = !isHigh && !isWarmMod && tempC <= 15;

    items.push({
      factor: isHigh
        ? 'High Thermal / Heat Stress Risk'
        : isWarmMod
          ? 'Warm Room / Mild Heat Discomfort'
          : isColdMod
            ? 'Cool Indoor Air Exposure'
            : 'Thermal Comfort & Heat Stress Watch',
      severity: isHigh ? 'high' : isWarmMod || isColdMod ? 'moderate' : 'normal',
      currentSignal:
        heatIndexC !== null && Math.abs(heatIndexC - tempC) >= 0.8
          ? `${tempC.toFixed(1)} °C (Feels like ${heatIndexC.toFixed(1)} °C)`
          : `${tempC.toFixed(1)} °C`,
      affectsWho: isColdMod
        ? 'Older adults, young children, people with asthma/bronchitis, joint pain, or high blood pressure.'
        : 'Infants, children, older adults, heart or blood-pressure patients, and anyone physically active indoors.',
      potentialHarm: isHigh
        ? 'Sustained indoor heat forces heavy sweating and fluid loss, causing dehydration, heat cramps, dizziness, irritability, racing pulse, and progression to heat exhaustion if cooling is delayed.'
        : isWarmMod
          ? 'Warm thermal load reduces sleep quality, drains energy and mental alertness, increases sweating/mild dehydration, and adds strain on heart and elderly occupants over several hours.'
          : isColdMod
            ? 'Cold air dries and tightens sensitive airways (triggering cough or wheezing), stiffens joints, and increases vascular strain in older adults.'
            : `Currently in a comfortable thermal band (${tempC.toFixed(1)} °C). Above ${settings.tempWarningC.toFixed(0)} °C (especially with high humidity), dehydration, heat fatigue, and sleep disruption start affecting sensitive groups.`,
      action: isHigh || isWarmMod
        ? 'Turn on fans/cooling, increase airflow, drink water with electrolytes regularly, close sun-facing curtains, and switch off heat-generating appliances.'
        : isColdMod
          ? 'Wear warm layers, close cold drafts, and avoid sudden cold-air exposure during sleep or early morning.'
          : 'Maintain moderate airflow and shade windows during peak afternoon sunlight to prevent indoor heat buildup.',
    });
  }

  // 4. Humidity, Mold Growth & Air Dryness
  if (rh !== null) {
    const isHigh = rh >= 75 || analytics.comfort.moldRisk.level === 'High';
    const isHumidMod = !isHigh && (rh >= settings.humidityHighRh || analytics.comfort.moldRisk.level === 'Moderate');
    const isDryMod = !isHigh && !isHumidMod && rh <= settings.humidityLowRh;

    items.push({
      factor: isHigh || isHumidMod
        ? 'High Humidity, Dampness & Mold Risk'
        : isDryMod
          ? 'Excessively Dry Indoor Air'
          : 'Humidity, Mold & Airway Moisture Watch',
      severity: isHigh ? 'high' : isHumidMod || isDryMod ? 'moderate' : 'normal',
      currentSignal:
        analytics.comfort.dewPointC !== null
          ? `${rh.toFixed(0)}% RH (Dew Point ${analytics.comfort.dewPointC.toFixed(1)} °C)`
          : `${rh.toFixed(0)}% RH`,
      affectsWho: isDryMod
        ? 'People with dry throat/cough, sinusitis, eczema/dry skin, contact lens wearers, and infants.'
        : 'Asthma, allergy, and sinus sufferers, infants, elderly adults, and anyone sleeping in poorly ventilated rooms.',
      potentialHarm: isHigh || isHumidMod
        ? 'High moisture traps body heat (making rooms feel hotter) and promotes dust mites and mold spores on walls, bedding, and fabrics — triggering nasal congestion, sneezing, itchy eyes, asthma flare-ups, and musty odors.'
        : isDryMod
          ? 'Dry air pulls moisture from the nose and throat lining, causing scratchy throat, dry cough, cracked lips, irritated eyes, nosebleeds, and lower airway defense against dust or viruses.'
          : `Humidity is balanced right now (${rh.toFixed(0)}% RH). Above ${settings.humidityHighRh}% RH encourages mold/dust mites and breathing heaviness; below ${settings.humidityLowRh}% RH irritates throat, sinuses, and skin.`,
      action: isHigh || isHumidMod
        ? 'Run exhaust fan or dehumidifier, keep air circulating away from damp walls/corners, and avoid drying wet clothes inside closed rooms.'
        : isDryMod
          ? 'Hydrate frequently, ventilate briefly if outdoor air is less dry, or use a clean humidifier/bowl of water in bedrooms.'
          : 'Keep bathroom/kitchen exhaust fans running after showers or cooking so indoor moisture stays between 35% and 60% RH.',
    });
  }

  // 5. Barometric Pressure Shift
  if (pressureHpa !== null) {
    const delta = analytics.comfort.pressureDeltaHpa;
    const isFalling = delta !== null && delta <= -1.5;
    const isRising = delta !== null && delta >= 1.5;
    items.push({
      factor: isFalling
        ? 'Falling Barometric Pressure (Weather Front)'
        : isRising
          ? 'Rising Barometric Pressure Shift'
          : 'Barometric Pressure Stability (BMP280)',
      severity: isFalling ? 'moderate' : 'normal',
      currentSignal:
        delta !== null
          ? `${pressureHpa.toFixed(1)} hPa (${delta >= 0 ? '+' : ''}${delta.toFixed(1)} hPa / ${analytics.comfort.pressureWindowHours ?? 3}h)`
          : `${pressureHpa.toFixed(1)} hPa`,
      affectsWho:
        'People prone to migraines, chronic sinus pressure, ear sensitivity, arthritis/joint pain, and older adults.',
      potentialHarm: isFalling
        ? 'Noticeable pressure drops commonly precede storms or humid fronts and can trigger sinus congestion, pressure headaches/migraines, ear fullness, mild joint aching, and weather-related fatigue.'
        : 'Rapid pressure swings (drops >= 1.5 hPa over 3 hours) can aggravate migraines, sinus fullness, and joint stiffness; steady pressure keeps these weather triggers minimal.',
      action: isFalling
        ? 'Stay hydrated, rest eyes away from bright glare if headache-prone, and keep allergy/migraine relief plans accessible.'
        : 'No barometric intervention needed while pressure stays steady.',
    });
  }

  const rank: Record<AIImpactMatrixItem['severity'], number> = {
    high: 0,
    moderate: 1,
    normal: 2,
  };
  return items.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/**
 * Generates plain-language backup bullets for Potential Health Implications
 * and Vulnerable Groups when an older AI report only stored sparse lines.
 */
export function getEnrichedHealthNarratives(
  breakdown: AIImpactMatrixItem[],
  aiImplications: string[] | undefined,
  aiVulnerableGroups: string[] | undefined,
): {
  implications: string[];
  vulnerableGroups: string[];
} {
  const activeOrMod = breakdown.filter((i) => i.severity !== 'normal');
  const sourceItems = activeOrMod.length > 0 ? activeOrMod : breakdown;

  const fallbackImplications = sourceItems.map(
    (item) => `${item.factor}: ${item.potentialHarm}`,
  );
  const fallbackVulnerable = sourceItems.map(
    (item) => `${item.affectsWho} (${item.factor})`,
  );

  const hasRichAiImp = (aiImplications?.length ?? 0) >= 2;
  const hasRichAiVul = (aiVulnerableGroups?.length ?? 0) >= 2;

  return {
    implications: hasRichAiImp
      ? aiImplications!
      : Array.from(new Set([...(aiImplications ?? []), ...fallbackImplications])).slice(0, 5),
    vulnerableGroups: hasRichAiVul
      ? aiVulnerableGroups!
      : Array.from(new Set([...(aiVulnerableGroups ?? []), ...fallbackVulnerable])).slice(0, 5),
  };
}
