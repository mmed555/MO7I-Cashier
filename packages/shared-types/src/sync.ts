export type SyncEventType = 'invoice_created' | 'shift_opened' | 'shift_closed' | 'drawer_opened' | 'inventory_adjusted';

export type SyncRevocationCode =
  | 'KILL_SWITCH_ACTIVE'
  | 'DEVICE_REVOKED'
  | 'TENANT_INACTIVE'
  | 'SUBSCRIPTION_EXPIRED'
  | 'TENANT_REQUIRED'
  | 'TENANT_MISMATCH';

export interface SyncErrorResponse {
  message: string;
  code?: SyncRevocationCode | string;
}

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
  deviceFingerprint?: string;
  events: SyncEventPayload[];
}

export interface SyncBatchResponse {
  processedEventIds: string[];
  failedEventIds: { eventId: string; reason: string }[];
  syncedAt: string;
}

export interface SyncEventWirePayload<T = unknown> {
  event_id: string;
  tenant_id: number;
  terminal_id: string;
  event_type: SyncEventType;
  payload: T;
  timestamp: string;
}

export interface SyncBatchWireRequest {
  terminal_id: string;
  tenant_id: number;
  device_fingerprint?: string;
  events: SyncEventWirePayload[];
}

export interface SyncBatchWireResponse {
  processed_event_ids: string[];
  failed_event_ids: { event_id: string; reason: string }[];
  synced_at: string;
}

export function serializeSyncBatchRequest(request: SyncBatchRequest): SyncBatchWireRequest {
  const wire: SyncBatchWireRequest = {
    terminal_id: request.terminalId,
    tenant_id: request.tenantId,
    events: request.events.map((event) => ({
      event_id: event.eventId,
      tenant_id: event.tenantId,
      terminal_id: event.terminalId,
      event_type: event.eventType,
      payload: event.payload,
      timestamp: event.timestamp,
    })),
  };

  if (request.deviceFingerprint) {
    wire.device_fingerprint = request.deviceFingerprint;
  }

  return wire;
}

export function deserializeSyncBatchResponse(
  raw: SyncBatchWireResponse | SyncBatchResponse
): SyncBatchResponse {
  if ('processed_event_ids' in raw) {
    return {
      processedEventIds: raw.processed_event_ids ?? [],
      failedEventIds: (raw.failed_event_ids ?? []).map((item) => ({
        eventId: item.event_id,
        reason: item.reason,
      })),
      syncedAt: raw.synced_at,
    };
  }

  return {
    processedEventIds: raw.processedEventIds ?? [],
    failedEventIds: raw.failedEventIds ?? [],
    syncedAt: raw.syncedAt,
  };
}

