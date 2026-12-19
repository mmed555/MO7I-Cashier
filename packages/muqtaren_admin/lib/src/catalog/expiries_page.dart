import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../theme/muqtaren_theme.dart';
import 'admin_format.dart';
import 'admin_state_pane.dart';

/// Products that carry `expiry_date`, grouped by calendar urgency.
class ExpiriesPage extends StatefulWidget {
  const ExpiriesPage({super.key, required this.products, this.now});

  final CatalogProductsApi products;

  /// Clock override for tests.
  final DateTime? now;

  @override
  State<ExpiriesPage> createState() => _ExpiriesPageState();
}

class _ExpiriesPageState extends State<ExpiriesPage> {
  List<CatalogProduct> _products = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  DateTime get _now => widget.now ?? DateTime.now();

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final result = await widget.products.list(perPage: 500);
      if (!mounted) return;
      setState(() {
        _products = result.products;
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

  @override
  Widget build(BuildContext context) {
    final dated = productsWithExpiry(_products);
    final missing = _products.length - dated.length;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'تواريخ الصلاحية',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: mqHeading(context),
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            missing == 0
                ? '${dated.length} صنف بتاريخ صلاحية'
                : '${dated.length} صنف بتاريخ صلاحية · $missing بدون تاريخ',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: MqColors.steel),
          ),
          const SizedBox(height: 12),
          Expanded(child: _body(dated)),
        ],
      ),
    );
  }

  Widget _body(List<CatalogProduct> dated) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: 'تعذر تحميل الصلاحيات',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    if (dated.isEmpty) {
      return const AdminStatePane(
        icon: Icons.event_busy_outlined,
        title: 'لا تواريخ صلاحية',
        subtitle: 'لم يُسجَّل تاريخ صلاحية على الأصناف المحمّلة.',
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        itemCount: dated.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final product = dated[index];
          final expiry = parseExpiryDate(product.expiryDate)!;
          final bucket = expiryBucket(expiry, _now);
          final day = expiry.toIso8601String().split('T').first;
          return ListTile(
            title: Text(product.name),
            subtitle: Text('${expiryBucketLabel(bucket)} · $day'),
            trailing: Text(
              formatQty(product.stockQuantity),
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: bucket == ExpiryBucket.expired ? MqColors.pine : null,
              ),
            ),
          );
        },
      ),
    );
  }
}
