import {
  deserializeSyncBatchResponse,
  serializeSyncBatchRequest,
  type SyncBatchRequest,
  type SyncBatchResponse,
  type SyncBatchWireResponse,
  type SyncErrorResponse,
} from '@mo7i/shared-types';
import { SyncQueueManager } from './queue';

export interface SyncClientConfig {
  baseUrl: string;
  apiToken: string;
  tenantId: number;
  terminalId: string;
  deviceFingerprint?: string;
  batchSize?: number;
  fetchFn?: typeof fetch;
  onAuthRevoked?: (status: number, code?: string, message?: string) => void;
  onKillSwitch?: (code: string, message?: string) => void;
}

export interface SyncOnceResult {
  sentCount: number;
  syncedCount: number;
  failedCount: number;
  requeuedCount?: number;
  abortedByAuth?: boolean;
  statusCode?: number;
  errorCode?: string;
}

export class SyncClient {
  private queue: SyncQueueManager;
  private config: SyncClientConfig;
  private timer: ReturnType<typeof setInterval> | null = null;
  private isSyncing = false;

  constructor(queue: SyncQueueManager, config: SyncClientConfig) {
    this.queue = queue;
    this.config = config;
  }

  setApiToken(apiToken: string): void {
    this.config.apiToken = apiToken;
  }

  setDeviceFingerprint(deviceFingerprint: string): void {
    this.config.deviceFingerprint = deviceFingerprint;
  }

  isAutoSyncRunning(): boolean {
    return this.timer !== null;
  }

  /**
   * Execute a single synchronization cycle.
   */
  async syncOnce(): Promise<SyncOnceResult> {
    if (this.isSyncing) {
      return { sentCount: 0, syncedCount: 0, failedCount: 0 };
    }

    this.isSyncing = true;
    try {
      const batchSize = this.config.batchSize ?? 50;
      const events = await this.queue.getPendingBatch(batchSize);

      if (events.length === 0) {
        return { sentCount: 0, syncedCount: 0, failedCount: 0 };
      }

      const eventIds = events.map((e) => e.eventId);
      await this.queue.markInFlight(eventIds);

      const requestPayload: SyncBatchRequest = {
        tenantId: this.config.tenantId,
        terminalId: this.config.terminalId,
        ...(this.config.deviceFingerprint ? { deviceFingerprint: this.config.deviceFingerprint } : {}),
        events,
      };
      const wirePayload = serializeSyncBatchRequest(requestPayload);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${this.config.apiToken}`,
        'X-Tenant-ID': String(this.config.tenantId),
      };
      if (this.config.deviceFingerprint) {
        headers['X-Device-Fingerprint'] = this.config.deviceFingerprint;
      }

      const fetcher = this.config.fetchFn ?? fetch;
      let response: Response;
      try {
        response = await fetcher(`${this.config.baseUrl.replace(/\/$/, '')}/api/sync/batch`, {
          method: 'POST',
          headers,
          body: JSON.stringify(wirePayload),
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Network error during sync';
        for (const id of eventIds) {
          await this.queue.markRetryable(id, message);
        }
        return {
          sentCount: events.length,
          syncedCount: 0,
          failedCount: 0,
          requeuedCount: events.length,
        };
      }

      if (!response.ok) {
        const errorText = await response.text();
        const parsedError = this.parseErrorPayload(errorText);
        const errorCode = parsedError?.code;
        const errorMessage = parsedError?.message ?? (errorText || `HTTP ${response.status}`);
        const reason = errorCode
          ? `HTTP ${response.status} (${errorCode}): ${errorMessage}`
          : `HTTP ${response.status}: ${errorMessage}`;

        if (response.status === 401 || response.status === 402 || response.status === 403) {
          this.stopAutoSync();
          await this.queue.requeuePending(eventIds, reason);

          if (errorCode === 'KILL_SWITCH_ACTIVE') {
            this.config.onKillSwitch?.(errorCode, errorMessage);
          }
          this.config.onAuthRevoked?.(response.status, errorCode, errorMessage);

          return {
            sentCount: events.length,
            syncedCount: 0,
            failedCount: 0,
            requeuedCount: events.length,
            abortedByAuth: true,
            statusCode: response.status,
            errorCode,
          };
        }

        if (response.status >= 500 || response.status === 408 || response.status === 429) {
          for (const id of eventIds) {
            await this.queue.markRetryable(id, reason);
          }
          return {
            sentCount: events.length,
            syncedCount: 0,
            failedCount: 0,
            requeuedCount: events.length,
            statusCode: response.status,
            errorCode,
          };
        }

        for (const id of eventIds) {
          await this.queue.flagFailed(id, reason);
        }
        return {
          sentCount: events.length,
          syncedCount: 0,
          failedCount: events.length,
          statusCode: response.status,
          errorCode,
        };
      }

      const rawData = (await response.json()) as SyncBatchWireResponse | SyncBatchResponse;
      const data = deserializeSyncBatchResponse(rawData);

      if (data.processedEventIds.length > 0) {
        await this.queue.acknowledgeSynced(data.processedEventIds);
      }

      if (data.failedEventIds.length > 0) {
        for (const failed of data.failedEventIds) {
          await this.queue.flagFailed(failed.eventId, failed.reason);
        }
      }

      return {
        sentCount: events.length,
        syncedCount: data.processedEventIds.length,
        failedCount: data.failedEventIds.length,
      };
    } finally {
      this.isSyncing = false;
    }
  }

  private parseErrorPayload(rawText: string): Partial<SyncErrorResponse> | null {
    if (!rawText) return null;
    try {
      const parsed = JSON.parse(rawText) as unknown;
      if (parsed && typeof parsed === 'object') {
        return parsed as Partial<SyncErrorResponse>;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Start recurring background synchronization.
   */
  startAutoSync(intervalMs = 10000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.syncOnce().catch((err) => {
        console.error('Background sync failed:', err);
      });
    }, intervalMs);
  }

  /**
   * Stop background synchronization.
   */
  stopAutoSync(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
