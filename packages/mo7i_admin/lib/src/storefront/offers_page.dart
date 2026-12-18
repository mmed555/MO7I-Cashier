import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Storefront-mode offers: read-only promotions list.
class OffersPage extends StatefulWidget {
  const OffersPage({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.client,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final PromotionsApi? client;

  @override
  State<OffersPage> createState() => _OffersPageState();
}

class _OffersPageState extends State<OffersPage> {
  late final PromotionsApi _client;
  final _search = TextEditingController();
  Timer? _debounce;

  List<Promotion> _offers = [];
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        PromotionsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load([String? query]) async {
    setState(() {
      _loading = true;
      _error = null;
      _offline = false;
      _forbidden = false;
    });
    try {
      final result = await _client.list(search: query);
      if (!mounted) return;
      setState(() {
        _offers = result.promotions;
        _loading = false;
      });
    } on SocketException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _offline = true;
        _error = e.message;
      });
    } on TimeoutException {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _offline = true;
        _error = 'انتهت مهلة الاتصال بالخادم';
      });
    } on Mo7iApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _forbidden = e.isUnauthorized;
        _error = e.isUnauthorized
            ? 'غير مصرح — تحقق من الجلسة وصلاحيات المستأجر'
            : e.message;
      });
    } catch (e) {
      if (!mounted) return;
      final text = e.toString();
      final looksOffline = text.contains('SocketException') ||
          text.contains('Failed host lookup') ||
          text.contains('Connection refused') ||
          text.contains('ClientException');
      setState(() {
        _loading = false;
        _offline = looksOffline;
        _error = text;
      });
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _load(value);
    });
  }

  String _typeLabel(String type) {
    switch (type) {
      case 'percentage':
        return 'نسبة مئوية';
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

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'العروض',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            'العروض والترويجات النشطة للمستأجر (عرض فقط)',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: MqColors.steel,
                ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'بحث باسم العرض…',
              prefixIcon: Icon(Icons.search),
            ),
          ),
          const SizedBox(height: 12),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null) {
      return _StatePane(
        icon: _forbidden
            ? Icons.lock_outline
            : _offline
                ? Icons.wifi_off_outlined
                : Icons.error_outline,
        title: _forbidden
            ? 'غير مصرح'
            : _offline
                ? 'غير متصل'
                : 'تعذر تحميل العروض',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: () => _load(_search.text),
      );
    }
    if (_offers.isEmpty) {
      return _StatePane(
        icon: Icons.local_offer_outlined,
        title: 'لا توجد عروض',
        subtitle: _search.text.trim().isEmpty
            ? 'لم يُنشأ أي عرض ترويجي لهذا المستأجر بعد.'
            : 'لا نتائج مطابقة لـ «${_search.text.trim()}».',
        actionLabel: 'تحديث',
        onAction: () => _load(_search.text),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _load(_search.text),
      child: ListView.separated(
        itemCount: _offers.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final offer = _offers[index];
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: offer.isActive
                  ? MqColors.emerald.withValues(alpha: 0.15)
                  : MqColors.steel.withValues(alpha: 0.15),
              child: Icon(
                Icons.local_offer_outlined,
                color: offer.isActive ? MqColors.pine : MqColors.steel,
              ),
            ),
            title: Text(offer.name),
            subtitle: Text(
              [
                _typeLabel(offer.type),
                offer.isActive ? 'نشط' : 'موقوف',
                if (offer.minPurchaseAmount > 0)
                  'حد أدنى ${offer.minPurchaseAmount.toStringAsFixed(0)}',
              ].join(' · '),
            ),
            trailing: offer.description == null || offer.description!.isEmpty
                ? null
                : const Icon(Icons.info_outline, color: MqColors.steel),
            onTap: () {
              showDialog<void>(
                context: context,
                builder: (ctx) => Directionality(
                  textDirection: TextDirection.rtl,
                  child: AlertDialog(
                    title: Text(offer.name),
                    content: Text(
                      [
                        'النوع: ${_typeLabel(offer.type)}',
                        'الحالة: ${offer.isActive ? 'نشط' : 'موقوف'}',
                        if (offer.startDate != null)
                          'من: ${offer.startDate}',
                        if (offer.endDate != null) 'إلى: ${offer.endDate}',
                        if (offer.description != null &&
                            offer.description!.isNotEmpty)
                          offer.description!,
                      ].join('\n'),
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        child: const Text('إغلاق'),
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

class _StatePane extends StatelessWidget {
  const _StatePane({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.actionLabel,
    required this.onAction,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 48, color: MqColors.steel),
            const SizedBox(height: 12),
            Text(
              title,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
            ),
            const SizedBox(height: 8),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: MqColors.steel,
                  ),
            ),
            const SizedBox(height: 16),
            OutlinedButton(
              onPressed: onAction,
              child: Text(actionLabel),
            ),
          ],
        ),
      ),
    );
  }
}
