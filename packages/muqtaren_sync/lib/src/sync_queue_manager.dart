import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:uuid/uuid.dart';

import 'memory_sync_storage_adapter.dart';
import 'sync_queue_item.dart';
import 'sync_storage_adapter.dart';

class SyncQueueStats {
  const SyncQueueStats({
    required this.pending,
    required this.inFlight,
    required this.synced,
    required this.failed,
    required this.total,
  });

  final int pending;
  final int inFlight;
  final int synced;
  final int failed;
  final int total;
}

/// Offline event capture, batch prep, and sync acknowledgment.
class SyncQueueManager {
  SyncQueueManager({
    required this.tenantId,
    required this.terminalId,
    SyncStorageAdapter? storage,
    Uuid? uuid,
  })  : _storage = storage ?? MemorySyncStorageAdapter(),
        _uuid = uuid ?? const Uuid();

  final int tenantId;
  final String terminalId;
  final SyncStorageAdapter _storage;
  final Uuid _uuid;

  Future<SyncEventPayload> enqueue(
    SyncEventType eventType,
    Map<String, dynamic> payload, {
    String? eventId,
  }) async {
    final id = eventId ?? _uuid.v4();
    final now = DateTime.now().toUtc().toIso8601String();

    final queueItem = SyncQueueItem(
      eventId: id,
      tenantId: tenantId,
      terminalId: terminalId,
      eventType: eventType,
      payload: payload,
      status: QueueItemStatus.pending,
      retryCount: 0,
      createdAt: now,
    );

    await _storage.save(queueItem);

    return SyncEventPayload(
      eventId: id,
      tenantId: tenantId,
      terminalId: terminalId,
      eventType: eventType,
      payload: payload,
      timestamp: now,
    );
  }

  Future<List<SyncEventPayload>> getPendingBatch({int limit = 50}) async {
    final items = await _storage.listByStatus(QueueItemStatus.pending, limit: limit);
    return items
        .map(
          (item) => SyncEventPayload(
            eventId: item.eventId,
            tenantId: item.tenantId,
            terminalId: item.terminalId,
            eventType: item.eventType,
            payload: item.payload,
            timestamp: item.createdAt,
          ),
        )
        .toList();
  }

  Future<void> markInFlight(List<String> eventIds) async {
    for (final id in eventIds) {
      await _storage.updateStatus(id, QueueItemStatus.inFlight);
    }
  }

  Future<void> acknowledgeSynced(List<String> eventIds) async {
    final now = DateTime.now().toUtc().toIso8601String();
    for (final id in eventIds) {
      await _storage.updateStatus(
        id,
        QueueItemStatus.synced,
        extra: StatusUpdateExtra(syncedAt: now),
      );
    }
  }

  Future<void> flagFailed(String eventId, String reason) async {
    await _storage.updateStatus(
      eventId,
      QueueItemStatus.failed,
      extra: StatusUpdateExtra(errorMessage: reason),
    );
  }

  Future<void> markRetryable(String eventId, String reason) async {
    await _storage.updateStatus(
      eventId,
      QueueItemStatus.pending,
      extra: StatusUpdateExtra(errorMessage: reason, incrementRetry: true),
    );
  }

  Future<void> requeuePending(List<String> eventIds, {String? reason}) async {
    for (final id in eventIds) {
      await _storage.updateStatus(
        id,
        QueueItemStatus.pending,
        extra: reason != null ? StatusUpdateExtra(errorMessage: reason) : null,
      );
    }
  }

  Future<int> requeueFailed({List<String>? eventIds}) async {
    final failedItems = await _storage.listByStatus(QueueItemStatus.failed, limit: 1000);
    final targetIds = eventIds?.toSet();
    var requeued = 0;
    for (final item in failedItems) {
      if (targetIds == null || targetIds.contains(item.eventId)) {
        await _storage.updateStatus(item.eventId, QueueItemStatus.pending);
        requeued += 1;
      }
    }
    return requeued;
  }

  Future<SyncQueueItem?> getItem(String eventId) => _storage.getById(eventId);

  Future<SyncQueueStats> getStats() async {
    final pending = await _storage.count(QueueItemStatus.pending);
    final inFlight = await _storage.count(QueueItemStatus.inFlight);
    final synced = await _storage.count(QueueItemStatus.synced);
    final failed = await _storage.count(QueueItemStatus.failed);
    final total = await _storage.count();
    return SyncQueueStats(
      pending: pending,
      inFlight: inFlight,
      synced: synced,
      failed: failed,
      total: total,
    );
  }
}
