import '../json_helpers.dart';

/// Live merchant dashboard strip from `GET /api/reports/dashboard-summary`.
class DashboardSummary {
  const DashboardSummary({
    this.todaySalesTotal = 0,
    this.todayInvoicesCount = 0,
    this.treasuryBalance = 0,
    this.lowStockCount = 0,
    this.recentInvoices = const [],
    this.lowStockItems = const [],
  });

  final double todaySalesTotal;
  final int todayInvoicesCount;
  final double treasuryBalance;
  final int lowStockCount;
  final List<DashboardRecentInvoice> recentInvoices;
  final List<DashboardLowStockItem> lowStockItems;

  factory DashboardSummary.fromJson(Map<String, dynamic> json) {
    final recent = <DashboardRecentInvoice>[];
    final rawRecent = json['recent_invoices'] ?? json['recentInvoices'];
    if (rawRecent is List) {
      for (final row in rawRecent) {
        if (row is Map) {
          recent.add(
            DashboardRecentInvoice.fromJson(Map<String, dynamic>.from(row)),
          );
        }
      }
    }

    final lowStock = <DashboardLowStockItem>[];
    final rawLow = json['low_stock_items'] ?? json['lowStockItems'];
    if (rawLow is List) {
      for (final row in rawLow) {
        if (row is Map) {
          lowStock.add(
            DashboardLowStockItem.fromJson(Map<String, dynamic>.from(row)),
          );
        }
      }
    }

    return DashboardSummary(
      todaySalesTotal: asDouble(json['today_sales_total']) ??
          asDouble(json['todaySalesTotal']) ??
          0,
      todayInvoicesCount: asInt(json['today_invoices_count']) ??
          asInt(json['todayInvoicesCount']) ??
          0,
      treasuryBalance: asDouble(json['treasury_balance']) ??
          asDouble(json['treasuryBalance']) ??
          0,
      lowStockCount: asInt(json['low_stock_count']) ??
          asInt(json['lowStockCount']) ??
          0,
      recentInvoices: recent,
      lowStockItems: lowStock,
    );
  }
}

class DashboardRecentInvoice {
  const DashboardRecentInvoice({
    required this.id,
    required this.invoiceNumber,
    required this.totalAmount,
    this.createdAt,
    this.cashierName,
  });

  final int id;
  final String invoiceNumber;
  final double totalAmount;
  final String? createdAt;
  final String? cashierName;

  factory DashboardRecentInvoice.fromJson(Map<String, dynamic> json) {
    return DashboardRecentInvoice(
      id: asInt(json['id']) ?? 0,
      invoiceNumber: (json['invoice_number'] ??
              json['invoiceNumber'] ??
              json['invoice_no'] ??
              '')
          .toString(),
      totalAmount: asDouble(json['total_amount']) ??
          asDouble(json['totalAmount']) ??
          asDouble(json['total_net']) ??
          0,
      createdAt: (json['created_at'] ?? json['createdAt'])?.toString(),
      cashierName: (json['cashier_name'] ?? json['cashierName'])?.toString(),
    );
  }
}

class DashboardLowStockItem {
  const DashboardLowStockItem({
    required this.id,
    required this.name,
    required this.stockQuantity,
    this.minStockLevel,
  });

  final int id;
  final String name;
  final double stockQuantity;
  final double? minStockLevel;

  factory DashboardLowStockItem.fromJson(Map<String, dynamic> json) {
    return DashboardLowStockItem(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'منتج').toString(),
      stockQuantity: asDouble(json['stock_quantity']) ??
          asDouble(json['stockQuantity']) ??
          0,
      minStockLevel: asDouble(json['min_stock_level']) ??
          asDouble(json['minStockLevel']),
    );
  }
}
