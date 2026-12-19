import 'dart:convert';
import 'dart:io';

import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

void main() {
  test('api base with /api maps to sync origin', () {
    expect(
      syncOriginFromApiBase('http://127.0.0.1:8000/api'),
      'http://127.0.0.1:8000',
    );
    expect(
      syncOriginFromApiBase('http://127.0.0.1:8000/api/'),
      'http://127.0.0.1:8000',
    );
    expect(
      syncOriginFromApiBase('https://api.casher.app'),
      'https://api.casher.app',
    );
    expect(tenantSyncDatabaseFileName(12), 'muqtaren_sync_tenant_12.sqlite');
  });

  test('status label prefers pending count over online', () {
    expect(
      syncStatusLabel(online: true, pendingCount: 2, flushing: false),
      'معلّق: 2',
    );
    expect(
      syncStatusLabel(online: false, pendingCount: 0, flushing: false),
      'غير متصل',
    );
    expect(
      syncStatusLabel(online: true, pendingCount: 0, flushing: true),
      'جارٍ المزامنة…',
    );
  });

  test(
    'drift queue flushes invoice with Sanctum bearer and tenant header',
    () async {
      final tempDir = await Directory.systemTemp.createTemp('muqtaren_sync_ctrl_');
      addTearDown(() async {
        if (tempDir.existsSync()) await tempDir.delete(recursive: true);
      });

      Uri? capturedUri;
      Map<String, String>? capturedHeaders;
      String? capturedEventId;

      final sync = await MerchantSyncController.open(
        directoryPath: tempDir.path,
        tenantId: 3,
        terminalId: 'MOB-3',
        apiBaseUrl: 'http://127.0.0.1:8000/api',
        token: 'sanctum-token',
        reachabilityGet: (_) async => 200,
        httpPost: ({required uri, required headers, required body}) async {
          capturedUri = uri;
          capturedHeaders = headers;
          final decoded = jsonDecode(body) as Map<String, dynamic>;
          final events = decoded['events'] as List<dynamic>;
          capturedEventId =
              (events.single as Map<String, dynamic>)['event_id'] as String;
          return SyncHttpResponse(
            statusCode: 200,
            body: jsonEncode({
              'processed_event_ids': [capturedEventId],
              'failed_event_ids': <Map<String, dynamic>>[],
              'synced_at': '2026-12-18T00:00:00Z',
            }),
          );
        },
      );
      expect(
        File(p.join(tempDir.path, 'muqtaren_sync_tenant_3.sqlite')).existsSync(),
        isTrue,
      );
      expect(sync.origin, 'http://127.0.0.1:8000');
      expect(sync.storage, isNotNull);
      expect(sync.storage!.usesDrift, isTrue);

      await sync.queue.enqueue(SyncEventType.invoiceCreated, {
        'invoiceNumber': 'OFF-3',
        'grandTotal': 10,
      }, eventId: 'evt-sale-3');
      await sync.refreshPending();
      expect(sync.pendingCount, 1);

      final result = await sync.flush();
      expect(result.attempted, isTrue);
      expect(result.online, isTrue);
      expect(result.pendingAfter, 0);
      expect(capturedUri.toString(), 'http://127.0.0.1:8000/api/sync/batch');
      expect(capturedHeaders?['Authorization'], 'Bearer sanctum-token');
      expect(capturedHeaders?['X-Tenant-ID'], '3');
      expect(capturedEventId, 'evt-sale-3');

      final stats = await sync.queue.getStats();
      expect(stats.synced, 1);
      expect(stats.pending, 0);

      await sync.close();
      final reopened = await DriftSyncStorageAdapter.open(
        p.join(tempDir.path, 'muqtaren_sync_tenant_3.sqlite'),
      );
      addTearDown(reopened.close);
      final row = await reopened.getById('evt-sale-3');
      expect(row?.status, QueueItemStatus.synced);
    },
  );

  test(
    'auto flush skips the batch POST while the API is unreachable',
    () async {
      var posts = 0;
      final sync = MerchantSyncController.attach(
        queue: SyncQueueManager(
          tenantId: 1,
          terminalId: 'MOB-1',
          storage: MemorySyncStorageAdapter(),
        ),
        apiBaseUrl: 'http://127.0.0.1:8000/api',
        token: 't',
        reachabilityGet: (_) async => throw const SocketException('offline'),
        httpPost: ({required uri, required headers, required body}) async {
          posts += 1;
          return const SyncHttpResponse(statusCode: 200, body: '{}');
        },
      );

      await sync.queue.enqueue(SyncEventType.invoiceCreated, {
        'n': 1,
      }, eventId: 'e1');
      final result = await sync.flush(probeFirst: true);
      expect(result.attempted, isFalse);
      expect(result.online, isFalse);
      expect(result.pendingAfter, 1);
      expect(posts, 0);
      expect(
        syncStatusLabel(
          online: sync.online,
          pendingCount: sync.pendingCount,
          flushing: false,
        ),
        'معلّق: 1',
      );
    },
  );
}
