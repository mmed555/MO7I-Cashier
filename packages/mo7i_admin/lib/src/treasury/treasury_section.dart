import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';
import 'treasury_page.dart';

class TreasurySection extends StatefulWidget {
  const TreasurySection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.overview,
    this.depth,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final TreasuryApi? overview;
  final TreasuryDepthApi? depth;

  @override
  State<TreasurySection> createState() => _TreasurySectionState();
}

class _TreasurySectionState extends State<TreasurySection> {
  late final TreasuryDepthApi _depth;

  @override
  void initState() {
    super.initState();
    _depth = widget.depth ??
        TreasuryDepthClient.fromSession(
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
        length: 4,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'الخزائن'),
                Tab(text: 'المصروفات'),
                Tab(text: 'أمان الدرج'),
                Tab(text: 'إغلاق الوردية'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  TreasuryPage(
                    session: widget.session,
                    apiBaseUrl: widget.apiBaseUrl,
                    client: widget.overview,
                  ),
                  _ExpensesPage(api: _depth),
                  _DrawerPage(api: _depth),
                  _ShiftClosePage(api: _depth),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ExpensesPage extends StatefulWidget {
  const _ExpensesPage({required this.api});
  final TreasuryDepthApi api;
  @override
  State<_ExpensesPage> createState() => _ExpensesPageState();
}

class _ExpensesPageState extends State<_ExpensesPage> {
  final _safe = TextEditingController();
  final _category = TextEditingController();
  final _amount = TextEditingController();
  final _recipient = TextEditingController();
  List<ExpenseRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _safe.dispose();
    _category.dispose();
    _amount.dispose();
    _recipient.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.expenses();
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
    final safeId = int.tryParse(_safe.text.trim());
    final categoryId = int.tryParse(_category.text.trim());
    final amount = double.tryParse(_amount.text.trim());
    if (safeId == null || categoryId == null || amount == null || _recipient.text.trim().isEmpty) {
      showAdminMessage(context, 'أكمل الخزينة والتصنيف والمبلغ والمستفيد');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.storeExpense(
        safeId: safeId,
        categoryId: categoryId,
        netAmount: amount,
        recipientName: _recipient.text,
      );
      await _load();
    }, 'تم تسجيل المصروف');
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
              SizedBox(width: 90, child: TextField(controller: _safe, decoration: const InputDecoration(labelText: 'خزينة'))),
              SizedBox(width: 90, child: TextField(controller: _category, decoration: const InputDecoration(labelText: 'تصنيف'))),
              SizedBox(width: 100, child: TextField(controller: _amount, decoration: const InputDecoration(labelText: 'صافي'))),
              SizedBox(width: 140, child: TextField(controller: _recipient, decoration: const InputDecoration(labelText: 'المستفيد'))),
              FilledButton(onPressed: _save, child: const Text('صرف')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا مصروفات',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.number,
                  subtitle: '${row.recipientName ?? ''} · ${row.categoryName ?? ''}',
                  trailing: formatMoney(row.totalAmount),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _DrawerPage extends StatefulWidget {
  const _DrawerPage({required this.api});
  final TreasuryDepthApi api;
  @override
  State<_DrawerPage> createState() => _DrawerPageState();
}

class _DrawerPageState extends State<_DrawerPage> {
  final _reason = TextEditingController(text: 'عد نقدية');
  final _drop = TextEditingController();
  DrawerStatus? _status;
  List<DrawerOpenLogRecord> _logs = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reason.dispose();
    _drop.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final status = await widget.api.drawerStatus();
      final logs = await widget.api.drawerLogs();
      if (!mounted) return;
      setState(() {
        _status = status;
        _logs = logs;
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

  Future<void> _logOpen() async {
    final safeId = _status?.safeId;
    if (safeId == null) {
      showAdminMessage(context, 'لا درج نشط لتسجيل الفتح');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.logDrawerOpen(
        safeId: safeId,
        reason: _reason.text,
        shiftId: _status?.shiftId,
      );
      await _load();
    }, 'تم تسجيل فتح الدرج');
  }

  Future<void> _dropCash() async {
    final safeId = _status?.safeId;
    final amount = double.tryParse(_drop.text.trim());
    if (safeId == null || amount == null) {
      showAdminMessage(context, 'أدخل مبلغ الإخلاء');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.safeDrop(
        fromSafeId: safeId,
        amount: amount,
        toSafeId: _status?.mainVaultId,
        shiftId: _status?.shiftId,
      );
      await _load();
    }, 'تم إخلاء النقدية للخزينة');
  }

  @override
  Widget build(BuildContext context) {
    final status = _status;
    return FinanceLoadBody(
      loading: _loading,
      failure: _failure,
      empty: false,
      emptyTitle: '',
      onRetry: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            status?.safeName?.isNotEmpty == true ? status!.safeName! : 'درج نقطة البيع',
            style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w800, fontSize: 20),
          ),
          Text('الرصيد: ${formatMoney(status?.currentBalance ?? 0)}'),
          Text('الحد: ${formatMoney(status?.maxBalanceLimit ?? 0)}'),
          if (status?.limitExceeded == true)
            Text('تجاوز الحد بمقدار ${formatMoney(status!.excessAmount)}'),
          const SizedBox(height: 12),
          TextField(controller: _reason, decoration: const InputDecoration(labelText: 'سبب فتح الدرج')),
          const SizedBox(height: 8),
          FilledButton(onPressed: _logOpen, child: const Text('تسجيل فتح بدون بيع')),
          const SizedBox(height: 12),
          TextField(
            controller: _drop,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'مبلغ الإخلاء'),
          ),
          const SizedBox(height: 8),
          FilledButton(onPressed: _dropCash, child: const Text('إخلاء للخزينة الرئيسية')),
          const SizedBox(height: 16),
          Text('سجل الفتح', style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w700)),
          if (_logs.isEmpty) const Text('لا حركات فتح'),
          for (final log in _logs)
            FinanceCard(title: log.reason, subtitle: log.safeName ?? log.openedAt ?? ''),
        ],
      ),
    );
  }
}

class _ShiftClosePage extends StatefulWidget {
  const _ShiftClosePage({required this.api});
  final TreasuryDepthApi api;
  @override
  State<_ShiftClosePage> createState() => _ShiftClosePageState();
}

class _ShiftClosePageState extends State<_ShiftClosePage> {
  final _shift = TextEditingController();
  final _safe = TextEditingController();
  final _count200 = TextEditingController(text: '0');
  final _count100 = TextEditingController(text: '0');
  final _count50 = TextEditingController(text: '0');
  ShiftCloseResult? _result;

  @override
  void dispose() {
    _shift.dispose();
    _safe.dispose();
    _count200.dispose();
    _count100.dispose();
    _count50.dispose();
    super.dispose();
  }

  Future<void> _close() async {
    final shiftId = int.tryParse(_shift.text.trim());
    final safeId = int.tryParse(_safe.text.trim());
    if (shiftId == null || safeId == null) {
      showAdminMessage(context, 'أدخل رقم الوردية والخزينة');
      return;
    }
    await submitFinance(context, () async {
      final result = await widget.api.closeShift(
        shiftId: shiftId,
        safeId: safeId,
        denominations: [
          CashDenomination(value: 200, count: int.tryParse(_count200.text) ?? 0),
          CashDenomination(value: 100, count: int.tryParse(_count100.text) ?? 0),
          CashDenomination(value: 50, count: int.tryParse(_count50.text) ?? 0),
        ],
      );
      if (mounted) setState(() => _result = result);
    }, 'تم إغلاق الوردية');
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'تسوية وإغلاق الوردية',
          style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w800, fontSize: 20),
        ),
        const SizedBox(height: 12),
        TextField(controller: _shift, decoration: const InputDecoration(labelText: 'رقم الوردية')),
        const SizedBox(height: 8),
        TextField(controller: _safe, decoration: const InputDecoration(labelText: 'خزينة الدرج')),
        const SizedBox(height: 8),
        TextField(controller: _count200, decoration: const InputDecoration(labelText: 'عدد فئة 200')),
        const SizedBox(height: 8),
        TextField(controller: _count100, decoration: const InputDecoration(labelText: 'عدد فئة 100')),
        const SizedBox(height: 8),
        TextField(controller: _count50, decoration: const InputDecoration(labelText: 'عدد فئة 50')),
        const SizedBox(height: 16),
        FilledButton(onPressed: _close, child: const Text('إغلاق الوردية')),
        if (result != null) ...[
          const SizedBox(height: 16),
          Text('المتوقع: ${formatMoney(result.expectedCash)}'),
          Text('المعدود: ${formatMoney(result.actualCash)}'),
          Text('الفرق: ${formatMoney(result.variance)}'),
          if (result.statusLabel != null) Text(result.statusLabel!),
        ],
      ],
    );
  }
}
