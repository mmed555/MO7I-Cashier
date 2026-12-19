import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../theme/muqtaren_brand_widgets.dart';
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

/// Merchant `/admin` hub aligned with web `/admin` (hero banner, 6 rich quick
/// launch tiles, 4 tinted KPI cards, real invoices data table, low stock card).
class AdminDashboardPage extends StatefulWidget {
  const AdminDashboardPage({
    super.key,
    required this.session,
    this.apiBaseUrl = kDefaultMuqtarenApiBase,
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
    } on MuqtarenApiException catch (e) {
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
      child: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading && _summary == null) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null && _summary == null) {
      return _StatePane(
        icon: _forbidden
            ? Icons.lock_outline_rounded
            : _offline
                ? Icons.wifi_off_rounded
                : Icons.error_outline_rounded,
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
          final width = constraints.maxWidth;
          final wide = width >= 900;
          final pad = width >= 640 ? 20.0 : 14.0;

          return ListView(
            padding: EdgeInsets.all(pad),
            children: [
              // 1. Hero Header Banner Card (matches web /admin top card)
              _HeroHeaderCard(
                compact: width < 640,
                onOpenPos: () => _open(AdminModule.pos),
                onRefresh: _load,
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: MqColors.amberSoft,
                    borderRadius: BorderRadius.circular(MqRadii.md),
                    border: Border.all(color: MqColors.amberBorder),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.info_outline_rounded,
                        size: 18,
                        color: MqColors.amber,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'تعذر تحديث الملخص — عرض آخر حالة.',
                          style:
                              Theme.of(context).textTheme.bodySmall?.copyWith(
                                    color: MqColors.amberText,
                                    fontWeight: FontWeight.w700,
                                  ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 16),

              // 2. 6-Tile Quick Launch Grid
              _QuickActionsGrid(maxWidth: width, onOpen: _open),
              const SizedBox(height: 16),

              // 3. 4 Tinted KPI Cards
              _KpiGrid(
                maxWidth: width,
                children: [
                  _KpiCard(
                    label: 'إجمالي مبيعات اليوم',
                    value: formatMqMoney(summary.todaySalesTotal),
                    subtitle: 'إجمالي صافي المبيعات لليوم الحالي',
                    icon: Icons.monetization_on_outlined,
                    tone: MqTone.mint,
                    valueKey: const Key('kpi-today-sales'),
                  ),
                  _KpiCard(
                    label: 'عدد الفواتير الصادرة',
                    value: '${summary.todayInvoicesCount} فاتورة',
                    subtitle: summary.todayInvoicesCount > 0
                        ? 'متوسط الفاتورة: ${formatMqMoney(average)}'
                        : 'لا توجد فواتير مبيعات اليوم حتى الآن',
                    icon: Icons.shopping_cart_outlined,
                    tone: MqTone.blue,
                  ),
                  _KpiCard(
                    label: 'نقدية الخزينة الحالية',
                    value: formatMqMoney(summary.treasuryBalance),
                    subtitle: 'مجموع أرصدة الخزائن النشطة',
                    icon: Icons.account_balance_wallet_outlined,
                    tone: MqTone.purple,
                  ),
                  _KpiCard(
                    label: 'تنبيهات النواقص',
                    value: '${summary.lowStockCount} صنف',
                    subtitle: summary.lowStockCount > 0
                        ? 'أصناف تحت الحد الأدنى أو نافدة'
                        : 'لا توجد تنبيهات مخزون عاجلة',
                    icon: Icons.warning_amber_rounded,
                    tone: MqTone.amber,
                  ),
                ],
              ),
              const SizedBox(height: 18),

              // 4. Main Split: Invoices Data Table (2 cols) + Low Stock Card (1 col)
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
                    const SizedBox(width: 18),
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

              // 5. Sleek Nova defer strip
              const _NovaDeferCard(),
              const SizedBox(height: 8),
            ],
          );
        },
      ),
    );
  }
}

class _HeroHeaderCard extends StatelessWidget {
  const _HeroHeaderCard({
    required this.compact,
    required this.onOpenPos,
    required this.onRefresh,
  });

  final bool compact;
  final VoidCallback onOpenPos;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    final titleBlock = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              'لوحة قيادة المتجر',
              key: const Key('admin-dashboard-title'),
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: mqHeading(context),
                    fontWeight: FontWeight.w900,
                    fontSize: compact ? 18 : 21,
                  ),
            ),
            const MuqtarenStatusPill(
              label: 'اليوم',
              tone: MqTone.pine,
            ),
          ],
        ),
        const SizedBox(height: 4),
        Text(
          'متابعة فورية للمبيعات، النقدية، حركة الكاشيرية والمخزون الحي',
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: _Mq.muted(context),
                fontSize: 12.5,
              ),
        ),
      ],
    );

    final actions = Wrap(
      spacing: 8,
      runSpacing: 8,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Tooltip(
          message: 'تحديث',
          child: OutlinedButton(
            onPressed: onRefresh,
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(42, 42),
              padding: const EdgeInsets.symmetric(horizontal: 10),
            ),
            child: const Icon(Icons.refresh_rounded, size: 18),
          ),
        ),
        FilledButton.icon(
          onPressed: onOpenPos,
          style: FilledButton.styleFrom(
            backgroundColor: MqColors.pine,
            foregroundColor: Colors.white,
            minimumSize: const Size(44, 42),
            padding: EdgeInsets.symmetric(horizontal: compact ? 12 : 16),
          ),
          icon: const Icon(Icons.shopping_cart_outlined, size: 18),
          label: const Text('نقطة البيع (الكاشير)'),
        ),
      ],
    );

    return MuqtarenCard(
      padding: EdgeInsets.all(compact ? 16 : 20),
      child: compact
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                titleBlock,
                const SizedBox(height: 12),
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: actions,
                ),
              ],
            )
          : Row(
              children: [
                Expanded(child: titleBlock),
                const SizedBox(width: 16),
                actions,
              ],
            ),
    );
  }
}

class _QuickActionsGrid extends StatelessWidget {
  const _QuickActionsGrid({required this.maxWidth, required this.onOpen});

  final double maxWidth;
  final ValueChanged<AdminModule> onOpen;

  @override
  Widget build(BuildContext context) {
    final tiles = <Widget>[
      _HeroQuickTile(
        key: const Key('admin-open-pos'),
        title: 'فتح الكاشير',
        subtitle: 'فاتورة سريعة',
        icon: Icons.shopping_cart_outlined,
        onTap: () => onOpen(AdminModule.pos),
      ),
      _QuickTile(
        title: 'المنتجات',
        subtitle: 'باركود / تسعير',
        icon: Icons.add_rounded,
        tone: MqTone.mint,
        onTap: () => onOpen(AdminModule.products),
      ),
      _QuickTile(
        title: 'المخازن',
        subtitle: 'مراجعة الكميات',
        icon: Icons.inventory_2_outlined,
        tone: MqTone.blue,
        onTap: () => onOpen(AdminModule.warehouses),
      ),
      _QuickTile(
        title: 'المبيعات',
        subtitle: 'سجل الفواتير',
        icon: Icons.receipt_long_outlined,
        tone: MqTone.amber,
        onTap: () => onOpen(AdminModule.sales),
      ),
      _QuickTile(
        title: 'الخزينة',
        subtitle: 'نثريات وأرصدة',
        icon: Icons.account_balance_wallet_outlined,
        tone: MqTone.purple,
        onTap: () => onOpen(AdminModule.treasury),
      ),
      _QuickTile(
        title: 'التقارير',
        subtitle: 'ملخص الأداء',
        icon: Icons.bar_chart_rounded,
        tone: MqTone.danger,
        onTap: () => onOpen(AdminModule.reports),
      ),
    ];

    final columns = maxWidth >= 1080
        ? 6
        : maxWidth >= 660
            ? 3
            : 2;
    return _ResponsiveGrid(
      columns: columns,
      spacing: 12,
      runSpacing: 12,
      children: tiles,
    );
  }
}

class _HeroQuickTile extends StatelessWidget {
  const _HeroQuickTile({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: AlignmentDirectional.centerStart,
          end: AlignmentDirectional.centerEnd,
          colors: [MqColors.pine, MqColors.emerald],
        ),
        borderRadius: BorderRadius.circular(MqRadii.lg),
        boxShadow: MqShadows.softEmerald,
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(MqRadii.lg),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(MqRadii.md),
                  ),
                  alignment: Alignment.center,
                  child: Icon(icon, color: Colors.white, size: 20),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 1),
                      Text(
                        subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Color(0xFFDCFCE7),
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _QuickTile extends StatelessWidget {
  const _QuickTile({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.tone,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final MqTone tone;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final dark = _Mq.dark(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: _Mq.card(context),
        borderRadius: BorderRadius.circular(MqRadii.lg),
        border: Border.all(color: _Mq.border(context)),
        boxShadow: MqShadows.cardFor(context),
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(MqRadii.lg),
          hoverColor: dark ? MqColors.elevated : MqColors.canvas,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            child: Row(
              children: [
                MuqtarenIconBadge(
                  icon: icon,
                  tone: tone,
                  size: 40,
                  iconSize: 20,
                  bordered: false,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: mqHeading(context),
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 1),
                      Text(
                        subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: _Mq.muted(context),
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _KpiGrid extends StatelessWidget {
  const _KpiGrid({required this.maxWidth, required this.children});

  final double maxWidth;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final columns = maxWidth >= 960
        ? 4
        : maxWidth >= 520
            ? 2
            : 1;
    return _ResponsiveGrid(
      columns: columns,
      spacing: 14,
      runSpacing: 14,
      children: children,
    );
  }
}

class _ResponsiveGrid extends StatelessWidget {
  const _ResponsiveGrid({
    required this.columns,
    required this.spacing,
    required this.runSpacing,
    required this.children,
  });

  final int columns;
  final double spacing;
  final double runSpacing;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var i = 0; i < children.length; i += columns) {
      final slice = children.skip(i).take(columns).toList();
      rows.add(
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var j = 0; j < columns; j++) ...[
              if (j > 0) SizedBox(width: spacing),
              Expanded(
                child: j < slice.length ? slice[j] : const SizedBox.shrink(),
              ),
            ],
          ],
        ),
      );
      if (i + columns < children.length) {
        rows.add(SizedBox(height: runSpacing));
      }
    }
    return Column(children: rows);
  }
}

class _KpiCard extends StatelessWidget {
  const _KpiCard({
    required this.label,
    required this.value,
    required this.subtitle,
    required this.icon,
    required this.tone,
    this.valueKey,
  });

  final String label;
  final String value;
  final String subtitle;
  final IconData icon;
  final MqTone tone;
  final Key? valueKey;

  @override
  Widget build(BuildContext context) {
    return MuqtarenCard(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: _Mq.muted(context),
                        fontWeight: FontWeight.w700,
                        fontSize: 12.5,
                      ),
                ),
              ),
              const SizedBox(width: 8),
              MuqtarenIconBadge(
                icon: icon,
                tone: tone,
                size: 40,
                iconSize: 20,
              ),
            ],
          ),
          const SizedBox(height: 12),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: AlignmentDirectional.centerStart,
            child: Text(
              value,
              key: valueKey,
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: mqHeading(context),
                    fontWeight: FontWeight.w900,
                    fontSize: 24,
                    height: 1.15,
                  ),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            subtitle,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: _Mq.muted(context),
                  fontSize: 11.5,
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
    final dark = _Mq.dark(context);
    final headerBg = dark ? MqColors.elevated : MqColors.subtle;
    final divider = _Mq.border(context);

    return MuqtarenCard(
      padding: const EdgeInsets.all(20),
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
                      'آخر فواتير المبيعات',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            color: mqHeading(context),
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'أحدث الفواتير المسجلة في النظام',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: _Mq.muted(context),
                            fontSize: 12,
                          ),
                    ),
                  ],
                ),
              ),
              TextButton.icon(
                onPressed: onOpenSales,
                iconAlignment: IconAlignment.end,
                icon: const Icon(Icons.north_west_rounded, size: 15),
                label: const Text('عرض كل الفواتير'),
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (invoices.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 36),
              child: Text(
                'لا توجد فواتير مبيعات مسجلة لعرضها',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: _Mq.muted(context),
                      fontWeight: FontWeight.w700,
                    ),
              ),
            )
          else
            LayoutBuilder(
              builder: (context, constraints) {
                final tableWidth =
                    constraints.maxWidth > 540 ? constraints.maxWidth : 540.0;
                return SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: SizedBox(
                    width: tableWidth,
                    child: Column(
                      children: [
                        // Table Header
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: headerBg,
                            border: Border.symmetric(
                              horizontal: BorderSide(color: divider),
                            ),
                          ),
                          child: const Row(
                            children: [
                              _ThCell('رقم الفاتورة', flex: 3),
                              _ThCell('الوقت', flex: 1),
                              _ThCell('الكاشير', flex: 2),
                              _ThCell('الإجمالي', flex: 2),
                              _ThCell('إجراء', flex: 1, center: true),
                            ],
                          ),
                        ),
                        // Table Rows
                        for (final invoice in invoices.take(10))
                          _InvoiceTableRow(
                            invoice: invoice,
                            divider: divider,
                            onTap: onOpenSales,
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
        ],
      ),
    );
  }
}

class _ThCell extends StatelessWidget {
  const _ThCell(this.text, {required this.flex, this.center = false});

  final String text;
  final int flex;
  final bool center;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      flex: flex,
      child: Text(
        text,
        textAlign: center ? TextAlign.center : TextAlign.start,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w800,
          color: _Mq.muted(context),
        ),
      ),
    );
  }
}

class _InvoiceTableRow extends StatelessWidget {
  const _InvoiceTableRow({
    required this.invoice,
    required this.divider,
    required this.onTap,
  });

  final DashboardRecentInvoice invoice;
  final Color divider;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final number =
        invoice.invoiceNumber.isEmpty ? '—' : invoice.invoiceNumber;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: divider)),
          ),
          child: Row(
            children: [
              Expanded(
                flex: 3,
                child: Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text(
                    number,
                    textAlign: TextAlign.right,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: mqHeading(context),
                    ),
                  ),
                ),
              ),
              Expanded(
                flex: 1,
                child: Text(
                  _invoiceTime(invoice.createdAt),
                  style: TextStyle(
                    fontSize: 12,
                    color: _Mq.muted(context),
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Expanded(
                flex: 2,
                child: Text(
                  invoice.cashierName ?? '—',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: _Mq.body(context),
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Expanded(
                flex: 2,
                child: Text(
                  formatMqMoney(invoice.totalAmount),
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w800,
                    color: mqHeading(context),
                  ),
                ),
              ),
              Expanded(
                flex: 1,
                child: Center(
                  child: Icon(
                    Icons.visibility_outlined,
                    size: 18,
                    color: _Mq.muted(context),
                  ),
                ),
              ),
            ],
          ),
        ),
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
    final dark = _Mq.dark(context);
    return MuqtarenCard(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const MuqtarenIconBadge(
                icon: Icons.warning_amber_rounded,
                tone: MqTone.amber,
                size: 36,
                iconSize: 18,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'نواقص المخزن العاجلة',
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                            color: mqHeading(context),
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    Text(
                      'أصناف وصلت للحد الأدنى أو نافدة',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: _Mq.muted(context),
                            fontSize: 11,
                          ),
                    ),
                  ],
                ),
              ),
              TextButton(
                onPressed: onOpenWarehouses,
                child: const Text('إدارة'),
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (items.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 28),
              child: Text(
                'لا توجد أصناف ناقصة أو تحت الحد الأدنى',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: _Mq.muted(context),
                      fontWeight: FontWeight.w700,
                    ),
              ),
            )
          else
            Column(
              children: [
                for (final item in items) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: dark ? MqColors.elevated : MqColors.canvas,
                      borderRadius: BorderRadius.circular(MqRadii.md),
                      border: Border.all(color: _Mq.border(context)),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            item.name,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 12.5,
                              color: mqHeading(context),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 3,
                              ),
                              decoration: BoxDecoration(
                                color: item.stockQuantity <= 0
                                    ? MqColors.dangerSoft
                                    : MqColors.amberSoft,
                                borderRadius: BorderRadius.circular(6),
                                border: Border.all(
                                  color: item.stockQuantity <= 0
                                      ? MqColors.dangerBorder
                                      : MqColors.amberBorder,
                                ),
                              ),
                              child: Text(
                                item.stockQuantity <= 0
                                    ? 'نافد'
                                    : 'متبقي: ${formatMqQty(item.stockQuantity)}',
                                style: TextStyle(
                                  color: item.stockQuantity <= 0
                                      ? MqColors.danger
                                      : MqColors.amberText,
                                  fontWeight: FontWeight.w900,
                                  fontSize: 11.5,
                                ),
                              ),
                            ),
                            if (item.minStockLevel != null) ...[
                              const SizedBox(height: 3),
                              Text(
                                'حد الطلب: ${formatMqQty(item.minStockLevel!)}',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  color: _Mq.muted(context),
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                ],
              ],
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
    final c = MqToneColors.of(context, MqTone.purple);
    return MuqtarenCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      borderColor: c.border,
      child: Row(
        children: [
          const MuqtarenIconBadge(
            icon: Icons.auto_awesome_outlined,
            tone: MqTone.purple,
            size: 38,
            iconSize: 19,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'نوفا',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                ),
                const SizedBox(height: 2),
                Text(
                  'بث نوفا المباشر خارج هذه الموجة. مؤشرات اليوم أعلاه من تقارير الخادم.',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: _Mq.muted(context),
                        fontSize: 12,
                      ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          const MuqtarenStatusPill(
            label: 'المحادثة الصوتية مؤجلة في هذا الإصدار',
            tone: MqTone.purple,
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
          child: MuqtarenCard(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                MuqtarenIconBadge(
                  icon: icon,
                  tone: MqTone.pine,
                  size: 56,
                  iconSize: 28,
                ),
                const SizedBox(height: 16),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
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
                const SizedBox(height: 18),
                FilledButton(onPressed: onAction, child: Text(actionLabel)),
              ],
            ),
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
      dark(context) ? MqColors.surface : MqColors.card;

  static Color border(BuildContext context) =>
      dark(context) ? MqColors.elevated : MqColors.border;

  static Color body(BuildContext context) =>
      dark(context) ? MqColors.canvas : MqColors.text;

  static Color muted(BuildContext context) =>
      dark(context) ? MqColors.steel : MqColors.textMuted;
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
