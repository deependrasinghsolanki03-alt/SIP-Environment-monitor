import type {
  DashboardSettings,
  HistoryPoint,
  HistoryResponse,
  LatestTelemetryPayload,
} from '@/types/telemetry';
import { hasValidNumber } from './formatters';
import type { BadgeTone } from './validators';

export interface MoldRiskSummary {
  level: 'Low' | 'Moderate' | 'High' | 'Unavailable';
  tone: BadgeTone;
  reason: string;
}

export interface ClimateComfortAnalytics {
  dewPointC: number | null;
  dewPointSpreadC: number | null;
  heatIndexC: number | null;
  isHeatStressActive: boolean;
  absoluteHumidityGm3: number | null;
  moldRisk: MoldRiskSummary;
  pressureDeltaHpa: number | null;
  pressureWindowHours: number | null;
  pressureTrendLabel: 'Rising' | 'Falling' | 'Steady' | 'Unavailable';
}

export interface GasChannelAnalytics {
  sensorName: 'MQ-7' | 'MQ-135';
  latestRaw: number | null;
  dynamicBaseline15p: number | null;
  meanAdc: number | null;
  pctAboveBaseline: number | null;
  zScore: number | null;
  velocityPerMin: number | null;
  spikeEventCount: number;
  activeSpikeDurationMin: number | null;
  lastRecoveryMin: number | null;
  humidityCorrelationR: number | null;
}

export interface HourlyBucket {
  hourLabel: string;
  hourIndex: number;
  sampleCount: number;
  avgTempC: number | null;
  avgHumidityRh: number | null;
  avgMq135: number | null;
  avgMq7: number | null;
}

export interface ReliabilityAnalytics {
  sampleCount: number;
  gapCount: number;
  totalGapMinutes: number;
  uptimePercent: number | null;
  meanTempDiffC: number | null;
  maxTempDiffC: number | null;
  agreementPercent: number | null;
}

export interface DerivedAnalyticsBundle {
  comfort: ClimateComfortAnalytics;
  mq7: GasChannelAnalytics;
  mq135: GasChannelAnalytics;
  crossSensorPattern: {
    tone: BadgeTone;
    label: string;
    detail: string;
  };
  hourly: HourlyBucket[];
  peakHours: {
    tempHour: string | null;
    humidityHour: string | null;
    mq135Hour: string | null;
  };
  reliability: ReliabilityAnalytics;
}

/**
 * Magnus-Tetens dew point in °C. Guarded for RH >= 1% to prevent log(0)
 * when DHT11 saturates at 0% during extreme heat tests.
 */
export function computeDewPointC(tempC: number | null | undefined, rh: number | null | undefined): number | null {
  if (!hasValidNumber(tempC) || !hasValidNumber(rh)) return null;
  if (tempC < -40 || tempC > 80 || rh < 1 || rh > 100) return null;
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  if (a - gamma === 0) return null;
  return Number(((b * gamma) / (a - gamma)).toFixed(1));
}

/**
 * Absolute water vapor density in g/m^3: AH = 216.674 * e_hPa / (T + 273.15).
 */
export function computeAbsoluteHumidityGm3(
  tempC: number | null | undefined,
  rh: number | null | undefined,
): number | null {
  if (!hasValidNumber(tempC) || !hasValidNumber(rh)) return null;
  if (tempC < -40 || tempC > 80 || rh < 0 || rh > 100) return null;
  const esHpa = 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5));
  const actualHpa = esHpa * (rh / 100);
  const ah = (216.674 * actualHpa) / (tempC + 273.15);
  return Number(ah.toFixed(2));
}

/**
 * Official NOAA two-stage Heat Index (Apparent Temperature) converted to °C.
 */
export function computeHeatIndexC(tempC: number | null | undefined, rh: number | null | undefined): number | null {
  if (!hasValidNumber(tempC) || !hasValidNumber(rh)) return null;
  if (tempC < -40 || tempC > 80 || rh < 0 || rh > 100) return null;

  const tF = (tempC * 9) / 5 + 32;
  let hiF = 0.5 * (tF + 61.0 + (tF - 68.0) * 1.2 + rh * 0.094);

  if ((hiF + tF) / 2 >= 80) {
    hiF =
      -42.379 +
      2.04901523 * tF +
      10.14333127 * rh -
      0.22475541 * tF * rh -
      0.00683783 * tF * tF -
      0.05481717 * rh * rh +
      0.00122874 * tF * tF * rh +
      0.00085282 * tF * rh * rh -
      0.00000199 * tF * tF * rh * rh;

    if (rh < 13 && tF >= 80 && tF <= 112) {
      hiF -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(tF - 95)) / 17);
    } else if (rh > 85 && tF >= 80 && tF <= 87) {
      hiF += ((rh - 85) / 10) * ((87 - tF) / 5);
    }
  }

  return Number((((hiF - 32) * 5) / 9).toFixed(1));
}

export function evaluateMoldRisk(
  tempC: number | null,
  rh: number | null,
  dewPointC: number | null,
): MoldRiskSummary {
  if (!hasValidNumber(rh) || !hasValidNumber(tempC)) {
    return { level: 'Unavailable', tone: 'offline', reason: 'Awaiting DHT11 humidity & temperature' };
  }
  const spread = dewPointC !== null ? tempC - dewPointC : null;
  if (rh >= 70 || (spread !== null && spread <= 2.0 && rh >= 60)) {
    return {
      level: 'High',
      tone: 'danger',
      reason: `RH ${rh.toFixed(0)}% (dew spread ${spread !== null ? `${spread.toFixed(1)} °C` : 'low'}) favors condensation/mold`,
    };
  }
  if (rh >= 60 || (spread !== null && spread <= 4.0)) {
    return {
      level: 'Moderate',
      tone: 'warning',
      reason: `Moisture approaching upper comfort margin (RH ${rh.toFixed(0)}%)`,
    };
  }
  return {
    level: 'Low',
    tone: 'safe',
    reason: `Comfortable moisture spread (${spread !== null ? `${spread.toFixed(1)} °C above dew point` : 'nominal RH'})`,
  };
}

function percentile(sortedAsc: number[], p: number): number | null {
  if (!sortedAsc.length) return null;
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (idx - lo);
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length < 12 || xs.length !== ys.length) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom < 1e-6) return null;
  return Number((num / denom).toFixed(2));
}

export function analyzeGasChannel(
  sensorName: 'MQ-7' | 'MQ-135',
  series: HistoryPoint[],
  getter: (p: HistoryPoint) => number | null,
  liveValue: number | null | undefined,
): GasChannelAnalytics {
  const validPts = series
    .map((p) => ({ ts: Date.parse(p.timestamp), val: getter(p), rh: p.dht11_humidity_rh }))
    .filter((pt): pt is { ts: number; val: number; rh: number | null } => !Number.isNaN(pt.ts) && hasValidNumber(pt.val));

  const latestRaw = hasValidNumber(liveValue)
    ? liveValue
    : validPts.length > 0
      ? validPts[validPts.length - 1].val
      : null;

  if (validPts.length < 3) {
    return {
      sensorName,
      latestRaw,
      dynamicBaseline15p: null,
      meanAdc: null,
      pctAboveBaseline: null,
      zScore: null,
      velocityPerMin: null,
      spikeEventCount: 0,
      activeSpikeDurationMin: null,
      lastRecoveryMin: null,
      humidityCorrelationR: null,
    };
  }

  const values = validPts.map((p) => p.val);
  const sorted = [...values].sort((a, b) => a - b);
  const baseline15 = percentile(sorted, 0.15);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  const stdDev = Math.sqrt(variance);

  const pctAboveBaseline =
    baseline15 !== null && latestRaw !== null && baseline15 > 0
      ? Number((((latestRaw - baseline15) / baseline15) * 100).toFixed(1))
      : null;

  const zScore =
    latestRaw !== null && stdDev >= 3 && values.length >= 8
      ? Number(((latestRaw - mean) / stdDev).toFixed(2))
      : null;

  // Spike velocity over trailing 0.25..10 min
  let velocityPerMin: number | null = null;
  const lastPt = validPts[validPts.length - 1];
  for (let i = validPts.length - 2; i >= 0; i--) {
    const dtMin = (lastPt.ts - validPts[i].ts) / 60_000;
    if (dtMin >= 0.25 && dtMin <= 10) {
      velocityPerMin = Number(((lastPt.val - validPts[i].val) / dtMin).toFixed(1));
      break;
    }
    if (dtMin > 10) break;
  }

  // Elevated episode detection & ventilation recovery duration
  const triggerThreshold = baseline15 !== null ? Math.max(baseline15 * 1.35, baseline15 + 60) : Infinity;
  const clearThreshold = baseline15 !== null ? Math.max(baseline15 * 1.15, baseline15 + 30) : Infinity;

  let spikeEventCount = 0;
  let inSpike = false;
  let spikeStartTs = 0;
  let lastRecoveryMin: number | null = null;

  for (const pt of validPts) {
    if (!inSpike && pt.val >= triggerThreshold) {
      inSpike = true;
      spikeStartTs = pt.ts;
      spikeEventCount += 1;
    } else if (inSpike && pt.val <= clearThreshold) {
      inSpike = false;
      lastRecoveryMin = Math.max(1, Math.round((pt.ts - spikeStartTs) / 60_000));
    }
  }

  const activeSpikeDurationMin = inSpike
    ? Math.max(1, Math.round((lastPt.ts - spikeStartTs) / 60_000))
    : null;

  // Correlation with humidity (check moisture drift effect on MOx channels)
  const paired = validPts.filter((pt) => hasValidNumber(pt.rh) && (pt.rh as number) > 0);
  const humidityCorrelationR = pearsonCorrelation(
    paired.map((p) => p.rh as number),
    paired.map((p) => p.val),
  );

  return {
    sensorName,
    latestRaw,
    dynamicBaseline15p: baseline15 !== null ? Math.round(baseline15) : null,
    meanAdc: Math.round(mean),
    pctAboveBaseline,
    zScore,
    velocityPerMin,
    spikeEventCount,
    activeSpikeDurationMin,
    lastRecoveryMin,
    humidityCorrelationR,
  };
}

export function computeAllDerivedAnalytics(
  latest: LatestTelemetryPayload | null,
  history: HistoryResponse | undefined,
  settings: DashboardSettings,
): DerivedAnalyticsBundle {
  const series = history?.series ?? [];
  const bmp = latest?.sensors.bmp280;
  const dht = latest?.sensors.dht11;

  const liveTemp =
    bmp?.status === 'online' || bmp?.status === 'stale'
      ? bmp.temperature_c
      : dht?.temperature_c ?? null;
  const liveHumidity =
    dht?.status === 'online' || dht?.status === 'stale' ? dht.humidity_rh : null;

  const dewPointC = computeDewPointC(liveTemp ?? null, liveHumidity ?? null);
  const dewPointSpreadC =
    dewPointC !== null && hasValidNumber(liveTemp)
      ? Number((liveTemp - dewPointC).toFixed(1))
      : null;
  const heatIndexC = computeHeatIndexC(liveTemp ?? null, liveHumidity ?? null);
  const absoluteHumidityGm3 = computeAbsoluteHumidityGm3(liveTemp ?? null, liveHumidity ?? null);
  const moldRisk = evaluateMoldRisk(liveTemp ?? null, liveHumidity ?? null, dewPointC);

  // Barometric 3H pressure tendency
  const pressurePts = series
    .map((p) => ({ ts: Date.parse(p.timestamp), p: p.bmp280_pressure_hpa }))
    .filter((pt): pt is { ts: number; p: number } => !Number.isNaN(pt.ts) && hasValidNumber(pt.p));

  let pressureDeltaHpa: number | null = null;
  let pressureWindowHours: number | null = null;
  let pressureTrendLabel: ClimateComfortAnalytics['pressureTrendLabel'] = 'Unavailable';

  if (pressurePts.length >= 2) {
    const newest = pressurePts[pressurePts.length - 1];
    const targetStartMs = newest.ts - 3 * 3600_000;
    let baselinePt = pressurePts[0];
    for (const pt of pressurePts) {
      if (pt.ts >= targetStartMs) {
        baselinePt = pt;
        break;
      }
    }
    const spanHours = (newest.ts - baselinePt.ts) / 3600_000;
    if (spanHours >= 0.05) {
      pressureDeltaHpa = Number((newest.p - baselinePt.p).toFixed(2));
      pressureWindowHours = Number(spanHours.toFixed(1));
      if (pressureDeltaHpa <= -1.5 && spanHours >= 0.5) {
        pressureTrendLabel = 'Falling';
      } else if (pressureDeltaHpa >= 1.5 && spanHours >= 0.5) {
        pressureTrendLabel = 'Rising';
      } else {
        pressureTrendLabel = 'Steady';
      }
    }
  }

  const mq7 = analyzeGasChannel('MQ-7', series, (p) => p.mq7_raw_adc, latest?.sensors.mq7.raw_adc);
  const mq135 = analyzeGasChannel(
    'MQ-135',
    series,
    (p) => p.mq135_raw_adc,
    latest?.sensors.mq135.raw_adc,
  );

  // Cross-sensor pattern classification (non-diagnostic, raw MOx interpretation)
  const mq7Elevated = (mq7.pctAboveBaseline ?? 0) >= 35 || mq7.activeSpikeDurationMin !== null;
  const mq135Elevated = (mq135.pctAboveBaseline ?? 0) >= 35 || mq135.activeSpikeDurationMin !== null;

  let crossSensorPattern: DerivedAnalyticsBundle['crossSensorPattern'] = {
    tone: 'safe',
    label: 'Baseline Steady',
    detail: 'Both MQ-7 and MQ-135 sit near their rolling clean-air baseline.',
  };
  if (mq7Elevated && mq135Elevated) {
    crossSensorPattern = {
      tone: 'danger',
      label: 'Co-Elevation (MQ-7 + MQ-135)',
      detail: 'Both uncalibrated MOx channels rose together — possible smoke/combustion plume. Ventilate and verify with a certified alarm.',
    };
  } else if (mq135Elevated) {
    crossSensorPattern = {
      tone: 'warning',
      label: 'VOC / Air-Response Elevation (MQ-135)',
      detail: 'MQ-135 rose while MQ-7 stayed near baseline — often cooking vapors, aerosols, or stale room air.',
    };
  } else if (mq7Elevated) {
    crossSensorPattern = {
      tone: 'warning',
      label: 'MQ-7 Channel Elevated',
      detail: 'MQ-7 rose independently; check nearby exhaust/heat sources (uncalibrated raw ADC).',
    };
  }

  // Hourly profile (00..23)
  const buckets = new Map<
    number,
    { temps: number[]; hums: number[]; mq135s: number[]; mq7s: number[]; count: number }
  >();
  for (const pt of series) {
    if (pt.quality === 'gap') continue;
    const d = new Date(pt.timestamp);
    if (Number.isNaN(d.getTime())) continue;
    const hr = d.getHours();
    const cur = buckets.get(hr) ?? { temps: [], hums: [], mq135s: [], mq7s: [], count: 0 };
    cur.count += 1;
    const t = pt.bmp280_temp_c ?? pt.dht11_temp_c;
    if (hasValidNumber(t)) cur.temps.push(t);
    if (hasValidNumber(pt.dht11_humidity_rh) && pt.dht11_humidity_rh > 0) cur.hums.push(pt.dht11_humidity_rh);
    if (hasValidNumber(pt.mq135_raw_adc)) cur.mq135s.push(pt.mq135_raw_adc);
    if (hasValidNumber(pt.mq7_raw_adc)) cur.mq7s.push(pt.mq7_raw_adc);
    buckets.set(hr, cur);
  }

  const avgOf = (arr: number[], dec = 1) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(dec)) : null;

  const hourly: HourlyBucket[] = Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hr, b]) => ({
      hourIndex: hr,
      hourLabel: `${String(hr).padStart(2, '0')}:00`,
      sampleCount: b.count,
      avgTempC: avgOf(b.temps, 1),
      avgHumidityRh: avgOf(b.hums, 1),
      avgMq135: avgOf(b.mq135s, 0),
      avgMq7: avgOf(b.mq7s, 0),
    }));

  const findPeakHour = (getter: (b: HourlyBucket) => number | null): string | null => {
    let best: HourlyBucket | null = null;
    for (const b of hourly) {
      const v = getter(b);
      if (v === null) continue;
      if (!best || v > (getter(best) as number)) best = b;
    }
    return best ? best.hourLabel : null;
  };

  // Sensor agreement & data reliability
  const nonGap = series.filter((p) => p.quality !== 'gap');
  const diffs = nonGap
    .filter((p) => hasValidNumber(p.bmp280_temp_c) && hasValidNumber(p.dht11_temp_c))
    .map((p) => Math.abs((p.dht11_temp_c as number) - (p.bmp280_temp_c as number)));

  const meanTempDiffC = diffs.length
    ? Number((diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(2))
    : null;
  const maxTempDiffC = diffs.length ? Number(Math.max(...diffs).toFixed(2)) : null;
  const withinTol = diffs.filter((d) => d <= settings.tempDisagreementToleranceC).length;
  const agreementPercent = diffs.length ? Math.round((withinTol / diffs.length) * 100) : null;

  const gapPoints = series.filter((p) => p.quality === 'gap');
  const workerRel = history?.reliability;

  return {
    comfort: {
      dewPointC,
      dewPointSpreadC,
      heatIndexC,
      isHeatStressActive: heatIndexC !== null && heatIndexC >= 27,
      absoluteHumidityGm3,
      moldRisk,
      pressureDeltaHpa,
      pressureWindowHours,
      pressureTrendLabel,
    },
    mq7,
    mq135,
    crossSensorPattern,
    hourly,
    peakHours: {
      tempHour: findPeakHour((b) => b.avgTempC),
      humidityHour: findPeakHour((b) => b.avgHumidityRh),
      mq135Hour: findPeakHour((b) => b.avgMq135),
    },
    reliability: {
      sampleCount: workerRel?.sampleCount ?? nonGap.length,
      gapCount: workerRel?.gapCount ?? gapPoints.length,
      totalGapMinutes: workerRel?.totalGapMinutes ?? 0,
      uptimePercent: workerRel?.uptimePercent ?? (series.length ? Math.round((nonGap.length / series.length) * 100) : null),
      meanTempDiffC,
      maxTempDiffC,
      agreementPercent,
    },
  };
}
