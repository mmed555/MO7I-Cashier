import 'package:muqtaren_api/muqtaren_api.dart';

enum QueueItemStatus { pending, inFlight, synced, failed }

extension QueueItemStatusWire on QueueItemStatus {
  String get wire => switch (this) {
        QueueItemStatus.pending => 'pending',
        QueueItemStatus.inFlight => 'in_flight',
        QueueItemStatus.synced => 'synced',
        QueueItemStatus.failed => 'failed',
      };

  static QueueItemStatus fromWire(String value) {
    return switch (value) {
      'pending' => QueueItemStatus.pending,
      'in_flight' => QueueItemStatus.inFlight,
      'synced' => QueueItemStatus.synced,
      'failed' => QueueItemStatus.failed,
      _ => throw ArgumentError.value(value, 'value', 'Unknown queue status'),
    };
  }
}

class SyncQueueItem {
  SyncQueueItem({
    required this.eventId,
    required this.tenantId,
    required this.terminalId,
    required this.eventType,
    required this.payload,
    required this.status,
    required this.retryCount,
    required this.createdAt,
    this.errorMessage,
    this.syncedAt,
  });

  final String eventId;
  final int tenantId;
  final String terminalId;
  final SyncEventType eventType;
  final Map<String, dynamic> payload;
  QueueItemStatus status;
  int retryCount;
  String? errorMessage;
  final String createdAt;
  String? syncedAt;

  SyncQueueItem copy() {
    return SyncQueueItem(
      eventId: eventId,
      tenantId: tenantId,
      terminalId: terminalId,
      eventType: eventType,
      payload: Map<String, dynamic>.from(payload),
      status: status,
      retryCount: retryCount,
      errorMessage: errorMessage,
      createdAt: createdAt,
      syncedAt: syncedAt,
    );
  }
}

class StatusUpdateExtra {
  const StatusUpdateExtra({
    this.errorMessage,
    this.syncedAt,
    this.incrementRetry = false,
  });

  final String? errorMessage;
  final String? syncedAt;
  final bool incrementRetry;
}
