import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:test/test.dart';

void main() {
  test('enqueue stores pending event and returns payload', () async {
    final storage = MemorySyncStorageAdapter();
    final queue = SyncQueueManager(
      tenantId: 42,
      terminalId: 'POS-DESK-01',
      storage: storage,
    );

    final event = await queue.enqueue(
      SyncEventType.invoiceCreated,
      {'grandTotal': 25.0, 'clientUuid': 'sale-1'},
      eventId: 'evt-fixed-1',
    );

    expect(event.eventId, 'evt-fixed-1');
    expect(event.tenantId, 42);
    expect(event.terminalId, 'POS-DESK-01');
    expect(event.eventType, SyncEventType.invoiceCreated);

    final pending = await queue.getPendingBatch();
    expect(pending, hasLength(1));
    expect(pending.single.eventId, 'evt-fixed-1');

    final stats = await queue.getStats();
    expect(stats.pending, 1);
    expect(stats.total, 1);

    final stored = await storage.getById('evt-fixed-1');
    expect(stored?.status, QueueItemStatus.pending);
    expect(stored?.payload['grandTotal'], 25.0);
  });

  test('DriftSyncStorageAdapter.memory enqueues via SyncQueueManager', () async {
    final adapter = DriftSyncStorageAdapter.memory();
    expect(adapter.usesDrift, isTrue);

    final queue = SyncQueueManager(
      tenantId: 1,
      terminalId: 'T1',
      storage: adapter,
    );
    await queue.enqueue(SyncEventType.shiftOpened, {});
    expect((await queue.getStats()).pending, 1);
    await adapter.close();
  });
}
