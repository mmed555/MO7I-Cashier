import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import 'marketing_card.dart';

String quotationStatusLabel(String status) {
  switch (status) {
    case 'draft':
      return 'مسودة';
    case 'sent':
      return 'مُرسل';
    case 'accepted':
      return 'مقبول';
    case 'rejected':
      return 'مرفوض';
    case 'converted':
      return 'محوّل لفاتورة';
    default:
      return status;
  }
}

class QuotationsPage extends StatefulWidget {
  const QuotationsPage({super.key, required this.api});

  final MarketingApi api;

  @override
  State<QuotationsPage> createState() => _QuotationsPageState();
}

class _QuotationsPageState extends State<QuotationsPage> {
  final _customer = TextEditingController();
  final _phone = TextEditingController();
  final _product = TextEditingController();
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  List<PriceQuote> _rows = [];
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
    _customer.dispose();
    _phone.dispose();
    _qty.dispose();
    _price.dispose();
    _product.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.listQuotations();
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

  Future<void> _create() async {
    final product = _product.text.trim();
    final qty = double.tryParse(_qty.text.trim());
    final price = double.tryParse(_price.text.trim());
    if (product.isEmpty || qty == null || price == null || qty <= 0) {
      showAdminMessage(context, 'أدخل اسم الصنف والكمية والسعر');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await widget.api.createQuotation(
        QuotationDraft(
          customerName: _customer.text,
          customerPhone: _phone.text,
          items: [
            QuotationLine(
              productName: product,
              quantity: qty,
              unitPrice: price,
            ),
          ],
        ),
      );
      _product.clear();
      await _load();
    }, 'تم إنشاء عرض السعر');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _status(PriceQuote quote, String status) async {
    await submitFinance(context, () async {
      await widget.api.updateQuotationStatus(quote.id, status);
      await _load();
    }, 'تم تحديث حالة عرض السعر');
  }

  Future<void> _convert(PriceQuote quote) async {
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await widget.api.convertQuotation(quote.id);
      await _load();
    }, 'تم تحويل عرض السعر');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _delete(PriceQuote quote) async {
    await submitFinance(context, () async {
      await widget.api.deleteQuotation(quote.id);
      await _load();
    }, 'تم حذف عرض السعر');
  }

  @override
  Widget build(BuildContext context) {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _rows.isEmpty,
      emptyTitle: 'لا توجد عروض أسعار',
      onRetry: _load,
      header: [
            TextField(
              controller: _customer,
              decoration: const InputDecoration(labelText: 'اسم العميل'),
            ),
            TextField(
              controller: _phone,
              decoration: const InputDecoration(labelText: 'هاتف العميل'),
            ),
            TextField(
              controller: _product,
              decoration: const InputDecoration(labelText: 'اسم الصنف'),
            ),
            TextField(
              controller: _qty,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'كمية عرض السعر'),
            ),
            TextField(
              controller: _price,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'سعر عرض السعر'),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _create,
                child: const Text('إنشاء عرض سعر'),
              ),
            ),
      ],
      cards: [
        for (final row in _rows)
          MarketingActionCard(
            title: row.quoteNumber,
            subtitle:
                '${row.customerName == null || row.customerName!.isEmpty ? 'عميل' : row.customerName} · ${row.items.isEmpty ? 'بدون بنود' : row.items.first.productName} · ${quotationStatusLabel(row.status)} · ${formatMoney(row.totalAmount)}',
            actions: [
              if (row.status != 'converted')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: () => _status(row, 'sent'),
                  child: const Text('تعليم كمُرسل'),
                ),
              if (row.status != 'converted')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving ? null : () => _convert(row),
                  child: const Text('تحويل لفاتورة'),
                ),
              if (row.status != 'converted')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: () => _delete(row),
                  child: const Text('حذف عرض السعر'),
                ),
            ],
          ),
      ],
    );
  }
}
