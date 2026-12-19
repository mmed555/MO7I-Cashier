import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';

class DigitalServicesPage extends StatefulWidget {
  const DigitalServicesPage({super.key, required this.api});

  final DigitalServicesApi api;

  @override
  State<DigitalServicesPage> createState() => _DigitalServicesPageState();
}

class _DigitalServicesPageState extends State<DigitalServicesPage> {
  final _identifier = TextEditingController();
  final _amount = TextEditingController();
  List<DigitalServiceRecord> _services = [];
  List<DigitalTransactionRecord> _transactions = [];
  int? _serviceId;
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _identifier.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final services = await widget.api.services();
      final transactions = await widget.api.transactions();
      if (!mounted) return;
      setState(() {
        _services = services;
        _transactions = transactions;
        _serviceId ??= services.isEmpty ? null : services.first.id;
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

  Future<void> _execute() async {
    final serviceId = _serviceId;
    final amount = double.tryParse(_amount.text.trim());
    if (serviceId == null || amount == null || _identifier.text.trim().isEmpty) {
      showAdminMessage(context, 'اختر الخدمة وأدخل الرقم والمبلغ');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.execute(
        serviceId: serviceId,
        customerIdentifier: _identifier.text,
        amount: amount,
      );
      await _load();
    }, 'تم تنفيذ الخدمة الرقمية');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (_services.isNotEmpty)
                SizedBox(
                  width: 220,
                  child: DropdownButtonFormField<int>(
                    initialValue: _serviceId,
                    decoration: const InputDecoration(labelText: 'الخدمة'),
                    items: [
                      for (final service in _services)
                        DropdownMenuItem(value: service.id, child: Text(service.name)),
                    ],
                    onChanged: (value) => setState(() => _serviceId = value),
                  ),
                ),
              SizedBox(
                width: 160,
                child: TextField(
                  controller: _identifier,
                  decoration: const InputDecoration(labelText: 'رقم الهاتف أو العداد'),
                ),
              ),
              SizedBox(
                width: 120,
                child: TextField(
                  controller: _amount,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'المبلغ'),
                ),
              ),
              FilledButton(onPressed: _execute, child: const Text('تنفيذ')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _transactions.isEmpty && _services.isEmpty,
            emptyTitle: 'لا خدمات رقمية',
            onRetry: _load,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  'العمليات الأخيرة',
                  style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w700),
                ),
                if (_transactions.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 12),
                    child: Text('لا عمليات بعد'),
                  ),
                for (final row in _transactions)
                  FinanceCard(
                    title: row.serviceName?.isNotEmpty == true
                        ? row.serviceName!
                        : 'عملية ${row.id}',
                    subtitle: row.identifier ?? row.customerName ?? '',
                    trailing: formatMoney(row.amount),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
