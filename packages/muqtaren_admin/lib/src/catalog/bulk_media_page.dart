import 'dart:io';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../theme/muqtaren_theme.dart';
import 'admin_format.dart';
import 'admin_state_pane.dart';

/// `/admin/products/bulk-media` — ZIP/CSV bind with a dry-run before save.
class BulkMediaPage extends StatefulWidget {
  const BulkMediaPage({
    super.key,
    required this.api,
    this.readBytes,
    this.copyText,
  });

  final BulkMediaApi api;

  /// Reads a path the merchant typed. Tests pass a stub so they stay off disk.
  final Future<List<int>> Function(String path)? readBytes;

  /// Copies the CSV template. Tests record the text instead of the platform clipboard.
  final Future<void> Function(String text)? copyText;

  @override
  State<BulkMediaPage> createState() => _BulkMediaPageState();
}

class _BulkMediaPageState extends State<BulkMediaPage> {
  final _zip = TextEditingController();
  final _csv = TextEditingController();
  bool _busy = false;
  String? _banner;
  bool _bannerError = false;
  BulkMediaReport? _report;

  @override
  void dispose() {
    _zip.dispose();
    _csv.dispose();
    super.dispose();
  }

  Future<List<int>?> _read(String raw) async {
    final path = raw.trim();
    if (path.isEmpty) return null;
    final reader = widget.readBytes;
    if (reader != null) return reader(path);
    final file = File(path);
    if (!file.existsSync()) {
      throw MuqtarenApiException(statusCode: 422, message: 'الملف غير موجود');
    }
    return file.readAsBytes();
  }

  Future<void> _run(bool dryRun) async {
    setState(() {
      _busy = true;
      _banner = null;
    });
    try {
      final zipBytes = await _read(_zip.text);
      final csvBytes = await _read(_csv.text);
      final report = await widget.api.bulkImportMedia(
        zipBytes: zipBytes,
        zipFilename: _zip.text,
        csvBytes: csvBytes,
        csvFilename: _csv.text,
        dryRun: dryRun,
      );
      if (!mounted) return;
      final ready = report.summary.matchedUnits + report.summary.matchedProducts;
      setState(() {
        _report = report;
        _bannerError = false;
        _banner = dryRun
            ? 'تم الفحص التجريبي: جاهز لربط $ready صورة من أصل ${report.summary.total}.'
            : 'تم حفظ وربط ${report.summary.imported} صورة.';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _bannerError = true;
        _banner = explainAdminError(error).message;
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _copyTemplate() async {
    final copy = widget.copyText ??
        (text) => Clipboard.setData(ClipboardData(text: text));
    await copy(bulkMediaCsvTemplate);
    if (!mounted) return;
    showAdminMessage(context, 'تم نسخ قالب CSV');
  }

  @override
  Widget build(BuildContext context) {
    final report = _report;
    return ListView(
      padding: const EdgeInsetsDirectional.fromSTEB(16, 16, 16, 24),
      children: [
        Text(
          'الاستيراد الجماعي لصور المنتجات والوحدات',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
            fontSize: 20,
          ),
        ),
        const SizedBox(height: 8),
        const Text(
          'ارفع أرشيف صور ZIP أو جدول CSV لربط الصور بباركود الوحدة أو SKU أو باركود الصنف. المعاينة لا تحفظ شيئاً.',
        ),
        const SizedBox(height: 12),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: OutlinedButton.icon(
            onPressed: _copyTemplate,
            icon: const Icon(Icons.download_outlined),
            label: const Text('نسخ قالب CSV'),
          ),
        ),
        if (_banner != null) ...[
          const SizedBox(height: 12),
          Material(
            color: _bannerError
                ? Theme.of(context).colorScheme.error.withValues(alpha: 0.12)
                : MqColors.pine.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(8),
            child: Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(12, 12, 12, 12),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      _banner!,
                      style: TextStyle(
                        color: _bannerError
                            ? Theme.of(context).colorScheme.error
                            : mqHeading(context),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'إغلاق',
                    onPressed: () => setState(() => _banner = null),
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 16),
        Text(
          'قواعد المطابقة',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 8),
        const _Rule(
          title: '1. بباركود الوحدة',
          body: '628100001024.jpg يربط الصورة بالوحدة التي تحمل نفس الباركود.',
        ),
        const _Rule(
          title: '2. برمز الصنف واسم الوحدة',
          body: 'PEPSI-330__كرتونة.webp يفصل SKU عن اسم الوحدة بشرطتين.',
        ),
        const _Rule(
          title: '3. برمز SKU أو باركود الصنف',
          body: 'PEPSI-330.png يربط الصورة كصورة أساسية للصنف.',
        ),
        const _Rule(
          title: '4. أكثر من صورة لنفس الوحدة',
          body: 'أضف لاحقة رقمية مثل 628100001024_2.jpg لترتيب المعرض.',
        ),
        const SizedBox(height: 16),
        TextField(
          controller: _zip,
          decoration: const InputDecoration(
            labelText: 'مسار أرشيف ZIP',
            helperText: 'JPG و PNG و WEBP و AVIF داخل الأرشيف، بحد 50 ميغابايت',
          ),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _csv,
          decoration: const InputDecoration(
            labelText: 'مسار CSV (اختياري)',
            helperText: 'يربط SKU أو الوحدة بصورة داخل ZIP أو برابط',
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            OutlinedButton.icon(
              onPressed: _busy ? null : () => _run(true),
              icon: const Icon(Icons.visibility_outlined),
              label: Text(_busy ? 'جارٍ الفحص' : 'فحص ومعاينة قبل الحفظ'),
            ),
            FilledButton.icon(
              onPressed: _busy ? null : () => _run(false),
              icon: const Icon(Icons.upload_outlined),
              label: Text(_busy ? 'جارٍ الحفظ' : 'اعتماد وحفظ الصور'),
            ),
          ],
        ),
        if (report != null) ...[
          const SizedBox(height: 24),
          Text(
            report.dryRun
                ? 'نتيجة المعاينة (لم يُحفظ شيء)'
                : 'تقرير الاستيراد',
            style: TextStyle(
              color: mqHeading(context),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _Count(label: 'الإجمالي', value: report.summary.total),
              _Count(label: 'وحدات', value: report.summary.matchedUnits),
              _Count(label: 'منتجات', value: report.summary.matchedProducts),
              _Count(label: 'غير مطابق', value: report.summary.unmatched),
              _Count(label: 'مرفوض', value: report.summary.rejected),
            ],
          ),
          const SizedBox(height: 8),
          for (final item in report.items) _ItemTile(item: item),
        ],
      ],
    );
  }
}

class _Rule extends StatelessWidget {
  const _Rule({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.only(bottom: 8),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: Theme.of(context).brightness == Brightness.dark
              ? MqColors.elevated
              : Colors.white,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: MqColors.steel.withValues(alpha: 0.35)),
        ),
        child: Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(12, 8, 12, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 4),
              Text(body),
            ],
          ),
        ),
      ),
    );
  }
}

class _Count extends StatelessWidget {
  const _Count({required this.label, required this.value});

  final String label;
  final int value;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: MqColors.pine.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsetsDirectional.fromSTEB(12, 8, 12, 8),
        child: Text(
          '$label $value',
          style: TextStyle(
            color: mqHeading(context),
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}

class _ItemTile extends StatelessWidget {
  const _ItemTile({required this.item});

  final BulkMediaItem item;

  @override
  Widget build(BuildContext context) {
    final unit = item.unitName ??
        (item.targetType == 'product' ? 'صورة عامة للمنتج' : '—');
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(item.source.isEmpty ? '—' : item.source),
      subtitle: Text(
        '${bulkMediaStatusLabel(item.status)} · ${item.productName ?? '—'} · $unit'
        '${item.reason == null ? '' : '\n${item.reason}'}',
      ),
    );
  }
}

String bulkMediaStatusLabel(String status) {
  return switch (status) {
    'matched_unit' => 'ربط بوحدة',
    'matched_product' => 'ربط بمنتج',
    'unmatched' => 'غير مطابق',
    'rejected' => 'مرفوض',
    _ => status.isEmpty ? '—' : status,
  };
}
