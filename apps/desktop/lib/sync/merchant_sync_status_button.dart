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
    final color = online ? MqColors.pine : MqColors.steel;
    return Tooltip(
      message: 'مزامنة الآن',
      child: TextButton.icon(
        key: const Key('merchant-sync-flush'),
        onPressed: flushing ? null : onFlush,
        icon: Icon(
          flushing
              ? Icons.sync
              : online
              ? Icons.cloud_done_outlined
              : Icons.cloud_off_outlined,
          color: color,
          size: 20,
        ),
        label: Text(label, style: TextStyle(color: color)),
      ),
    );
  }
}
