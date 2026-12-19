import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:test/test.dart';

void main() {
  test('checkout builds SalesInvoice payload and enqueues invoice_created', () async {
    final storage = MemorySyncStorageAdapter();
    final queue = SyncQueueManager(
      tenantId: 7,
      terminalId: 'POS-TEST-01',
      storage: storage,
    );
    final cart = PosCart(taxRatePercent: 14);
    final product = demoCatalogProducts().first;
    cart.addProduct(product, quantity: 2);

    final checkout = PosCheckout(queue: queue, tenantId: 7);
    final result = await checkout.checkout(
      cart: cart,
      paymentMethod: PosPaymentMethod.cash,
      cashierId: 3,
    );

    expect(cart.isEmpty, isTrue);
    expect(result.paymentMethod, PosPaymentMethod.cash);
    expect(result.event.eventType, SyncEventType.invoiceCreated);
    expect(result.event.eventId, result.clientUuid);
    expect(result.payload['payment_method'], 'cash');
    expect(result.payload['grand_total'], result.totals.grandTotal);
    expect(result.payload['items'], isA<List>());
    expect((result.payload['items'] as List), hasLength(1));

    final stats = await queue.getStats();
    expect(stats.pending, 1);

    final pending = await queue.getPendingBatch();
    expect(pending.single.eventType, SyncEventType.invoiceCreated);
    expect(pending.single.payload['clientUuid'], result.clientUuid);
  });

  test('card checkout uses card payment_method wire', () async {
    final queue = SyncQueueManager(
      tenantId: 1,
      terminalId: 'T1',
      storage: MemorySyncStorageAdapter(),
    );
    final cart = PosCart();
    cart.addProduct(demoCatalogProducts()[1]);
    final result = await PosCheckout(queue: queue, tenantId: 1).checkout(
      cart: cart,
      paymentMethod: PosPaymentMethod.card,
    );
    expect(result.payload['paymentMethod'], 'card');
  });

  test('empty cart checkout throws', () {
    final cart = PosCart();
    expect(
      () => buildSalesInvoicePayload(
        cart: cart,
        tenantId: 1,
        paymentMethod: PosPaymentMethod.cash,
        clientUuid: 'x',
      ),
      throwsStateError,
    );
  });
}
