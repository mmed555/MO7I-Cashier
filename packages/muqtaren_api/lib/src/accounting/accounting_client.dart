import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class LedgerAccount {
  const LedgerAccount({
    required this.id,
    required this.code,
    required this.nameAr,
    required this.type,
    this.nature,
    this.balance = 0,
    this.isLeaf = true,
    this.level = 1,
  });

  final int id;
  final String code;
  final String nameAr;
  final String type;
  final String? nature;
  final double balance;
  final bool isLeaf;
  final int level;

  factory LedgerAccount.fromJson(Map<String, dynamic> json) {
    return LedgerAccount(
      id: asInt(json['id']) ?? 0,
      code: (json['code'] ?? '').toString(),
      nameAr: (json['name_ar'] ?? json['name'] ?? '').toString(),
      type: (json['type'] ?? '').toString(),
      nature: json['nature']?.toString(),
      balance: asDouble(json['current_balance']) ?? asDouble(json['balance']) ?? 0,
      isLeaf: asBool(json['is_leaf'], fallback: true),
      level: asInt(json['level']) ?? 1,
    );
  }
}

class ChartSnapshot {
  const ChartSnapshot({
    required this.accounts,
    this.assets = 0,
    this.liabilities = 0,
    this.equity = 0,
    this.revenues = 0,
    this.expenses = 0,
  });

  final List<LedgerAccount> accounts;
  final double assets;
  final double liabilities;
  final double equity;
  final double revenues;
  final double expenses;

  factory ChartSnapshot.fromJson(Map<String, dynamic> json) {
    final raw = json['accounts'];
    final accounts = <LedgerAccount>[];
    if (raw is List) {
      for (final row in raw) {
        if (row is Map) {
          accounts.add(LedgerAccount.fromJson(Map<String, dynamic>.from(row)));
        }
      }
    }
    final stats = json['stats'];
    final statsMap = stats is Map ? Map<String, dynamic>.from(stats) : const <String, dynamic>{};
    return ChartSnapshot(
      accounts: accounts,
      assets: asDouble(statsMap['total_assets']) ?? 0,
      liabilities: asDouble(statsMap['total_liabilities']) ?? 0,
      equity: asDouble(statsMap['total_equity']) ?? 0,
      revenues: asDouble(statsMap['total_revenues']) ?? 0,
      expenses: asDouble(statsMap['total_expenses']) ?? 0,
    );
  }
}

class JournalLineDraft {
  const JournalLineDraft({
    required this.accountId,
    required this.debit,
    required this.credit,
    this.description,
  });

  final int accountId;
  final double debit;
  final double credit;
  final String? description;

  Map<String, dynamic> toJson() => {
        'account_id': accountId,
        'debit': debit,
        'credit': credit,
        if (description != null && description!.trim().isNotEmpty)
          'description': description!.trim(),
      };
}

class JournalEntryRecord {
  const JournalEntryRecord({
    required this.id,
    required this.number,
    required this.entryDate,
    this.notes,
    this.status,
    this.type,
    this.totalDebit = 0,
  });

  final int id;
  final String number;
  final String entryDate;
  final String? notes;
  final String? status;
  final String? type;
  final double totalDebit;

  factory JournalEntryRecord.fromJson(Map<String, dynamic> json) {
    var debit = asDouble(json['total_debit']) ?? 0;
    final lines = json['lines'];
    if (debit == 0 && lines is List) {
      for (final line in lines) {
        if (line is Map) debit += asDouble(line['debit']) ?? 0;
      }
    }
    return JournalEntryRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['entry_number'] ?? json['id'] ?? '').toString(),
      entryDate: (json['entry_date'] ?? '').toString(),
      notes: json['notes']?.toString(),
      status: json['status']?.toString(),
      type: json['type']?.toString(),
      totalDebit: debit,
    );
  }
}

class TrialBalanceRow {
  const TrialBalanceRow({
    required this.code,
    required this.nameAr,
    this.endingDebit = 0,
    this.endingCredit = 0,
  });

  final String code;
  final String nameAr;
  final double endingDebit;
  final double endingCredit;

  factory TrialBalanceRow.fromJson(Map<String, dynamic> json) {
    return TrialBalanceRow(
      code: (json['code'] ?? '').toString(),
      nameAr: (json['name_ar'] ?? '').toString(),
      endingDebit: asDouble(json['ending_debit']) ?? 0,
      endingCredit: asDouble(json['ending_credit']) ?? 0,
    );
  }
}

class TrialBalanceReport {
  const TrialBalanceReport({
    required this.rows,
    this.totalDebit = 0,
    this.totalCredit = 0,
    this.balanced = false,
  });

  final List<TrialBalanceRow> rows;
  final double totalDebit;
  final double totalCredit;
  final bool balanced;

  factory TrialBalanceReport.fromJson(Map<String, dynamic> json) {
    final raw = json['rows'];
    final rows = <TrialBalanceRow>[];
    if (raw is List) {
      for (final row in raw) {
        if (row is Map) {
          rows.add(TrialBalanceRow.fromJson(Map<String, dynamic>.from(row)));
        }
      }
    }
    return TrialBalanceReport(
      rows: rows,
      totalDebit: asDouble(json['total_debit']) ?? 0,
      totalCredit: asDouble(json['total_credit']) ?? 0,
      balanced: asBool(json['is_balanced']),
    );
  }
}

class IncomeStatementReport {
  const IncomeStatementReport({
    this.netSales = 0,
    this.cogs = 0,
    this.grossProfit = 0,
    this.operatingExpenses = 0,
    this.netProfit = 0,
  });

  final double netSales;
  final double cogs;
  final double grossProfit;
  final double operatingExpenses;
  final double netProfit;

  factory IncomeStatementReport.fromJson(Map<String, dynamic> json) {
    return IncomeStatementReport(
      netSales: asDouble(json['net_sales']) ?? 0,
      cogs: asDouble(json['cogs']) ?? 0,
      grossProfit: asDouble(json['gross_profit']) ?? 0,
      operatingExpenses: asDouble(json['total_operating_expenses']) ?? 0,
      netProfit: asDouble(json['net_profit']) ?? 0,
    );
  }
}

class BalanceSheetReport {
  const BalanceSheetReport({
    this.totalAssets = 0,
    this.totalLiabilities = 0,
    this.totalEquity = 0,
    this.netProfit = 0,
    this.balanced = false,
  });

  final double totalAssets;
  final double totalLiabilities;
  final double totalEquity;
  final double netProfit;
  final bool balanced;

  factory BalanceSheetReport.fromJson(Map<String, dynamic> json) {
    return BalanceSheetReport(
      totalAssets: asDouble(json['total_assets']) ?? 0,
      totalLiabilities: asDouble(json['total_liabilities']) ?? 0,
      totalEquity: asDouble(json['total_equity']) ?? 0,
      netProfit: asDouble(json['current_period_net_profit']) ?? 0,
      balanced: asBool(json['is_balanced']),
    );
  }
}

abstract class AccountingApi {
  Future<ChartSnapshot> chart({String? search});
  Future<LedgerAccount> storeAccount({
    required int parentId,
    required String code,
    required String nameAr,
  });
  Future<List<JournalEntryRecord>> journal({String? search});
  Future<JournalEntryRecord> storeJournal({
    required String entryDate,
    required String notes,
    required List<JournalLineDraft> lines,
  });
  Future<TrialBalanceReport> trialBalance();
  Future<IncomeStatementReport> incomeStatement();
  Future<BalanceSheetReport> balanceSheet();
}

class AccountingClient implements AccountingApi {
  AccountingClient({required this.http});

  AccountingClient.fromSession({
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
  Future<ChartSnapshot> chart({String? search}) async {
    final query = <String, String>{};
    if (search != null && search.trim().isNotEmpty) query['search'] = search.trim();
    final decoded = await http.getJson(
      '/accounting/chart-of-accounts',
      query: query.isEmpty ? null : query,
    );
    final map = await _object(decoded, 'Malformed chart of accounts');
    return ChartSnapshot.fromJson(map);
  }

  @override
  Future<LedgerAccount> storeAccount({
    required int parentId,
    required String code,
    required String nameAr,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/accounting/chart-of-accounts',
      jsonBody: {
        'parent_id': parentId,
        'code': code.trim(),
        'name_ar': nameAr.trim(),
      },
    );
    final map = await _object(decoded, 'Malformed ledger account');
    return LedgerAccount.fromJson(map);
  }

  @override
  Future<List<JournalEntryRecord>> journal({String? search}) async {
    final query = <String, String>{'per_page': '50'};
    if (search != null && search.trim().isNotEmpty) query['search'] = search.trim();
    final decoded = await http.getJson('/accounting/journal-entries', query: query);
    return unwrapObjectList(decoded).map(JournalEntryRecord.fromJson).toList();
  }

  @override
  Future<JournalEntryRecord> storeJournal({
    required String entryDate,
    required String notes,
    required List<JournalLineDraft> lines,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/accounting/journal-entries',
      jsonBody: {
        'entry_date': entryDate,
        'notes': notes.trim(),
        'lines': lines.map((line) => line.toJson()).toList(),
      },
    );
    final map = await _object(decoded, 'Malformed journal entry');
    return JournalEntryRecord.fromJson(map);
  }

  @override
  Future<TrialBalanceReport> trialBalance() async {
    final decoded = await http.getJson('/accounting/trial-balance');
    final map = await _object(decoded, 'Malformed trial balance');
    return TrialBalanceReport.fromJson(map);
  }

  @override
  Future<IncomeStatementReport> incomeStatement() async {
    final decoded = await http.getJson('/accounting/income-statement');
    final map = await _object(decoded, 'Malformed income statement');
    return IncomeStatementReport.fromJson(map);
  }

  @override
  Future<BalanceSheetReport> balanceSheet() async {
    final decoded = await http.getJson('/accounting/balance-sheet');
    final map = await _object(decoded, 'Malformed balance sheet');
    return BalanceSheetReport.fromJson(map);
  }
}
