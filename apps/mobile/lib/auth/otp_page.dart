import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';

import 'sanctum_auth.dart';

/// RTL one-time-code step after login returns `requires_otp`.
///
/// Follows the light merchant theme. When a parent theme is dark, title and
/// back-link use canvas on obsidian so the same widget stays readable.
class OtpPage extends StatefulWidget {
  const OtpPage({
    super.key,
    required this.auth,
    required this.email,
    required this.onVerified,
    required this.onBack,
    this.channel,
    this.notice,
  });

  final SanctumAuthService auth;
  final String email;
  final String? channel;
  final String? notice;
  final VoidCallback onVerified;
  final VoidCallback onBack;

  @override
  State<OtpPage> createState() => _OtpPageState();
}

class _OtpPageState extends State<OtpPage> {
  final _otp = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _otp.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await widget.auth.verifyOtp(email: widget.email, otp: _otp.text);
      if (!mounted) return;
      widget.onVerified();
    } on AuthFailure catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'تعذر التحقق من الرمز');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final titleColor = dark ? MqColors.canvas : MqColors.pine;
    final hint = _channelHint(widget.channel);
    final notice = widget.notice?.trim();

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: dark ? MqColors.obsidian : MqColors.canvas,
        body: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'مُقْتَرِن',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.displaySmall?.copyWith(
                      color: titleColor,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'التحقق بخطوتين',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleMedium
                        ?.copyWith(color: MqColors.steel),
                  ),
                  if (notice != null && notice.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    Text(
                      notice,
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodyLarge
                          ?.copyWith(color: titleColor),
                    ),
                  ],
                  if (hint != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      hint,
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodyMedium
                          ?.copyWith(color: MqColors.steel),
                    ),
                  ],
                  const SizedBox(height: 32),
                  TextField(
                    key: const Key('otp-code'),
                    controller: _otp,
                    enabled: !_loading,
                    keyboardType: TextInputType.number,
                    textAlign: TextAlign.center,
                    textDirection: TextDirection.ltr,
                    maxLength: 6,
                    autofillHints: const [AutofillHints.oneTimeCode],
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    decoration: const InputDecoration(
                      labelText: 'رمز التحقق',
                      counterText: '',
                    ),
                    onSubmitted: (_) => _submit(),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 16),
                    Text(_error!, style: const TextStyle(color: Colors.red)),
                  ],
                  const SizedBox(height: 24),
                  FilledButton(
                    onPressed: _loading ? null : _submit,
                    child: Text(_loading ? 'جاري التحقق…' : 'تأكيد الرمز'),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: _loading ? null : widget.onBack,
                    style: TextButton.styleFrom(
                      foregroundColor: titleColor,
                      minimumSize: const Size(48, 48),
                    ),
                    child: const Text('العودة لتسجيل الدخول'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

String? _channelHint(String? channel) {
  switch (channel) {
    case 'email':
      return 'أُرسل الرمز إلى البريد الإلكتروني';
    case 'whatsapp':
      return 'أُرسل الرمز إلى واتساب';
    case 'both':
      return 'أُرسل الرمز إلى البريد الإلكتروني وواتساب';
    default:
      return null;
  }
}
