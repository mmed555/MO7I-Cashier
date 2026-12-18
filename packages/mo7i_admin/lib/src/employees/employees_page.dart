import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Employees directory: search, list, detail stub (no payroll CRUD).
class EmployeesPage extends StatefulWidget {
  const EmployeesPage({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.client,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final EmployeesApi? client;

  @override
  State<EmployeesPage> createState() => _EmployeesPageState();
}

class _EmployeesPageState extends State<EmployeesPage> {
  late final EmployeesApi _client;
  final _search = TextEditingController();
  Timer? _debounce;

  List<Employee> _employees = [];
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        EmployeesClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load([String? query]) async {
    setState(() {
      _loading = true;
      _error = null;
      _offline = false;
      _forbidden = false;
    });
    try {
      final result = await _client.list(search: query);
      if (!mounted) return;
      setState(() {
        _employees = result.employees;
        _loading = false;
      });
    } on SocketException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _offline = true;
        _error = e.message;
      });
    } on TimeoutException {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _offline = true;
        _error = 'انتهت مهلة الاتصال بالخادم';
      });
    } on Mo7iApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _forbidden = e.isUnauthorized;
        _error = e.isUnauthorized
            ? 'غير مصرح — تحقق من الجلسة وصلاحيات المستأجر'
            : e.message;
      });
    } catch (e) {
      if (!mounted) return;
      final text = e.toString();
      final looksOffline = text.contains('SocketException') ||
          text.contains('Failed host lookup') ||
          text.contains('Connection refused') ||
          text.contains('ClientException');
      setState(() {
        _loading = false;
        _offline = looksOffline;
        _error = text;
      });
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _load(value);
    });
  }

  void _openDetail(Employee employee) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => EmployeeDetailPage(
          session: widget.session,
          employeeId: employee.id,
          initial: employee,
          client: _client,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'الموظفين',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'بحث بالاسم أو الكود أو الهاتف…',
              prefixIcon: Icon(Icons.search),
            ),
          ),
          const SizedBox(height: 12),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null) {
      return _StatePane(
        icon: _forbidden
            ? Icons.lock_outline
            : _offline
                ? Icons.wifi_off_outlined
                : Icons.error_outline,
        title: _forbidden
            ? 'غير مصرح'
            : _offline
                ? 'غير متصل'
                : 'تعذر تحميل الموظفين',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: () => _load(_search.text),
      );
    }
    if (_employees.isEmpty) {
      return _StatePane(
        icon: Icons.badge_outlined,
        title: 'لا يوجد موظفون',
        subtitle: _search.text.trim().isEmpty
            ? 'لم يُسجَّل أي موظف لهذا المستأجر بعد.'
            : 'لا نتائج مطابقة لـ «${_search.text.trim()}».',
        actionLabel: 'تحديث',
        onAction: () => _load(_search.text),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _load(_search.text),
      child: ListView.separated(
        itemCount: _employees.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final employee = _employees[index];
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: MqColors.pine.withValues(alpha: 0.1),
              child: const Icon(Icons.badge_outlined, color: MqColors.pine),
            ),
            title: Text(employee.name),
            subtitle: Text(
              [
                if (employee.code != null && employee.code!.isNotEmpty)
                  employee.code!,
                if (employee.jobTitle != null && employee.jobTitle!.isNotEmpty)
                  employee.jobTitle!,
                if (employee.roleName != null && employee.roleName!.isNotEmpty)
                  employee.roleName!,
              ].join(' · '),
            ),
            trailing: Chip(
              label: Text(employee.isActive ? 'نشط' : employee.status),
              visualDensity: VisualDensity.compact,
            ),
            onTap: () => _openDetail(employee),
          );
        },
      ),
    );
  }
}

class EmployeeDetailPage extends StatefulWidget {
  const EmployeeDetailPage({
    super.key,
    required this.session,
    required this.employeeId,
    required this.client,
    this.initial,
  });

  final SanctumSession session;
  final int employeeId;
  final EmployeesApi client;
  final Employee? initial;

  @override
  State<EmployeeDetailPage> createState() => _EmployeeDetailPageState();
}

class _EmployeeDetailPageState extends State<EmployeeDetailPage> {
  Employee? _employee;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _employee = widget.initial;
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final employee = await widget.client.getById(widget.employeeId);
      if (!mounted) return;
      setState(() {
        _employee = employee;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
        _employee ??= widget.initial;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final employee = _employee;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(employee?.name ?? 'تفاصيل الموظف'),
        ),
        body: _loading && employee == null
            ? const Center(child: CircularProgressIndicator())
            : employee == null
                ? _StatePane(
                    icon: Icons.error_outline,
                    title: 'تعذر تحميل الموظف',
                    subtitle: _error ?? 'غير موجود',
                    actionLabel: 'إعادة المحاولة',
                    onAction: _load,
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Text(
                            'تعذر التحديث من الخادم — عرض آخر بيانات متاحة.',
                            style: Theme.of(context)
                                .textTheme
                                .bodySmall
                                ?.copyWith(color: MqColors.steel),
                          ),
                        ),
                      Text(
                        employee.name,
                        style: Theme.of(context)
                            .textTheme
                            .headlineSmall
                            ?.copyWith(
                              color: MqColors.pine,
                              fontWeight: FontWeight.w800,
                            ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          if (employee.code != null)
                            Chip(label: Text(employee.code!)),
                          if (employee.roleName != null)
                            Chip(label: Text(employee.roleName!)),
                          Chip(
                            label: Text(
                              employee.isActive ? 'نشط' : employee.status,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      _DetailRow(
                        label: 'المسمى',
                        value: employee.jobTitle?.isNotEmpty == true
                            ? employee.jobTitle!
                            : '—',
                      ),
                      _DetailRow(
                        label: 'القسم',
                        value: employee.department?.isNotEmpty == true
                            ? employee.department!
                            : '—',
                      ),
                      _DetailRow(
                        label: 'الهاتف',
                        value: employee.phone?.isNotEmpty == true
                            ? employee.phone!
                            : '—',
                      ),
                      if (employee.hireDate != null)
                        _DetailRow(label: 'تاريخ التعيين', value: employee.hireDate!),
                      const SizedBox(height: 24),
                      Text(
                        'عرض أساسي — الحضور والرواتب والسلف خارج نطاق هذه الموجة.',
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                              color: MqColors.steel,
                            ),
                      ),
                    ],
                  ),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: MqColors.steel,
                  ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StatePane extends StatelessWidget {
  const _StatePane({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.actionLabel,
    required this.onAction,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 48, color: MqColors.steel),
              const SizedBox(height: 16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      color: MqColors.pine,
                      fontWeight: FontWeight.w700,
                    ),
              ),
              const SizedBox(height: 8),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: MqColors.steel,
                    ),
              ),
              const SizedBox(height: 20),
              FilledButton(onPressed: onAction, child: Text(actionLabel)),
            ],
          ),
        ),
      ),
    );
  }
}
