import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:url_launcher/url_launcher.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

/// Customers at or above 80% of their credit limit. Matches the web filter.
List<Customer> creditRiskCustomers(Iterable<Customer> customers) {
  return [
    for (final customer in customers)
      if (customerNearCreditLimit(customer)) customer,
  ];
}

bool customerNearCreditLimit(Customer customer) {
  final limit = customer.creditLimit ?? 0;
  return limit > 0 && customer.currentBalance >= limit * 0.8;
}

bool customerOverCreditLimit(Customer customer) {
  final limit = customer.creditLimit ?? 0;
  return limit > 0 && customer.currentBalance > limit;
}

int creditUsagePercent(Customer customer) {
  final limit = customer.creditLimit ?? 0;
  if (limit <= 0) return 0;
  final pct = (customer.currentBalance / limit * 100).round();
  if (pct < 0) return 0;
  if (pct > 100) return 100;
  return pct;
}

/// Same offer text the web analytics page opens in WhatsApp.
String whatsAppReactivationText(String name) {
  return '*🎁 اشتقنا لك يا $name!* \n'
      'يسعدنا زيارتك لسوبرماركت كاشير مجدداً، استخدم كود الخصم *WELCOME10* '
      'للحصول على خصم 10% على إجمالي مشترياتك القادمة!';
}

/// `https://wa.me/{digits}?text=…`, or null when the customer has no phone.
Uri? whatsAppReactivationUri(Customer customer) {
  final phone = customer.primaryPhone.replaceAll(RegExp(r'[^0-9]'), '');
  if (phone.isEmpty) return null;
  return Uri.https('wa.me', '/$phone', {
    'text': whatsAppReactivationText(customer.name),
  });
}

/// `/admin/customers/analytics` — credit risk plus dormant windows.
class CustomerAnalyticsPage extends StatefulWidget {
  const CustomerAnalyticsPage({
    super.key,
    required this.customers,
    required this.ledger,
    this.openUri,
  });

  final CustomersApi customers;
  final CustomersLedgerApi? ledger;

  /// Opens the WhatsApp offer. Tests record the URI instead of launching.
  final Future<bool> Function(Uri uri)? openUri;

  @override
  State<CustomerAnalyticsPage> createState() => _CustomerAnalyticsPageState();
}

class _CustomerAnalyticsPageState extends State<CustomerAnalyticsPage> {
  static const _windows = [30, 60, 90];
  int _days = 30;
  List<Customer> _risks = const [];
  CustomerDormant? _dormant;
  bool _loadingRisks = true;
  bool _loadingDormant = true;
  AdminFailure? _riskFailure;
  AdminFailure? _dormantFailure;

  @override
  void initState() {
    super.initState();
    _loadRisks();
    _loadDormant();
  }

  Future<void> _loadRisks() async {
    setState(() {
      _loadingRisks = true;
      _riskFailure = null;
    });
    try {
      final result = await widget.customers.list(perPage: 100);
      if (!mounted) return;
      setState(() {
        _risks = creditRiskCustomers(result.customers);
        _loadingRisks = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingRisks = false;
        _riskFailure = explainAdminError(error);
      });
    }
  }

  Future<void> _loadDormant() async {
    final ledger = widget.ledger;
    if (ledger == null) {
      setState(() {
        _loadingDormant = false;
        _dormantFailure = const AdminFailure(message: 'تحليل الخمول غير موصول');
      });
      return;
    }
    setState(() {
      _loadingDormant = true;
      _dormantFailure = null;
    });
    try {
      final result = await ledger.dormant(days: _days);
      if (!mounted) return;
      setState(() {
        _dormant = result;
        _loadingDormant = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingDormant = false;
        _dormantFailure = explainAdminError(error);
      });
    }
  }

  Future<void> _sendOffer(Customer customer) async {
    final uri = whatsAppReactivationUri(customer);
    if (uri == null) {
      showAdminMessage(context, 'لا يوجد رقم هاتف لهذا العميل');
      return;
    }
    final opener = widget.openUri ??
        (uri) => launchUrl(uri, mode: LaunchMode.externalApplication);
    try {
      final opened = await opener(uri);
      if (!opened && mounted) {
        showAdminMessage(context, 'تعذر فتح واتساب');
      }
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsetsDirectional.fromSTEB(16, 16, 16, 24),
      children: [
        Text(
          'تحليلات العملاء وسلوك الشراء',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
            fontSize: 20,
          ),
        ),
        const SizedBox(height: 8),
        const Text(
          'عملاء اقتربوا من سقف الائتمان، وحسابات بلا فاتورة مكتملة خلال 30 أو 60 أو 90 يوماً.',
        ),
        const SizedBox(height: 16),
        Text(
          'مخاطر الائتمان',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          _loadingRisks ? 'جارٍ الفحص' : '${_risks.length} عميل في دائرة الخطر',
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        _riskBody(context),
        const SizedBox(height: 24),
        Text(
          'العملاء الخاملون',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 8),
        SegmentedButton<int>(
          segments: [
            for (final days in _windows)
              ButtonSegment(value: days, label: Text('منذ $days يوماً')),
          ],
          selected: {_days},
          onSelectionChanged: (value) {
            setState(() => _days = value.first);
            _loadDormant();
          },
        ),
        const SizedBox(height: 8),
        _dormantBody(context),
      ],
    );
  }

  Widget _riskBody(BuildContext context) {
    if (_loadingRisks) return const Text('جارٍ فحص سقوف الائتمان');
    final failure = _riskFailure;
    if (failure != null) {
      return _RetryNote(message: failure.message, onRetry: _loadRisks);
    }
    if (_risks.isEmpty) {
      return const Text('لا يوجد عملاء مقتربين من سقف الائتمان حالياً');
    }
    return Column(
      children: [
        for (final customer in _risks) _RiskCard(customer: customer),
      ],
    );
  }

  Widget _dormantBody(BuildContext context) {
    if (_loadingDormant) return const Text('جارٍ فحص سجلات الشراء');
    final failure = _dormantFailure;
    if (failure != null && _dormant == null) {
      return _RetryNote(message: failure.message, onRetry: _loadDormant);
    }
    final customers = _dormant?.customers ?? const <Customer>[];
    if (customers.isEmpty) {
      return Text('لا يوجد عملاء خاملون منذ $_days يوماً');
    }
    return Column(
      children: [
        for (final customer in customers)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(customer.name),
            subtitle: Text(
              '${customer.primaryPhone.isEmpty ? '—' : customer.primaryPhone}'
              ' · ${formatMoney(customer.currentBalance)}'
              ' · ${customer.salesInvoicesCount} فاتورة',
            ),
            trailing: TextButton(
              onPressed: () => _sendOffer(customer),
              child: const Text('إرسال كوبون ترحيبي'),
            ),
          ),
      ],
    );
  }
}

class _RetryNote extends StatelessWidget {
  const _RetryNote({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(message),
        TextButton(onPressed: onRetry, child: const Text('إعادة المحاولة')),
      ],
    );
  }
}

class _RiskCard extends StatelessWidget {
  const _RiskCard({required this.customer});

  final Customer customer;

  @override
  Widget build(BuildContext context) {
    final over = customerOverCreditLimit(customer);
    final pct = creditUsagePercent(customer);
    final limit = customer.creditLimit ?? 0;
    final tone = over ? Theme.of(context).colorScheme.error : MqColors.gold;
    return Padding(
      padding: const EdgeInsetsDirectional.only(bottom: 8),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: Theme.of(context).brightness == Brightness.dark
              ? MqColors.elevated
              : Colors.white,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: MqColors.steel.withValues(alpha: 0.35)),
        ),
        child: Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(12, 12, 12, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      customer.name,
                      style: TextStyle(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  Text(
                    over ? 'تجاوز السقف' : '$pct% من الحد',
                    style: TextStyle(
                      color: over
                          ? Theme.of(context).colorScheme.error
                          : mqHeading(context),
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                'المديونية ${formatMoney(customer.currentBalance)} · السقف ${formatMoney(limit)}',
              ),
              const SizedBox(height: 8),
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: SizedBox(
                  height: 8,
                  child: Row(
                    children: [
                      if (pct > 0)
                        Expanded(flex: pct, child: ColoredBox(color: tone)),
                      if (pct < 100)
                        Expanded(
                          flex: 100 - pct,
                          child: ColoredBox(
                            color: MqColors.steel.withValues(alpha: 0.25),
                          ),
                        ),
                    ],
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
