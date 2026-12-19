import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../finance/finance_chrome.dart';
import '../marketing/marketing_card.dart';

class NewTicketPage extends StatefulWidget {
  const NewTicketPage({super.key, required this.api});

  final MaintenanceApi api;

  @override
  State<NewTicketPage> createState() => _NewTicketPageState();
}

class _NewTicketPageState extends State<NewTicketPage> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _brand = TextEditingController();
  final _model = TextEditingController();
  final _serial = TextEditingController();
  final _fault = TextEditingController();
  final _estimate = TextEditingController(text: '0');
  String _device = 'smartphone';
  String _priority = 'normal';
  bool _saving = false;
  String? _createdNumber;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _brand.dispose();
    _model.dispose();
    _serial.dispose();
    _fault.dispose();
    _estimate.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = _name.text.trim();
    final phone = _phone.text.trim();
    final brand = _brand.text.trim();
    final model = _model.text.trim();
    final fault = _fault.text.trim();
    if (name.isEmpty ||
        phone.isEmpty ||
        brand.isEmpty ||
        model.isEmpty ||
        fault.isEmpty) {
      showAdminMessage(
        context,
        'أدخل اسم العميل والهاتف والماركة والموديل والعطل',
      );
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      final ticket = await widget.api.createTicket(
        MaintenanceTicketDraft(
          customerName: name,
          customerPhone: phone,
          brand: brand,
          model: model,
          reportedFault: fault,
          deviceType: _device,
          priority: _priority,
          serialNumber: _serial.text,
          costEstimate: double.tryParse(_estimate.text.trim()) ?? 0,
          warrantyDurationDays: 30,
        ),
      );
      _createdNumber = ticket.ticketNumber;
      _name.clear();
      _phone.clear();
      _brand.clear();
      _model.clear();
      _serial.clear();
      _fault.clear();
    }, 'تم استلام الجهاز');
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    return MarketingScroll(
      loading: false,
      empty: false,
      emptyTitle: '',
      header: [
        const Text('استلام جهاز صيانة جديد'),
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'اسم العميل'),
        ),
        TextField(
          controller: _phone,
          keyboardType: TextInputType.phone,
          decoration: const InputDecoration(labelText: 'هاتف العميل'),
        ),
        DropdownButtonFormField<String>(
          initialValue: _device,
          decoration: const InputDecoration(labelText: 'نوع الجهاز'),
          items: const [
            DropdownMenuItem(value: 'smartphone', child: Text('هاتف')),
            DropdownMenuItem(value: 'tablet', child: Text('جهاز لوحي')),
            DropdownMenuItem(value: 'laptop', child: Text('لابتوب')),
            DropdownMenuItem(value: 'printer', child: Text('طابعة')),
            DropdownMenuItem(value: 'other', child: Text('أخرى')),
          ],
          onChanged: _saving
              ? null
              : (value) {
                  if (value != null) setState(() => _device = value);
                },
        ),
        TextField(
          controller: _brand,
          decoration: const InputDecoration(labelText: 'الماركة'),
        ),
        TextField(
          controller: _model,
          decoration: const InputDecoration(labelText: 'الموديل'),
        ),
        TextField(
          controller: _serial,
          decoration: const InputDecoration(labelText: 'الرقم التسلسلي'),
        ),
        TextField(
          controller: _fault,
          minLines: 2,
          maxLines: 4,
          decoration: const InputDecoration(labelText: 'العطل'),
        ),
        DropdownButtonFormField<String>(
          initialValue: _priority,
          decoration: const InputDecoration(labelText: 'الأولوية'),
          items: const [
            DropdownMenuItem(value: 'low', child: Text('منخفض')),
            DropdownMenuItem(value: 'normal', child: Text('عادي')),
            DropdownMenuItem(value: 'high', child: Text('مرتفع')),
            DropdownMenuItem(value: 'urgent', child: Text('عاجل')),
          ],
          onChanged: _saving
              ? null
              : (value) {
                  if (value != null) setState(() => _priority = value);
                },
        ),
        TextField(
          controller: _estimate,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'تقدير التكلفة'),
        ),
        FilledButton(
          onPressed: _saving ? null : _submit,
          child: const Text('استلام الجهاز'),
        ),
        if (_createdNumber != null && _createdNumber!.isNotEmpty)
          Text('آخر تذكرة: $_createdNumber'),
      ],
      cards: const [],
    );
  }
}
