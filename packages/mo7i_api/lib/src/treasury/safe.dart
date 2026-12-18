import '../json_helpers.dart';

/// Safe / cash drawer from treasury APIs.
class TreasurySafe {
  const TreasurySafe({
    required this.id,
    required this.code,
    required this.nameAr,
    required this.type,
    required this.currentBalance,
    this.nameEn,
    this.status = 'active',
    this.currencyCode,
    this.custodianName,
    this.transactionsCount,
  });

  final int id;
  final String code;
  final String nameAr;
  final String? nameEn;
  final String type;
  final String status;
  final double currentBalance;
  final String? currencyCode;
  final String? custodianName;
  final int? transactionsCount;

  String get displayName =>
      nameAr.isNotEmpty ? nameAr : (nameEn ?? code);

  bool get isActive => status == 'active';

  factory TreasurySafe.fromJson(Map<String, dynamic> json) {
    String? custodianName;
    final custodian = json['custodian'];
    if (custodian is Map) {
      custodianName = custodian['name']?.toString();
    }

    final nameAr = (json['name_ar'] ??
            json['nameAr'] ??
            json['name'] ??
            '')
        .toString();

    return TreasurySafe(
      id: asInt(json['id']) ?? 0,
      code: (json['code'] ?? '').toString(),
      nameAr: nameAr,
      nameEn: (json['name_en'] ?? json['nameEn'])?.toString(),
      type: (json['type'] ?? 'main_safe').toString(),
      status: (json['status'] ?? 'active').toString(),
      currentBalance: asDouble(json['current_balance']) ??
          asDouble(json['currentBalance']) ??
          0,
      currencyCode:
          (json['currency_code'] ?? json['currencyCode'])?.toString(),
      custodianName: custodianName,
      transactionsCount: asInt(json['transactions_count']) ??
          asInt(json['transactionsCount']),
    );
  }
}

/// Liquidity summary from `GET /api/treasury/dashboard`.
class TreasurySummary {
  const TreasurySummary({
    this.cashInDrawers = 0,
    this.cashInVaults = 0,
    this.bankBalances = 0,
    this.walletBalances = 0,
    this.pettyCash = 0,
    this.totalLiquidity = 0,
    this.todayExpenses = 0,
    this.pendingTransfersCount = 0,
  });

  final double cashInDrawers;
  final double cashInVaults;
  final double bankBalances;
  final double walletBalances;
  final double pettyCash;
  final double totalLiquidity;
  final double todayExpenses;
  final int pendingTransfersCount;

  factory TreasurySummary.fromJson(Map<String, dynamic> json) {
    return TreasurySummary(
      cashInDrawers: asDouble(json['cash_in_drawers']) ??
          asDouble(json['cashInDrawers']) ??
          0,
      cashInVaults: asDouble(json['cash_in_vaults']) ??
          asDouble(json['cashInVaults']) ??
          0,
      bankBalances: asDouble(json['bank_balances']) ??
          asDouble(json['bankBalances']) ??
          0,
      walletBalances: asDouble(json['wallet_balances']) ??
          asDouble(json['walletBalances']) ??
          0,
      pettyCash:
          asDouble(json['petty_cash']) ?? asDouble(json['pettyCash']) ?? 0,
      totalLiquidity: asDouble(json['total_liquidity']) ??
          asDouble(json['totalLiquidity']) ??
          0,
      todayExpenses: asDouble(json['today_expenses']) ??
          asDouble(json['todayExpenses']) ??
          0,
      pendingTransfersCount: asInt(json['pending_transfers_count']) ??
          asInt(json['pendingTransfersCount']) ??
          0,
    );
  }
}

class TreasuryDashboard {
  const TreasuryDashboard({
    required this.summary,
    required this.safes,
  });

  final TreasurySummary summary;
  final List<TreasurySafe> safes;
}
