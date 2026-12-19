import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class ExpenseCategoryRecord {
  const ExpenseCategoryRecord({required this.id, required this.name, this.code});

  final int id;
  final String name;
  final String? code;

  factory ExpenseCategoryRecord.fromJson(Map<String, dynamic> json) {
    return ExpenseCategoryRecord(
      id: asInt(json['id']) ?? 0,
      name: (json['name_ar'] ?? json['name'] ?? 'تصنيف').toString(),
      code: json['code']?.toString(),
    );
  }
}

class ExpenseRecord {
  const ExpenseRecord({
    required this.id,
    required this.number,
    required this.totalAmount,
    this.recipientName,
    this.categoryName,
    this.safeName,
    this.notes,
  });

  final int id;
  final String number;
  final double totalAmount;
  final String? recipientName;
  final String? categoryName;
  final String? safeName;
  final String? notes;

  factory ExpenseRecord.fromJson(Map<String, dynamic> json) {
    return ExpenseRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['expense_number'] ?? json['id'] ?? '').toString(),
      totalAmount: asDouble(json['total_amount']) ?? asDouble(json['net_amount']) ?? 0,
      recipientName: json['recipient_name']?.toString(),
      categoryName: relationText(json['category'], field: 'name_ar'),
      safeName: relationText(json['safe'], field: 'name_ar'),
      notes: json['notes']?.toString(),
    );
  }
}

class DrawerOpenLogRecord {
  const DrawerOpenLogRecord({
    required this.id,
    required this.reason,
    this.safeName,
    this.notes,
    this.openedAt,
  });

  final int id;
  final String reason;
  final String? safeName;
  final String? notes;
  final String? openedAt;

  factory DrawerOpenLogRecord.fromJson(Map<String, dynamic> json) {
    return DrawerOpenLogRecord(
      id: asInt(json['id']) ?? 0,
      reason: (json['reason'] ?? '').toString(),
      safeName: relationText(json['safe'], field: 'name_ar'),
      notes: json['reason_notes']?.toString(),
      openedAt: json['opened_at']?.toString(),
    );
  }
}

class DrawerStatus {
  const DrawerStatus({
    this.safeId,
    this.safeName,
    this.shiftId,
    this.currentBalance = 0,
    this.maxBalanceLimit = 0,
    this.excessAmount = 0,
    this.limitExceeded = false,
    this.mainVaultId,
    this.mainVaultName,
  });

  final int? safeId;
  final String? safeName;
  final int? shiftId;
  final double currentBalance;
  final double maxBalanceLimit;
  final double excessAmount;
  final bool limitExceeded;
  final int? mainVaultId;
  final String? mainVaultName;

  factory DrawerStatus.fromJson(Map<String, dynamic> json) {
    final safe = json['safe'];
    final shift = json['shift'];
    final vault = json['main_vault'];
    return DrawerStatus(
      safeId: safe is Map ? asInt(safe['id']) : asInt(json['safe_id']),
      safeName: relationText(safe, field: 'name_ar'),
      shiftId: shift is Map ? asInt(shift['id']) : null,
      currentBalance: asDouble(json['current_balance']) ?? 0,
      maxBalanceLimit: asDouble(json['max_balance_limit']) ?? 0,
      excessAmount: asDouble(json['excess_amount']) ?? 0,
      limitExceeded: asBool(json['is_limit_exceeded']),
      mainVaultId: vault is Map ? asInt(vault['id']) : null,
      mainVaultName: relationText(vault, field: 'name_ar'),
    );
  }
}

String? _blankToNull(String? value) {
  final trimmed = value?.trim();
  if (trimmed == null || trimmed.isEmpty) return null;
  return trimmed;
}

class CashDenomination {
  const CashDenomination({required this.value, required this.count});

  final double value;
  final int count;

  Map<String, dynamic> toJson() => {'value': value, 'count': count};
}

class ShiftCloseResult {
  const ShiftCloseResult({
    this.variance = 0,
    this.statusLabel,
    this.actualCash = 0,
    this.expectedCash = 0,
  });

  final double variance;
  final String? statusLabel;
  final double actualCash;
  final double expectedCash;

  factory ShiftCloseResult.fromJson(Map<String, dynamic> json) {
    return ShiftCloseResult(
      variance: asDouble(json['variance']) ?? asDouble(json['cash_variance']) ?? 0,
      statusLabel: json['status']?.toString(),
      actualCash: asDouble(json['actual_cash']) ??
          asDouble(json['actual_cash_counted']) ??
          0,
      expectedCash: asDouble(json['expected_cash']) ??
          asDouble(json['closing_balance']) ??
          0,
    );
  }
}

abstract class TreasuryDepthApi {
  Future<List<ExpenseCategoryRecord>> expenseCategories();
  Future<List<ExpenseRecord>> expenses();
  Future<ExpenseRecord> storeExpense({
    required int safeId,
    required int categoryId,
    required double netAmount,
    required String recipientName,
    String? notes,
  });
  Future<DrawerStatus> drawerStatus();
  Future<List<DrawerOpenLogRecord>> drawerLogs();
  Future<void> logDrawerOpen({
    required int safeId,
    required String reason,
    String? notes,
    int? shiftId,
  });
  Future<void> safeDrop({
    required int fromSafeId,
    required double amount,
    int? toSafeId,
    int? shiftId,
    String? notes,
  });
  Future<ShiftCloseResult> closeShift({
    required int shiftId,
    required int safeId,
    required List<CashDenomination> denominations,
    int? destinationSafeId,
    double retainFloat = 0,
    String? notes,
  });
}

class TreasuryDepthClient implements TreasuryDepthApi {
  TreasuryDepthClient({required this.http});

  TreasuryDepthClient.fromSession({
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
  Future<List<ExpenseCategoryRecord>> expenseCategories() async {
    final decoded = await http.getJson('/treasury/categories');
    final map = await _object(decoded, 'Malformed expense categories');
    final raw = map['expense_categories'];
    if (raw is! List) return const [];
    return raw
        .whereType<Map>()
        .map((row) => ExpenseCategoryRecord.fromJson(Map<String, dynamic>.from(row)))
        .toList();
  }

  @override
  Future<List<ExpenseRecord>> expenses() async {
    final decoded = await http.getJson('/treasury/expenses');
    return unwrapObjectList(decoded).map(ExpenseRecord.fromJson).toList();
  }

  @override
  Future<ExpenseRecord> storeExpense({
    required int safeId,
    required int categoryId,
    required double netAmount,
    required String recipientName,
    String? notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/treasury/expenses',
      jsonBody: {
        'safe_id': safeId,
        'category_id': categoryId,
        'net_amount': netAmount,
        'recipient_name': recipientName.trim(),
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    final map = await _object(decoded, 'Malformed expense');
    return ExpenseRecord.fromJson(map);
  }

  @override
  Future<DrawerStatus> drawerStatus() async {
    final decoded = await http.getJson('/treasury/drawer/status');
    final map = await _object(decoded, 'Malformed drawer status');
    return DrawerStatus.fromJson(map);
  }

  @override
  Future<List<DrawerOpenLogRecord>> drawerLogs() async {
    final decoded = await http.getJson('/treasury/drawer/logs');
    return unwrapObjectList(decoded).map(DrawerOpenLogRecord.fromJson).toList();
  }

  @override
  Future<void> logDrawerOpen({
    required int safeId,
    required String reason,
    String? notes,
    int? shiftId,
  }) async {
    await http.sendJson(
      'POST',
      '/treasury/drawer/open-log',
      jsonBody: {
        'safe_id': safeId,
        'reason': reason.trim(),
        'reason_notes': ?_blankToNull(notes),
        'shift_id': ?shiftId,
      },
    );
  }

  @override
  Future<void> safeDrop({
    required int fromSafeId,
    required double amount,
    int? toSafeId,
    int? shiftId,
    String? notes,
  }) async {
    await http.sendJson(
      'POST',
      '/treasury/drawer/safe-drop',
      jsonBody: {
        'from_safe_id': fromSafeId,
        'amount': amount,
        'to_safe_id': ?toSafeId,
        'shift_id': ?shiftId,
        'notes': ?_blankToNull(notes),
      },
    );
  }

  @override
  Future<ShiftCloseResult> closeShift({
    required int shiftId,
    required int safeId,
    required List<CashDenomination> denominations,
    int? destinationSafeId,
    double retainFloat = 0,
    String? notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/treasury/shifts/close-reconciliation',
      jsonBody: {
        'shift_id': shiftId,
        'safe_id': safeId,
        'denominations': denominations.map((row) => row.toJson()).toList(),
        'retain_float_amount': retainFloat,
        'destination_safe_id': ?destinationSafeId,
        'notes': ?_blankToNull(notes),
      },
    );
    final map = unwrapObject(decoded) ?? const <String, dynamic>{};
    return ShiftCloseResult.fromJson(map);
  }
}
