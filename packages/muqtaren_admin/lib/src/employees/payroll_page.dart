import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class PayrollPage extends StatefulWidget {
  const PayrollPage({super.key, required this.api, required this.loadSafes});

  final HrApi api;
  final Future<List<TreasurySafe>> Function() loadSafes;

  @override
  State<PayrollPage> createState() => _PayrollPageState();
}

class _PayrollPageState extends State<PayrollPage> {
  late int _month;
  late int _year;
  PayrollList? _list;
  bool _loading = true;
  bool _busy = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _month = now.month;
    _year = now.year;
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final list = await widget.api.payroll(month: _month, year: _year);
      if (!mounted) return;
      setState(() {
        _list = list;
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

  Future<void> _generate() async {
    setState(() => _busy = true);
    try {
      await widget.api.generatePayroll(month: _month, year: _year);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('تم توليد مسير الرواتب')));
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _approve(PayrollRecordEntry record) async {
    setState(() => _busy = true);
    try {
      await widget.api.approvePayroll(record.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('تم اعتماد المسير')));
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pay(PayrollRecordEntry record) async {
    final safes = await widget.loadSafes();
    if (!mounted) return;
    if (safes.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('لا توجد خزينة لصرف الراتب')),
      );
      return;
    }
    var safeId = safes.first.id;
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: StatefulBuilder(
          builder: (context, setLocal) => AlertDialog(
            title: const Text('صرف الراتب'),
            content: DropdownButtonFormField<int>(
              initialValue: safeId,
              decoration: const InputDecoration(labelText: 'الخزينة'),
              items: [
                for (final safe in safes)
                  DropdownMenuItem(
                    value: safe.id,
                    child: Text(safe.displayName),
                  ),
              ],
              onChanged: (value) => setLocal(() => safeId = value ?? safeId),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('إلغاء'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('صرف'),
              ),
            ],
          ),
        ),
      ),
    );
    if (saved != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await widget.api.payPayroll(record.id, safeId: safeId);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('تم صرف الراتب')));
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null && _list == null) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: 'تعذر تحميل الرواتب',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    final list = _list ?? const PayrollList(records: []);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'مسير $_month/$_year · صافي ${formatMoney(list.stats.totalNetPayroll)} · معلق ${list.stats.pendingCount}',
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            color: mqHeading(context),
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<int>(
                initialValue: _month,
                decoration: const InputDecoration(labelText: 'الشهر'),
                items: [
                  for (var month = 1; month <= 12; month++)
                    DropdownMenuItem(value: month, child: Text('$month')),
                ],
                onChanged: (value) {
                  if (value == null) return;
                  setState(() => _month = value);
                  _load();
                },
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: DropdownButtonFormField<int>(
                initialValue: _year,
                decoration: const InputDecoration(labelText: 'السنة'),
                items: [
                  for (
                    var year = DateTime.now().year - 1;
                    year <= DateTime.now().year + 1;
                    year++
                  )
                    DropdownMenuItem(value: year, child: Text('$year')),
                ],
                onChanged: (value) {
                  if (value == null) return;
                  setState(() => _year = value);
                  _load();
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: _busy ? null : _generate,
          child: const Text('توليد المسير'),
        ),
        const SizedBox(height: 12),
        if (list.records.isEmpty) const Text('لا مسيرات لهذا الشهر.'),
        for (final record in list.records)
          Card(
            child: ListTile(
              title: Text(record.employeeName ?? 'موظف #${record.employeeId}'),
              subtitle: Text(
                '${record.payrollNumber ?? ''} · ${payrollStatusLabel(record.paymentStatus)} · أساس ${formatMoney(record.baseSalary)}',
              ),
              trailing: Text(formatMoney(record.netSalary)),
              isThreeLine: true,
            ),
          ),
        for (final record in list.records)
          Wrap(
            spacing: 8,
            children: [
              if (record.canApprove)
                TextButton(
                  onPressed: _busy ? null : () => _approve(record),
                  child: Text('اعتماد ${record.employeeName ?? record.id}'),
                ),
              if (!record.isPaid)
                TextButton(
                  onPressed: _busy ? null : () => _pay(record),
                  child: Text('صرف ${record.employeeName ?? record.id}'),
                ),
            ],
          ),
      ],
    );
  }
}
