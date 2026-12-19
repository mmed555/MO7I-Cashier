import 'package:material_ui/material_ui.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

export '../catalog/admin_format.dart' show AdminFailure, explainAdminError;
export '../catalog/admin_state_pane.dart' show showAdminMessage, showRtlDialog;

class FinanceLoadBody extends StatelessWidget {
  const FinanceLoadBody({
    super.key,
    required this.loading,
    required this.failure,
    required this.empty,
    required this.emptyTitle,
    required this.child,
    this.onRetry,
  });

  final bool loading;
  final AdminFailure? failure;
  final bool empty;
  final String emptyTitle;
  final Widget child;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Center(child: CircularProgressIndicator());
    }
    final error = failure;
    if (error != null) {
      return AdminStatePane(
        icon: error.offline ? Icons.cloud_off_outlined : Icons.error_outline,
        title: error.offline ? 'غير متصل' : 'تعذر التحميل',
        subtitle: error.message,
        actionLabel: onRetry == null ? null : 'إعادة المحاولة',
        onAction: onRetry,
      );
    }
    if (empty) {
      return AdminStatePane(
        icon: Icons.inbox_outlined,
        title: emptyTitle,
        subtitle: 'لا توجد سجلات في هذا العرض',
      );
    }
    return child;
  }
}

class FinanceCard extends StatelessWidget {
  const FinanceCard({
    super.key,
    required this.title,
    required this.subtitle,
    this.trailing,
    this.onPressed,
  });

  final String title;
  final String subtitle;
  final String? trailing;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return Card(
      color: Theme.of(context).brightness == Brightness.dark
          ? MqColors.elevated
          : Colors.white,
      child: ListTile(
        title: Text(title, style: TextStyle(color: mqHeading(context))),
        subtitle: Text(subtitle),
        trailing: trailing == null
            ? null
            : Text(
                trailing!,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
        onTap: onPressed,
      ),
    );
  }
}

Future<void> submitFinance(
  BuildContext context,
  Future<void> Function() action,
  String success,
) async {
  try {
    await action();
    if (context.mounted) showAdminMessage(context, success);
  } catch (error) {
    if (context.mounted) showAdminMessage(context, explainAdminError(error).message);
  }
}
