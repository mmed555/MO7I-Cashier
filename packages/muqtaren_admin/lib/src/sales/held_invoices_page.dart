import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';

class HeldInvoicesPage extends StatefulWidget {
  const HeldInvoicesPage({super.key, required this.api});

  final SalesOpsApi api;

  @override
  State<HeldInvoicesPage> createState() => _HeldInvoicesPageState();
}

class _HeldInvoicesPageState extends State<HeldInvoicesPage> {
  final _client = TextEditingController();
  final _note = TextEditingController();
  final _productId = TextEditingController();
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  List<HeldInvoice> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _client.dispose();
    _note.dispose();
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
      final rows = await widget.api.listHeld();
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

  Future<void> _hold() async {
    final productId = int.tryParse(_productId.text.trim());
    final qty = double.tryParse(_qty.text.trim());
    final price = double.tryParse(_price.text.trim());
    if (productId == null || qty == null || price == null) {
      showAdminMessage(context, 'أدخل الصنف والكمية والسعر قبل التعليق');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.holdInvoice(
        items: [
          SalesLineDraft(productId: productId, quantity: qty, unitPrice: price),
        ],
        totalAmount: qty * price,
        clientName: _client.text,
        referenceNote: _note.text,
      );
      await _load();
    }, 'تم تعليق الفاتورة');
  }

  Future<void> _delete(HeldInvoice row) async {
    await submitFinance(context, () async {
      await widget.api.deleteHeld(row.id);
      await _load();
    }, 'تم حذف الفاتورة المعلقة');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SizedBox(
                width: 160,
                child: TextField(
                  controller: _client,
                  decoration: const InputDecoration(labelText: 'اسم العميل'),
                ),
              ),
              SizedBox(
                width: 160,
                child: TextField(
                  controller: _note,
                  decoration: const InputDecoration(labelText: 'ملاحظة'),
                ),
              ),
              SizedBox(
                width: 100,
                child: TextField(
                  controller: _productId,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'صنف'),
                ),
              ),
              SizedBox(
                width: 80,
                child: TextField(
                  controller: _qty,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'كمية'),
                ),
              ),
              SizedBox(
                width: 100,
                child: TextField(
                  controller: _price,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'سعر'),
                ),
              ),
              FilledButton(onPressed: _hold, child: const Text('تعليق')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا توجد فواتير معلقة',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.holdRef,
                  subtitle: '${row.clientName ?? 'عميل يومي'} · ${row.referenceNote ?? ''}',
                  trailing: formatMoney(row.totalAmount),
                  onPressed: () => _delete(row),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}
