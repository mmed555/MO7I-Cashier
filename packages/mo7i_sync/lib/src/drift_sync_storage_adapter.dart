import 'memory_sync_storage_adapter.dart';
import 'sync_queue_item.dart';
import 'sync_storage_adapter.dart';

/// Intended Drift/SQLite row shape for durable SyncQueue (ADR 0004).
///
/// Full `package:drift` codegen lands when apps open a real database file.
/// Until then this adapter documents the schema and delegates to memory so
/// enqueue/sync paths stay testable in the Dart VM.
class DriftSyncQueueSchema {
  static const tableName = 'sync_queue_entries';
  static const columns = <String>[
    'event_id',
    'tenant_id',
    'terminal_id',
    'event_type',
    'payload_json',
    'status',
    'retry_count',
    'error_message',
    'created_at',
    'synced_at',
  ];
}

/// Memory→Drift bridge skeleton implementing [SyncStorageAdapter].
class DriftSyncStorageAdapter implements SyncStorageAdapter {
  DriftSyncStorageAdapter({SyncStorageAdapter? delegate})
      : _delegate = delegate ?? MemorySyncStorageAdapter();

  final SyncStorageAdapter _delegate;

  /// Always false until a real Drift database is wired in a follow-up wave.
  bool get usesDrift => false;

  String get tableName => DriftSyncQueueSchema.tableName;

  @override
  Future<void> save(SyncQueueItem item) => _delegate.save(item);

  @override
  Future<SyncQueueItem?> getById(String eventId) => _delegate.getById(eventId);

  @override
  Future<List<SyncQueueItem>> listByStatus(
    QueueItemStatus status, {
    int limit = 50,
  }) =>
      _delegate.listByStatus(status, limit: limit);

  @override
  Future<void> updateStatus(
    String eventId,
    QueueItemStatus status, {
    StatusUpdateExtra? extra,
  }) =>
      _delegate.updateStatus(eventId, status, extra: extra);

  @override
  Future<List<SyncQueueItem>> getAll() => _delegate.getAll();

  @override
  Future<int> count([QueueItemStatus? status]) => _delegate.count(status);
}
