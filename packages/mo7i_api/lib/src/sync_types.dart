/// Sync event types accepted by Laravel `/api/sync/batch`.
enum SyncEventType {
  invoiceCreated('invoice_created'),
  shiftOpened('shift_opened'),
  shiftClosed('shift_closed'),
  drawerOpened('drawer_opened'),
  inventoryAdjusted('inventory_adjusted');

  const SyncEventType(this.wire);
  final String wire;

  static SyncEventType fromWire(String value) {
    return SyncEventType.values.firstWhere(
      (e) => e.wire == value,
      orElse: () => throw ArgumentError.value(value, 'value', 'Unknown sync event type'),
    );
  }
}

/// KillSwitch / device revocation codes from IdentifyTenant middleware.
enum SyncRevocationCode {
  killSwitchActive('KILL_SWITCH_ACTIVE'),
  deviceRevoked('DEVICE_REVOKED'),
  tenantInactive('TENANT_INACTIVE'),
  subscriptionExpired('SUBSCRIPTION_EXPIRED'),
  tenantRequired('TENANT_REQUIRED'),
  tenantMismatch('TENANT_MISMATCH');

  const SyncRevocationCode(this.wire);
  final String wire;

  static SyncRevocationCode? tryParse(String? value) {
    if (value == null) return null;
    for (final code in SyncRevocationCode.values) {
      if (code.wire == value) return code;
    }
    return null;
  }
}

class SyncEventPayload {
  const SyncEventPayload({
    required this.eventId,
    required this.tenantId,
    required this.terminalId,
    required this.eventType,
    required this.payload,
    required this.timestamp,
  });

  final String eventId;
  final int tenantId;
  final String terminalId;
  final SyncEventType eventType;
  final Map<String, dynamic> payload;
  final String timestamp;
}

class SyncBatchRequest {
  const SyncBatchRequest({
    required this.terminalId,
    required this.tenantId,
    required this.events,
    this.deviceFingerprint,
  });

  final String terminalId;
  final int tenantId;
  final String? deviceFingerprint;
  final List<SyncEventPayload> events;
}

class SyncFailedEvent {
  const SyncFailedEvent({required this.eventId, required this.reason});

  final String eventId;
  final String reason;
}

class SyncBatchResponse {
  const SyncBatchResponse({
    required this.processedEventIds,
    required this.failedEventIds,
    required this.syncedAt,
  });

  final List<String> processedEventIds;
  final List<SyncFailedEvent> failedEventIds;
  final String syncedAt;
}
