import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';
import 'marketing_card.dart';

class LoyaltyPage extends StatefulWidget {
  const LoyaltyPage({super.key, required this.api});

  final MarketingApi api;

  @override
  State<LoyaltyPage> createState() => _LoyaltyPageState();
}

class _LoyaltyPageState extends State<LoyaltyPage> {
  final _customerId = TextEditingController();
  final _amount = TextEditingController();
  final _points = TextEditingController();
  final _notes = TextEditingController();
  LoyaltyBalance? _balance;
  List<LoyaltyEntry> _history = [];
  bool _loading = false;
  bool _saving = false;
  AdminFailure? _failure;
  bool _lookedUp = false;

  @override
  void dispose() {
    _customerId.dispose();
    _amount.dispose();
    _points.dispose();
    _notes.dispose();
    super.dispose();
  }

  int? get _id => int.tryParse(_customerId.text.trim());

  Future<void> _load() async {
    final id = _id;
    if (id == null) {
      showAdminMessage(context, 'أدخل رقم العميل');
      return;
    }
    setState(() {
      _loading = true;
      _failure = null;
      _lookedUp = true;
    });
    try {
      final balance = await widget.api.loyaltyBalance(id);
      final history = await widget.api.loyaltyHistory(id);
      if (!mounted) return;
      setState(() {
        _balance = balance;
        _history = history;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _balance = null;
        _history = [];
        _failure = explainAdminError(error);
      });
    }
  }

  Future<void> _mutate(Future<LoyaltyMutation> Function() action, String ok) async {
    if (_id == null) {
      showAdminMessage(context, 'أدخل رقم العميل');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await action();
      await _load();
    }, ok);
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _earn() async {
    final id = _id;
    final amount = double.tryParse(_amount.text.trim());
    if (id == null || amount == null || amount <= 0) {
      showAdminMessage(context, 'أدخل مبلغ الشراء');
      return;
    }
    await _mutate(
      () => widget.api.earnLoyalty(
        customerId: id,
        amountSpent: amount,
        notes: _notes.text,
      ),
      'تم اكتساب النقاط',
    );
  }

  Future<void> _redeem() async {
    final id = _id;
    final points = int.tryParse(_points.text.trim());
    if (id == null || points == null || points <= 0) {
      showAdminMessage(context, 'أدخل عدد النقاط');
      return;
    }
    await _mutate(
      () => widget.api.redeemLoyalty(
        customerId: id,
        points: points,
        notes: _notes.text,
      ),
      'تم استبدال النقاط',
    );
  }

  Future<void> _adjust() async {
    final id = _id;
    final points = int.tryParse(_points.text.trim());
    final notes = _notes.text.trim();
    if (id == null || points == null || points == 0 || notes.isEmpty) {
      showAdminMessage(context, 'أدخل تغييراً غير صفري وملاحظة التسوية');
      return;
    }
    await _mutate(
      () => widget.api.adjustLoyalty(
        customerId: id,
        pointsChange: points,
        notes: notes,
      ),
      'تم تعديل الرصيد',
    );
  }

  String _entryLine(LoyaltyEntry entry) {
    if (entry.type == 'redeem' || entry.pointsRedeemed > 0 && entry.pointsEarned == 0) {
      return 'استبدال ${entry.pointsRedeemed} · الرصيد ${entry.balanceAfter}';
    }
    if (entry.pointsEarned == 0 && entry.pointsRedeemed == 0) {
      return 'تسوية · الرصيد ${entry.balanceAfter}';
    }
    return 'اكتساب ${entry.pointsEarned} · الرصيد ${entry.balanceAfter}';
  }

  @override
  Widget build(BuildContext context) {
    final balance = _balance;
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _lookedUp && _history.isEmpty,
      emptyTitle: 'لا توجد حركة نقاط',
      onRetry: _lookedUp ? _load : null,
      header: [
            TextField(
              controller: _customerId,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'رقم العميل'),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _load,
                child: const Text('عرض الرصيد'),
              ),
            ),
            if (balance != null)
              Text(
                '${balance.customerName} · ${balance.points} نقطة · خصم ${formatMoney(balance.discountValue)}',
                style: TextStyle(
                  color: mqHeading(context),
                  fontWeight: FontWeight.w700,
                ),
              ),
            TextField(
              controller: _amount,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'مبلغ الشراء'),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _earn,
                child: const Text('اكتساب نقاط'),
              ),
            ),
            TextField(
              controller: _points,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'عدد النقاط'),
            ),
            TextField(
              controller: _notes,
              decoration: const InputDecoration(labelText: 'ملاحظة الولاء'),
            ),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton(
                  onPressed: _saving ? null : _redeem,
                  child: const Text('استبدال نقاط'),
                ),
                FilledButton(
                  onPressed: _saving ? null : _adjust,
                  child: const Text('تسوية الرصيد'),
                ),
              ],
            ),
      ],
      cards: [
        for (final row in _history)
          MarketingActionCard(
            title: _entryLine(row),
            subtitle: row.notes ?? 'بدون ملاحظة',
          ),
      ],
    );
  }
}
