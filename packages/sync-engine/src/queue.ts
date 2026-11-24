import type { SyncEventPayload, SyncEventType } from '@mo7i/shared-types';

export type QueueItemStatus = 'pending' | 'in_flight' | 'synced' | 'failed';

export interface SyncQueueItem<T = unknown> {
  eventId: string;
  tenantId: number;
  terminalId: string;
  eventType: SyncEventType;
  payload: T;
  status: QueueItemStatus;
  retryCount: number;
  errorMessage?: string;
  createdAt: string;
  syncedAt?: string;
}

export interface SyncStorageAdapter {
  save(item: SyncQueueItem): Promise<void> | void;
  getById(eventId: string): Promise<SyncQueueItem | undefined> | SyncQueueItem | undefined;
  listByStatus(status: QueueItemStatus, limit?: number): Promise<SyncQueueItem[]> | SyncQueueItem[];
  updateStatus(
    eventId: string,
    status: QueueItemStatus,
    extra?: { errorMessage?: string; syncedAt?: string; incrementRetry?: boolean }
  ): Promise<void> | void;
  getAll(): Promise<SyncQueueItem[]> | SyncQueueItem[];
  count(status?: QueueItemStatus): Promise<number> | number;
}

/**
 * In-memory storage adapter for testing and lightweight runtime environments.
 */
export class MemorySyncStorageAdapter implements SyncStorageAdapter {
  private items = new Map<string, SyncQueueItem>();

  save(item: SyncQueueItem): void {
    this.items.set(item.eventId, { ...item });
  }

  getById(eventId: string): SyncQueueItem | undefined {
    const item = this.items.get(eventId);
    return item ? { ...item } : undefined;
  }

  listByStatus(status: QueueItemStatus, limit = 50): SyncQueueItem[] {
    const results: SyncQueueItem[] = [];
    for (const item of this.items.values()) {
      if (item.status === status) {
        results.push({ ...item });
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  updateStatus(
    eventId: string,
    status: QueueItemStatus,
    extra?: { errorMessage?: string; syncedAt?: string; incrementRetry?: boolean }
  ): void {
    const item = this.items.get(eventId);
    if (item) {
      item.status = status;
      if (extra?.errorMessage !== undefined) item.errorMessage = extra.errorMessage;
      if (extra?.syncedAt !== undefined) item.syncedAt = extra.syncedAt;
      if (status === 'failed' || extra?.incrementRetry) item.retryCount += 1;
    }
  }

  getAll(): SyncQueueItem[] {
    return Array.from(this.items.values());
  }

  count(status?: QueueItemStatus): number {
    if (!status) return this.items.size;
    let count = 0;
    for (const item of this.items.values()) {
      if (item.status === status) count++;
    }
    return count;
  }
}

/**
 * SyncQueue manager controlling offline event capture, batch preparation, and sync acknowledgment.
 */
export class SyncQueueManager {
  private storage: SyncStorageAdapter;
  private tenantId: number;
  private terminalId: string;

  constructor(tenantId: number, terminalId: string, storage?: SyncStorageAdapter) {
    this.tenantId = tenantId;
    this.terminalId = terminalId;
    this.storage = storage ?? new MemorySyncStorageAdapter();
  }

  /**
   * Enqueue a new domain event locally while offline or during transaction checkout.
   */
  async enqueue<T>(eventType: SyncEventType, payload: T, eventId?: string): Promise<SyncEventPayload<T>> {
    const id = eventId ?? crypto.randomUUID();
    const now = new Date().toISOString();

    const queueItem: SyncQueueItem<T> = {
      eventId: id,
      tenantId: this.tenantId,
      terminalId: this.terminalId,
      eventType,
      payload,
      status: 'pending',
      retryCount: 0,
      createdAt: now,
    };

    await this.storage.save(queueItem as SyncQueueItem);

    return {
      eventId: id,
      tenantId: this.tenantId,
      terminalId: this.terminalId,
      eventType,
      payload,
      timestamp: now,
    };
  }

  /**
   * Retrieve pending events ready to be dispatched to cloud backend.
   */
  async getPendingBatch(limit = 50): Promise<SyncEventPayload[]> {
    const items = await this.storage.listByStatus('pending', limit);
    return items.map((item) => ({
      eventId: item.eventId,
      tenantId: item.tenantId,
      terminalId: item.terminalId,
      eventType: item.eventType,
      payload: item.payload,
      timestamp: item.createdAt,
    }));
  }

  /**
   * Mark events as in-flight during network dispatch.
   */
  async markInFlight(eventIds: string[]): Promise<void> {
    for (const id of eventIds) {
      await this.storage.updateStatus(id, 'in_flight');
    }
  }

  /**
   * Acknowledge successful sync from backend response.
   */
  async acknowledgeSynced(eventIds: string[]): Promise<void> {
    const now = new Date().toISOString();
    for (const id of eventIds) {
      await this.storage.updateStatus(id, 'synced', { syncedAt: now });
    }
  }

  /**
   * Flag a terminal failure (e.g. validation error) with error reason.
   */
  async flagFailed(eventId: string, reason: string): Promise<void> {
    await this.storage.updateStatus(eventId, 'failed', { errorMessage: reason });
  }

  /**
   * Return a transient-failed event back to pending with incremented retry count and error message.
   */
  async markRetryable(eventId: string, reason: string): Promise<void> {
    await this.storage.updateStatus(eventId, 'pending', {
      errorMessage: reason,
      incrementRetry: true,
    });
  }

  /**
   * Restore in-flight events back to pending without marking them failed (e.g. auth pause / re-auth).
   */
  async requeuePending(eventIds: string[], reason?: string): Promise<void> {
    for (const id of eventIds) {
      await this.storage.updateStatus(id, 'pending', reason ? { errorMessage: reason } : undefined);
    }
  }

  /**
   * Requeue failed items back into pending status so they can be retried.
   */
  async requeueFailed(eventIds?: string[]): Promise<number> {
    const failedItems = await this.storage.listByStatus('failed', 1000);
    const targetIds = eventIds ? new Set(eventIds) : null;
    let requeued = 0;

    for (const item of failedItems) {
      if (!targetIds || targetIds.has(item.eventId)) {
        await this.storage.updateStatus(item.eventId, 'pending');
        requeued += 1;
      }
    }

    return requeued;
  }

  /**
   * Retrieve a single queue item by event ID.
   */
  async getItem(eventId: string): Promise<SyncQueueItem | undefined> {
    return this.storage.getById(eventId);
  }

  /**
   * Get queue health statistics.
   */
  async getStats(): Promise<{ pending: number; inFlight: number; synced: number; failed: number; total: number }> {
    const pending = await this.storage.count('pending');
    const inFlight = await this.storage.count('in_flight');
    const synced = await this.storage.count('synced');
    const failed = await this.storage.count('failed');
    const total = await this.storage.count();

    return { pending, inFlight, synced, failed, total };
  }
}
