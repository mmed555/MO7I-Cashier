import 'package:material_ui/material_ui.dart';

import '../theme/muqtaren_brand_widgets.dart';
import '../theme/muqtaren_theme.dart';

/// MUQTAREN merchant login chrome aligned with web `/login`
/// (pine brand panel + canvas form). Auth wiring stays in the app shells.
class MerchantLoginView extends StatefulWidget {
  const MerchantLoginView({
    super.key,
    required this.emailController,
    required this.passwordController,
    required this.onSubmit,
    this.loading = false,
    this.error,
  });

  final TextEditingController emailController;
  final TextEditingController passwordController;
  final VoidCallback onSubmit;
  final bool loading;
  final String? error;

  @override
  State<MerchantLoginView> createState() => _MerchantLoginViewState();
}

class _MerchantLoginViewState extends State<MerchantLoginView> {
  bool _showPassword = false;

  void _togglePassword() {
    setState(() => _showPassword = !_showPassword);
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Theme(
        // Match web merchant login: light canvas + pine brand panel.
        data: buildMuqtarenTheme(),
        child: Scaffold(
          backgroundColor: MqColors.canvas,
          body: LayoutBuilder(
            builder: (context, constraints) {
              final wide = constraints.maxWidth >= 900;
              if (wide) {
                return Row(
                  children: [
                    const Expanded(child: _BrandPanel(compact: false)),
                    Expanded(
                      child: SingleChildScrollView(
                        child: _FormPane(parent: this),
                      ),
                    ),
                  ],
                );
              }
              return SingleChildScrollView(
                child: Column(
                  children: [
                    const _BrandPanel(compact: true),
                    _FormPane(parent: this),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _BrandPanel extends StatelessWidget {
  const _BrandPanel({required this.compact});

  final bool compact;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      color: MqColors.pine,
      padding: EdgeInsetsDirectional.fromSTEB(
        24,
        compact ? 32 : 48,
        24,
        compact ? 24 : 48,
      ),
      child: Stack(
        children: [
          Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: RadialGradient(
                    center: const Alignment(0.6, -0.6),
                    radius: 1.1,
                    colors: [
                      MqColors.emerald.withValues(alpha: 0.35),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment:
                compact ? MainAxisAlignment.start : MainAxisAlignment.spaceBetween,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 52,
                        height: 52,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(MqRadii.md),
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.2),
                          ),
                        ),
                        alignment: Alignment.center,
                        child: const MuqtarenMark(size: 34, onDark: true),
                      ),
                      const SizedBox(width: 14),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'مُقْتَرِن',
                            style: Theme.of(context)
                                .textTheme
                                .headlineMedium
                                ?.copyWith(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w800,
                                  height: 1.1,
                                ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'MUQTAREN Cashier',
                            style: Theme.of(context)
                                .textTheme
                                .titleSmall
                                ?.copyWith(
                                  color: Colors.white.withValues(alpha: 0.8),
                                  fontWeight: FontWeight.w600,
                                ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 24),
                  Container(
                    width: 64,
                    height: 4,
                    decoration: BoxDecoration(
                      color: MqColors.gold,
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'لوحة التاجر جاهزة عندما تكون أنت جاهزاً',
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                          color: Colors.white,
                          fontWeight: FontWeight.w900,
                          height: 1.25,
                        ),
                  ),
                  if (!compact) ...[
                    const SizedBox(height: 12),
                    Text(
                      'ادخل لإدارة المبيعات والمخزون ونقطة البيع — سحابياً، ويعمل حتى دون إنترنت.',
                      style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                            color: Colors.white.withValues(alpha: 0.85),
                            fontWeight: FontWeight.w500,
                            height: 1.5,
                          ),
                    ),
                  ],
                ],
              ),
              if (!compact) ...[
                const SizedBox(height: 40),
                const _FeatureRow(
                  icon: Icons.wifi_off_outlined,
                  label: 'بيع دون اتصال ثم مزامنة',
                ),
                const SizedBox(height: 16),
                const _FeatureRow(
                  icon: Icons.print_outlined,
                  label: 'طباعة ESC/POS مباشرة',
                ),
                const SizedBox(height: 16),
                const _FeatureRow(
                  icon: Icons.devices_outlined,
                  label: 'سطح مكتب ومتجر وهاتف',
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _FeatureRow extends StatelessWidget {
  const _FeatureRow({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(icon, color: MqColors.emerald, size: 22),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            label,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: Colors.white.withValues(alpha: 0.9),
                  fontWeight: FontWeight.w600,
                ),
          ),
        ),
      ],
    );
  }
}

class _FormPane extends StatelessWidget {
  const _FormPane({required this.parent});

  final _MerchantLoginViewState parent;

  @override
  Widget build(BuildContext context) {
    final error = parent.widget.error;
    return SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsetsDirectional.fromSTEB(24, 32, 24, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  'حساب التاجر',
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(
                        color: MqColors.pine,
                        fontWeight: FontWeight.w800,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  'تسجيل الدخول',
                  style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                        color: MqColors.text,
                        fontWeight: FontWeight.w900,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  'استخدم بريد المتجر وكلمة المرور للوصول إلى لوحة التحكم.',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: MqColors.textMuted,
                        height: 1.5,
                      ),
                ),
                if (error != null && error.isNotEmpty) ...[
                  const SizedBox(height: 24),
                  Builder(
                    builder: (context) {
                      final scheme = Theme.of(context).colorScheme;
                      return Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: scheme.errorContainer,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(
                            color: scheme.error.withValues(alpha: 0.35),
                          ),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(
                              Icons.error_outline,
                              color: scheme.onErrorContainer,
                              size: 20,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                error,
                                style: TextStyle(
                                  color: scheme.onErrorContainer,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 14,
                                ),
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ],
                const SizedBox(height: 24),
                TextField(
                  controller: parent.widget.emailController,
                  decoration: const InputDecoration(
                    labelText: 'البريد الإلكتروني',
                    hintText: 'you@store.com',
                  ),
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.email],
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: parent.widget.passwordController,
                  decoration: InputDecoration(
                    labelText: 'كلمة المرور',
                    hintText: '••••••••',
                    suffixIcon: IconButton(
                      tooltip: parent._showPassword
                          ? 'إخفاء كلمة المرور'
                          : 'إظهار كلمة المرور',
                      onPressed: parent._togglePassword,
                      icon: Icon(
                        parent._showPassword
                            ? Icons.visibility_off_outlined
                            : Icons.visibility_outlined,
                      ),
                    ),
                  ),
                  obscureText: !parent._showPassword,
                  autofillHints: const [AutofillHints.password],
                  onSubmitted: (_) => parent.widget.onSubmit(),
                ),
                const SizedBox(height: 24),
                FilledButton(
                  key: const Key('merchant-login-submit'),
                  onPressed: parent.widget.loading ? null : parent.widget.onSubmit,
                  child: Text(
                    parent.widget.loading ? 'جاري الدخول…' : 'تسجيل الدخول',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
