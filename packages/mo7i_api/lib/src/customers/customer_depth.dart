import '../json_helpers.dart';
import 'customer.dart';

/// Body for `POST /api/customers` and `PUT /api/customers/{id}`.
class CustomerDraft {
  const CustomerDraft({
    required this.name,
    required this.phone1,
    this.phone2,
    this.address,
    this.notes,
    this.creditLimit,
    this.openingBalance,
    this.balanceType = 'debit',
  });

  final String name;
  final String phone1;
  final String? phone2;
  final String? address;
  final String? notes;
  final double? creditLimit;
  final double? openingBalance;
  final String balanceType;

  Map<String, Object?> toCreateJson() {
    return {
      'name': name.trim(),
      'phone_1': phone1.trim(),
      if (phone2 != null && phone2!.trim().isNotEmpty)
        'phone_2': phone2!.trim(),
      if (address != null) 'address': address,
      if (notes != null) 'notes': notes,
      if (creditLimit != null) 'credit_limit': creditLimit,
      if (openingBalance != null) 'opening_balance': openingBalance,
      'balance_type': balanceType,
    };
  }

  Map<String, Object?> toUpdateJson() {
    return {
      'name': name.trim(),
      'phone_1': phone1.trim(),
      if (phone2 != null) 'phone_2': phone2,
      if (address != null) 'address': address,
      if (notes != null) 'notes': notes,
      if (creditLimit != null) 'credit_limit': creditLimit,
    };
  }
}

class CustomerLedgerEntry {
  const CustomerLedgerEntry({
    required this.id,
    required this.date,
    required this.docNo,
    required this.type,
    required this.typeKey,
    required this.description,
    required this.debit,
    required this.credit,
    required this.runningBalance,
  });

  final String id;
  final String date;
  final String docNo;
  final String type;
  final String typeKey;
  final String description;
  final double debit;
  final double credit;
  final double runningBalance;

  factory CustomerLedgerEntry.fromJson(Map<String, dynamic> json) {
    return CustomerLedgerEntry(
      id: (json['id'] ?? '').toString(),
      date: (json['date'] ?? '').toString(),
      docNo: (json['doc_no'] ?? json['docNo'] ?? '').toString(),
      type: (json['type'] ?? '').toString(),
      typeKey: (json['type_key'] ?? json['typeKey'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      debit: asDouble(json['debit']) ?? 0,
      credit: asDouble(json['credit']) ?? 0,
      runningBalance:
          asDouble(json['running_balance']) ??
          asDouble(json['runningBalance']) ??
          0,
    );
  }
}

class CustomerStatement {
  const CustomerStatement({
    this.customer,
    this.openingBalance = 0,
    this.totalDebit = 0,
    this.totalCredit = 0,
    this.currentBalance = 0,
    this.ledger = const [],
  });

  final Customer? customer;
  final double openingBalance;
  final double totalDebit;
  final double totalCredit;
  final double currentBalance;
  final List<CustomerLedgerEntry> ledger;

  factory CustomerStatement.fromJson(Map<String, dynamic> json) {
    final summary = jsonMap(json['summary']);
    final rawCustomer = json['customer'];
    final ledger = <CustomerLedgerEntry>[];
    final rows = json['ledger'];
    if (rows is List) {
      for (final row in rows) {
        if (row is Map) {
          ledger.add(CustomerLedgerEntry.fromJson(jsonMap(row)));
        }
      }
    }
    return CustomerStatement(
      customer: rawCustomer is Map
          ? Customer.fromJson(jsonMap(rawCustomer))
          : null,
      openingBalance: asDouble(summary['opening_balance']) ?? 0,
      totalDebit: asDouble(summary['total_debit']) ?? 0,
      totalCredit: asDouble(summary['total_credit']) ?? 0,
      currentBalance: asDouble(summary['current_balance']) ?? 0,
      ledger: ledger,
    );
  }
}

class CustomerCollectionResult {
  const CustomerCollectionResult({required this.newBalance, this.message});

  final double newBalance;
  final String? message;
}

class CustomerDues {
  const CustomerDues({
    this.todayDay = 0,
    this.todayDate = '',
    this.dueToday = const [],
    this.overdue = const [],
    this.dueTodayAmount = 0,
    this.overdueAmount = 0,
    this.allMonthlyAmount = 0,
  });

  final int todayDay;
  final String todayDate;
  final List<Customer> dueToday;
  final List<Customer> overdue;
  final double dueTodayAmount;
  final double overdueAmount;
  final double allMonthlyAmount;
}

class CustomerDormant {
  const CustomerDormant({
    required this.days,
    required this.count,
    required this.customers,
  });

  final int days;
  final int count;
  final List<Customer> customers;
}

List<Customer> customersFrom(Object? raw) {
  if (raw is! List) return const [];
  final out = <Customer>[];
  for (final row in raw) {
    if (row is Map) out.add(Customer.fromJson(jsonMap(row)));
  }
  return out;
}
