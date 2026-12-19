import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';

import 'otp_page.dart';
import 'sanctum_auth.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key, required this.auth, required this.onLoggedIn});

  final SanctumAuthService auth;
  final VoidCallback onLoggedIn;

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _loading = false;
  String? _error;
  AuthOtpRequired? _otp;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await widget.auth.login(email: _email.text, password: _password.text);
      if (!mounted) return;
      widget.onLoggedIn();
    } on AuthOtpRequired catch (e) {
      if (!mounted) return;
      setState(() => _otp = e);
    } on AuthFailure catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'تعذر تسجيل الدخول');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final challenge = _otp;
    if (challenge != null) {
      return OtpPage(
        auth: widget.auth,
        email: challenge.email ?? _email.text.trim(),
        channel: challenge.channel,
        notice: challenge.message,
        onVerified: widget.onLoggedIn,
        onBack: () => setState(() {
          _otp = null;
          _error = null;
        }),
      );
    }

    return MerchantLoginView(
      emailController: _email,
      passwordController: _password,
      loading: _loading,
      error: _error,
      onSubmit: _submit,
    );
  }
}
