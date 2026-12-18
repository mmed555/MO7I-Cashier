import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/admin_format.dart';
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
    this.ledger,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final CustomersApi? client;
  final CustomersLedgerApi? ledger;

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
    _client =
        widget.client ??
        CustomersClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  CustomersLedgerApi? get _ledger =>
      widget.ledger ??
      (_client is CustomersLedgerApi ? _client as CustomersLedgerApi : null);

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
      final looksOffline =
          text.contains('SocketException') ||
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
          ledger: _ledger,
        ),
      ),
    );
  }

  Future<void> _showCreateForm() async {
    final ledger = _ledger;
    if (ledger == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('إضافة العميل غير متاحة على هذا الاتصال')),
      );
      return;
    }
    final name = TextEditingController();
    final phone = TextEditingController();
    final address = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          title: const Text('عميل جديد'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: name,
                decoration: const InputDecoration(labelText: 'الاسم'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: phone,
                decoration: const InputDecoration(labelText: 'الهاتف'),
                keyboardType: TextInputType.phone,
              ),
              const SizedBox(height: 8),
              TextField(
                controller: address,
                decoration: const InputDecoration(labelText: 'العنوان'),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('إلغاء'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('حفظ'),
            ),
          ],
        ),
      ),
    );
    final draft = CustomerDraft(
      name: name.text,
      phone1: phone.text,
      address: address.text.trim().isEmpty ? null : address.text.trim(),
    );
    name.dispose();
    phone.dispose();
    address.dispose();
    if (saved != true || !mounted) return;
    if (draft.name.trim().isEmpty || draft.phone1.trim().isEmpty) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('الاسم والهاتف مطلوبان')));
      return;
    }
    try {
      await ledger.create(draft);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('تم إضافة العميل')));
      await _load(_search.text);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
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
                onPressed: _showCreateForm,
                icon: const Icon(Icons.add),
                label: const Text('عميل جديد'),
              ),
            ],
          ),
          if (_kpis != null) ...[
            const SizedBox(height: 8),
            Text(
              'الإجمالي ${_kpis!.totalCustomers} · مدين ${_kpis!.totalDebit.toStringAsFixed(0)} · متأخر ${_kpis!.overdueCount}',
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: MqColors.steel),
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
    this.ledger,
    this.initial,
  });

  final SanctumSession session;
  final int customerId;
  final CustomersApi client;
  final CustomersLedgerApi? ledger;
  final Customer? initial;

  @override
  State<CustomerDetailPage> createState() => _CustomerDetailPageState();
}

class _CustomerDetailPageState extends State<CustomerDetailPage> {
  Customer? _customer;
  CustomerStatement? _statement;
  bool _loading = true;
  bool _statementLoading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _customer = widget.initial;
    _load();
    _loadStatement();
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

  Future<void> _loadStatement() async {
    final ledger = widget.ledger;
    if (ledger == null) return;
    setState(() => _statementLoading = true);
    try {
      final statement = await ledger.statement(widget.customerId);
      if (!mounted) return;
      setState(() {
        _statement = statement;
        _statementLoading = false;
        if (statement.customer != null) _customer = statement.customer;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _statementLoading = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
  }

  Future<void> _collect() async {
    final ledger = widget.ledger;
    final customer = _customer;
    if (ledger == null || customer == null) return;
    final amount = TextEditingController();
    final notes = TextEditingController();
    var method = 'cash';
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: StatefulBuilder(
          builder: (context, setLocal) => AlertDialog(
            title: const Text('تحصيل'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: amount,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(labelText: 'المبلغ'),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: method,
                  decoration: const InputDecoration(labelText: 'طريقة الدفع'),
                  items: const [
                    DropdownMenuItem(value: 'cash', child: Text('نقدي')),
                    DropdownMenuItem(value: 'visa', child: Text('بطاقة')),
                    DropdownMenuItem(value: 'wallet', child: Text('محفظة')),
                    DropdownMenuItem(value: 'cheque', child: Text('شيك')),
                  ],
                  onChanged: (value) =>
                      setLocal(() => method = value ?? 'cash'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: notes,
                  decoration: const InputDecoration(labelText: 'ملاحظة'),
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('إلغاء'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('تسجيل'),
              ),
            ],
          ),
        ),
      ),
    );
    final parsed = double.tryParse(amount.text.trim());
    final note = notes.text.trim();
    amount.dispose();
    notes.dispose();
    if (saved != true || !mounted) return;
    if (parsed == null || parsed <= 0) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('أدخل مبلغاً أكبر من صفر')));
      return;
    }
    try {
      final result = await ledger.collect(
        customer.id,
        amount: parsed,
        paymentMethod: method,
        notes: note.isEmpty ? null : note,
      );
      if (!mounted) return;
      setState(() {
        _customer = Customer(
          id: customer.id,
          name: customer.name,
          phone1: customer.phone1,
          currentBalance: result.newBalance,
          code: customer.code,
          phone2: customer.phone2,
          address: customer.address,
          creditLimit: customer.creditLimit,
          creditStatus: customer.creditStatus,
          nationalId: customer.nationalId,
          isActive: customer.isActive,
          notes: customer.notes,
        );
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(result.message ?? 'تم تسجيل التحصيل')),
      );
      await _loadStatement();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
  }

  Future<void> _postpone() async {
    final ledger = widget.ledger;
    final customer = _customer;
    if (ledger == null || customer == null) return;
    final picked = await showDatePicker(
      context: context,
      firstDate: DateTime.now().add(const Duration(days: 1)),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      initialDate: DateTime.now().add(const Duration(days: 7)),
    );
    if (picked == null || !mounted) return;
    final reason = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          title: const Text('تأجيل السداد'),
          content: TextField(
            controller: reason,
            decoration: const InputDecoration(labelText: 'سبب التأجيل'),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('إلغاء'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('تأكيد'),
            ),
          ],
        ),
      ),
    );
    final why = reason.text.trim();
    reason.dispose();
    if (saved != true || !mounted) return;
    if (why.isEmpty) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('سبب التأجيل مطلوب')));
      return;
    }
    final postponedTo =
        '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
    try {
      final updated = await ledger.postpone(
        customer.id,
        postponedTo: postponedTo,
        reason: why,
      );
      if (!mounted) return;
      setState(() => _customer = updated);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text('تم التأجيل إلى $postponedTo')));
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
  }

  Future<void> _showEditForm() async {
    final ledger = widget.ledger;
    final customer = _customer;
    if (ledger == null || customer == null) return;
    final name = TextEditingController(text: customer.name);
    final phone = TextEditingController(text: customer.phone1);
    final address = TextEditingController(text: customer.address ?? '');
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          title: const Text('تعديل عميل'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: name,
                decoration: const InputDecoration(labelText: 'الاسم'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: phone,
                decoration: const InputDecoration(labelText: 'الهاتف'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: address,
                decoration: const InputDecoration(labelText: 'العنوان'),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('إلغاء'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('حفظ'),
            ),
          ],
        ),
      ),
    );
    final draft = CustomerDraft(
      name: name.text,
      phone1: phone.text,
      address: address.text.trim().isEmpty ? null : address.text.trim(),
      notes: customer.notes,
      creditLimit: customer.creditLimit,
    );
    name.dispose();
    phone.dispose();
    address.dispose();
    if (saved != true || !mounted) return;
    try {
      final updated = await ledger.update(customer.id, draft);
      if (!mounted) return;
      setState(() => _customer = updated);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('تم تحديث بيانات العميل')));
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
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
              onPressed: customer == null ? null : _showEditForm,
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
                        style: Theme.of(context).textTheme.bodySmall
                            ?.copyWith(color: MqColors.steel),
                      ),
                    ),
                  Text(
                    customer.name,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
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
                      Chip(label: Text(customer.isActive ? 'نشط' : 'موقوف')),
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
                    value: '${customer.currentBalance.toStringAsFixed(2)} ج.م',
                  ),
                  if (customer.creditLimit != null)
                    _DetailRow(
                      label: 'حد الائتمان',
                      value: '${customer.creditLimit!.toStringAsFixed(2)} ج.م',
                    ),
                  const SizedBox(height: 16),
                  if (widget.ledger != null)
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        FilledButton.icon(
                          onPressed: _collect,
                          icon: const Icon(Icons.payments_outlined),
                          label: const Text('تحصيل'),
                        ),
                        OutlinedButton.icon(
                          onPressed: _postpone,
                          icon: const Icon(Icons.event_outlined),
                          label: const Text('تأجيل السداد'),
                        ),
                      ],
                    ),
                  const SizedBox(height: 16),
                  Text(
                    'كشف الحساب',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      color: mqHeading(context),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (_statementLoading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 12),
                      child: LinearProgressIndicator(),
                    )
                  else if (_statement == null)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text(
                        widget.ledger == null
                            ? 'كشف الحساب غير موصول بهذا العرض.'
                            : 'لا حركات على الحساب.',
                        style: Theme.of(context).textTheme.bodyMedium
                            ?.copyWith(color: MqColors.steel),
                      ),
                    )
                  else ...[
                    Text(
                      'مدين ${formatMoney(_statement!.totalDebit)} · دائن ${formatMoney(_statement!.totalCredit)}',
                    ),
                    for (final entry in _statement!.ledger)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          entry.type.isEmpty ? entry.docNo : entry.type,
                        ),
                        subtitle: Text('${entry.date} · ${entry.description}'),
                        trailing: Text(
                          entry.debit > 0
                              ? formatMoney(entry.debit)
                              : formatMoney(entry.credit),
                        ),
                      ),
                  ],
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
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: MqColors.steel),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: Theme.of(context).textTheme.bodyLarge
                  ?.copyWith(fontWeight: FontWeight.w600),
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
                style: Theme.of(context).textTheme.bodyMedium
                    ?.copyWith(color: MqColors.steel),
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
