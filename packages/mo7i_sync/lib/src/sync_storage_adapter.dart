import 'sync_queue_item.dart';

abstract class SyncStorageAdapter {
  Future<void> save(SyncQueueItem item);

  Future<SyncQueueItem?> getById(String eventId);

  Future<List<SyncQueueItem>> listByStatus(QueueItemStatus status, {int limit = 50});

  Future<void> updateStatus(
    String eventId,
    QueueItemStatus status, {
    StatusUpdateExtra? extra,
  });

  Future<List<SyncQueueItem>> getAll();

  Future<int> count([QueueItemStatus? status]);
}
