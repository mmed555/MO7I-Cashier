import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import 'channel.dart';
import 'discovery.dart';
import 'store.dart';

const _pine = Color(0xFF0F4C3A);
const _emerald = Color(0xFF22C55E);
const _canvas = Color(0xFFF8FAFC);
const _text = Color(0xFF1F2937);
const _obsidian = Color(0xFF081B14);

enum UpdatePromptAction { download, dismiss }

/// Soft, dismissible prompt after the merchant shell is on screen.
///
/// Network, JSON, and launch failures stay silent except a snackbar when the
/// merchant already chose download and the OS refused the URL.
Future<void> offerSoftClientUpdate(
  BuildContext context, {
  required Set<UpdateChannel> allowed,
  UpdateDiscovery? discovery,
  UpdateCheckStore? store,
  Future<bool> Function(Uri url)? openUrl,
}) async {
  if (discovery == null && automaticCheckSuppressed()) return;
  final channel = selectUpdateChannel(allowed);
  if (channel == null || !context.mounted) return;

  final usedStore = store ?? SharedPrefsUpdateCheckStore();
  final offer = await (discovery ?? const UpdateDiscovery()).discover(
    channel: channel,
    store: usedStore,
  );
  if (offer == null || !context.mounted) return;

  final action = await showSoftUpdatePrompt(context, offer);
  if (!context.mounted) return;
  if (action == UpdatePromptAction.dismiss) {
    await usedStore.rememberDismissal(offer.channel, offer.version);
    return;
  }

  final opened = await (openUrl ?? launchDownload)(offer.downloadUrl);
  if (!context.mounted || opened) return;
  ScaffoldMessenger.maybeOf(context)
      ?.showSnackBar(const SnackBar(content: Text('تعذّر فتح رابط التحميل')));
}

Future<UpdatePromptAction> showSoftUpdatePrompt(
  BuildContext context,
  UpdateOffer offer,
) async {
  final result = await showDialog<UpdatePromptAction>(
    context: context,
    barrierDismissible: true,
    builder: (context) => SoftUpdateDialog(offer: offer),
  );
  return result ?? UpdatePromptAction.dismiss;
}

class SoftUpdateDialog extends StatelessWidget {
  const SoftUpdateDialog({super.key, required this.offer});

  final UpdateOffer offer;

  @override
  Widget build(BuildContext context) {
    final version = offer.version;
    final notes = _displayNotes(offer.notes);
    return Directionality(
      textDirection: TextDirection.rtl,
      child: AlertDialog(
        key: const Key('soft-update-dialog'),
        backgroundColor: _canvas,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        title: Text(
          'تحديث متاح',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
            color: _pine,
            fontWeight: FontWeight.w800,
            fontFamily: 'Tajawal',
          ),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'الإصدار ${version.major}.${version.minor}.${version.patch} (بناء ${version.build}) جاهز للتنزيل.',
              style: Theme.of(context).textTheme.bodyLarge
                  ?.copyWith(color: _text, fontFamily: 'Tajawal'),
            ),
            if (notes != null) ...[
              const SizedBox(height: 16),
              Text(
                notes,
                style: Theme.of(context).textTheme.bodyMedium
                    ?.copyWith(color: _text, fontFamily: 'Tajawal'),
              ),
            ],
            if (offer.sha256.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text(
                'SHA-256: ${offer.sha256.length > 16 ? '${offer.sha256.substring(0, 16)}…' : offer.sha256}',
                textDirection: TextDirection.ltr,
                style: Theme.of(context).textTheme.bodySmall
                    ?.copyWith(color: _text, fontFamily: 'monospace'),
              ),
            ],
          ],
        ),
        actionsAlignment: MainAxisAlignment.start,
        actions: [
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: _emerald,
              foregroundColor: _obsidian,
              minimumSize: const Size(48, 48),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
              textStyle: const TextStyle(
                fontFamily: 'Tajawal',
                fontWeight: FontWeight.w700,
              ),
            ),
            onPressed: () =>
                Navigator.of(context).pop(UpdatePromptAction.download),
            child: const Text('تنزيل التحديث'),
          ),
          TextButton(
            style: TextButton.styleFrom(
              foregroundColor: _pine,
              minimumSize: const Size(48, 48),
              textStyle: const TextStyle(
                fontFamily: 'Tajawal',
                fontWeight: FontWeight.w700,
              ),
            ),
            onPressed: () =>
                Navigator.of(context).pop(UpdatePromptAction.dismiss),
            child: const Text('لاحقاً'),
          ),
        ],
      ),
    );
  }
}

String? _displayNotes(String? notes) {
  if (notes == null) return null;
  if (notes.length <= 800) return notes;
  return '${notes.substring(0, 800)}…';
}

Future<bool> launchDownload(Uri url) async {
  try {
    return await launchUrl(url, mode: LaunchMode.externalApplication);
  } on Object {
    return false;
  }
}
