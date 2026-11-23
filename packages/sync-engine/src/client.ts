import type { SyncBatchRequest, SyncBatchResponse } from '@mo7i/shared-types';
import { SyncQueueManager } from './queue';

export interface SyncClientConfig {
  baseUrl: string;
  apiToken: string;
  tenantId: number;
  terminalId: string;
  batchSize?: number;
  fetchFn?: typeof fetch;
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

  /**
   * Execute a single synchronization cycle.
   */
  async syncOnce(): Promise<{ sentCount: number; syncedCount: number; failedCount: number }> {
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
        events,
      };

      const fetcher = this.config.fetchFn ?? fetch;
      const response = await fetcher(`${this.config.baseUrl.replace(/\/$/, '')}/api/sync/batch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.apiToken}`,
          'X-Tenant-ID': String(this.config.tenantId),
        },
        body: JSON.stringify(requestPayload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        for (const id of eventIds) {
          await this.queue.flagFailed(id, `HTTP ${response.status}: ${errorText}`);
        }
        return { sentCount: events.length, syncedCount: 0, failedCount: events.length };
      }

      const data = (await response.json()) as SyncBatchResponse;

      if (data.processedEventIds && data.processedEventIds.length > 0) {
        await this.queue.acknowledgeSynced(data.processedEventIds);
      }

      if (data.failedEventIds && data.failedEventIds.length > 0) {
        for (const failed of data.failedEventIds) {
          await this.queue.flagFailed(failed.eventId, failed.reason);
        }
      }

      return {
        sentCount: events.length,
        syncedCount: data.processedEventIds?.length ?? 0,
        failedCount: data.failedEventIds?.length ?? 0,
      };
    } finally {
      this.isSyncing = false;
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
