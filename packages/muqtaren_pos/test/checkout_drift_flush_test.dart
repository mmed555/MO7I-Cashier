import 'dart:convert';
import 'dart:io';

import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:test/test.dart';

void main() {
  test('cash checkout enqueues into Drift and flush acks the sale', () async {
    final tempDir = await Directory.systemTemp.createTemp('muqtaren_pos_drift_');
    addTearDown(() async {
      if (tempDir.existsSync()) await tempDir.delete(recursive: true);
    });

    final sync = await MerchantSyncController.open(
      directoryPath: tempDir.path,
      tenantId: 7,
      terminalId: 'DESK-7',
      apiBaseUrl: 'http://127.0.0.1:8000/api',
      token: 'bearer-test',
      httpPost: ({required uri, required headers, required body}) async {
        expect(headers['Authorization'], 'Bearer bearer-test');
        expect(headers['X-Tenant-ID'], '7');
        expect(uri.path, '/api/sync/batch');
        final decoded = jsonDecode(body) as Map<String, dynamic>;
        final event =
            (decoded['events'] as List).single as Map<String, dynamic>;
        expect(event['event_type'], 'invoice_created');
        expect(event['payload']['payment_method'], 'cash');
        return SyncHttpResponse(
          statusCode: 200,
          body: jsonEncode({
            'processed_event_ids': [event['event_id']],
            'failed_event_ids': <Object>[],
            'synced_at': '2026-12-18T00:00:00Z',
          }),
        );
      },
    );
    addTearDown(sync.close);

    final cart = PosCart(taxRatePercent: 14);
    cart.addProduct(demoCatalogProducts().first, quantity: 1);
    final result = await PosCheckout(
      queue: sync.queue,
      tenantId: 7,
    ).checkout(cart: cart, paymentMethod: PosPaymentMethod.cash);

    expect(cart.isEmpty, isTrue);
    expect((await sync.queue.getStats()).pending, 1);

    final flushed = await sync.flush();
    expect(flushed.pendingAfter, 0);
    expect(
      (await sync.queue.getItem(result.clientUuid))?.status,
      QueueItemStatus.synced,
    );
  });
}
