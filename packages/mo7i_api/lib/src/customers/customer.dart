import '../json_helpers.dart';

/// Tenant customer from `GET /api/customers` / `{id}`.
class Customer {
  const Customer({
    required this.id,
    required this.name,
    required this.phone1,
    required this.currentBalance,
    this.code,
    this.phone2,
    this.address,
    this.creditLimit,
    this.creditStatus,
    this.nationalId,
    this.isActive = true,
    this.notes,
    this.salesInvoicesCount = 0,
  });

  final int id;
  final String name;
  final String? code;
  final String phone1;
  final String? phone2;
  final String? address;
  final double currentBalance;
  final double? creditLimit;
  final String? creditStatus;
  final String? nationalId;
  final bool isActive;
  final String? notes;

  /// `withCount('salesInvoices')` on dormant analytics.
  final int salesInvoicesCount;

  String get primaryPhone => phone1.isNotEmpty ? phone1 : (phone2 ?? '');

  factory Customer.fromJson(Map<String, dynamic> json) {
    return Customer(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'عميل').toString(),
      code: json['code']?.toString(),
      phone1: (json['phone_1'] ?? json['phone1'] ?? json['phone'] ?? '')
          .toString(),
      phone2: (json['phone_2'] ?? json['phone2'])?.toString(),
      address: json['address']?.toString(),
      currentBalance: asDouble(json['current_balance']) ??
          asDouble(json['currentBalance']) ??
          0,
      creditLimit: asDouble(json['credit_limit']) ??
          asDouble(json['creditLimit']),
      creditStatus:
          (json['credit_status'] ?? json['creditStatus'])?.toString(),
      nationalId:
          (json['national_id'] ?? json['nationalId'])?.toString(),
      isActive: json['is_active'] != false && json['isActive'] != false,
      notes: json['notes']?.toString(),
      salesInvoicesCount: asInt(json['sales_invoices_count']) ??
          asInt(json['salesInvoicesCount']) ??
          0,
    );
  }
}

/// Optional KPI strip from customers index.
class CustomerKpis {
  const CustomerKpis({
    this.totalCustomers = 0,
    this.totalDebit = 0,
    this.totalCredit = 0,
    this.dueTodayCount = 0,
    this.overdueCount = 0,
  });

  final int totalCustomers;
  final double totalDebit;
  final double totalCredit;
  final int dueTodayCount;
  final int overdueCount;

  factory CustomerKpis.fromJson(Map<String, dynamic> json) {
    return CustomerKpis(
      totalCustomers: asInt(json['total_customers']) ??
          asInt(json['totalCustomers']) ??
          0,
      totalDebit: asDouble(json['total_debit']) ??
          asDouble(json['totalDebit']) ??
          0,
      totalCredit: asDouble(json['total_credit']) ??
          asDouble(json['totalCredit']) ??
          0,
      dueTodayCount: asInt(json['due_today_count']) ??
          asInt(json['dueTodayCount']) ??
          0,
      overdueCount: asInt(json['overdue_count']) ??
          asInt(json['overdueCount']) ??
          0,
    );
  }
}
