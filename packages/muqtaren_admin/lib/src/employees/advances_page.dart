import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class AdvancesPage extends StatefulWidget {
  const AdvancesPage({
    super.key,
    required this.api,
    required this.employees,
    required this.loadSafes,
  });

  final HrApi api;
  final EmployeesApi employees;
  final Future<List<TreasurySafe>> Function() loadSafes;

  @override
  State<AdvancesPage> createState() => _AdvancesPageState();
}

class _AdvancesPageState extends State<AdvancesPage> {
  final _amount = TextEditingController();
  final _month = TextEditingController();
  final _notes = TextEditingController();
  List<Employee> _employees = [];
  List<TreasurySafe> _safes = [];
  List<EmployeeAdvanceRecord> _advances = [];
  int? _employeeId;
  int? _safeId;
  bool _loading = true;
  bool _busy = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _month.text =
        '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}';
    _load();
  }

  @override
  void dispose() {
    _amount.dispose();
    _month.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final people = await widget.employees.list();
      final safes = await widget.loadSafes();
      final advances = await widget.api.advances();
      if (!mounted) return;
      setState(() {
        _employees = people.employees;
        _safes = safes;
        _advances = advances;
        _employeeId ??= people.employees.isEmpty
            ? null
            : people.employees.first.id;
        _safeId ??= safes.isEmpty ? null : safes.first.id;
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

  Future<void> _submit() async {
    final employeeId = _employeeId;
    final safeId = _safeId;
    final amount = double.tryParse(_amount.text.trim());
    if (employeeId == null || safeId == null || amount == null || amount < 1) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('اختر الموظف والخزينة وأدخل مبلغاً لا يقل عن 1'),
        ),
      );
      return;
    }
    setState(() => _busy = true);
    try {
      await widget.api.requestAdvance(
        AdvanceDraft(
          employeeId: employeeId,
          safeId: safeId,
          amount: amount,
          deductionMonth: _month.text.trim(),
          notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
        ),
      );
      if (!mounted) return;
      _amount.clear();
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('تم تسجيل طلب السلفة')));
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

  Future<void> _act(Future<EmployeeAdvanceRecord> action, String ok) async {
    setState(() => _busy = true);
    try {
      await action;
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ok)));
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
    if (failure != null && _advances.isEmpty && _employees.isEmpty) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: 'تعذر تحميل السلف',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'طلب سلفة',
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            color: mqHeading(context),
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        if (_employees.isNotEmpty)
          DropdownButtonFormField<int>(
            initialValue: _employeeId,
            decoration: const InputDecoration(labelText: 'الموظف'),
            items: [
              for (final employee in _employees)
                DropdownMenuItem(
                  value: employee.id,
                  child: Text(employee.name),
                ),
            ],
            onChanged: (value) => setState(() => _employeeId = value),
          ),
        const SizedBox(height: 8),
        if (_safes.isNotEmpty)
          DropdownButtonFormField<int>(
            initialValue: _safeId,
            decoration: const InputDecoration(labelText: 'الخزينة'),
            items: [
              for (final safe in _safes)
                DropdownMenuItem(value: safe.id, child: Text(safe.displayName)),
            ],
            onChanged: (value) => setState(() => _safeId = value),
          ),
        const SizedBox(height: 8),
        TextField(
          controller: _amount,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'المبلغ'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _month,
          decoration: const InputDecoration(labelText: 'شهر الخصم (YYYY-MM)'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _notes,
          decoration: const InputDecoration(labelText: 'ملاحظة'),
        ),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: _busy ? null : _submit,
          child: const Text('تسجيل السلفة'),
        ),
        const SizedBox(height: 16),
        Text(
          'الطلبات',
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            color: mqHeading(context),
            fontWeight: FontWeight.w700,
          ),
        ),
        if (_advances.isEmpty)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text('لا سلف مسجلة.'),
          ),
        for (final advance in _advances)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(advance.employeeName ?? 'موظف #${advance.employeeId}'),
            subtitle: Text(
              '${advance.advanceNumber ?? 'سلفة'} · ${advanceStatusLabel(advance.status)} · ${advance.deductionMonth ?? ''}',
            ),
            trailing: Text(formatMoney(advance.amount)),
            onTap: !advance.canDisburse || _busy
                ? null
                : () => _act(
                    widget.api.disburseAdvance(advance.id),
                    'تم صرف السلفة',
                  ),
          ),
        if (_advances.any((row) => row.canReject))
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text('اضغط الطلب المعلق لصرف السلفة.'),
          ),
        for (final advance in _advances.where((row) => row.canReject))
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton(
              onPressed: _busy
                  ? null
                  : () => _act(
                      widget.api.rejectAdvance(advance.id),
                      'تم رفض السلفة',
                    ),
              child: Text('رفض ${advance.advanceNumber ?? advance.id}'),
            ),
          ),
      ],
    );
  }
}
