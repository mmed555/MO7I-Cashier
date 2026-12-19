import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../marketing/marketing_card.dart';
import '../theme/muqtaren_theme.dart';

class ThemesMarketplacePage extends StatefulWidget {
  const ThemesMarketplacePage({super.key, required this.api});

  final StorefrontThemesApi api;

  @override
  State<ThemesMarketplacePage> createState() => _ThemesMarketplacePageState();
}

class _ThemesMarketplacePageState extends State<ThemesMarketplacePage> {
  List<StorefrontCatalogTheme> _rows = [];
  bool _loading = true;
  int? _busyId;
  AdminFailure? _failure;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.catalog();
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

  Future<void> _install(StorefrontCatalogTheme theme) async {
    setState(() => _busyId = theme.id);
    try {
      await widget.api.installFree(theme.id);
      if (!mounted) return;
      setState(() => _message = 'تم تثبيت الثيم المجاني');
      showAdminMessage(context, 'تم تثبيت الثيم المجاني');
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return MarketingScroll(
      loading: false,
      failure: _failure,
      empty: !_loading && _rows.isEmpty,
      emptyTitle: 'لا توجد ثيمات منشورة بعد',
      onRetry: _load,
      header: [
        if (_loading) const Text('جاري التحميل…'),
        Text(
          'سوق ثيمات المتجر',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
            fontSize: 20,
          ),
        ),
        const Text(
          'ثبّت ثيماً مجانياً من الكتالوج. الثيم يخص واجهة المتجر فقط.',
        ),
        if (_message != null)
          Text(
            _message!,
            style: TextStyle(
              color: mqHeading(context),
              fontWeight: FontWeight.w700,
            ),
          ),
        FilledButton(onPressed: _load, child: const Text('تحديث')),
      ],
      cards: [
        for (final theme in _rows)
          MarketingActionCard(
            title: theme.name,
            subtitle: [
              theme.description ?? theme.handle,
              storefrontPricingLabel(theme.pricingModel),
              if (theme.authorLabel != null) theme.authorLabel!,
              if (theme.isPlatformDefault) 'افتراضي المنصة',
            ].join(' · '),
            actions: [
              if (theme.canInstallFree)
                FilledButton(
                  onPressed: _busyId == theme.id ? null : () => _install(theme),
                  child: Text(
                    _busyId == theme.id ? 'جارٍ التثبيت' : 'تثبيت مجاني',
                  ),
                )
              else
                const Text('يتطلب استحقاق مدفوع من لوحة الويب'),
            ],
          ),
      ],
    );
  }
}
