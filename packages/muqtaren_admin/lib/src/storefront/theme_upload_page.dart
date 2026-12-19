import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class ThemeUploadPage extends StatefulWidget {
  const ThemeUploadPage({super.key, required this.api, this.readBytes});

  final StorefrontThemesApi api;

  /// Reads the zip the merchant named. Tests pass a stub so they stay off disk.
  final Future<List<int>> Function(String path)? readBytes;

  @override
  State<ThemeUploadPage> createState() => _ThemeUploadPageState();
}

class _ThemeUploadPageState extends State<ThemeUploadPage> {
  final _path = TextEditingController();
  final _name = TextEditingController();
  bool _busy = false;
  String? _message;

  @override
  void dispose() {
    _path.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _upload() async {
    setState(() => _busy = true);
    try {
      final path = _path.text.trim();
      final filename = themePackageFilename(path);
      final reader = widget.readBytes;
      final List<int> bytes;
      if (reader != null) {
        bytes = await reader(path);
      } else {
        final file = File(path);
        if (!file.existsSync()) {
          throw MuqtarenApiException(
            statusCode: 422,
            message: 'ملف الحزمة غير موجود',
          );
        }
        bytes = await file.readAsBytes();
      }
      final instance = await widget.api.customUpload(
        bytes: bytes,
        filename: filename,
        name: _name.text,
      );
      if (!mounted) return;
      setState(() => _message = 'تم رفع ${instance.name}');
      showAdminMessage(context, 'تم رفع الثيم الخاص');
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
    return ListView(
      padding: const EdgeInsetsDirectional.fromSTEB(16, 16, 16, 24),
      children: [
        Text(
          'رفع ثيم خاص',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
            fontSize: 20,
          ),
        ),
        const SizedBox(height: 8),
        const Text(
          'حزمة zip من جهازك. الغلاف اختياري للرفع الخاص، والحزمة تُرفض إذا خالفت عقد الثيم.',
        ),
        const SizedBox(height: 16),
        TextField(
          controller: _path,
          decoration: const InputDecoration(labelText: 'مسار ملف zip'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'اسم النسخة'),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy ? null : _upload,
          child: Text(_busy ? 'جارٍ الرفع' : 'رفع الحزمة'),
        ),
        if (_message != null) ...[
          const SizedBox(height: 16),
          Text(
            _message!,
            style: TextStyle(
              color: mqHeading(context),
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ],
    );
  }
}
