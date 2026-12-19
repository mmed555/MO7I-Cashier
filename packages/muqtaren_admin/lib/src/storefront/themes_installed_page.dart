import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../marketing/marketing_card.dart';
import '../theme/muqtaren_theme.dart';
import 'theme_customize_page.dart';

class ThemesInstalledPage extends StatefulWidget {
  const ThemesInstalledPage({super.key, required this.api});

  final StorefrontThemesApi api;

  @override
  State<ThemesInstalledPage> createState() => _ThemesInstalledPageState();
}

class _ThemesInstalledPageState extends State<ThemesInstalledPage> {
  List<StorefrontThemeInstance> _rows = [];
  bool _loading = true;
  int? _busyId;
  AdminFailure? _failure;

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
      final rows = await widget.api.instances();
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

  Future<void> _activate(StorefrontThemeInstance instance) async {
    setState(() => _busyId = instance.id);
    try {
      await widget.api.activate(instance.id);
      if (!mounted) return;
      showAdminMessage(context, 'تم تفعيل الثيم');
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  Future<void> _customize(StorefrontThemeInstance instance) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ThemeCustomizePage(
          api: widget.api,
          instanceId: instance.id,
          initial: instance,
        ),
      ),
    );
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    return MarketingScroll(
      loading: false,
      failure: _failure,
      empty: !_loading && _rows.isEmpty,
      emptyTitle: 'لا توجد نسخ مثبتة',
      onRetry: _load,
      header: [
        if (_loading) const Text('جاري التحميل…'),
        Text(
          'الثيمات المثبتة',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
            fontSize: 20,
          ),
        ),
        const Text('فعّل نسخة واحدة، ثم خصّص المسودة قبل النشر.'),
        FilledButton(onPressed: _load, child: const Text('تحديث')),
      ],
      cards: [
        for (final instance in _rows)
          MarketingActionCard(
            title: instance.name,
            subtitle: [
              if (instance.isActive) 'نشط',
              if (!instance.isActive) 'غير نشط',
              if (instance.packageVersion != null)
                'الإصدار ${instance.packageVersion}',
              'لون المسودة ${storefrontThemeAccent(instance.draftOverrides).isEmpty ? '—' : storefrontThemeAccent(instance.draftOverrides)}',
            ].join(' · '),
            actions: [
              if (instance.isActive)
                Container(
                  padding: const EdgeInsetsDirectional.symmetric(
                    horizontal: 8,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: MqColors.pine,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Text(
                    'نشط',
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                )
              else
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _busyId == instance.id
                      ? null
                      : () => _activate(instance),
                  child: const Text('تفعيل'),
                ),
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: () => _customize(instance),
                child: const Text('تخصيص'),
              ),
            ],
          ),
      ],
    );
  }
}
