import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';
import 'marketing_card.dart';

String couponTypeLabel(String type) {
  return type == 'fixed' ? 'مبلغ ثابت' : 'نسبة';
}

class CouponsPage extends StatefulWidget {
  const CouponsPage({super.key, required this.api});

  final MarketingApi api;

  @override
  State<CouponsPage> createState() => _CouponsPageState();
}

class _CouponsPageState extends State<CouponsPage> {
  final _code = TextEditingController();
  final _value = TextEditingController(text: '10');
  final _min = TextEditingController(text: '0');
  final _checkCode = TextEditingController();
  final _subtotal = TextEditingController(text: '100');
  String _type = 'percentage';
  String? _checkResult;
  List<Coupon> _rows = [];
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
    _code.dispose();
    _value.dispose();
    _min.dispose();
    _checkCode.dispose();
    _subtotal.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.listCoupons();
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
    final code = _code.text.trim();
    final value = double.tryParse(_value.text.trim());
    final min = double.tryParse(_min.text.trim()) ?? 0;
    if (code.isEmpty || value == null || value <= 0) {
      showAdminMessage(context, 'أدخل كود الكوبون وقيمة الخصم');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await widget.api.createCoupon(
        CouponDraft(
          code: code,
          discountType: _type,
          discountValue: value,
          minSpend: min,
        ),
      );
      _code.clear();
      await _load();
    }, 'تم إنشاء الكوبون');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _validate() async {
    final code = _checkCode.text.trim();
    final subtotal = double.tryParse(_subtotal.text.trim());
    if (code.isEmpty || subtotal == null || subtotal < 0) {
      showAdminMessage(context, 'أدخل الكود وإجمالي السلة');
      return;
    }
    setState(() => _saving = true);
    try {
      final result = await widget.api.validateCoupon(
        code: code,
        subtotal: subtotal,
      );
      if (!mounted) return;
      setState(() {
        _saving = false;
        _checkResult = result.valid
            ? 'خصم ${formatMoney(result.discount)}'
            : result.message;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  Future<void> _delete(Coupon coupon) async {
    await submitFinance(context, () async {
      await widget.api.deleteCoupon(coupon.id);
      await _load();
    }, 'تم حذف الكوبون');
  }

  Future<void> _toggle(Coupon coupon) async {
    await submitFinance(context, () async {
      await widget.api.updateCoupon(
        coupon.id,
        CouponDraft(
          code: coupon.code,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          minSpend: coupon.minSpend,
          maxDiscount: coupon.maxDiscount,
          usageLimit: coupon.usageLimit,
          expiresAt: coupon.expiresAt,
          isActive: !coupon.isActive,
          notes: coupon.notes,
        ),
      );
      await _load();
    }, coupon.isActive ? 'تم إيقاف الكوبون' : 'تم تفعيل الكوبون');
  }

  @override
  Widget build(BuildContext context) {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _rows.isEmpty,
      emptyTitle: 'لا توجد كوبونات',
      onRetry: _load,
      header: [
            TextField(
              controller: _code,
              decoration: const InputDecoration(labelText: 'كود الكوبون'),
            ),
            DropdownButtonFormField<String>(
              initialValue: _type,
              decoration: const InputDecoration(labelText: 'نوع الخصم'),
              items: const [
                DropdownMenuItem(value: 'percentage', child: Text('نسبة')),
                DropdownMenuItem(value: 'fixed', child: Text('مبلغ ثابت')),
              ],
              onChanged: _saving
                  ? null
                  : (value) {
                      if (value != null) setState(() => _type = value);
                    },
            ),
            TextField(
              controller: _value,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'قيمة الكوبون'),
            ),
            TextField(
              controller: _min,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'الحد الأدنى للكوبون'),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _create,
                child: const Text('إنشاء كوبون'),
              ),
            ),
            TextField(
              controller: _checkCode,
              decoration: const InputDecoration(labelText: 'كود للتحقق'),
            ),
            TextField(
              controller: _subtotal,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'إجمالي السلة'),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _validate,
                child: const Text('تحقق من الكوبون'),
              ),
            ),
            if (_checkResult != null)
              Text(
                _checkResult!,
                style: TextStyle(
                  color: mqHeading(context),
                  fontWeight: FontWeight.w700,
                ),
              ),
      ],
      cards: [
        for (final row in _rows)
          MarketingActionCard(
            title: row.code,
            subtitle:
                '${couponTypeLabel(row.discountType)} · ${row.discountType == 'percentage' ? '${row.discountValue}%' : formatMoney(row.discountValue)} · حد ${formatMoney(row.minSpend)} · استُخدم ${row.timesUsed} · ${row.isActive ? 'نشط' : 'متوقف'}',
            actions: [
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: () => _toggle(row),
                child: Text(row.isActive ? 'إيقاف' : 'تفعيل'),
              ),
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: () => _delete(row),
                child: const Text('حذف الكوبون'),
              ),
            ],
          ),
      ],
    );
  }
}
