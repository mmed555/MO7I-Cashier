import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:material_ui/material_ui.dart';
import 'package:mo7i_admin/mo7i_admin.dart';
import 'package:sqlite3_flutter_libs/sqlite3_flutter_libs.dart';

import 'auth/login_page.dart';
import 'auth/sanctum_auth.dart';
import 'shell/merchant_shell.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await applyWorkaroundToOpenSqlite3OnOldAndroidVersions();
  runApp(
    const Mo7iMerchantApp(platformLabel: 'جوال', deviceName: 'mo7i_mobile'),
  );
}

class Mo7iMerchantApp extends StatefulWidget {
  const Mo7iMerchantApp({
    super.key,
    this.platformLabel = 'جوال',
    this.deviceName = 'mo7i_mobile',
    this.apiBaseUrl = kDefaultMo7iApiBase,
    this.auth,
  });

  final String platformLabel;
  final String deviceName;
  final String apiBaseUrl;
  final SanctumAuthService? auth;

  @override
  State<Mo7iMerchantApp> createState() => _Mo7iMerchantAppState();
}

class _Mo7iMerchantAppState extends State<Mo7iMerchantApp> {
  late final SanctumAuthService _auth;
  bool _restoring = true;

  @override
  void initState() {
    super.initState();
    _auth = widget.auth ??
        createMerchantAuth(
          baseUrl: widget.apiBaseUrl,
          deviceName: widget.deviceName,
        );
    _restore();
  }

  Future<void> _restore() async {
    if (!_auth.restored) {
      await _auth.restore();
    }
    if (mounted) setState(() => _restoring = false);
  }

  void _refresh() => setState(() {});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'مُقْتَرِن',
      debugShowCheckedModeBanner: false,
      theme: buildMuqtarenTheme(),
      darkTheme: buildMuqtarenDarkTheme(),
      // Merchant surfaces match web cashier (light canvas / pine). Dark remains available.
      themeMode: ThemeMode.light,
      locale: const Locale('ar'),
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ],
      builder: (context, child) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: child ?? const SizedBox.shrink(),
        );
      },
      home: _restoring
          ? const _SessionRestoreGate()
          : _auth.isAuthenticated
              ? MerchantShell(
                  session: _auth.session!,
                  platformLabel: widget.platformLabel,
                  onLogout: () async {
                    await _auth.logout();
                    _refresh();
                  },
                )
              : LoginPage(auth: _auth, onLoggedIn: _refresh),
    );
  }
}

class _SessionRestoreGate extends StatelessWidget {
  const _SessionRestoreGate();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'مُقْتَرِن',
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    color: MqColors.pine,
                    fontWeight: FontWeight.w800,
                  ),
            ),
            const SizedBox(height: 12),
            const Text('جاري استعادة الجلسة…'),
          ],
        ),
      ),
    );
  }
}
