import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';

class SalesReturnsPage extends StatefulWidget {
  const SalesReturnsPage({super.key, required this.api});

  final SalesOpsApi api;

  @override
  State<SalesReturnsPage> createState() => _SalesReturnsPageState();
}

class _SalesReturnsPageState extends State<SalesReturnsPage> {
  final _invoiceId = TextEditingController();
  final _productId = TextEditingController();
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  List<SalesReturnRecord> _rows = [];
  bool _loading = true;
  bool _saving = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _invoiceId.dispose();
    _productId.dispose();
    _qty.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.listReturns();
      if (!mounted) return;
      setState(() {
        _rows = rows;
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

  Future<void> _save() async {
    final productId = int.tryParse(_productId.text.trim());
    final qty = double.tryParse(_qty.text.trim());
    final price = double.tryParse(_price.text.trim());
    if (productId == null || qty == null || price == null || qty <= 0) {
      showAdminMessage(context, 'أدخل رقم الصنف والكمية وسعر الوحدة');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await widget.api.storeReturn(
        SalesReturnDraft(
          originalInvoiceId: int.tryParse(_invoiceId.text.trim()),
          items: [
            SalesLineDraft(productId: productId, quantity: qty, unitPrice: price),
          ],
        ),
      );
      await _load();
    }, 'تم تسجيل المرتجع');
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _invoiceId,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'رقم الفاتورة الأصلية'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _productId,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'رقم الصنف'),
                ),
              ),
              const SizedBox(width: 8),
              SizedBox(
                width: 72,
                child: TextField(
                  controller: _qty,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'الكمية'),
                ),
              ),
              const SizedBox(width: 8),
              SizedBox(
                width: 96,
                child: TextField(
                  controller: _price,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'السعر'),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _saving ? null : _save,
                child: const Text('مرتجع'),
              ),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا توجد مرتجعات',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.returnNo,
                  subtitle:
                      '${row.clientName ?? 'عميل نقدي'} · أصل ${row.originalInvoiceNo ?? '—'}',
                  trailing: formatMoney(row.netRefund),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}
