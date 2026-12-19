import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';

String kdsStatusLabel(String status) {
  return switch (status) {
    'pending' => 'بانتظار',
    'preparing' => 'تحضير',
    'ready' => 'جاهز',
    'served' => 'قُدّم',
    'cancelled' => 'ملغى',
    _ => status,
  };
}

class KdsPage extends StatefulWidget {
  const KdsPage({super.key, required this.api});

  final KdsApi api;

  @override
  State<KdsPage> createState() => _KdsPageState();
}

class _KdsPageState extends State<KdsPage> {
  KdsStats _stats = const KdsStats();
  List<KitchenOrderRecord> _orders = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final stats = await widget.api.stats();
      final orders = await widget.api.orders();
      if (!mounted) return;
      setState(() {
        _stats = stats;
        _orders = orders;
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

  Future<void> _bump(KitchenOrderRecord order) async {
    await submitFinance(context, () async {
      await widget.api.bump(order.id);
      await _load();
    }, 'تم تقديم الطلب للمرحلة التالية');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Text(
            'نشط ${_stats.active} · بانتظار ${_stats.pending} · تحضير ${_stats.preparing} · جاهز ${_stats.ready}',
            style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w700),
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _orders.isEmpty,
            emptyTitle: 'لا طلبات في المطبخ',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _orders.length,
              itemBuilder: (context, index) {
                final order = _orders[index];
                final lines = order.items
                    .map((item) => '${item.name} × ${formatQty(item.quantity)}')
                    .join(' · ');
                return Card(
                  child: ListTile(
                    title: Text(order.number),
                    subtitle: Text(
                      '${kdsStatusLabel(order.status)}'
                      '${order.tableNumber == null ? '' : ' · طاولة ${order.tableNumber}'}'
                      '${lines.isEmpty ? '' : '\n$lines'}',
                    ),
                    trailing: FilledButton(
                      onPressed: order.status == 'served' ? null : () => _bump(order),
                      child: const Text('تقديم'),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}
