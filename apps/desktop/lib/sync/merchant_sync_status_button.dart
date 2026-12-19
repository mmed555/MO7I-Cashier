import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';

/// Shell control: online / offline, pending count, and a manual flush.
class MerchantSyncStatusButton extends StatelessWidget {
  const MerchantSyncStatusButton({
    super.key,
    required this.online,
    required this.pendingCount,
    required this.flushing,
    required this.onFlush,
  });

  final bool online;
  final int pendingCount;
  final bool flushing;
  final VoidCallback? onFlush;

  @override
  Widget build(BuildContext context) {
    final label = syncStatusLabel(
      online: online,
      pendingCount: pendingCount,
      flushing: flushing,
    );
    final tone = !online
        ? MqTone.amber
        : pendingCount > 0
            ? MqTone.amber
            : MqTone.mint;
    final icon = flushing
        ? Icons.sync_rounded
        : online
            ? (pendingCount > 0
                ? Icons.cloud_upload_outlined
                : Icons.cloud_done_outlined)
            : Icons.cloud_off_outlined;

    return MuqtarenStatusPill(
      key: const Key('merchant-sync-flush'),
      label: label,
      icon: icon,
      tone: tone,
      tooltip: 'مزامنة الآن',
      onTap: flushing ? null : onFlush,
    );
  }
}
