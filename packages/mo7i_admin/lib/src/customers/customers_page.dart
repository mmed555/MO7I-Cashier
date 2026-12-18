import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Customers directory: search, list, detail stub.
class CustomersPage extends StatefulWidget {
  const CustomersPage({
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
  final CustomersApi? client;

  @override
  State<CustomersPage> createState() => _CustomersPageState();
}

class _CustomersPageState extends State<CustomersPage> {
  late final CustomersApi _client;
  final _search = TextEditingController();
  Timer? _debounce;

  List<Customer> _customers = [];
  CustomerKpis? _kpis;
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        CustomersClient.fromSession(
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
        _customers = result.customers;
        _kpis = result.kpis;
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

  void _openDetail(Customer customer) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => CustomerDetailPage(
          session: widget.session,
          customerId: customer.id,
          initial: customer,
          client: _client,
        ),
      ),
    );
  }

  void _showCreateStub() {
    showDialog<void>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          title: const Text('إضافة عميل'),
          content: const Text(
            'نموذج الإنشاء/التعديل الكامل سيُضاف لاحقاً. حالياً هذه شاشة عرض وبحث فقط.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('حسناً'),
            ),
          ],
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
          Row(
            children: [
              Expanded(
                child: Text(
                  'العملاء',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: MqColors.pine,
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              FilledButton.icon(
                onPressed: _showCreateStub,
                icon: const Icon(Icons.add),
                label: const Text('عميل جديد'),
              ),
            ],
          ),
          if (_kpis != null) ...[
            const SizedBox(height: 8),
            Text(
              'الإجمالي ${_kpis!.totalCustomers} · مدين ${_kpis!.totalDebit.toStringAsFixed(0)} · متأخر ${_kpis!.overdueCount}',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: MqColors.steel,
                  ),
            ),
          ],
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'بحث بالاسم أو الهاتف أو الكود…',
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
                : 'تعذر تحميل العملاء',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: () => _load(_search.text),
      );
    }
    if (_customers.isEmpty) {
      return _StatePane(
        icon: Icons.people_outline,
        title: 'لا يوجد عملاء',
        subtitle: _search.text.trim().isEmpty
            ? 'لم يُسجَّل أي عميل لهذا المستأجر بعد.'
            : 'لا نتائج مطابقة لـ «${_search.text.trim()}».',
        actionLabel: 'تحديث',
        onAction: () => _load(_search.text),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _load(_search.text),
      child: ListView.separated(
        itemCount: _customers.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final customer = _customers[index];
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: MqColors.pine.withValues(alpha: 0.1),
              child: const Icon(Icons.person_outline, color: MqColors.pine),
            ),
            title: Text(customer.name),
            subtitle: Text(
              [
                if (customer.code != null && customer.code!.isNotEmpty)
                  customer.code!,
                if (customer.primaryPhone.isNotEmpty) customer.primaryPhone,
                if (customer.creditStatus != null) customer.creditStatus!,
              ].join(' · '),
            ),
            trailing: Text(
              '${customer.currentBalance.toStringAsFixed(2)} ج.م',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: customer.currentBalance > 0
                    ? MqColors.pine
                    : MqColors.text,
              ),
            ),
            onTap: () => _openDetail(customer),
          );
        },
      ),
    );
  }
}

class CustomerDetailPage extends StatefulWidget {
  const CustomerDetailPage({
    super.key,
    required this.session,
    required this.customerId,
    required this.client,
    this.initial,
  });

  final SanctumSession session;
  final int customerId;
  final CustomersApi client;
  final Customer? initial;

  @override
  State<CustomerDetailPage> createState() => _CustomerDetailPageState();
}

class _CustomerDetailPageState extends State<CustomerDetailPage> {
  Customer? _customer;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _customer = widget.initial;
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final customer = await widget.client.getById(widget.customerId);
      if (!mounted) return;
      setState(() {
        _customer = customer;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
        _customer ??= widget.initial;
      });
    }
  }

  void _showEditStub() {
    showDialog<void>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          title: const Text('تعديل عميل'),
          content: const Text(
            'تفاصيل العميل كاملة (كشف حساب / تحصيل) خارج نطاق هذه الموجة — هذا عرض أساسي فقط.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('حسناً'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final customer = _customer;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(customer?.name ?? 'تفاصيل العميل'),
          actions: [
            IconButton(
              tooltip: 'تعديل',
              onPressed: customer == null ? null : _showEditStub,
              icon: const Icon(Icons.edit_outlined),
            ),
          ],
        ),
        body: _loading && customer == null
            ? const Center(child: CircularProgressIndicator())
            : customer == null
                ? _StatePane(
                    icon: Icons.error_outline,
                    title: 'تعذر تحميل العميل',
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
                        customer.name,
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
                          if (customer.code != null)
                            Chip(label: Text(customer.code!)),
                          if (customer.creditStatus != null)
                            Chip(label: Text(customer.creditStatus!)),
                          Chip(
                            label: Text(
                              customer.isActive ? 'نشط' : 'موقوف',
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      _DetailRow(
                        label: 'الهاتف',
                        value: customer.primaryPhone.isEmpty
                            ? '—'
                            : customer.primaryPhone,
                      ),
                      if (customer.phone2 != null)
                        _DetailRow(label: 'هاتف 2', value: customer.phone2!),
                      if (customer.address != null)
                        _DetailRow(label: 'العنوان', value: customer.address!),
                      _DetailRow(
                        label: 'الرصيد',
                        value:
                            '${customer.currentBalance.toStringAsFixed(2)} ج.م',
                      ),
                      if (customer.creditLimit != null)
                        _DetailRow(
                          label: 'حد الائتمان',
                          value:
                              '${customer.creditLimit!.toStringAsFixed(2)} ج.م',
                        ),
                      const SizedBox(height: 24),
                      Text(
                        'عرض أساسي — كشف الحساب والتحصيل سيُضافان لاحقاً.',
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
