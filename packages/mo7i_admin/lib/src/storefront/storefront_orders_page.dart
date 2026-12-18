import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Storefront-mode orders: website / delivery sales invoices list + detail.
class StorefrontOrdersPage extends StatefulWidget {
  const StorefrontOrdersPage({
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
  State<StorefrontOrdersPage> createState() => _StorefrontOrdersPageState();
}

class _StorefrontOrdersPageState extends State<StorefrontOrdersPage> {
  late final SalesInvoicesApi _client;
  final _search = TextEditingController();
  Timer? _debounce;

  List<SalesInvoice> _orders = [];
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
      final result = await _client.list(search: query, perPage: 100);
      if (!mounted) return;
      final filtered = result.invoices.where((i) => i.isStorefrontOrder).toList();
      setState(() {
        _orders = filtered;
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

  void _openDetail(SalesInvoice order) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => StorefrontOrderDetailPage(
          session: widget.session,
          invoiceId: order.id,
          initial: order,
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
        return 'مكتمل';
      case 'voided':
        return 'ملغى';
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
            'الطلبات',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            'طلبات المتجر الإلكتروني (المصدر: الموقع / التوصيل)',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: MqColors.steel,
                ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'بحث برقم الطلب أو اسم/هاتف العميل…',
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
                : 'تعذر تحميل الطلبات',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: () => _load(_search.text),
      );
    }
    if (_orders.isEmpty) {
      return _StatePane(
        icon: Icons.shopping_bag_outlined,
        title: 'لا توجد طلبات متجر',
        subtitle: _search.text.trim().isEmpty
            ? 'لم تُسجَّل طلبات من واجهة المتجر بعد.'
            : 'لا نتائج مطابقة لـ «${_search.text.trim()}».',
        actionLabel: 'تحديث',
        onAction: () => _load(_search.text),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _load(_search.text),
      child: ListView.separated(
        itemCount: _orders.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final order = _orders[index];
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: MqColors.pine.withValues(alpha: 0.1),
              child: Icon(
                order.isVoided
                    ? Icons.cancel_outlined
                    : Icons.shopping_bag_outlined,
                color: MqColors.pine,
              ),
            ),
            title: Text(order.invoiceNo),
            subtitle: Text(
              [
                order.clientName ?? 'عميل المتجر',
                _paymentLabel(order.paymentMethod),
                _statusLabel(order.status),
                if (order.source != null && order.source!.isNotEmpty)
                  order.source!,
              ].join(' · '),
            ),
            trailing: Text(
              '${order.totalNet.toStringAsFixed(2)} ج.م',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                decoration:
                    order.isVoided ? TextDecoration.lineThrough : null,
              ),
            ),
            onTap: () => _openDetail(order),
          );
        },
      ),
    );
  }
}

class StorefrontOrderDetailPage extends StatefulWidget {
  const StorefrontOrderDetailPage({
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
  State<StorefrontOrderDetailPage> createState() =>
      _StorefrontOrderDetailPageState();
}

class _StorefrontOrderDetailPageState extends State<StorefrontOrderDetailPage> {
  SalesInvoice? _order;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _order = widget.initial;
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final order = await widget.client.getById(widget.invoiceId);
      if (!mounted) return;
      setState(() {
        _order = order;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
        _order ??= widget.initial;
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
    final order = _order;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(order?.invoiceNo ?? 'تفاصيل الطلب'),
        ),
        body: _loading && order == null
            ? const Center(child: CircularProgressIndicator())
            : order == null
                ? _StatePane(
                    icon: Icons.error_outline,
                    title: 'تعذر تحميل الطلب',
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
                        order.invoiceNo,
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
                          Chip(label: Text(order.status)),
                          Chip(
                            label: Text(
                              _paymentLabel(order.paymentMethod),
                            ),
                          ),
                          if (order.source != null)
                            Chip(label: Text(order.source!)),
                          if (order.invoiceType != null)
                            Chip(label: Text(order.invoiceType!)),
                        ],
                      ),
                      const SizedBox(height: 16),
                      _DetailRow(
                        label: 'العميل',
                        value: order.clientName ?? 'عميل المتجر',
                      ),
                      if (order.clientPhone != null)
                        _DetailRow(
                          label: 'الهاتف',
                          value: order.clientPhone!,
                        ),
                      _DetailRow(
                        label: 'الإجمالي',
                        value: '${order.totalNet.toStringAsFixed(2)} ج.م',
                      ),
                      _DetailRow(
                        label: 'المتبقي',
                        value:
                            '${order.remainingAmount.toStringAsFixed(2)} ج.م',
                      ),
                      if (order.notes != null && order.notes!.isNotEmpty)
                        _DetailRow(label: 'ملاحظات', value: order.notes!),
                      if (order.createdAt != null)
                        _DetailRow(label: 'التاريخ', value: order.createdAt!),
                      const SizedBox(height: 24),
                      Text(
                        'بنود الطلب',
                        style: Theme.of(context)
                            .textTheme
                            .titleMedium
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 8),
                      if (order.items.isEmpty)
                        Text(
                          'لا توجد بنود.',
                          style: Theme.of(context)
                              .textTheme
                              .bodyMedium
                              ?.copyWith(color: MqColors.steel),
                        )
                      else
                        ...order.items.map(
                          (item) => ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: Text(item.productName),
                            subtitle: Text(
                              [
                                if (item.unitName != null) item.unitName!,
                                '× ${item.quantity}',
                              ].join(' · '),
                            ),
                            trailing: Text(
                              '${item.totalPrice.toStringAsFixed(2)} ج.م',
                              style:
                                  const TextStyle(fontWeight: FontWeight.w700),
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
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          SizedBox(
            width: 100,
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
              style: const TextStyle(fontWeight: FontWeight.w600),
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
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 48, color: MqColors.steel),
            const SizedBox(height: 12),
            Text(
              title,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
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
            const SizedBox(height: 16),
            OutlinedButton(
              onPressed: onAction,
              child: Text(actionLabel),
            ),
          ],
        ),
      ),
    );
  }
}
