import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Sales invoices admin: search, list, detail.
class SalesInvoicesPage extends StatefulWidget {
  const SalesInvoicesPage({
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
  final SalesInvoicesApi? client;

  @override
  State<SalesInvoicesPage> createState() => _SalesInvoicesPageState();
}

class _SalesInvoicesPageState extends State<SalesInvoicesPage> {
  late final SalesInvoicesApi _client;
  final _search = TextEditingController();
  Timer? _debounce;

  List<SalesInvoice> _invoices = [];
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        SalesInvoicesClient.fromSession(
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
        _invoices = result.invoices;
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

  void _openDetail(SalesInvoice invoice) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => SalesInvoiceDetailPage(
          session: widget.session,
          invoiceId: invoice.id,
          initial: invoice,
          client: _client,
        ),
      ),
    );
  }

  String _paymentLabel(String method) {
    switch (method) {
      case 'cash':
        return 'نقدي';
      case 'card':
        return 'بطاقة';
      case 'credit':
        return 'آجل';
      case 'mixed':
        return 'مختلط';
      case 'wallet':
      case 'vodafone_cash':
        return 'محفظة';
      case 'instapay':
        return 'إنستاباي';
      default:
        return method;
    }
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'completed':
        return 'مكتملة';
      case 'voided':
        return 'ملغاة';
      case 'partially_returned':
        return 'مرتجع جزئي';
      case 'fully_returned':
        return 'مرتجع كامل';
      default:
        return status;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'المبيعات',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            'فواتير المبيعات للمستأجر الحالي',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: MqColors.steel,
                ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'بحث برقم الفاتورة أو اسم/هاتف العميل…',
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
                : 'تعذر تحميل المبيعات',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: () => _load(_search.text),
      );
    }
    if (_invoices.isEmpty) {
      return _StatePane(
        icon: Icons.receipt_long_outlined,
        title: 'لا توجد فواتير',
        subtitle: _search.text.trim().isEmpty
            ? 'لم تُسجَّل أي فاتورة مبيعات لهذا المستأجر بعد.'
            : 'لا نتائج مطابقة لـ «${_search.text.trim()}».',
        actionLabel: 'تحديث',
        onAction: () => _load(_search.text),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _load(_search.text),
      child: ListView.separated(
        itemCount: _invoices.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final invoice = _invoices[index];
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: MqColors.pine.withValues(alpha: 0.1),
              child: Icon(
                invoice.isVoided
                    ? Icons.cancel_outlined
                    : Icons.receipt_long_outlined,
                color: MqColors.pine,
              ),
            ),
            title: Text(invoice.invoiceNo),
            subtitle: Text(
              [
                invoice.clientName ?? 'عميل نقدي',
                _paymentLabel(invoice.paymentMethod),
                _statusLabel(invoice.status),
              ].join(' · '),
            ),
            trailing: Text(
              '${invoice.totalNet.toStringAsFixed(2)} ج.م',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                decoration:
                    invoice.isVoided ? TextDecoration.lineThrough : null,
              ),
            ),
            onTap: () => _openDetail(invoice),
          );
        },
      ),
    );
  }
}

class SalesInvoiceDetailPage extends StatefulWidget {
  const SalesInvoiceDetailPage({
    super.key,
    required this.session,
    required this.invoiceId,
    required this.client,
    this.initial,
  });

  final SanctumSession session;
  final int invoiceId;
  final SalesInvoicesApi client;
  final SalesInvoice? initial;

  @override
  State<SalesInvoiceDetailPage> createState() => _SalesInvoiceDetailPageState();
}

class _SalesInvoiceDetailPageState extends State<SalesInvoiceDetailPage> {
  SalesInvoice? _invoice;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _invoice = widget.initial;
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final invoice = await widget.client.getById(widget.invoiceId);
      if (!mounted) return;
      setState(() {
        _invoice = invoice;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
        _invoice ??= widget.initial;
      });
    }
  }

  String _paymentLabel(String method) {
    switch (method) {
      case 'cash':
        return 'نقدي';
      case 'card':
        return 'بطاقة';
      case 'credit':
        return 'آجل';
      default:
        return method;
    }
  }

  @override
  Widget build(BuildContext context) {
    final invoice = _invoice;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(invoice?.invoiceNo ?? 'تفاصيل الفاتورة'),
        ),
        body: _loading && invoice == null
            ? const Center(child: CircularProgressIndicator())
            : invoice == null
                ? _StatePane(
                    icon: Icons.error_outline,
                    title: 'تعذر تحميل الفاتورة',
                    subtitle: _error ?? 'غير موجودة',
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
                        invoice.invoiceNo,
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
                          Chip(label: Text(invoice.status)),
                          Chip(
                            label: Text(
                              _paymentLabel(invoice.paymentMethod),
                            ),
                          ),
                          if (invoice.invoiceType != null)
                            Chip(label: Text(invoice.invoiceType!)),
                        ],
                      ),
                      const SizedBox(height: 16),
                      _DetailRow(
                        label: 'العميل',
                        value: invoice.clientName ?? 'عميل نقدي',
                      ),
                      if (invoice.clientPhone != null)
                        _DetailRow(
                          label: 'الهاتف',
                          value: invoice.clientPhone!,
                        ),
                      if (invoice.cashierName != null)
                        _DetailRow(
                          label: 'الكاشير',
                          value: invoice.cashierName!,
                        ),
                      _DetailRow(
                        label: 'الإجمالي',
                        value:
                            '${invoice.totalNet.toStringAsFixed(2)} ج.م',
                      ),
                      _DetailRow(
                        label: 'المدفوع',
                        value:
                            '${invoice.paidAmount.toStringAsFixed(2)} ج.م',
                      ),
                      _DetailRow(
                        label: 'المتبقي',
                        value:
                            '${invoice.remainingAmount.toStringAsFixed(2)} ج.م',
                      ),
                      if (invoice.createdAt != null)
                        _DetailRow(
                          label: 'التاريخ',
                          value: invoice.createdAt!,
                        ),
                      const SizedBox(height: 24),
                      Text(
                        'بنود الفاتورة',
                        style: Theme.of(context)
                            .textTheme
                            .titleMedium
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 8),
                      if (invoice.items.isEmpty)
                        Text(
                          'لا توجد بنود معروضة.',
                          style: Theme.of(context)
                              .textTheme
                              .bodyMedium
                              ?.copyWith(color: MqColors.steel),
                        ),
                      for (final item in invoice.items)
                        Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: ListTile(
                            title: Text(item.productName),
                            subtitle: Text(
                              [
                                if (item.unitName != null) item.unitName!,
                                'كمية ${item.quantity}',
                                '@ ${item.unitPrice.toStringAsFixed(2)}',
                              ].join(' · '),
                            ),
                            trailing: Text(
                              '${item.totalPrice.toStringAsFixed(2)} ج.م',
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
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
