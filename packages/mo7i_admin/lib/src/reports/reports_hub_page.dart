import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Reports hub: live dashboard-summary + catalog of report suites.
class ReportsHubPage extends StatefulWidget {
  const ReportsHubPage({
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
  final ReportsApi? client;

  @override
  State<ReportsHubPage> createState() => _ReportsHubPageState();
}

class _ReportsHubPageState extends State<ReportsHubPage> {
  late final ReportsApi _client;
  DashboardSummary? _summary;
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  static const _suites = <_ReportSuite>[
    _ReportSuite('المبيعات', 'ملخص فواتير اليوم والمدفوعات', Icons.receipt_long_outlined),
    _ReportSuite('المخزون', 'تنبيهات النقص وحركة الأصناف', Icons.inventory_2_outlined),
    _ReportSuite('الخزينة', 'السيولة والخزائن', Icons.account_balance_wallet_outlined),
    _ReportSuite('العملاء', 'الأرصدة والمتأخرات', Icons.people_outline),
    _ReportSuite('الموظفين', 'الحضور والرواتب (عرض لاحق)', Icons.badge_outlined),
  ];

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
            ? 'غير مصرح — تقارير لوحة القيادة تتطلب صلاحية مدير المتجر'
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

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'التقارير',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            'ملخص مباشر من الخادم + مجموعات التقارير المتاحة.',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: MqColors.steel,
                ),
          ),
          const SizedBox(height: 16),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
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
                : 'تعذر تحميل التقارير',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }

    final summary = _summary ?? const DashboardSummary();

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        children: [
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                'تعذر تحديث الملخص — عرض آخر حالة أو قيم فارغة.',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: MqColors.steel,
                    ),
              ),
            ),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              _KpiChip(
                label: 'مبيعات اليوم',
                value: '${summary.todaySalesTotal.toStringAsFixed(2)} ج.م',
              ),
              _KpiChip(
                label: 'فواتير اليوم',
                value: '${summary.todayInvoicesCount}',
              ),
              _KpiChip(
                label: 'رصيد الخزينة',
                value: '${summary.treasuryBalance.toStringAsFixed(2)} ج.م',
              ),
              _KpiChip(
                label: 'نقص مخزون',
                value: '${summary.lowStockCount}',
              ),
            ],
          ),
          const SizedBox(height: 20),
          Text(
            'مجموعات التقارير',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                  color: MqColors.pine,
                ),
          ),
          const SizedBox(height: 8),
          for (final suite in _suites)
            ListTile(
              leading: Icon(suite.icon, color: MqColors.pine),
              title: Text(suite.title),
              subtitle: Text(suite.subtitle),
              trailing: const Icon(Icons.chevron_left),
              onTap: () {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      'تفاصيل «${suite.title}» ستُبنى لاحقاً — الملخص المباشر متاح أعلاه.',
                    ),
                  ),
                );
              },
            ),
          if (summary.recentInvoices.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(
              'أحدث الفواتير',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: MqColors.pine,
                  ),
            ),
            const SizedBox(height: 4),
            for (final invoice in summary.recentInvoices.take(5))
              ListTile(
                dense: true,
                title: Text(invoice.invoiceNumber),
                subtitle: Text(invoice.cashierName ?? '—'),
                trailing: Text(
                  '${invoice.totalAmount.toStringAsFixed(2)} ج.م',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
          ],
          if (summary.recentInvoices.isEmpty &&
              summary.todayInvoicesCount == 0 &&
              summary.todaySalesTotal == 0)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: Text(
                'لا توجد بيانات تقرير لهذا اليوم بعد.',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: MqColors.steel,
                    ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ReportSuite {
  const _ReportSuite(this.title, this.subtitle, this.icon);
  final String title;
  final String subtitle;
  final IconData icon;
}

class _KpiChip extends StatelessWidget {
  const _KpiChip({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 160,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: MqColors.steel.withValues(alpha: 0.25)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: MqColors.steel,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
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
