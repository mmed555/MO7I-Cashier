import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

/// Customers with no completed invoice in 30 / 60 / 90 days.
class CustomerDormantPage extends StatefulWidget {
  const CustomerDormantPage({super.key, required this.api});

  final CustomersLedgerApi? api;

  @override
  State<CustomerDormantPage> createState() => _CustomerDormantPageState();
}

class _CustomerDormantPageState extends State<CustomerDormantPage> {
  static const _windows = [30, 60, 90];
  int _days = 30;
  CustomerDormant? _result;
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
        _failure = const AdminFailure(message: 'تحليل الخمول غير موصول');
      });
      return;
    }
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final result = await api.dormant(days: _days);
      if (!mounted) return;
      setState(() {
        _result = result;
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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: SegmentedButton<int>(
            segments: [
              for (final days in _windows)
                ButtonSegment(value: days, label: Text('$days يوماً')),
            ],
            selected: {_days},
            onSelectionChanged: (value) {
              setState(() => _days = value.first);
              _load();
            },
          ),
        ),
        Expanded(child: _body(context)),
      ],
    );
  }

  Widget _body(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null && _result == null) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: 'تعذر تحميل العملاء الخاملين',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    final result = _result;
    final customers = result?.customers ?? const <Customer>[];
    if (customers.isEmpty) {
      return AdminStatePane(
        icon: Icons.person_off_outlined,
        title: 'لا عملاء خاملون',
        subtitle: 'لا حسابات بلا فاتورة مكتملة خلال $_days يوماً.',
        actionLabel: 'تحديث',
        onAction: _load,
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: customers.length + 1,
      separatorBuilder: (_, _) => const Divider(height: 1),
      itemBuilder: (context, index) {
        if (index == 0) {
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              '${result?.count ?? customers.length} عميل بلا شراء خلال $_days يوماً',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: mqHeading(context),
                fontWeight: FontWeight.w700,
              ),
            ),
          );
        }
        final customer = customers[index - 1];
        return ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(customer.name),
          subtitle: Text(
            customer.primaryPhone.isEmpty ? '—' : customer.primaryPhone,
          ),
          trailing: Text(formatMoney(customer.currentBalance)),
        );
      },
    );
  }
}
