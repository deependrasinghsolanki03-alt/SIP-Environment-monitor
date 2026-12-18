import type { AlertEvent, LatestTelemetryPayload } from '@/types/telemetry';
import { useTelemetryStore } from '@/store/useTelemetryStore';

interface SocketTelemetryEnvelope {
  type: 'telemetry' | 'alert';
  payload: unknown;
}

/**
 * Auto-reconnecting WebSocket manager with exponential backoff + jitter
 * and explicit Reconnecting status updates.
 */
export class TelemetrySocketManager {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private attempt = 0;
  private disposed = false;

  connect(customWsUrl?: string): void {
    this.disposed = false;
    this.cleanupSocket();

    const store = useTelemetryStore.getState();
    if (store.dataMode === 'simulated') {
      store.setWsStatus('simulated', 0);
      return;
    }

    const url = this.resolveWsUrl(customWsUrl || store.settings.wsUrl, store.settings.apiBaseUrl);
    store.setWsStatus('reconnecting', this.attempt);

    try {
      this.ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      if (this.disposed) return;
      this.attempt = 0;
      useTelemetryStore.getState().setWsStatus('connected', 0);
    };

    this.ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as SocketTelemetryEnvelope | LatestTelemetryPayload;
        if ('type' in parsed && parsed.type === 'telemetry') {
          useTelemetryStore.getState().ingestLatestTelemetry(parsed.payload as LatestTelemetryPayload);
        } else if ('type' in parsed && parsed.type === 'alert') {
          const incoming = parsed.payload as AlertEvent;
          const prev = useTelemetryStore.getState().liveAlerts;
          useTelemetryStore.getState().setLiveAlerts([
            incoming,
            ...prev.filter((a) => a.id !== incoming.id),
          ]);
        } else if ('sensors' in parsed) {
          useTelemetryStore.getState().ingestLatestTelemetry(parsed as LatestTelemetryPayload);
        }
      } catch {
        // Ignore malformed frame safely
      }
    };

    this.ws.onerror = () => {
      // Handled by onclose backoff
    };

    this.ws.onclose = () => {
      if (this.disposed) return;
      this.scheduleReconnect();
    };
  }

  disconnect(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocket();
  }

  private cleanupSocket(): void {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
        this.ws.close();
      }
      this.ws = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || useTelemetryStore.getState().dataMode === 'simulated') return;
    this.attempt += 1;
    const baseDelay = Math.min(15000, 1000 * Math.pow(2, Math.min(this.attempt - 1, 4)));
    const jitter = Math.round(Math.random() * 450);
    useTelemetryStore.getState().setWsStatus('reconnecting', this.attempt);

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, baseDelay + jitter);
  }

  private resolveWsUrl(wsUrl: string, apiBaseUrl: string): string {
    if (wsUrl.trim()) return wsUrl.trim();
    if (apiBaseUrl.trim()) {
      const normalized = apiBaseUrl.trim().replace(/^http/, 'ws').replace(/\/+$/, '');
      return `${normalized}/ws/telemetry`;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/telemetry`;
  }
}

export const telemetrySocket = new TelemetrySocketManager();
