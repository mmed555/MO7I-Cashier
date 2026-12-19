import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../finance/finance_chrome.dart';
import '../marketing/marketing_card.dart';
import '../theme/muqtaren_theme.dart';
import 'maintenance_labels.dart';

class WarrantyPage extends StatefulWidget {
  const WarrantyPage({super.key, required this.api});

  final MaintenanceApi api;

  @override
  State<WarrantyPage> createState() => _WarrantyPageState();
}

class _WarrantyPageState extends State<WarrantyPage> {
  final _query = TextEditingController();
  final _defect = TextEditingController();
  final _serial = TextEditingController();
  final _product = TextEditingController();
  final _duration = TextEditingController(text: '30');
  final _policyName = TextEditingController();
  final _policyDays = TextEditingController(text: '90');
  String _coverage = 'full';
  WarrantyCheck? _check;
  List<ProductWarrantyRecord> _rows = [];
  List<WarrantyPolicyRecord> _policies = [];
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
    _query.dispose();
    _defect.dispose();
    _serial.dispose();
    _product.dispose();
    _duration.dispose();
    _policyName.dispose();
    _policyDays.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final results = await Future.wait<Object>([
        widget.api.listWarranties(),
        widget.api.listPolicies(),
      ]);
      if (!mounted) return;
      setState(() {
        _rows = results[0] as List<ProductWarrantyRecord>;
        _policies = results[1] as List<WarrantyPolicyRecord>;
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

  String _today() {
    final now = DateTime.now();
    final month = now.month.toString().padLeft(2, '0');
    final day = now.day.toString().padLeft(2, '0');
    return '${now.year}-$month-$day';
  }

  Future<void> _checkWarranty() async {
    final query = _query.text.trim();
    if (query.isEmpty) {
      showAdminMessage(context, 'أدخل الرقم التسلسلي أو باركود الفاتورة');
      return;
    }
    setState(() => _saving = true);
    try {
      final result = await widget.api.checkWarranty(query);
      if (!mounted) return;
      setState(() {
        _saving = false;
        _check = result;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  Future<void> _createWarranty() async {
    final serial = _serial.text.trim();
    final product = _product.text.trim();
    final days = int.tryParse(_duration.text.trim());
    if (serial.isEmpty || product.isEmpty || days == null || days < 1) {
      showAdminMessage(context, 'أدخل الرقم التسلسلي واسم الصنف ومدة الضمان');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await widget.api.createWarranty(
        WarrantyDraft(
          serialNumber: serial,
          productName: product,
          startDate: _today(),
          durationDays: days,
        ),
      );
      _serial.clear();
      _product.clear();
      await _load();
    }, 'تم تسجيل شهادة الضمان');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _claim(ProductWarrantyRecord row) async {
    final defect = _defect.text.trim();
    if (defect.isEmpty) {
      showAdminMessage(context, 'أدخل وصف عطل المطالبة');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      final result = await widget.api.claimWarranty(
        row.id,
        defectDescription: defect,
      );
      _defect.clear();
      if (result.ticketNumber != null) {
        _check = WarrantyCheck(
          found: true,
          isValid: row.status == 'active',
          message: 'تذكرة المطالبة ${result.ticketNumber}',
          warrantyId: row.id,
          ticketNumber: result.ticketNumber,
        );
      }
      await _load();
    }, 'تم تسجيل مطالبة الضمان');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _createPolicy() async {
    final name = _policyName.text.trim();
    final days = int.tryParse(_policyDays.text.trim());
    if (name.isEmpty || days == null || days < 1) {
      showAdminMessage(context, 'أدخل اسم السياسة ومدتها');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await widget.api.createPolicy(
        WarrantyPolicyDraft(
          name: name,
          durationDays: days,
          coverageType: _coverage,
        ),
      );
      _policyName.clear();
      await _load();
    }, 'تم إنشاء سياسة الضمان');
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    final check = _check;
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _rows.isEmpty && _policies.isEmpty,
      emptyTitle: 'لا توجد ضمانات أو سياسات',
      onRetry: _load,
      header: [
        TextField(
          controller: _query,
          decoration: const InputDecoration(labelText: 'استعلام الضمان'),
        ),
        FilledButton(
          onPressed: _saving ? null : _checkWarranty,
          child: const Text('فحص الضمان'),
        ),
        if (check != null)
          Text(
            check.found
                ? '${check.message} · ${check.productName ?? 'جهاز'} · متبقي ${check.daysRemaining} يوم'
                : check.message,
            style: TextStyle(
              color: check.isValid ? mqHeading(context) : MqColors.steel,
              fontWeight: FontWeight.w700,
            ),
          ),
        TextField(
          controller: _defect,
          decoration: const InputDecoration(labelText: 'وصف عطل المطالبة'),
        ),
        TextField(
          controller: _serial,
          decoration: const InputDecoration(
            labelText: 'الرقم التسلسلي للشهادة',
          ),
        ),
        TextField(
          controller: _product,
          decoration: const InputDecoration(labelText: 'اسم الصنف'),
        ),
        TextField(
          controller: _duration,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'مدة الضمان'),
        ),
        FilledButton(
          onPressed: _saving ? null : _createWarranty,
          child: const Text('تسجيل شهادة الضمان'),
        ),
        TextField(
          controller: _policyName,
          decoration: const InputDecoration(labelText: 'اسم السياسة'),
        ),
        TextField(
          controller: _policyDays,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'مدة السياسة'),
        ),
        DropdownButtonFormField<String>(
          initialValue: _coverage,
          decoration: const InputDecoration(labelText: 'نوع التغطية'),
          items: const [
            DropdownMenuItem(value: 'full', child: Text('تغطية كاملة')),
            DropdownMenuItem(value: 'parts_only', child: Text('قطع فقط')),
            DropdownMenuItem(value: 'labor_only', child: Text('أجور فقط')),
          ],
          onChanged: _saving
              ? null
              : (value) {
                  if (value != null) setState(() => _coverage = value);
                },
        ),
        FilledButton(
          onPressed: _saving ? null : _createPolicy,
          child: const Text('إنشاء سياسة'),
        ),
      ],
      cards: [
        for (final row in _rows)
          MarketingActionCard(
            title: row.serialNumber.isEmpty
                ? row.productName
                : row.serialNumber,
            subtitle:
                '${row.productName} · ${row.customerName ?? 'بدون عميل'} · ${warrantyStatusLabel(row.status)} · مطالبات ${row.claimsCount}',
            actions: [
              if (row.status == 'active')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving ? null : () => _claim(row),
                  child: const Text('مطالبة الضمان'),
                ),
            ],
          ),
        for (final policy in _policies)
          MarketingActionCard(
            title: policy.name,
            subtitle:
                '${policy.durationDays} يوم · ${warrantyCoverageLabel(policy.coverageType)} · ${policy.isActive ? 'نشطة' : 'متوقفة'}',
          ),
      ],
    );
  }
}
