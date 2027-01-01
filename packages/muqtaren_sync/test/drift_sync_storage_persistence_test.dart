import 'dart:io';

import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

void main() {
  late Directory tempDir;

  setUp(() async {
    tempDir = await Directory.systemTemp.createTemp('muqtaren_sync_drift_');
  });

  tearDown(() async {
    if (tempDir.existsSync()) {
      await tempDir.delete(recursive: true);
    }
  });

  test('enqueue survives adapter close/reopen (SQLite file)', () async {
    final dbPath = p.join(tempDir.path, MuqtarenSyncDatabase.defaultFileName);

    final first = await DriftSyncStorageAdapter.open(dbPath);
    expect(first.usesDrift, isTrue);

    final queue = SyncQueueManager(
      tenantId: 7,
      terminalId: 'POS-DESK-01',
      storage: first,
    );

    await queue.enqueue(
      SyncEventType.invoiceCreated,
      {'grandTotal': 42.5, 'clientUuid': 'sale-persist-1'},
      eventId: 'evt-persist-1',
    );

    expect((await queue.getStats()).pending, 1);
    await first.close();

    final second = await DriftSyncStorageAdapter.open(dbPath);
    final restored = await second.getById('evt-persist-1');
    expect(restored, isNotNull);
    expect(restored!.status, QueueItemStatus.pending);
    expect(restored.tenantId, 7);
    expect(restored.terminalId, 'POS-DESK-01');
    expect(restored.eventType, SyncEventType.invoiceCreated);
    expect(restored.payload['grandTotal'], 42.5);
    expect(restored.payload['clientUuid'], 'sale-persist-1');

    final pending = await SyncQueueManager(
      tenantId: 7,
      terminalId: 'POS-DESK-01',
      storage: second,
    ).getPendingBatch();
    expect(pending, hasLength(1));
    expect(pending.single.eventId, 'evt-persist-1');

    await second.close();
  });

  test('acknowledgeSynced (markSynced) persists across reopen', () async {
    final dbPath = p.join(tempDir.path, 'synced.sqlite');

    final first = await DriftSyncStorageAdapter.open(dbPath);
    final queue = SyncQueueManager(
      tenantId: 3,
      terminalId: 'T-SYNC',
      storage: first,
    );

    await queue.enqueue(
      SyncEventType.shiftOpened,
      {'shiftId': 's-1'},
      eventId: 'evt-synced-1',
    );
    await queue.markInFlight(['evt-synced-1']);
    await queue.acknowledgeSynced(['evt-synced-1']);

    final beforeClose = await first.getById('evt-synced-1');
    expect(beforeClose?.status, QueueItemStatus.synced);
    expect(beforeClose?.syncedAt, isNotNull);
    await first.close();

    final second = await DriftSyncStorageAdapter.open(dbPath);
    final after = await second.getById('evt-synced-1');
    expect(after?.status, QueueItemStatus.synced);
    expect(after?.syncedAt, beforeClose!.syncedAt);
    expect(await second.count(QueueItemStatus.synced), 1);
    expect(await second.count(QueueItemStatus.pending), 0);
    await second.close();
  });

  test('openInDirectory uses default file name under directory', () async {
    final adapter = await DriftSyncStorageAdapter.openInDirectory(tempDir.path);
    await adapter.save(
      SyncQueueItem(
        eventId: 'evt-dir-1',
        tenantId: 1,
        terminalId: 'T1',
        eventType: SyncEventType.drawerOpened,
        payload: const {},
        status: QueueItemStatus.pending,
        retryCount: 0,
        createdAt: DateTime.now().toUtc().toIso8601String(),
      ),
    );
    await adapter.close();

    final file = File(p.join(tempDir.path, MuqtarenSyncDatabase.defaultFileName));
    expect(file.existsSync(), isTrue);

    final reopened = await DriftSyncStorageAdapter.openInDirectory(tempDir.path);
    expect(await reopened.getById('evt-dir-1'), isNotNull);
    await reopened.close();
  });

  test('memory Drift adapter implements SyncStorageAdapter', () async {
    final adapter = DriftSyncStorageAdapter.memory();
    expect(adapter.usesDrift, isTrue);

    final queue = SyncQueueManager(
      tenantId: 1,
      terminalId: 'MEM',
      storage: adapter,
    );
    await queue.enqueue(SyncEventType.inventoryAdjusted, {'delta': -1});
    expect((await queue.getStats()).pending, 1);
    await adapter.close();
  });

  test('clearAll wipes rows and wipeTenantDatabasesInDirectory removes sqlite + sidecars', () async {
    final tenantDbPath = p.join(tempDir.path, tenantSyncDatabaseFileName(9));
    final otherDbPath = p.join(tempDir.path, tenantSyncDatabaseFileName(12));
    final unrelatedPath = p.join(tempDir.path, 'keep_me.txt');

    final adapter = await DriftSyncStorageAdapter.open(tenantDbPath);
    await adapter.save(
      SyncQueueItem(
        eventId: 'evt-wipe-1',
        tenantId: 9,
        terminalId: 'POS-9',
        eventType: SyncEventType.invoiceCreated,
        payload: const {'customer': 'synthetic'},
        status: QueueItemStatus.pending,
        retryCount: 0,
        createdAt: DateTime.now().toUtc().toIso8601String(),
      ),
    );
    expect(await adapter.count(), 1);
    await adapter.clearAll();
    expect(await adapter.count(), 0);
    await adapter.close();

    // Create sidecar files, another tenant DB, and an unrelated file.
    await File('$tenantDbPath-wal').writeAsBytes([1, 2, 3]);
    await File('$tenantDbPath-shm').writeAsBytes([4, 5, 6]);
    await File(otherDbPath).writeAsBytes([7, 8, 9]);
    await File(unrelatedPath).writeAsString('keep');

    await DriftSyncStorageAdapter.wipeTenantDatabasesInDirectory(
      tempDir.path,
      tenantId: 9,
    );
    expect(File(tenantDbPath).existsSync(), isFalse);
    expect(File('$tenantDbPath-wal').existsSync(), isFalse);
    expect(File('$tenantDbPath-shm').existsSync(), isFalse);
    expect(File(otherDbPath).existsSync(), isTrue);
    expect(File(unrelatedPath).existsSync(), isTrue);

    await DriftSyncStorageAdapter.wipeTenantDatabasesInDirectory(tempDir.path);
    expect(File(otherDbPath).existsSync(), isFalse);
    expect(File(unrelatedPath).existsSync(), isTrue);
  });
}
