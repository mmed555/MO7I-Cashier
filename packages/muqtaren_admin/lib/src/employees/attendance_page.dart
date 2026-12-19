import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class AttendancePage extends StatefulWidget {
  const AttendancePage({super.key, required this.api, required this.employees});

  final HrApi api;
  final EmployeesApi employees;

  @override
  State<AttendancePage> createState() => _AttendancePageState();
}

class _AttendancePageState extends State<AttendancePage> {
  List<Employee> _employees = [];
  List<AttendanceLogEntry> _logs = [];
  AttendanceSummary? _summary;
  int? _employeeId;
  var _manualStatus = 'present';
  final _manualDate = TextEditingController();
  bool _loading = true;
  bool _busy = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _manualDate.text =
        '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
    _load();
  }

  @override
  void dispose() {
    _manualDate.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final now = DateTime.now();
      final results = await Future.wait([
        widget.employees.list(),
        widget.api.attendance(),
        widget.api.attendanceSummary(month: now.month, year: now.year),
      ]);
      if (!mounted) return;
      final people = (results[0] as EmployeesResult).employees;
      setState(() {
        _employees = people;
        _employeeId ??= people.isEmpty ? null : people.first.id;
        _logs = results[1] as List<AttendanceLogEntry>;
        _summary = results[2] as AttendanceSummary;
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

  Future<void> _run(
    Future<AttendanceLogEntry> Function() action,
    String ok,
  ) async {
    setState(() => _busy = true);
    try {
      await action();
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
    if (failure != null && _logs.isEmpty && _summary == null) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: failure.forbidden ? 'غير مصرح' : 'تعذر تحميل الحضور',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    final summary = _summary;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (summary != null)
          Text(
            'حضور ${summary.presentCount} · تأخير ${summary.lateCount} · غياب ${summary.absentCount} · ${summary.totalWorkHours.toStringAsFixed(1)} ساعة',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: mqHeading(context),
              fontWeight: FontWeight.w700,
            ),
          ),
        const SizedBox(height: 12),
        if (_employees.isEmpty)
          const Text('لا يوجد موظفون لتسجيل الحضور.')
        else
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
            onChanged: _busy
                ? null
                : (value) => setState(() => _employeeId = value),
          ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilledButton(
              onPressed: _busy || _employeeId == null
                  ? null
                  : () => _run(
                      () => widget.api.clockIn(employeeId: _employeeId!),
                      'تم تسجيل الحضور',
                    ),
              child: const Text('تسجيل حضور'),
            ),
            OutlinedButton(
              onPressed: _busy || _employeeId == null
                  ? null
                  : () => _run(
                      () => widget.api.clockOut(employeeId: _employeeId!),
                      'تم تسجيل الانصراف',
                    ),
              child: const Text('تسجيل انصراف'),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Text(
          'إدخال يدوي',
          style: Theme.of(context).textTheme.titleSmall
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _manualDate,
          decoration: const InputDecoration(labelText: 'التاريخ (YYYY-MM-DD)'),
        ),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          initialValue: _manualStatus,
          decoration: const InputDecoration(labelText: 'الحالة'),
          items: const [
            DropdownMenuItem(value: 'present', child: Text('حاضر')),
            DropdownMenuItem(value: 'late', child: Text('متأخر')),
            DropdownMenuItem(value: 'absent', child: Text('غائب')),
            DropdownMenuItem(value: 'excused', child: Text('بعذر')),
            DropdownMenuItem(value: 'half_day', child: Text('نصف يوم')),
          ],
          onChanged: (value) =>
              setState(() => _manualStatus = value ?? 'present'),
        ),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: _busy || _employeeId == null
              ? null
              : () => _run(
                  () => widget.api.storeManualAttendance(
                    employeeId: _employeeId!,
                    date: _manualDate.text.trim(),
                    status: _manualStatus,
                  ),
                  'تم حفظ السجل اليدوي',
                ),
          child: const Text('حفظ السجل'),
        ),
        const SizedBox(height: 16),
        Text(
          'السجلات',
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            color: mqHeading(context),
            fontWeight: FontWeight.w700,
          ),
        ),
        if (_logs.isEmpty)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text('لا سجلات حضور في هذه الصفحة.'),
          ),
        for (final log in _logs)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(log.employeeName ?? 'موظف #${log.employeeId}'),
            subtitle: Text(
              '${log.date} · ${attendanceStatusLabel(log.status)} · ${log.workHours.toStringAsFixed(1)} س',
            ),
            trailing: Text(log.lateMinutes > 0 ? '${log.lateMinutes} د' : ''),
          ),
      ],
    );
  }
}
