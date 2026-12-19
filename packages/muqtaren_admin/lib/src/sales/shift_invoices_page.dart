import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';

class ShiftInvoicesPage extends StatefulWidget {
  const ShiftInvoicesPage({super.key, required this.api});

  final SalesOpsApi api;

  @override
  State<ShiftInvoicesPage> createState() => _ShiftInvoicesPageState();
}

class _ShiftInvoicesPageState extends State<ShiftInvoicesPage> {
  CashierShiftSnapshot? _shift;
  List<SalesInvoice> _invoices = [];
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
      final shift = await widget.api.currentShift();
      final invoices = shift.shiftId == null
          ? <SalesInvoice>[]
          : await widget.api.shiftInvoices(shift.shiftId!);
      if (!mounted) return;
      setState(() {
        _shift = shift;
        _invoices = invoices;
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
    final shift = _shift;
    return FinanceLoadBody(
      loading: _loading,
      failure: _failure,
      empty: false,
      emptyTitle: '',
      onRetry: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            shift?.isOpen == true
                ? 'وردية ${shift!.shiftNumber ?? shift.shiftId}'
                : 'لا توجد وردية مفتوحة',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: mqHeading(context),
                  fontWeight: FontWeight.w700,
                ),
          ),
          if (shift != null) ...[
            const SizedBox(height: 8),
            Text('الكاشير: ${shift.cashierName ?? '—'}'),
            Text('فواتير: ${shift.summary.invoicesCount}'),
            Text('المبيعات: ${formatMoney(shift.summary.totalSales)}'),
            Text('نقدي: ${formatMoney(shift.summary.totalCash)}'),
            Text('درج حالي: ${formatMoney(shift.summary.currentDrawerCash)}'),
          ],
          const SizedBox(height: 16),
          if (_invoices.isEmpty)
            const Text('لا فواتير على هذه الوردية')
          else
            ..._invoices.map(
              (invoice) => FinanceCard(
                title: invoice.invoiceNo,
                subtitle: invoice.clientName ?? 'عميل نقدي',
                trailing: formatMoney(invoice.totalNet),
              ),
            ),
        ],
      ),
    );
  }
}
