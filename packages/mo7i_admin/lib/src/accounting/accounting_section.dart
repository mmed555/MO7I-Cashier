import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';

class AccountingSection extends StatefulWidget {
  const AccountingSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.api,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final AccountingApi? api;

  @override
  State<AccountingSection> createState() => _AccountingSectionState();
}

class _AccountingSectionState extends State<AccountingSection> {
  late final AccountingApi _api;

  @override
  void initState() {
    super.initState();
    _api = widget.api ??
        AccountingClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: DefaultTabController(
        length: 3,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'دليل الحسابات'),
                Tab(text: 'اليومية'),
                Tab(text: 'القوائم'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  _ChartPage(api: _api),
                  _JournalPage(api: _api),
                  _StatementsPage(api: _api),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ChartPage extends StatefulWidget {
  const _ChartPage({required this.api});
  final AccountingApi api;
  @override
  State<_ChartPage> createState() => _ChartPageState();
}

class _ChartPageState extends State<_ChartPage> {
  final _parent = TextEditingController();
  final _code = TextEditingController();
  final _name = TextEditingController();
  ChartSnapshot _chart = const ChartSnapshot(accounts: []);
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _parent.dispose();
    _code.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final chart = await widget.api.chart();
      if (!mounted) return;
      setState(() {
        _chart = chart;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failure = explainAdminError(error);
      });
    }
  }

  Future<void> _save() async {
    final parentId = int.tryParse(_parent.text.trim());
    if (parentId == null || _code.text.trim().isEmpty || _name.text.trim().isEmpty) {
      showAdminMessage(context, 'أدخل الحساب الأب والرمز والاسم');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.storeAccount(
        parentId: parentId,
        code: _code.text,
        nameAr: _name.text,
      );
      await _load();
    }, 'تم إنشاء الحساب');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Text(
            'أصول ${formatMoney(_chart.assets)} · خصوم ${formatMoney(_chart.liabilities)} · إيراد ${formatMoney(_chart.revenues)}',
            style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w700),
          ),
        ),
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 8, 16, 0),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SizedBox(width: 100, child: TextField(controller: _parent, decoration: const InputDecoration(labelText: 'أب'))),
              SizedBox(width: 100, child: TextField(controller: _code, decoration: const InputDecoration(labelText: 'رمز'))),
              SizedBox(width: 180, child: TextField(controller: _name, decoration: const InputDecoration(labelText: 'الاسم'))),
              FilledButton(onPressed: _save, child: const Text('حساب فرعي')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _chart.accounts.isEmpty,
            emptyTitle: 'دليل الحسابات فارغ',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _chart.accounts.length,
              itemBuilder: (context, index) {
                final row = _chart.accounts[index];
                return FinanceCard(
                  title: '${row.code} ${row.nameAr}',
                  subtitle: row.type,
                  trailing: formatMoney(row.balance),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _JournalPage extends StatefulWidget {
  const _JournalPage({required this.api});
  final AccountingApi api;
  @override
  State<_JournalPage> createState() => _JournalPageState();
}

class _JournalPageState extends State<_JournalPage> {
  final _debitAccount = TextEditingController();
  final _creditAccount = TextEditingController();
  final _amount = TextEditingController();
  final _notes = TextEditingController();
  List<JournalEntryRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _debitAccount.dispose();
    _creditAccount.dispose();
    _amount.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.journal();
      if (!mounted) return;
      setState(() {
        _rows = rows;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failure = explainAdminError(error);
      });
    }
  }

  Future<void> _save() async {
    final debitId = int.tryParse(_debitAccount.text.trim());
    final creditId = int.tryParse(_creditAccount.text.trim());
    final amount = double.tryParse(_amount.text.trim());
    if (debitId == null || creditId == null || amount == null || _notes.text.trim().isEmpty) {
      showAdminMessage(context, 'القيد يحتاج حسابين ومبلغاً وبياناً');
      return;
    }
    final today = DateTime.now().toIso8601String().split('T').first;
    await submitFinance(context, () async {
      await widget.api.storeJournal(
        entryDate: today,
        notes: _notes.text,
        lines: [
          JournalLineDraft(accountId: debitId, debit: amount, credit: 0),
          JournalLineDraft(accountId: creditId, debit: 0, credit: amount),
        ],
      );
      await _load();
    }, 'تم ترحيل القيد');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SizedBox(width: 100, child: TextField(controller: _debitAccount, decoration: const InputDecoration(labelText: 'مدين'))),
              SizedBox(width: 100, child: TextField(controller: _creditAccount, decoration: const InputDecoration(labelText: 'دائن'))),
              SizedBox(width: 100, child: TextField(controller: _amount, decoration: const InputDecoration(labelText: 'المبلغ'))),
              SizedBox(width: 180, child: TextField(controller: _notes, decoration: const InputDecoration(labelText: 'البيان'))),
              FilledButton(onPressed: _save, child: const Text('قيد')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا قيود',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.number,
                  subtitle: '${row.entryDate} · ${row.notes ?? ''}',
                  trailing: formatMoney(row.totalDebit),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _StatementsPage extends StatefulWidget {
  const _StatementsPage({required this.api});
  final AccountingApi api;
  @override
  State<_StatementsPage> createState() => _StatementsPageState();
}

class _StatementsPageState extends State<_StatementsPage> {
  TrialBalanceReport? _trial;
  IncomeStatementReport? _income;
  BalanceSheetReport? _sheet;
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final trial = await widget.api.trialBalance();
      final income = await widget.api.incomeStatement();
      final sheet = await widget.api.balanceSheet();
      if (!mounted) return;
      setState(() {
        _trial = trial;
        _income = income;
        _sheet = sheet;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failure = explainAdminError(error);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final trial = _trial;
    final income = _income;
    final sheet = _sheet;
    return FinanceLoadBody(
      loading: _loading,
      failure: _failure,
      empty: false,
      emptyTitle: '',
      onRetry: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('ميزان المراجعة', style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w800)),
          Text('مدين ${formatMoney(trial?.totalDebit ?? 0)} · دائن ${formatMoney(trial?.totalCredit ?? 0)}'),
          Text(trial?.balanced == true ? 'الميزان متزن' : 'الميزان غير متزن'),
          const SizedBox(height: 8),
          if (trial != null)
            for (final row in trial.rows.take(12))
              FinanceCard(
                title: '${row.code} ${row.nameAr}',
                subtitle: 'مدين ${formatMoney(row.endingDebit)}',
                trailing: formatMoney(row.endingCredit),
              ),
          const SizedBox(height: 16),
          Text('قائمة الدخل', style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w800)),
          Text('صافي المبيعات ${formatMoney(income?.netSales ?? 0)}'),
          Text('تكلفة البضاعة ${formatMoney(income?.cogs ?? 0)}'),
          Text('مجمل الربح ${formatMoney(income?.grossProfit ?? 0)}'),
          Text('صافي الربح ${formatMoney(income?.netProfit ?? 0)}'),
          const SizedBox(height: 16),
          Text('الميزانية', style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w800)),
          Text('الأصول ${formatMoney(sheet?.totalAssets ?? 0)}'),
          Text('الخصوم ${formatMoney(sheet?.totalLiabilities ?? 0)}'),
          Text('حقوق الملكية ${formatMoney(sheet?.totalEquity ?? 0)}'),
          Text(sheet?.balanced == true ? 'الميزانية متزنة' : 'الميزانية غير متزنة'),
        ],
      ),
    );
  }
}
