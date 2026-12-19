import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class SupplierRecord {
  const SupplierRecord({
    required this.id,
    required this.name,
    this.code,
    this.phone,
    this.currentBalance = 0,
    this.status = 'active',
  });

  final int id;
  final String name;
  final String? code;
  final String? phone;
  final double currentBalance;
  final String status;

  factory SupplierRecord.fromJson(Map<String, dynamic> json) {
    return SupplierRecord(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'مورد').toString(),
      code: json['code']?.toString(),
      phone: json['phone']?.toString(),
      currentBalance: asDouble(json['current_balance']) ?? 0,
      status: (json['status'] ?? 'active').toString(),
    );
  }
}

class PurchaseLineDraft {
  const PurchaseLineDraft({
    required this.productId,
    required this.quantity,
    required this.unitPrice,
    this.unitName,
  });

  final int productId;
  final double quantity;
  final double unitPrice;
  final String? unitName;

  Map<String, dynamic> toJson() => {
        'product_id': productId,
        'quantity': quantity,
        'unit_price': unitPrice,
        if (unitName != null && unitName!.trim().isNotEmpty)
          'unit_name': unitName!.trim(),
      };
}

class PurchaseInvoiceRecord {
  const PurchaseInvoiceRecord({
    required this.id,
    required this.number,
    required this.total,
    this.supplierName,
    this.paymentStatus,
    this.invoiceDate,
  });

  final int id;
  final String number;
  final double total;
  final String? supplierName;
  final String? paymentStatus;
  final String? invoiceDate;

  factory PurchaseInvoiceRecord.fromJson(Map<String, dynamic> json) {
    return PurchaseInvoiceRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['invoice_number'] ?? json['id'] ?? '').toString(),
      total: asDouble(json['total_amount']) ??
          asDouble(json['net_amount']) ??
          asDouble(json['grand_total']) ??
          0,
      supplierName: relationText(json['supplier']),
      paymentStatus: json['payment_status']?.toString(),
      invoiceDate: json['invoice_date']?.toString(),
    );
  }
}

class PurchaseReturnRecord {
  const PurchaseReturnRecord({
    required this.id,
    required this.number,
    required this.total,
    this.supplierName,
    this.refundMethod,
  });

  final int id;
  final String number;
  final double total;
  final String? supplierName;
  final String? refundMethod;

  factory PurchaseReturnRecord.fromJson(Map<String, dynamic> json) {
    return PurchaseReturnRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['return_number'] ?? json['id'] ?? '').toString(),
      total: asDouble(json['total_amount']) ?? asDouble(json['net_amount']) ?? 0,
      supplierName: relationText(json['supplier']),
      refundMethod: json['refund_method']?.toString(),
    );
  }
}

class SupplierPaymentRecord {
  const SupplierPaymentRecord({
    required this.id,
    required this.number,
    required this.amount,
    this.supplierName,
    this.paymentDate,
    this.method,
  });

  final int id;
  final String number;
  final double amount;
  final String? supplierName;
  final String? paymentDate;
  final String? method;

  factory SupplierPaymentRecord.fromJson(Map<String, dynamic> json) {
    return SupplierPaymentRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['payment_number'] ?? json['id'] ?? '').toString(),
      amount: asDouble(json['amount']) ?? 0,
      supplierName: relationText(json['supplier']),
      paymentDate: json['payment_date']?.toString(),
      method: json['payment_method']?.toString(),
    );
  }
}

abstract class PurchasesApi {
  Future<List<SupplierRecord>> suppliers({String? search});
  Future<SupplierRecord> storeSupplier({
    required String name,
    String? phone,
    double openingBalance = 0,
  });
  Future<List<PurchaseInvoiceRecord>> invoices({String? search});
  Future<PurchaseInvoiceRecord> storeInvoice({
    required int supplierId,
    required int warehouseId,
    required String invoiceDate,
    required List<PurchaseLineDraft> items,
    int? safeId,
    double paidAmount = 0,
    String paymentMethod = 'cash',
  });
  Future<List<PurchaseReturnRecord>> returns();
  Future<PurchaseReturnRecord> storeReturn({
    required int supplierId,
    required int warehouseId,
    required String returnDate,
    required String refundMethod,
    required List<PurchaseLineDraft> items,
    int? safeId,
    int? purchaseInvoiceId,
  });
  Future<List<SupplierPaymentRecord>> payments();
  Future<SupplierPaymentRecord> storePayment({
    required int supplierId,
    required int safeId,
    required double amount,
    required String paymentDate,
    String paymentMethod = 'cash',
  });
}

class PurchasesClient implements PurchasesApi {
  PurchasesClient({required this.http});

  PurchasesClient.fromSession({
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
  Future<List<SupplierRecord>> suppliers({String? search}) async {
    final query = <String, String>{};
    if (search != null && search.trim().isNotEmpty) query['search'] = search.trim();
    final decoded = await http.getJson('/suppliers', query: query.isEmpty ? null : query);
    return unwrapObjectList(decoded).map(SupplierRecord.fromJson).toList();
  }

  @override
  Future<SupplierRecord> storeSupplier({
    required String name,
    String? phone,
    double openingBalance = 0,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/suppliers',
      jsonBody: {
        'name': name.trim(),
        if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        'opening_balance': openingBalance,
        'balance_type': 'credit',
      },
    );
    final map = await _object(decoded, 'Malformed supplier');
    return SupplierRecord.fromJson(map);
  }

  @override
  Future<List<PurchaseInvoiceRecord>> invoices({String? search}) async {
    final query = <String, String>{'per_page': '50'};
    if (search != null && search.trim().isNotEmpty) query['search'] = search.trim();
    final decoded = await http.getJson('/purchases/invoices', query: query);
    return unwrapObjectList(decoded).map(PurchaseInvoiceRecord.fromJson).toList();
  }

  @override
  Future<PurchaseInvoiceRecord> storeInvoice({
    required int supplierId,
    required int warehouseId,
    required String invoiceDate,
    required List<PurchaseLineDraft> items,
    int? safeId,
    double paidAmount = 0,
    String paymentMethod = 'cash',
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/purchases/invoices',
      jsonBody: {
        'supplier_id': supplierId,
        'warehouse_id': warehouseId,
        'invoice_date': invoiceDate,
        'paid_amount': paidAmount,
        'payment_method': paymentMethod,
        'safe_id': ?safeId,
        'items': items.map((item) => item.toJson()).toList(),
      },
    );
    final map = await _object(decoded, 'Malformed purchase invoice');
    return PurchaseInvoiceRecord.fromJson(map);
  }

  @override
  Future<List<PurchaseReturnRecord>> returns() async {
    final decoded = await http.getJson('/purchases/returns');
    return unwrapObjectList(decoded).map(PurchaseReturnRecord.fromJson).toList();
  }

  @override
  Future<PurchaseReturnRecord> storeReturn({
    required int supplierId,
    required int warehouseId,
    required String returnDate,
    required String refundMethod,
    required List<PurchaseLineDraft> items,
    int? safeId,
    int? purchaseInvoiceId,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/purchases/returns',
      jsonBody: {
        'supplier_id': supplierId,
        'warehouse_id': warehouseId,
        'return_date': returnDate,
        'refund_method': refundMethod,
        'safe_id': ?safeId,
        'purchase_invoice_id': ?purchaseInvoiceId,
        'items': items.map((item) => item.toJson()).toList(),
      },
    );
    final map = await _object(decoded, 'Malformed purchase return');
    return PurchaseReturnRecord.fromJson(map);
  }

  @override
  Future<List<SupplierPaymentRecord>> payments() async {
    final decoded = await http.getJson('/purchases/payments');
    return unwrapObjectList(decoded).map(SupplierPaymentRecord.fromJson).toList();
  }

  @override
  Future<SupplierPaymentRecord> storePayment({
    required int supplierId,
    required int safeId,
    required double amount,
    required String paymentDate,
    String paymentMethod = 'cash',
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/purchases/payments',
      jsonBody: {
        'supplier_id': supplierId,
        'safe_id': safeId,
        'amount': amount,
        'payment_date': paymentDate,
        'payment_method': paymentMethod,
      },
    );
    final map = await _object(decoded, 'Malformed supplier payment');
    return SupplierPaymentRecord.fromJson(map);
  }
}
