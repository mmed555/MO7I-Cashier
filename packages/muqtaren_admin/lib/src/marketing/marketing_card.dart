import 'package:material_ui/material_ui.dart';

import '../catalog/admin_format.dart';
import '../theme/muqtaren_theme.dart';

/// 48px outline action used on marketing cards.
ButtonStyle get marketingActionStyle => OutlinedButton.styleFrom(
      minimumSize: const Size(48, 48),
    );

/// RTL card with a title, subtitle, and 48px actions.
class MarketingActionCard extends StatelessWidget {
  const MarketingActionCard({
    super.key,
    required this.title,
    required this.subtitle,
    this.actions = const [],
  });

  final String title;
  final String subtitle;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Card(
      color: dark ? MqColors.elevated : Colors.white,
      child: Padding(
        padding: const EdgeInsetsDirectional.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: TextStyle(
                color: mqHeading(context),
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 8),
            Text(subtitle),
            if (actions.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: actions),
            ],
          ],
        ),
      ),
    );
  }
}

/// Scrolls the form with the records so a phone viewport does not overflow.
class MarketingScroll extends StatelessWidget {
  const MarketingScroll({
    super.key,
    required this.header,
    required this.loading,
    required this.empty,
    required this.emptyTitle,
    this.failure,
    this.cards = const [],
    this.onRetry,
  });

  final List<Widget> header;
  final bool loading;
  final AdminFailure? failure;
  final bool empty;
  final String emptyTitle;
  final List<Widget> cards;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final error = failure;
    return ListView(
      padding: const EdgeInsetsDirectional.only(bottom: 24),
      children: [
        MarketingForm(children: header),
        const SizedBox(height: 16),
        if (loading)
          const Padding(
            padding: EdgeInsetsDirectional.all(24),
            child: CircularProgressIndicator(),
          )
        else if (error != null)
          _MarketingStatus(
            icon: error.offline ? Icons.cloud_off_outlined : Icons.error_outline,
            title: error.offline ? 'غير متصل' : 'تعذر التحميل',
            subtitle: error.message,
            actionLabel: onRetry == null ? null : 'إعادة المحاولة',
            onAction: onRetry,
          )
        else if (empty)
          _MarketingStatus(
            icon: Icons.inbox_outlined,
            title: emptyTitle,
            subtitle: 'لا توجد سجلات في هذا العرض',
          )
        else
          for (final card in cards)
            Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(16, 0, 16, 8),
              child: card,
            ),
      ],
    );
  }
}

class _MarketingStatus extends StatelessWidget {
  const _MarketingStatus({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.fromSTEB(24, 8, 24, 8),
      child: Column(
        children: [
          Icon(icon, size: 48, color: MqColors.steel),
          const SizedBox(height: 16),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: mqHeading(context),
              fontWeight: FontWeight.w700,
              fontSize: 20,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(color: MqColors.steel),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            FilledButton(onPressed: onAction, child: Text(actionLabel!)),
          ],
        ],
      ),
    );
  }
}

/// Stacked fields with 8px gaps. Buttons stay at least 48px via the theme.
class MarketingForm extends StatelessWidget {
  const MarketingForm({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(height: 8),
            children[i],
          ],
        ],
      ),
    );
  }
}
