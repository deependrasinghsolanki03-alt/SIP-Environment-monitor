import type {
  AIReport,
  AlertEvent,
  AlertSeverity,
  AnalyticsRange,
  DashboardSettings,
  DeviceDiagnostics,
  HistoryResponse,
  LatestTelemetryPayload,
  RemoteBuzzerState,
} from '@/types/telemetry';
import { apiRequest, buildApiUrl } from './client';

function withDeviceQuery(
  path: string,
  settings: DashboardSettings,
  extra?: Record<string, string | undefined>,
): string {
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
  return apiRequest<AlertEvent[]>(withDeviceQuery('/api/v1/alerts', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function acknowledgeAlertApi(id: string, settings: DashboardSettings): Promise<AlertEvent> {
  return apiRequest<AlertEvent>(
    withDeviceQuery(`/api/v1/alerts/${encodeURIComponent(id)}/acknowledge`, settings),
    {
      method: 'POST',
      baseUrl: settings.apiBaseUrl,
    },
  );
}

export async function resolveAlertApi(id: string, settings: DashboardSettings): Promise<AlertEvent> {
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
  return apiRequest<AIReport[]>(withDeviceQuery('/api/v1/ai/reports', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function requestAiAnalysisApi(settings: DashboardSettings): Promise<AIReport> {
  return apiRequest<AIReport>(withDeviceQuery('/api/v1/ai/analyze', settings), {
    method: 'POST',
    baseUrl: settings.apiBaseUrl,
    timeoutMs: 22000,
  });
}

export async function fetchDeviceStatus(settings: DashboardSettings): Promise<DeviceDiagnostics> {
  return apiRequest<DeviceDiagnostics>(withDeviceQuery('/api/v1/device/status', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function fetchSettingsApi(settings: DashboardSettings): Promise<DashboardSettings> {
  return apiRequest<DashboardSettings>(withDeviceQuery('/api/v1/settings', settings), {
    baseUrl: settings.apiBaseUrl,
  });
}

export async function saveSettingsApi(next: DashboardSettings): Promise<DashboardSettings> {
  return apiRequest<DashboardSettings>(withDeviceQuery('/api/v1/settings', next), {
    method: 'PUT',
    baseUrl: next.apiBaseUrl,
    body: JSON.stringify(next),
  });
}

export async function triggerCsvExport(
  range: AnalyticsRange,
  settings: DashboardSettings,
): Promise<void> {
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
}
