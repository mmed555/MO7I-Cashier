import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class ThemeCustomizePage extends StatefulWidget {
  const ThemeCustomizePage({
    super.key,
    required this.api,
    required this.instanceId,
    this.initial,
  });

  final StorefrontThemesApi api;
  final int instanceId;
  final StorefrontThemeInstance? initial;

  @override
  State<ThemeCustomizePage> createState() => _ThemeCustomizePageState();
}

class _ThemeCustomizePageState extends State<ThemeCustomizePage> {
  final _accent = TextEditingController();
  final _announcement = TextEditingController();
  final _json = TextEditingController();
  StorefrontThemeInstance? _instance;
  bool _showAnnouncement = false;
  bool _loading = true;
  bool _busy = false;
  ThemePreviewToken? _preview;
  String? _message;

  @override
  void initState() {
    super.initState();
    _instance = widget.initial;
    if (_instance != null) _fill(_instance!);
    _load();
  }

  @override
  void dispose() {
    _accent.dispose();
    _announcement.dispose();
    _json.dispose();
    super.dispose();
  }

  void _fill(StorefrontThemeInstance instance) {
    final draft = instance.draftOverrides;
    _accent.text = storefrontThemeAccent(draft);
    _announcement.text = storefrontThemeAnnouncement(draft);
    _showAnnouncement = storefrontThemeShowAnnouncement(draft);
    _json.text = prettyThemeDraft(draft);
  }

  Future<void> _load() async {
    try {
      final rows = await widget.api.instances();
      StorefrontThemeInstance? found;
      for (final row in rows) {
        if (row.id == widget.instanceId) {
          found = row;
          break;
        }
      }
      if (!mounted) return;
      setState(() {
        _loading = false;
        if (found != null) {
          _instance = found;
          _fill(found);
        } else if (_instance == null) {
          _message = 'النسخة غير موجودة';
        }
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        if (_instance == null) {
          _message = explainAdminError(error).message;
        }
      });
    }
  }

  Map<String, dynamic> _draftFromEditor() {
    final decoded = jsonDecode(_json.text);
    if (decoded is! Map) {
      throw const FormatException('المسودة يجب أن تكون كائناً');
    }
    return mergeStorefrontThemeDraft(
      Map<String, dynamic>.from(decoded),
      accent: _accent.text,
      announcement: _announcement.text,
      showAnnouncement: _showAnnouncement,
    );
  }

  void _syncJson() {
    try {
      final next = _draftFromEditor();
      _json.text = prettyThemeDraft(next);
    } catch (_) {
      final base = _instance?.draftOverrides ?? const <String, dynamic>{};
      final next = mergeStorefrontThemeDraft(
        base,
        accent: _accent.text,
        announcement: _announcement.text,
        showAnnouncement: _showAnnouncement,
      );
      _json.text = prettyThemeDraft(next);
    }
  }

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      final draft = _draftFromEditor();
      final saved = await widget.api.updateDraft(widget.instanceId, draft);
      if (!mounted) return;
      setState(() {
        _instance = saved;
        _message = 'تم حفظ المسودة';
      });
      _fill(saved);
      showAdminMessage(context, 'تم حفظ المسودة');
    } catch (error) {
      if (!mounted) return;
      final text = error is FormatException
          ? 'صيغة المسودة غير صالحة'
          : explainAdminError(error).message;
      setState(() => _message = text);
      showAdminMessage(context, text);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _publish() async {
    setState(() => _busy = true);
    try {
      final saved = await widget.api.publish(widget.instanceId);
      if (!mounted) return;
      setState(() {
        _instance = saved;
        _message = 'تم النشر إلى المتجر الحي';
      });
      showAdminMessage(context, 'تم النشر إلى المتجر الحي');
    } catch (error) {
      if (!mounted) return;
      final text = explainAdminError(error).message;
      setState(() => _message = text);
      showAdminMessage(context, text);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestPreview() async {
    setState(() => _busy = true);
    try {
      final token = await widget.api.previewToken(widget.instanceId);
      if (!mounted) return;
      setState(() {
        _preview = token;
        _message = 'أضف theme_preview إلى رابط المتجر';
      });
    } catch (error) {
      if (!mounted) return;
      final text = explainAdminError(error).message;
      setState(() => _message = text);
      showAdminMessage(context, text);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final instance = _instance;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final preview = _preview;
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(instance == null ? 'محرر الثيم' : instance.name),
        ),
        body: _loading && instance == null
            ? const Center(child: Text('جاري التحميل…'))
            : ListView(
                padding: const EdgeInsetsDirectional.fromSTEB(16, 16, 16, 24),
                children: [
                  Text(
                    'مسودة ثم نشر. المعاينة رمز مؤقت ولا تغيّر المتجر الحي.',
                    style: TextStyle(color: mqHeading(context)),
                  ),
                  if (_message != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _message!,
                      style: TextStyle(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  TextField(
                    controller: _accent,
                    decoration: const InputDecoration(
                      labelText: 'لون التمييز',
                      hintText: '#0F4C3A',
                    ),
                    onChanged: (_) => _syncJson(),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _announcement,
                    decoration: const InputDecoration(labelText: 'نص الإعلان'),
                    onChanged: (_) => _syncJson(),
                  ),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _showAnnouncement,
                    onChanged: _busy
                        ? null
                        : (value) {
                            setState(() => _showAnnouncement = value ?? false);
                            _syncJson();
                          },
                    title: const Text('إظهار شريط الإعلان'),
                    controlAffinity: ListTileControlAffinity.leading,
                  ),
                  TextField(
                    controller: _json,
                    minLines: 8,
                    maxLines: 14,
                    textDirection: TextDirection.ltr,
                    style: const TextStyle(fontFamily: 'monospace'),
                    decoration: InputDecoration(
                      labelText: 'مسودة JSON',
                      fillColor: dark ? MqColors.elevated : Colors.white,
                    ),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: _busy ? null : _save,
                    child: const Text('حفظ المسودة'),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(48, 48),
                      foregroundColor: mqHeading(context),
                    ),
                    onPressed: _busy ? null : _requestPreview,
                    child: const Text('معاينة'),
                  ),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: _busy ? null : _publish,
                    child: const Text('نشر'),
                  ),
                  if (preview != null) ...[
                    const SizedBox(height: 16),
                    SelectableText(
                      'theme_preview=${preview.token}',
                      textDirection: TextDirection.ltr,
                    ),
                    Text('ينتهي خلال ${preview.expiresIn} ثانية'),
                  ],
                ],
              ),
      ),
    );
  }
}

String prettyThemeDraft(Map<String, dynamic> value) {
  return const JsonEncoder.withIndent('  ').convert(value);
}
