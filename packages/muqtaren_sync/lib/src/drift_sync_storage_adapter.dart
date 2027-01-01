import 'dart:convert';
import 'dart:io';

import 'package:drift/drift.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:path/path.dart' as p;

import 'drift/muqtaren_sync_database.dart';
import 'sync_origin.dart';
import 'sync_queue_item.dart';
import 'sync_storage_adapter.dart';

/// Documented column names for the durable SyncQueue table (ADR 0004).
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

/// Drift/SQLite [SyncStorageAdapter] so offline POS sales survive app restarts.
///
/// Construct via [DriftSyncStorageAdapter.open] / [openFile] for production, or
/// [DriftSyncStorageAdapter.memory] for non-durable smoke tests. Unit tests that
/// do not need SQLite should keep using [MemorySyncStorageAdapter].
class DriftSyncStorageAdapter implements SyncStorageAdapter {
  DriftSyncStorageAdapter._(this._db);

  final MuqtarenSyncDatabase _db;

  /// True — this adapter always talks to Drift (file or in-memory SQLite).
  bool get usesDrift => true;

  String get tableName => DriftSyncQueueSchema.tableName;

  MuqtarenSyncDatabase get database => _db;

  /// Opens a SQLite database at [databasePath] (creates parent dirs as needed).
  static Future<DriftSyncStorageAdapter> open(String databasePath) {
    return openFile(File(databasePath));
  }

  /// Opens a SQLite database at [file].
  static Future<DriftSyncStorageAdapter> openFile(File file) async {
    final db = MuqtarenSyncDatabase.file(file);
    // Force LazyDatabase open + schema migration before returning.
    await db.customSelect('SELECT 1').get();
    return DriftSyncStorageAdapter._(db);
  }

  /// In-memory Drift database (not durable across process restarts).
  static DriftSyncStorageAdapter memory() {
    return DriftSyncStorageAdapter._(MuqtarenSyncDatabase.memory());
  }

  /// Recommended Flutter construction helper:
  ///
  /// ```dart
  /// final docs = await getApplicationDocumentsDirectory();
  /// final storage = await DriftSyncStorageAdapter.openInDirectory(docs.path);
  /// ```
  ///
  /// Merchant apps should also depend on `sqlite3_flutter_libs` so the native
  /// SQLite library is bundled on mobile/desktop.
  static Future<DriftSyncStorageAdapter> openInDirectory(
    String directoryPath, {
    String fileName = MuqtarenSyncDatabase.defaultFileName,
  }) {
    return open(MuqtarenSyncDatabase.pathInDirectory(directoryPath, fileName: fileName));
  }

  Future<void> close() => _db.close();

  /// Deletes all cached rows from the local sync queue table (MO7I-SEC-030).
  Future<void> clearAll() async {
    await _db.delete(_db.syncQueueEntries).go();
  }

  static final RegExp _syncDatabaseFilePattern = RegExp(
    r'^(?:muqtaren_sync_tenant_\d+|mo7i_sync)\.sqlite(?:-wal|-shm|-journal)?$',
  );

  /// Deletes [databasePath] and any SQLite sidecar files (`-wal`, `-shm`, `-journal`).
  static Future<void> deleteDatabaseFiles(String databasePath) async {
    for (final candidate in <String>[
      databasePath,
      '$databasePath-wal',
      '$databasePath-shm',
      '$databasePath-journal',
    ]) {
      final file = File(candidate);
      if (file.existsSync()) {
        await file.delete();
      }
    }
  }

  /// Wipes local tenant SQLite sync database files (and sidecars) inside [directoryPath].
  ///
  /// When [tenantId] is provided, removes that tenant's database; otherwise
  /// removes every matching `muqtaren_sync_tenant_*.sqlite*` and
  /// `mo7i_sync.sqlite*` file in [directoryPath].
  static Future<void> wipeTenantDatabasesInDirectory(
    String directoryPath, {
    int? tenantId,
  }) async {
    final dir = Directory(directoryPath);
    if (!dir.existsSync()) return;

    if (tenantId != null) {
      await deleteDatabaseFiles(
        p.join(directoryPath, tenantSyncDatabaseFileName(tenantId)),
      );
      return;
    }

    await for (final entity in dir.list(followLinks: false)) {
      if (entity is! File) continue;
      if (_syncDatabaseFilePattern.hasMatch(p.basename(entity.path))) {
        await entity.delete();
      }
    }
  }

  @override
  Future<void> save(SyncQueueItem item) async {
    await _db
        .into(_db.syncQueueEntries)
        .insertOnConflictUpdate(_toCompanion(item));
  }

  @override
  Future<SyncQueueItem?> getById(String eventId) async {
    final row = await (_db.select(_db.syncQueueEntries)
          ..where((t) => t.eventId.equals(eventId)))
        .getSingleOrNull();
    return row == null ? null : _fromRow(row);
  }

  @override
  Future<List<SyncQueueItem>> listByStatus(
    QueueItemStatus status, {
    int limit = 50,
  }) async {
    final rows = await (_db.select(_db.syncQueueEntries)
          ..where((t) => t.status.equals(status.wire))
          ..orderBy([(t) => OrderingTerm.asc(t.createdAt)])
          ..limit(limit))
        .get();
    return rows.map(_fromRow).toList();
  }

  @override
  Future<void> updateStatus(
    String eventId,
    QueueItemStatus status, {
    StatusUpdateExtra? extra,
  }) async {
    final existing = await getById(eventId);
    if (existing == null) return;

    existing.status = status;
    if (extra?.errorMessage != null) {
      existing.errorMessage = extra!.errorMessage;
    }
    if (extra?.syncedAt != null) {
      existing.syncedAt = extra!.syncedAt;
    }
    if (status == QueueItemStatus.failed || (extra?.incrementRetry ?? false)) {
      existing.retryCount += 1;
    }

    await (_db.update(_db.syncQueueEntries)
          ..where((t) => t.eventId.equals(eventId)))
        .write(
      SyncQueueEntriesCompanion(
        status: Value(existing.status.wire),
        errorMessage: Value(existing.errorMessage),
        syncedAt: Value(existing.syncedAt),
        retryCount: Value(existing.retryCount),
      ),
    );
  }

  @override
  Future<List<SyncQueueItem>> getAll() async {
    final rows = await (_db.select(_db.syncQueueEntries)
          ..orderBy([(t) => OrderingTerm.asc(t.createdAt)]))
        .get();
    return rows.map(_fromRow).toList();
  }

  @override
  Future<int> count([QueueItemStatus? status]) async {
    final countExp = _db.syncQueueEntries.eventId.count();
    final query = _db.selectOnly(_db.syncQueueEntries)..addColumns([countExp]);
    if (status != null) {
      query.where(_db.syncQueueEntries.status.equals(status.wire));
    }
    final row = await query.getSingle();
    return row.read(countExp) ?? 0;
  }

  SyncQueueEntriesCompanion _toCompanion(SyncQueueItem item) {
    return SyncQueueEntriesCompanion.insert(
      eventId: item.eventId,
      tenantId: item.tenantId,
      terminalId: item.terminalId,
      eventType: item.eventType.wire,
      payloadJson: jsonEncode(item.payload),
      status: item.status.wire,
      retryCount: Value(item.retryCount),
      errorMessage: Value(item.errorMessage),
      createdAt: item.createdAt,
      syncedAt: Value(item.syncedAt),
    );
  }

  SyncQueueItem _fromRow(SyncQueueEntry row) {
    final decoded = jsonDecode(row.payloadJson);
    final payload = decoded is Map<String, dynamic>
        ? decoded
        : Map<String, dynamic>.from(decoded as Map);

    return SyncQueueItem(
      eventId: row.eventId,
      tenantId: row.tenantId,
      terminalId: row.terminalId,
      eventType: SyncEventType.fromWire(row.eventType),
      payload: payload,
      status: QueueItemStatusWire.fromWire(row.status),
      retryCount: row.retryCount,
      errorMessage: row.errorMessage,
      createdAt: row.createdAt,
      syncedAt: row.syncedAt,
    );
  }
}
