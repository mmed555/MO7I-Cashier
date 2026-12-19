import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';
import 'sales_invoice.dart';

class SalesReturnRecord {
  const SalesReturnRecord({
    required this.id,
    required this.returnNo,
    required this.netRefund,
    this.originalInvoiceNo,
    this.clientName,
    this.refundMethod = 'cash',
    this.reason,
    this.originalInvoiceId,
  });

  final int id;
  final String returnNo;
  final String? originalInvoiceNo;
  final int? originalInvoiceId;
  final String? clientName;
  final String refundMethod;
  final double netRefund;
  final String? reason;

  factory SalesReturnRecord.fromJson(Map<String, dynamic> json) {
    final original = json['original_invoice'];
    return SalesReturnRecord(
      id: asInt(json['id']) ?? 0,
      returnNo: (json['return_no'] ?? json['id'] ?? '').toString(),
      originalInvoiceId: asInt(json['original_invoice_id']) ??
          (original is Map ? asInt(original['id']) : null),
      originalInvoiceNo: (json['original_invoice_no'] ??
              (original is Map ? original['invoice_no'] : null))
          ?.toString(),
      clientName: json['client_name']?.toString(),
      refundMethod: (json['refund_method'] ?? 'cash').toString(),
      netRefund: asDouble(json['net_refund']) ?? asDouble(json['subtotal']) ?? 0,
      reason: json['reason']?.toString(),
    );
  }
}

class HeldInvoice {
  const HeldInvoice({
    required this.id,
    required this.holdRef,
    required this.totalAmount,
    this.clientName,
    this.referenceNote,
    this.itemsCount = 0,
  });

  final int id;
  final String holdRef;
  final String? clientName;
  final String? referenceNote;
  final double totalAmount;
  final int itemsCount;

  factory HeldInvoice.fromJson(Map<String, dynamic> json) {
    return HeldInvoice(
      id: asInt(json['id']) ?? 0,
      holdRef: (json['hold_ref_number'] ?? json['id'] ?? '').toString(),
      clientName: json['client_name']?.toString(),
      referenceNote: json['reference_note']?.toString(),
      totalAmount: asDouble(json['total_amount']) ?? 0,
      itemsCount: asInt(json['items_count']) ?? 0,
    );
  }
}

class ShiftSummary {
  const ShiftSummary({
    this.invoicesCount = 0,
    this.totalSales = 0,
    this.totalCash = 0,
    this.totalCard = 0,
    this.totalCredit = 0,
    this.totalRefunds = 0,
    this.currentDrawerCash = 0,
  });

  final int invoicesCount;
  final double totalSales;
  final double totalCash;
  final double totalCard;
  final double totalCredit;
  final double totalRefunds;
  final double currentDrawerCash;

  factory ShiftSummary.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const ShiftSummary();
    return ShiftSummary(
      invoicesCount: asInt(json['invoices_count']) ?? 0,
      totalSales: asDouble(json['total_sales']) ?? 0,
      totalCash: asDouble(json['total_cash']) ?? 0,
      totalCard: asDouble(json['total_card']) ?? 0,
      totalCredit: asDouble(json['total_credit']) ?? 0,
      totalRefunds: asDouble(json['total_refunds']) ?? 0,
      currentDrawerCash: asDouble(json['current_drawer_cash']) ?? 0,
    );
  }
}

class CashierShiftSnapshot {
  const CashierShiftSnapshot({
    this.shiftId,
    this.shiftNumber,
    this.cashierName,
    this.status,
    this.openingBalance = 0,
    this.summary = const ShiftSummary(),
  });

  final int? shiftId;
  final String? shiftNumber;
  final String? cashierName;
  final String? status;
  final double openingBalance;
  final ShiftSummary summary;

  bool get isOpen => shiftId != null && status != 'closed';

  factory CashierShiftSnapshot.fromJson(Map<String, dynamic> json) {
    final shiftRaw = json['shift'];
    final shift = shiftRaw is Map ? Map<String, dynamic>.from(shiftRaw) : null;
    final summaryRaw = json['summary'];
    return CashierShiftSnapshot(
      shiftId: shift == null ? null : asInt(shift['id']),
      shiftNumber: shift?['shift_number']?.toString(),
      cashierName: shift?['cashier_name']?.toString() ??
          relationText(shift?['cashier']),
      status: shift?['status']?.toString(),
      openingBalance: asDouble(shift?['opening_balance']) ?? 0,
      summary: ShiftSummary.fromJson(
        summaryRaw is Map ? Map<String, dynamic>.from(summaryRaw) : null,
      ),
    );
  }
}

class PriceCheckResult {
  const PriceCheckResult({
    required this.id,
    required this.name,
    required this.price,
    this.barcode = '',
    this.unit = 'قطعة',
    this.stock = 0,
    this.taxAmount = 0,
    this.productUnitId,
  });

  final int id;
  final String name;
  final String barcode;
  final double price;
  final String unit;
  final double stock;
  final double taxAmount;
  final int? productUnitId;

  factory PriceCheckResult.fromJson(Map<String, dynamic> json) {
    return PriceCheckResult(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'صنف').toString(),
      barcode: (json['barcode'] ?? '').toString(),
      price: asDouble(json['sale_price']) ?? asDouble(json['price']) ?? 0,
      unit: (json['unit'] ?? 'قطعة').toString(),
      stock: asDouble(json['stock_quantity']) ?? asDouble(json['stock']) ?? 0,
      taxAmount: asDouble(json['tax_amount']) ?? 0,
      productUnitId: asInt(json['product_unit_id']),
    );
  }
}

class SalesLineDraft {
  const SalesLineDraft({
    required this.productId,
    required this.quantity,
    required this.unitPrice,
    this.productName,
  });

  final int productId;
  final double quantity;
  final double unitPrice;
  final String? productName;

  Map<String, dynamic> toJson() => {
        'product_id': productId,
        'quantity': quantity,
        'unit_price': unitPrice,
        if (productName != null && productName!.trim().isNotEmpty)
          'product_name': productName!.trim(),
      };
}

class AdminInvoiceDraft {
  const AdminInvoiceDraft({
    required this.items,
    required this.paymentMethod,
    this.paidAmount,
    this.discountAmount = 0,
    this.clientName,
    this.customerId,
  });

  final List<SalesLineDraft> items;
  final String paymentMethod;
  final double? paidAmount;
  final double discountAmount;
  final String? clientName;
  final int? customerId;

  Map<String, dynamic> toJson() => {
        'items': items.map((item) => item.toJson()).toList(),
        'payment_method': paymentMethod,
        'invoice_type': 'admin',
        'source': 'admin',
        'discount_amount': discountAmount,
        if (paidAmount != null) 'paid_amount': paidAmount,
        if (clientName != null && clientName!.trim().isNotEmpty)
          'client_name': clientName!.trim(),
        if (customerId != null) 'customer_id': customerId,
      };
}

class SalesReturnDraft {
  const SalesReturnDraft({
    required this.items,
    this.originalInvoiceId,
    this.originalInvoiceNo,
    this.clientName,
    this.refundMethod = 'cash',
    this.reason,
    this.discountReverted = 0,
  });

  final List<SalesLineDraft> items;
  final int? originalInvoiceId;
  final String? originalInvoiceNo;
  final String? clientName;
  final String refundMethod;
  final String? reason;
  final double discountReverted;

  Map<String, dynamic> toJson() => {
        'items': items.map((item) => item.toJson()).toList(),
        'refund_method': refundMethod,
        'discount_reverted': discountReverted,
        if (originalInvoiceId != null) 'original_invoice_id': originalInvoiceId,
        if (originalInvoiceNo != null && originalInvoiceNo!.trim().isNotEmpty)
          'original_invoice_no': originalInvoiceNo!.trim(),
        if (clientName != null && clientName!.trim().isNotEmpty)
          'client_name': clientName!.trim(),
        if (reason != null && reason!.trim().isNotEmpty) 'reason': reason!.trim(),
      };
}

/// Sales depth beyond the invoice list: returns, holds, shift, price check, create.
abstract class SalesOpsApi {
  Future<List<SalesReturnRecord>> listReturns({String? search});
  Future<SalesReturnRecord> storeReturn(SalesReturnDraft draft);
  Future<void> voidReturn(int id);
  Future<List<HeldInvoice>> listHeld();
  Future<HeldInvoice> holdInvoice({
    required List<SalesLineDraft> items,
    required double totalAmount,
    String? clientName,
    String? referenceNote,
  });
  Future<void> deleteHeld(int id);
  Future<CashierShiftSnapshot> currentShift({bool passive = true});
  Future<List<SalesInvoice>> shiftInvoices(int shiftId);
  Future<PriceCheckResult> priceCheck(String barcode);
  Future<SalesInvoice> createInvoice(AdminInvoiceDraft draft);
}

class SalesOpsClient implements SalesOpsApi {
  SalesOpsClient({required this.http});

  SalesOpsClient.fromSession({
    required String baseUrl,
    required String token,
    required int tenantId,
    Duration timeout = const Duration(seconds: 12),
  }) : http = MuqtarenHttpClient(
          baseUrl: baseUrl,
          token: token,
          tenantId: tenantId,
          timeout: timeout,
        );

  final MuqtarenHttpClient http;

  Future<Map<String, dynamic>> _object(Object? decoded, String message) async {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(statusCode: 500, message: message);
    }
    return map;
  }

  @override
  Future<List<SalesReturnRecord>> listReturns({String? search}) async {
    final query = <String, String>{'per_page': '50'};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    final decoded = await http.getJson('/sales/returns', query: query);
    return unwrapObjectList(decoded).map(SalesReturnRecord.fromJson).toList();
  }

  @override
  Future<SalesReturnRecord> storeReturn(SalesReturnDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/sales/returns',
      jsonBody: draft.toJson(),
    );
    final map = await _object(decoded, 'Malformed sales return payload');
    return SalesReturnRecord.fromJson(map);
  }

  @override
  Future<void> voidReturn(int id) async {
    await http.sendJson('POST', '/sales/returns/$id/void');
  }

  @override
  Future<List<HeldInvoice>> listHeld() async {
    final decoded = await http.getJson('/sales/suspended');
    return unwrapObjectList(decoded).map(HeldInvoice.fromJson).toList();
  }

  @override
  Future<HeldInvoice> holdInvoice({
    required List<SalesLineDraft> items,
    required double totalAmount,
    String? clientName,
    String? referenceNote,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/sales/suspended',
      jsonBody: {
        'items': items.map((item) => item.toJson()).toList(),
        'total_amount': totalAmount,
        if (clientName != null && clientName.trim().isNotEmpty)
          'client_name': clientName.trim(),
        if (referenceNote != null && referenceNote.trim().isNotEmpty)
          'reference_note': referenceNote.trim(),
      },
    );
    final map = await _object(decoded, 'Malformed held invoice payload');
    return HeldInvoice.fromJson(map);
  }

  @override
  Future<void> deleteHeld(int id) async {
    await http.sendJson('DELETE', '/sales/suspended/$id');
  }

  @override
  Future<CashierShiftSnapshot> currentShift({bool passive = true}) async {
    final decoded = await http.getJson(
      '/sales/shifts/current',
      query: {'passive': passive ? '1' : '0'},
    );
    final map = await _object(decoded, 'Malformed shift payload');
    return CashierShiftSnapshot.fromJson(map);
  }

  @override
  Future<List<SalesInvoice>> shiftInvoices(int shiftId) async {
    final decoded = await http.getJson(
      '/sales/invoices',
      query: {'shift_id': '$shiftId', 'per_page': '50'},
    );
    return unwrapObjectList(decoded).map(SalesInvoice.fromJson).toList();
  }

  @override
  Future<PriceCheckResult> priceCheck(String barcode) async {
    final code = barcode.trim();
    final decoded = await http.getJson(
      '/sales/price-check/${Uri.encodeComponent(code)}',
    );
    final map = await _object(decoded, 'Malformed price check payload');
    return PriceCheckResult.fromJson(map);
  }

  @override
  Future<SalesInvoice> createInvoice(AdminInvoiceDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/sales/invoices',
      jsonBody: draft.toJson(),
    );
    final map = await _object(decoded, 'Malformed sales invoice payload');
    return SalesInvoice.fromJson(map);
  }
}
