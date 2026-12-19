import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

/// Monthly due and overdue customers from `GET /customers/payments/monthly`.
class CustomerDuesPage extends StatefulWidget {
  const CustomerDuesPage({super.key, required this.api});

  final CustomersLedgerApi? api;

  @override
  State<CustomerDuesPage> createState() => _CustomerDuesPageState();
}

class _CustomerDuesPageState extends State<CustomerDuesPage> {
  CustomerDues? _dues;
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final api = widget.api;
    if (api == null) {
      setState(() {
        _loading = false;
        _failure = const AdminFailure(message: 'كشف المستحقات غير موصول');
      });
      return;
    }
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final dues = await api.monthlyPayments();
      if (!mounted) return;
      setState(() {
        _dues = dues;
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
    if (_loading) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null && _dues == null) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: failure.forbidden ? 'غير مصرح' : 'تعذر تحميل المستحقات',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    final dues = _dues ?? const CustomerDues();
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'اليوم ${dues.todayDay} · ${dues.todayDate}',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: mqHeading(context),
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'مستحق اليوم ${formatMoney(dues.dueTodayAmount)} · متأخر ${formatMoney(dues.overdueAmount)}',
          ),
          const SizedBox(height: 16),
          Text(
            'مستحق اليوم',
            style: Theme.of(context).textTheme.titleSmall
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
          if (dues.dueToday.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 8),
              child: Text('لا مدفوعات مستحقة اليوم.'),
            ),
          for (final customer in dues.dueToday)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(customer.name),
              subtitle: Text(customer.primaryPhone),
              trailing: Text(formatMoney(customer.currentBalance)),
            ),
          const SizedBox(height: 12),
          Text(
            'متأخر',
            style: Theme.of(context).textTheme.titleSmall
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
          if (dues.overdue.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 8),
              child: Text('لا حسابات متأخرة.'),
            ),
          for (final customer in dues.overdue)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(customer.name),
              subtitle: Text(customer.creditStatus ?? 'متأخر'),
              trailing: Text(formatMoney(customer.currentBalance)),
            ),
        ],
      ),
    );
  }
}
