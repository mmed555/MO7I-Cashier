import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:uuid/uuid.dart';

import 'cart.dart';

/// Payment methods accepted by Laravel sync `invoice_created`.
enum PosPaymentMethod {
  cash('cash'),
  card('card');

  const PosPaymentMethod(this.wire);
  final String wire;
}

/// Result of a local checkout (queued for sync; not yet acknowledged).
class PosCheckoutResult {
  const PosCheckoutResult({
    required this.clientUuid,
    required this.invoiceNumber,
    required this.event,
    required this.payload,
    required this.paymentMethod,
    required this.totals,
  });

  final String clientUuid;
  final String invoiceNumber;
  final SyncEventPayload event;
  final Map<String, dynamic> payload;
  final PosPaymentMethod paymentMethod;
  final CartTotals totals;
}

/// Builds a SalesInvoice-shaped map (camelCase domain keys, snake aliases
/// accepted by Laravel `processInvoiceCreated`).
Map<String, dynamic> buildSalesInvoicePayload({
  required PosCart cart,
  required int tenantId,
  required PosPaymentMethod paymentMethod,
  required String clientUuid,
  String? invoiceNumber,
  int? cashierId,
  String? clientName,
  DateTime? createdAt,
}) {
  if (cart.isEmpty) {
    throw StateError('Cannot checkout an empty cart');
  }

  final totals = cart.totals();
  final created = (createdAt ?? DateTime.now().toUtc()).toIso8601String();
  final number = invoiceNumber ?? 'OFF-${clientUuid.substring(0, 8).toUpperCase()}';

  final items = cart.lines.map((line) {
    return <String, dynamic>{
      'product_id': line.product.id,
      'productId': line.product.id,
      'product_unit_id': line.unit.id,
      'productUnitId': line.unit.id,
      'unit_name': line.unit.name,
      'unitName': line.unit.name,
      'conversion_factor': line.unit.factor,
      'conversionFactor': line.unit.factor,
      'product_name': line.product.name,
      'productName': line.product.name,
      'barcode': line.unit.barcode ?? line.product.barcode,
      'quantity': line.quantity,
      'unit_price': line.unitPrice,
      'unitPrice': line.unitPrice,
      'discount': 0,
      'discount_amount': 0,
      'total': _roundMoney(line.lineSubtotal),
      'total_price': _roundMoney(line.lineSubtotal),
    };
  }).toList();

  return <String, dynamic>{
    'client_uuid': clientUuid,
    'clientUuid': clientUuid,
    'tenant_id': tenantId,
    'tenantId': tenantId,
    'invoice_number': number,
    'invoiceNumber': number,
    'invoice_type': 'pos_quick',
    'invoiceType': 'pos_quick',
    'cashier_id': cashierId,
    'cashierId': cashierId,
    'client_name': clientName ?? 'عميل نقدي يومي',
    'clientName': clientName ?? 'عميل نقدي يومي',
    'subtotal': totals.subtotal,
    'discount_total': 0,
    'discountTotal': 0,
    'tax_total': totals.taxTotal,
    'taxTotal': totals.taxTotal,
    'grand_total': totals.grandTotal,
    'grandTotal': totals.grandTotal,
    'paid_amount': totals.grandTotal,
    'paidAmount': totals.grandTotal,
    'remaining_amount': 0,
    'remainingAmount': 0,
    'payment_method': paymentMethod.wire,
    'paymentMethod': paymentMethod.wire,
    'items': items,
    'created_at': created,
    'createdAt': created,
  };
}

/// Checkout: build invoice payload → enqueue `invoice_created` → clear cart.
class PosCheckout {
  PosCheckout({
    required this.queue,
    required this.tenantId,
    Uuid? uuid,
  }) : _uuid = uuid ?? const Uuid();

  final SyncQueueManager queue;
  final int tenantId;
  final Uuid _uuid;

  Future<PosCheckoutResult> checkout({
    required PosCart cart,
    required PosPaymentMethod paymentMethod,
    int? cashierId,
    String? clientName,
  }) async {
    final clientUuid = _uuid.v4();
    final payload = buildSalesInvoicePayload(
      cart: cart,
      tenantId: tenantId,
      paymentMethod: paymentMethod,
      clientUuid: clientUuid,
      cashierId: cashierId,
      clientName: clientName,
    );
    final totals = cart.totals();
    final event = await queue.enqueue(
      SyncEventType.invoiceCreated,
      payload,
      eventId: clientUuid,
    );
    cart.clear();
    return PosCheckoutResult(
      clientUuid: clientUuid,
      invoiceNumber: payload['invoiceNumber'] as String,
      event: event,
      payload: payload,
      paymentMethod: paymentMethod,
      totals: totals,
    );
  }
}

double _roundMoney(double value) => (value * 100).roundToDouble() / 100;
