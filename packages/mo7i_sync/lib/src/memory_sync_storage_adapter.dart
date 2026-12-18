import 'sync_queue_item.dart';
import 'sync_storage_adapter.dart';

/// In-memory adapter for unit tests and early scaffold wiring.
class MemorySyncStorageAdapter implements SyncStorageAdapter {
  final Map<String, SyncQueueItem> _items = {};

  @override
  Future<void> save(SyncQueueItem item) async {
    _items[item.eventId] = item.copy();
  }

  @override
  Future<SyncQueueItem?> getById(String eventId) async {
    final item = _items[eventId];
    return item?.copy();
  }

  @override
  Future<List<SyncQueueItem>> listByStatus(
    QueueItemStatus status, {
    int limit = 50,
  }) async {
    final results = <SyncQueueItem>[];
    for (final item in _items.values) {
      if (item.status == status) {
        results.add(item.copy());
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  @override
  Future<void> updateStatus(
    String eventId,
    QueueItemStatus status, {
    StatusUpdateExtra? extra,
  }) async {
    final item = _items[eventId];
    if (item == null) return;
    item.status = status;
    if (extra?.errorMessage != null) item.errorMessage = extra!.errorMessage;
    if (extra?.syncedAt != null) item.syncedAt = extra!.syncedAt;
    if (status == QueueItemStatus.failed || (extra?.incrementRetry ?? false)) {
      item.retryCount += 1;
    }
  }

  @override
  Future<List<SyncQueueItem>> getAll() async {
    return _items.values.map((e) => e.copy()).toList();
  }

  @override
  Future<int> count([QueueItemStatus? status]) async {
    if (status == null) return _items.length;
    var n = 0;
    for (final item in _items.values) {
      if (item.status == status) n++;
    }
    return n;
  }
}
