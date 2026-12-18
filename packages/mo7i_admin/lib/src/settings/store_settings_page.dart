import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class StoreSettingsPage extends StatefulWidget {
  const StoreSettingsPage({
    super.key,
    required this.session,
    this.api,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
  });

  final SanctumSession session;
  final StoreSettingsApi? api;
  final String apiBaseUrl;

  @override
  State<StoreSettingsPage> createState() => _StoreSettingsPageState();
}

class _StoreSettingsPageState extends State<StoreSettingsPage> {
  late final StoreSettingsApi _api;
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _address = TextEditingController();
  final _vat = TextEditingController();
  final _footer = TextEditingController();
  StoreSettings? _settings;
  String _currency = 'SAR';
  String _vatMode = 'exclusive';
  bool _loading = true;
  bool _busy = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _api =
        widget.api ??
        StoreSettingsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _address.dispose();
    _vat.dispose();
    _footer.dispose();
    super.dispose();
  }

  void _fill(StoreSettings settings) {
    _name.text = settings.storeName ?? '';
    _phone.text = settings.phone ?? '';
    _address.text = settings.address ?? '';
    _vat.text = settings.vatRate.toString();
    _footer.text = settings.receiptFooter ?? '';
    _currency = storeCurrencies.contains(settings.currency)
        ? settings.currency
        : 'SAR';
    _vatMode = settings.vatMode == 'inclusive' ? 'inclusive' : 'exclusive';
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final settings = await _api.show();
      if (!mounted) return;
      _fill(settings);
      setState(() {
        _settings = settings;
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
    setState(() => _busy = true);
    try {
      final settings = await _api.update(
        StoreSettingsDraft(
          currency: _currency,
          storeName: _name.text.trim(),
          phone: _phone.text.trim(),
          address: _address.text.trim(),
          vatRate: double.tryParse(_vat.text.trim()),
          vatMode: _vatMode,
          receiptFooter: _footer.text.trim(),
        ),
      );
      if (!mounted) return;
      _fill(settings);
      setState(() => _settings = settings);
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('تم حفظ إعدادات المتجر')));
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changePlan(SubscriptionPlanOption plan) async {
    setState(() => _busy = true);
    try {
      final settings = await _api.changePlan(planId: plan.id);
      if (!mounted) return;
      _fill(settings);
      setState(() => _settings = settings);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text('تم اختيار باقة ${plan.name}')));
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = _settings;
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: const Text('المتجر والاشتراك')),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _failure != null && settings == null
            ? AdminStatePane(
                icon: Icons.error_outline,
                title: 'تعذر تحميل الإعدادات',
                subtitle: _failure!.message,
                actionLabel: 'إعادة المحاولة',
                onAction: _load,
              )
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    'بيانات المتجر',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      color: mqHeading(context),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _name,
                    decoration: const InputDecoration(labelText: 'اسم المتجر'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _phone,
                    decoration: const InputDecoration(labelText: 'الهاتف'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _address,
                    decoration: const InputDecoration(labelText: 'العنوان'),
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: _currency,
                    decoration: const InputDecoration(labelText: 'العملة'),
                    items: [
                      for (final code in storeCurrencies)
                        DropdownMenuItem(value: code, child: Text(code)),
                    ],
                    onChanged: (value) =>
                        setState(() => _currency = value ?? _currency),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _vat,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: const InputDecoration(
                      labelText: 'نسبة الضريبة',
                    ),
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: _vatMode,
                    decoration: const InputDecoration(labelText: 'وضع الضريبة'),
                    items: const [
                      DropdownMenuItem(
                        value: 'exclusive',
                        child: Text('غير شاملة'),
                      ),
                      DropdownMenuItem(
                        value: 'inclusive',
                        child: Text('شاملة'),
                      ),
                    ],
                    onChanged: (value) =>
                        setState(() => _vatMode = value ?? 'exclusive'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _footer,
                    decoration: const InputDecoration(
                      labelText: 'تذييل الإيصال',
                    ),
                  ),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: _busy ? null : _save,
                    child: const Text('حفظ الإعدادات'),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    'الاشتراك',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      color: mqHeading(context),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'الباقة الحالية: ${settings?.planName ?? '—'} · ${settings?.subscriptionStatus ?? '—'}',
                  ),
                  if (settings?.limits?.maxEmployees != null)
                    Text('حد الموظفين: ${settings!.limits!.maxEmployees}'),
                  const SizedBox(height: 8),
                  for (final plan
                      in settings?.availablePlans ??
                          const <SubscriptionPlanOption>[])
                    Card(
                      child: ListTile(
                        title: Text(plan.name),
                        subtitle: Text(
                          '${plan.monthlyPrice.toStringAsFixed(0)} ${plan.currency} / شهر'
                          '${plan.description == null ? '' : ' · ${plan.description}'}',
                        ),
                        trailing: plan.id == settings?.planId
                            ? const Chip(label: Text('الحالية'))
                            : FilledButton(
                                onPressed: _busy
                                    ? null
                                    : () => _changePlan(plan),
                                child: const Text('اختيار'),
                              ),
                      ),
                    ),
                ],
              ),
      ),
    );
  }
}
