import 'sync_types.dart';

/// Serialize domain batch → snake_case JSON body for `POST /api/sync/batch`.
Map<String, dynamic> serializeSyncBatchRequest(SyncBatchRequest request) {
  final wire = <String, dynamic>{
    'terminal_id': request.terminalId,
    'tenant_id': request.tenantId,
    'events': request.events.map(_serializeEvent).toList(),
  };
  if (request.deviceFingerprint != null) {
    wire['device_fingerprint'] = request.deviceFingerprint;
  }
  return wire;
}

Map<String, dynamic> _serializeEvent(SyncEventPayload event) {
  return {
    'event_id': event.eventId,
    'tenant_id': event.tenantId,
    'terminal_id': event.terminalId,
    'event_type': event.eventType.wire,
    'payload': event.payload,
    'timestamp': event.timestamp,
  };
}

/// Accept snake_case or camelCase response shapes from Laravel / fixtures.
SyncBatchResponse deserializeSyncBatchResponse(Map<String, dynamic> raw) {
  if (raw.containsKey('processed_event_ids')) {
    final failedRaw = (raw['failed_event_ids'] as List<dynamic>? ?? const []);
    return SyncBatchResponse(
      processedEventIds: (raw['processed_event_ids'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      failedEventIds: failedRaw.map((item) {
        final map = item as Map<String, dynamic>;
        return SyncFailedEvent(
          eventId: map['event_id'].toString(),
          reason: map['reason'].toString(),
        );
      }).toList(),
      syncedAt: raw['synced_at'].toString(),
    );
  }

  final failedRaw = (raw['failedEventIds'] as List<dynamic>? ?? const []);
  return SyncBatchResponse(
    processedEventIds: (raw['processedEventIds'] as List<dynamic>? ?? const [])
        .map((e) => e.toString())
        .toList(),
    failedEventIds: failedRaw.map((item) {
      final map = item as Map<String, dynamic>;
      return SyncFailedEvent(
        eventId: map['eventId'].toString(),
        reason: map['reason'].toString(),
      );
    }).toList(),
    syncedAt: raw['syncedAt'].toString(),
  );
}
