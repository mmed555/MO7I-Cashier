import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';
import 'marketing_card.dart';

String promotionTypeLabel(String type) {
  switch (type) {
    case 'percentage':
      return 'نسبة';
    case 'fixed_amount':
      return 'مبلغ ثابت';
    case 'bogo':
      return 'اشترِ واحصل';
    case 'bundle':
      return 'باقة';
    default:
      return type;
  }
}

String promotionValueLabel(Promotion promotion) {
  final rules = promotion.rulesPayload;
  switch (promotion.type) {
    case 'fixed_amount':
      return formatMoney(asDouble(rules['discount_amount']) ?? 0);
    case 'bundle':
      return 'سعر الباقة ${formatMoney(asDouble(rules['bundle_price']) ?? 0)}';
    case 'bogo':
      return 'اشترِ ${rules['buy_quantity'] ?? 2} واحصل ${rules['get_quantity'] ?? 1}';
    default:
      return '${rules['discount_percentage'] ?? 0}%';
  }
}

class PromotionsAdminPage extends StatefulWidget {
  const PromotionsAdminPage({super.key, required this.api});

  final PromotionAdminApi api;

  @override
  State<PromotionsAdminPage> createState() => _PromotionsAdminPageState();
}

class _PromotionsAdminPageState extends State<PromotionsAdminPage> {
  final _name = TextEditingController();
  final _value = TextEditingController(text: '10');
  final _min = TextEditingController(text: '0');
  final _productId = TextEditingController();
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  String _type = 'percentage';
  List<Promotion> _rows = [];
  String? _evaluation;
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
    _name.dispose();
    _value.dispose();
    _min.dispose();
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
      final result = await widget.api.list();
      if (!mounted) return;
      setState(() {
        _rows = result.promotions;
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

  PromotionDraft? _draft() {
    final name = _name.text.trim();
    final value = double.tryParse(_value.text.trim());
    final min = double.tryParse(_min.text.trim()) ?? 0;
    if (name.isEmpty || value == null || value < 0) return null;
    return PromotionDraft(
      name: name,
      type: _type,
      rulesPayload: rulesForPromotionType(_type, value),
      minPurchaseAmount: min,
    );
  }

  Future<void> _create() async {
    final draft = _draft();
    if (draft == null) {
      showAdminMessage(context, 'أدخل اسم العرض وقيمة صحيحة');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await widget.api.create(draft);
      _name.clear();
      await _load();
    }, 'تم إنشاء العرض');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _toggle(Promotion promotion) async {
    await submitFinance(context, () async {
      await widget.api.toggle(promotion.id);
      await _load();
    }, promotion.isActive ? 'تم إيقاف العرض' : 'تم تفعيل العرض');
  }

  Future<void> _delete(Promotion promotion) async {
    await submitFinance(context, () async {
      await widget.api.delete(promotion.id);
      await _load();
    }, 'تم حذف العرض');
  }

  Future<void> _evaluate() async {
    final productId = int.tryParse(_productId.text.trim());
    final qty = double.tryParse(_qty.text.trim());
    final price = double.tryParse(_price.text.trim());
    if (productId == null || qty == null || price == null || qty <= 0) {
      showAdminMessage(context, 'أدخل رقم الصنف والكمية والسعر للاحتساب');
      return;
    }
    setState(() => _saving = true);
    try {
      final result = await widget.api.evaluate(
        items: [
          PromotionCartLine(
            productId: productId,
            quantity: qty,
            unitPrice: price,
          ),
        ],
        subtotal: qty * price,
      );
      if (!mounted) return;
      setState(() {
        _evaluation =
            'الخصم ${formatMoney(result.totalDiscount)} · الصافي ${formatMoney(result.finalTotal)}';
        _saving = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _rows.isEmpty,
      emptyTitle: 'لا توجد عروض',
      onRetry: _load,
      header: [
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'اسم العرض'),
        ),
        DropdownButtonFormField<String>(
          initialValue: _type,
          decoration: const InputDecoration(labelText: 'نوع العرض'),
          items: const [
            DropdownMenuItem(value: 'percentage', child: Text('نسبة')),
            DropdownMenuItem(value: 'fixed_amount', child: Text('مبلغ ثابت')),
            DropdownMenuItem(value: 'bogo', child: Text('اشترِ واحصل')),
            DropdownMenuItem(value: 'bundle', child: Text('باقة')),
          ],
          onChanged: _saving
              ? null
              : (value) {
                  if (value == null) return;
                  setState(() => _type = value);
                },
        ),
        TextField(
          controller: _value,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'قيمة الخصم'),
        ),
        TextField(
          controller: _min,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'الحد الأدنى للشراء'),
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: FilledButton(
            onPressed: _saving ? null : _create,
            child: const Text('إنشاء عرض'),
          ),
        ),
        TextField(
          controller: _productId,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'رقم الصنف للاحتساب'),
        ),
        TextField(
          controller: _qty,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'كمية الاحتساب'),
        ),
        TextField(
          controller: _price,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'سعر الاحتساب'),
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: FilledButton(
            onPressed: _saving ? null : _evaluate,
            child: const Text('احتساب العرض'),
          ),
        ),
        if (_evaluation != null)
          Text(
            _evaluation!,
            style: TextStyle(
              color: mqHeading(context),
              fontWeight: FontWeight.w700,
            ),
          ),
      ],
      cards: [
        for (final row in _rows)
          MarketingActionCard(
            title: row.name,
            subtitle:
                '${promotionTypeLabel(row.type)} · ${promotionValueLabel(row)} · حد ${formatMoney(row.minPurchaseAmount)} · ${row.isActive ? 'نشط' : 'متوقف'}',
            actions: [
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: () => _toggle(row),
                child: Text(row.isActive ? 'إيقاف' : 'تفعيل'),
              ),
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: () => _delete(row),
                child: const Text('حذف العرض'),
              ),
            ],
          ),
      ],
    );
  }
}
