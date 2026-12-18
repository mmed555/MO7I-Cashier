import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Shell destinations the dashboard can open. The shell owns the index map.
enum AdminModule {
  pos,
  products,
  warehouses,
  sales,
  treasury,
  reports,
}

/// Merchant `/admin` hub. KPIs come from `ReportsClient.dashboardSummary`.
class AdminDashboardPage extends StatefulWidget {
  const AdminDashboardPage({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.client,
    this.onOpenModule,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final ReportsApi? client;
  final ValueChanged<AdminModule>? onOpenModule;

  @override
  State<AdminDashboardPage> createState() => _AdminDashboardPageState();
}

class _AdminDashboardPageState extends State<AdminDashboardPage> {
  late final ReportsApi _client;
  DashboardSummary? _summary;
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        ReportsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _offline = false;
      _forbidden = false;
    });
    try {
      final summary = await _client.dashboardSummary();
      if (!mounted) return;
      setState(() {
        _summary = summary;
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
            ? 'غير مصرح — لوحة القيادة تتطلب صلاحية مدير المتجر'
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

  void _open(AdminModule module) => widget.onOpenModule?.call(module);

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Padding(
        padding: const EdgeInsetsDirectional.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'لوحة قيادة المتجر',
              key: const Key('admin-dashboard-title'),
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: _Mq.heading(context),
                    fontWeight: FontWeight.w800,
                  ),
            ),
            const SizedBox(height: 8),
            Text(
              'متابعة فورية للمبيعات، النقدية، حركة الكاشيرية والمخزون الحي',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: _Mq.muted(context),
                  ),
            ),
            const SizedBox(height: 16),
            Expanded(child: _buildBody()),
          ],
        ),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading && _summary == null) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null && _summary == null) {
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
                : 'تعذر تحميل لوحة القيادة',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }

    final summary = _summary ?? const DashboardSummary();
    final average = summary.todayInvoicesCount > 0
        ? summary.todaySalesTotal / summary.todayInvoicesCount
        : 0.0;

    return RefreshIndicator(
      onRefresh: _load,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 840;
          return ListView(
            children: [
              if (_error != null)
                Padding(
                  padding: const EdgeInsetsDirectional.only(bottom: 16),
                  child: Text(
                    'تعذر تحديث الملخص — عرض آخر حالة.',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: _Mq.muted(context),
                        ),
                  ),
                ),
              _QuickActions(onOpen: _open),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _KpiCard(
                    label: 'إجمالي مبيعات اليوم',
                    value: _money(summary.todaySalesTotal),
                    subtitle: 'إجمالي صافي المبيعات لليوم الحالي',
                    icon: Icons.payments_outlined,
                    valueKey: const Key('kpi-today-sales'),
                  ),
                  _KpiCard(
                    label: 'عدد الفواتير الصادرة',
                    value: '${summary.todayInvoicesCount} فاتورة',
                    subtitle: summary.todayInvoicesCount > 0
                        ? 'متوسط الفاتورة: ${_money(average)}'
                        : 'لا توجد فواتير مبيعات اليوم حتى الآن',
                    icon: Icons.receipt_long_outlined,
                  ),
                  _KpiCard(
                    label: 'نقدية الخزينة الحالية',
                    value: _money(summary.treasuryBalance),
                    subtitle: 'مجموع أرصدة الخزائن النشطة',
                    icon: Icons.account_balance_wallet_outlined,
                  ),
                  _KpiCard(
                    label: 'تنبيهات النواقص',
                    value: '${summary.lowStockCount} صنف',
                    subtitle: summary.lowStockCount > 0
                        ? 'أصناف تحت الحد الأدنى أو نافدة'
                        : 'لا توجد تنبيهات مخزون عاجلة',
                    icon: Icons.warning_amber_outlined,
                  ),
                ],
              ),
              const SizedBox(height: 16),
              if (wide)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      flex: 2,
                      child: _InvoicesCard(
                        invoices: summary.recentInvoices,
                        onOpenSales: () => _open(AdminModule.sales),
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: _LowStockCard(
                        items: summary.lowStockItems,
                        onOpenWarehouses: () => _open(AdminModule.warehouses),
                      ),
                    ),
                  ],
                )
              else ...[
                _InvoicesCard(
                  invoices: summary.recentInvoices,
                  onOpenSales: () => _open(AdminModule.sales),
                ),
                const SizedBox(height: 16),
                _LowStockCard(
                  items: summary.lowStockItems,
                  onOpenWarehouses: () => _open(AdminModule.warehouses),
                ),
              ],
              const SizedBox(height: 16),
              const _NovaDeferCard(),
            ],
          );
        },
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({required this.onOpen});

  final ValueChanged<AdminModule> onOpen;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        FilledButton.icon(
          key: const Key('admin-open-pos'),
          onPressed: () => onOpen(AdminModule.pos),
          icon: const Icon(Icons.point_of_sale_outlined),
          label: const Text('فتح الكاشير'),
        ),
        _ActionButton(
          label: 'المنتجات',
          icon: Icons.inventory_2_outlined,
          onPressed: () => onOpen(AdminModule.products),
        ),
        _ActionButton(
          label: 'المخازن',
          icon: Icons.warehouse_outlined,
          onPressed: () => onOpen(AdminModule.warehouses),
        ),
        _ActionButton(
          label: 'المبيعات',
          icon: Icons.receipt_long_outlined,
          onPressed: () => onOpen(AdminModule.sales),
        ),
        _ActionButton(
          label: 'الخزينة',
          icon: Icons.account_balance_wallet_outlined,
          onPressed: () => onOpen(AdminModule.treasury),
        ),
        _ActionButton(
          label: 'التقارير',
          icon: Icons.bar_chart_outlined,
          onPressed: () => onOpen(AdminModule.reports),
        ),
      ],
    );
  }
}

class _ActionButton extends StatelessWidget {
  const _ActionButton({
    required this.label,
    required this.icon,
    required this.onPressed,
  });

  final String label;
  final IconData icon;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final dark = _Mq.dark(context);
    return OutlinedButton.icon(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        foregroundColor: dark ? MqColors.canvas : MqColors.pine,
        minimumSize: const Size(48, 48),
        side: BorderSide(color: dark ? MqColors.elevated : MqColors.pine),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      icon: Icon(icon),
      label: Text(label),
    );
  }
}

class _KpiCard extends StatelessWidget {
  const _KpiCard({
    required this.label,
    required this.value,
    required this.subtitle,
    required this.icon,
    this.valueKey,
  });

  final String label;
  final String value;
  final String subtitle;
  final IconData icon;
  final Key? valueKey;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 220,
      padding: const EdgeInsetsDirectional.all(16),
      decoration: BoxDecoration(
        color: _Mq.card(context),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: _Mq.border(context)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: _Mq.muted(context),
                      ),
                ),
              ),
              Icon(icon, color: _Mq.icon(context), size: 24),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            value,
            key: valueKey,
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: _Mq.heading(context),
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 8),
          Text(
            subtitle,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: _Mq.muted(context),
                ),
          ),
        ],
      ),
    );
  }
}

class _InvoicesCard extends StatelessWidget {
  const _InvoicesCard({required this.invoices, required this.onOpenSales});

  final List<DashboardRecentInvoice> invoices;
  final VoidCallback onOpenSales;

  @override
  Widget build(BuildContext context) {
    return _SectionCard(
      title: 'آخر فواتير المبيعات',
      subtitle: 'أحدث الفواتير المسجلة في النظام',
      actionLabel: 'عرض كل الفواتير',
      onAction: onOpenSales,
      child: invoices.isEmpty
          ? Padding(
              padding: const EdgeInsetsDirectional.symmetric(vertical: 24),
              child: Text(
                'لا توجد فواتير مبيعات مسجلة لعرضها',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: _Mq.muted(context),
                      fontWeight: FontWeight.w700,
                    ),
              ),
            )
          : Column(
              children: [
                for (final invoice in invoices.take(10))
                  _InvoiceRow(invoice: invoice, onTap: onOpenSales),
              ],
            ),
    );
  }
}

class _InvoiceRow extends StatelessWidget {
  const _InvoiceRow({required this.invoice, required this.onTap});

  final DashboardRecentInvoice invoice;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final number =
        invoice.invoiceNumber.isEmpty ? '—' : invoice.invoiceNumber;
    return TextButton(
      onPressed: onTap,
      style: TextButton.styleFrom(
        foregroundColor: _Mq.body(context),
        minimumSize: const Size(double.infinity, 48),
        padding: const EdgeInsetsDirectional.symmetric(vertical: 8),
        alignment: AlignmentDirectional.centerStart,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  number,
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: _Mq.body(context),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${_invoiceTime(invoice.createdAt)} · ${invoice.cashierName ?? '—'}',
                  style: TextStyle(color: _Mq.muted(context)),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Text(
            _money(invoice.totalAmount),
            style: TextStyle(
              fontWeight: FontWeight.w800,
              color: _Mq.heading(context),
            ),
          ),
        ],
      ),
    );
  }
}

class _LowStockCard extends StatelessWidget {
  const _LowStockCard({required this.items, required this.onOpenWarehouses});

  final List<DashboardLowStockItem> items;
  final VoidCallback onOpenWarehouses;

  @override
  Widget build(BuildContext context) {
    return _SectionCard(
      title: 'نواقص المخزن العاجلة',
      subtitle: 'أصناف وصلت للحد الأدنى أو نافدة',
      actionLabel: 'المخازن',
      onAction: onOpenWarehouses,
      child: items.isEmpty
          ? Padding(
              padding: const EdgeInsetsDirectional.symmetric(vertical: 24),
              child: Text(
                'لا توجد أصناف ناقصة أو تحت الحد الأدنى',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: _Mq.muted(context),
                      fontWeight: FontWeight.w700,
                    ),
              ),
            )
          : Column(
              children: [
                for (final item in items)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(bottom: 8),
                    child: Container(
                      padding: const EdgeInsetsDirectional.all(8),
                      decoration: BoxDecoration(
                        color: _Mq.dark(context)
                            ? MqColors.elevated
                            : MqColors.canvas,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: _Mq.border(context)),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              item.name,
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: _Mq.body(context),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsetsDirectional.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: MqColors.gold,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              item.stockQuantity <= 0
                                  ? 'نافد'
                                  : 'متبقي: ${_qty(item.stockQuantity)}',
                              style: const TextStyle(
                                color: MqColors.obsidian,
                                fontWeight: FontWeight.w800,
                                fontSize: 12,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}

class _NovaDeferCard extends StatelessWidget {
  const _NovaDeferCard();

  @override
  Widget build(BuildContext context) {
    return _SectionCard(
      title: 'نوفا',
      subtitle: 'المحادثة الصوتية مؤجلة في هذا الإصدار',
      child: Text(
        'بث نوفا المباشر خارج هذه الموجة. مؤشرات اليوم أعلاه من تقارير الخادم.',
        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: _Mq.body(context),
            ),
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({
    required this.title,
    required this.subtitle,
    required this.child,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String subtitle;
  final Widget child;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsetsDirectional.all(16),
      decoration: BoxDecoration(
        color: _Mq.card(context),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: _Mq.border(context)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            color: _Mq.heading(context),
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      subtitle,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: _Mq.muted(context),
                          ),
                    ),
                  ],
                ),
              ),
              if (actionLabel != null && onAction != null)
                TextButton(
                  onPressed: onAction,
                  style: TextButton.styleFrom(
                    foregroundColor: _Mq.heading(context),
                    minimumSize: const Size(48, 48),
                  ),
                  child: Text(actionLabel!),
                ),
            ],
          ),
          const SizedBox(height: 8),
          child,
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
          padding: const EdgeInsetsDirectional.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 48, color: _Mq.icon(context)),
              const SizedBox(height: 16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      color: _Mq.heading(context),
                      fontWeight: FontWeight.w700,
                    ),
              ),
              const SizedBox(height: 8),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: _Mq.muted(context),
                    ),
              ),
              const SizedBox(height: 16),
              FilledButton(onPressed: onAction, child: Text(actionLabel)),
            ],
          ),
        ),
      ),
    );
  }
}

class _Mq {
  static bool dark(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark;

  static Color card(BuildContext context) =>
      dark(context) ? MqColors.surface : Colors.white;

  static Color border(BuildContext context) => dark(context)
      ? MqColors.elevated
      : MqColors.steel.withValues(alpha: 0.35);

  static Color heading(BuildContext context) =>
      dark(context) ? MqColors.canvas : MqColors.pine;

  static Color body(BuildContext context) =>
      dark(context) ? MqColors.canvas : MqColors.text;

  static Color muted(BuildContext context) =>
      dark(context) ? MqColors.steel : MqColors.textMuted;

  static Color icon(BuildContext context) =>
      dark(context) ? MqColors.emerald : MqColors.pine;
}

String _money(double value) => '${value.toStringAsFixed(2)} ج.م';

String _qty(double value) {
  if (value == value.roundToDouble()) return value.toStringAsFixed(0);
  return value.toStringAsFixed(2);
}

String _invoiceTime(String? iso) {
  if (iso == null || iso.isEmpty) return '—';
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return '—';
  final local = parsed.toLocal();
  final hour = local.hour.toString().padLeft(2, '0');
  final minute = local.minute.toString().padLeft(2, '0');
  return '$hour:$minute';
}
