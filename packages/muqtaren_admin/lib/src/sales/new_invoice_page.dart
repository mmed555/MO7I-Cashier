import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';

class NewInvoicePage extends StatefulWidget {
  const NewInvoicePage({super.key, required this.api});

  final SalesOpsApi api;

  @override
  State<NewInvoicePage> createState() => _NewInvoicePageState();
}

class _NewInvoicePageState extends State<NewInvoicePage> {
  final _client = TextEditingController();
  final _productId = TextEditingController();
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  final _paid = TextEditingController();
  String _method = 'cash';
  SalesInvoice? _created;
  bool _saving = false;

  @override
  void dispose() {
    _client.dispose();
    _productId.dispose();
    _qty.dispose();
    _price.dispose();
    _paid.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final productId = int.tryParse(_productId.text.trim());
    final qty = double.tryParse(_qty.text.trim());
    final price = double.tryParse(_price.text.trim());
    if (productId == null || qty == null || price == null || qty <= 0) {
      showAdminMessage(context, 'أكمل بيانات بند الفاتورة');
      return;
    }
    setState(() => _saving = true);
    try {
      final invoice = await widget.api.createInvoice(
        AdminInvoiceDraft(
          clientName: _client.text,
          paymentMethod: _method,
          paidAmount: double.tryParse(_paid.text.trim()),
          items: [
            SalesLineDraft(productId: productId, quantity: qty, unitPrice: price),
          ],
        ),
      );
      if (!mounted) return;
      setState(() => _created = invoice);
      showAdminMessage(context, 'صدرت الفاتورة ${invoice.invoiceNo}');
    } catch (error) {
      if (mounted) showAdminMessage(context, explainAdminError(error).message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final created = _created;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'فاتورة مبيعات إدارية',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
                color: mqHeading(context),
                fontWeight: FontWeight.w800,
              ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _client,
          decoration: const InputDecoration(labelText: 'اسم العميل'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _productId,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'رقم الصنف'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _qty,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'الكمية'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _price,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'سعر الوحدة'),
        ),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          initialValue: _method,
          decoration: const InputDecoration(labelText: 'طريقة الدفع'),
          items: const [
            DropdownMenuItem(value: 'cash', child: Text('نقدي')),
            DropdownMenuItem(value: 'card', child: Text('بطاقة')),
            DropdownMenuItem(value: 'credit', child: Text('آجل')),
          ],
          onChanged: (value) {
            if (value != null) setState(() => _method = value);
          },
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _paid,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'المبلغ المدفوع'),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _saving ? null : _save,
          child: const Text('إصدار الفاتورة'),
        ),
        if (created != null) ...[
          const SizedBox(height: 16),
          FinanceCard(
            title: created.invoiceNo,
            subtitle: created.clientName ?? 'عميل نقدي',
            trailing: formatMoney(created.totalNet),
          ),
        ],
      ],
    );
  }
}
