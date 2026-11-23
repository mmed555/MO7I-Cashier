export type SyncEventType = 'invoice_created' | 'shift_opened' | 'shift_closed' | 'drawer_opened' | 'inventory_adjusted';

export interface SyncEventPayload<T = unknown> {
  eventId: string;
  tenantId: number;
  terminalId: string;
  eventType: SyncEventType;
  payload: T;
  timestamp: string;
}

export interface SyncBatchRequest {
  terminalId: string;
  tenantId: number;
  events: SyncEventPayload[];
}

export interface SyncBatchResponse {
  processedEventIds: string[];
  failedEventIds: { eventId: string; reason: string }[];
  syncedAt: string;
}
