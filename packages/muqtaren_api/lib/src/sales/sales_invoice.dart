import '../json_helpers.dart';

/// Line item on a sales invoice (`items[]`).
class SalesInvoiceItem {
  const SalesInvoiceItem({
    this.id,
    required this.productName,
    required this.quantity,
    required this.unitPrice,
    required this.totalPrice,
    this.unitName,
    this.productId,
  });

  final int? id;
  final int? productId;
  final String productName;
  final String? unitName;
  final double quantity;
  final double unitPrice;
  final double totalPrice;

  factory SalesInvoiceItem.fromJson(Map<String, dynamic> json) {
    return SalesInvoiceItem(
      id: asInt(json['id']),
      productId: asInt(json['product_id']) ?? asInt(json['productId']),
      productName: (json['product_name'] ??
              json['productName'] ??
              json['name'] ??
              'منتج')
          .toString(),
      unitName: (json['unit_name'] ?? json['unitName'] ?? json['unit'])
          ?.toString(),
      quantity: asDouble(json['quantity']) ?? 0,
      unitPrice: asDouble(json['unit_price']) ??
          asDouble(json['unitPrice']) ??
          0,
      totalPrice: asDouble(json['total_price']) ??
          asDouble(json['totalPrice']) ??
          asDouble(json['total']) ??
          0,
    );
  }
}

/// Tenant sales invoice from `GET /api/sales/invoices` / `{id}`.
class SalesInvoice {
  const SalesInvoice({
    required this.id,
    required this.invoiceNo,
    required this.status,
    required this.paymentMethod,
    required this.totalNet,
    required this.items,
    this.clientName,
    this.clientPhone,
    this.cashierName,
    this.invoiceType,
    this.source,
    this.subtotal = 0,
    this.discountAmount = 0,
    this.taxAmount = 0,
    this.deliveryFee = 0,
    this.paidAmount = 0,
    this.remainingAmount = 0,
    this.createdAt,
    this.notes,
  });

  final int id;
  final String invoiceNo;
  final String status;
  final String paymentMethod;
  final String? invoiceType;
  final String? source;
  final String? clientName;
  final String? clientPhone;
  final String? cashierName;
  final double subtotal;
  final double discountAmount;
  final double taxAmount;
  final double deliveryFee;
  final double totalNet;
  final double paidAmount;
  final double remainingAmount;
  final String? createdAt;
  final String? notes;
  final List<SalesInvoiceItem> items;

  bool get isVoided => status == 'voided';

  /// Website / public storefront orders (see PublicStorefrontController).
  bool get isStorefrontOrder {
    final src = (source ?? '').toLowerCase();
    if (src == 'website' || src == 'storefront' || src == 'web') {
      return true;
    }
    if (invoiceNo.toUpperCase().startsWith('WEB-')) return true;
    final type = (invoiceType ?? '').toLowerCase();
    return type == 'delivery' || type == 'storefront';
  }

  factory SalesInvoice.fromJson(Map<String, dynamic> json) {
    final items = <SalesInvoiceItem>[];
    final rawItems = json['items'];
    if (rawItems is List) {
      for (final item in rawItems) {
        if (item is Map<String, dynamic>) {
          items.add(SalesInvoiceItem.fromJson(item));
        } else if (item is Map) {
          items.add(
            SalesInvoiceItem.fromJson(Map<String, dynamic>.from(item)),
          );
        }
      }
    }

    String? cashierName;
    final cashier = json['cashier'];
    if (cashier is Map) {
      cashierName = cashier['name']?.toString();
    }
    cashierName ??= json['cashier_name']?.toString();

    return SalesInvoice(
      id: asInt(json['id']) ?? 0,
      invoiceNo: (json['invoice_no'] ?? json['invoiceNo'] ?? json['id'] ?? '')
          .toString(),
      status: (json['status'] ?? 'completed').toString(),
      paymentMethod:
          (json['payment_method'] ?? json['paymentMethod'] ?? 'cash')
              .toString(),
      invoiceType:
          (json['invoice_type'] ?? json['invoiceType'])?.toString(),
      source: (json['source'] ?? json['order_source'] ?? json['orderSource'])
          ?.toString(),
      clientName:
          (json['client_name'] ?? json['customer_name'] ?? json['clientName'])
              ?.toString(),
      clientPhone:
          (json['client_phone'] ?? json['customer_phone'] ?? json['clientPhone'])
              ?.toString(),
      cashierName: cashierName,
      subtotal: asDouble(json['subtotal']) ?? 0,
      discountAmount: asDouble(json['discount_amount']) ??
          asDouble(json['discountAmount']) ??
          0,
      taxAmount:
          asDouble(json['tax_amount']) ?? asDouble(json['taxAmount']) ?? 0,
      deliveryFee: asDouble(json['delivery_fee']) ??
          asDouble(json['deliveryFee']) ??
          0,
      totalNet: asDouble(json['total_net']) ??
          asDouble(json['totalNet']) ??
          asDouble(json['total_amount']) ??
          asDouble(json['grand_total']) ??
          0,
      paidAmount:
          asDouble(json['paid_amount']) ?? asDouble(json['paidAmount']) ?? 0,
      remainingAmount: asDouble(json['remaining_amount']) ??
          asDouble(json['remainingAmount']) ??
          0,
      createdAt: json['created_at']?.toString() ?? json['createdAt']?.toString(),
      notes: json['notes']?.toString(),
      items: items,
    );
  }
}
