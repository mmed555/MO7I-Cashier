import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:sqlite3_flutter_libs/sqlite3_flutter_libs.dart';

import 'auth/login_page.dart';
import 'auth/sanctum_auth.dart';
import 'shell/merchant_shell.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await applyWorkaroundToOpenSqlite3OnOldAndroidVersions();
  runApp(
    const MuqtarenMerchantApp(platformLabel: 'جوال', deviceName: 'muqtaren_mobile'),
  );
}

class MuqtarenMerchantApp extends StatefulWidget {
  const MuqtarenMerchantApp({
    super.key,
    this.platformLabel = 'جوال',
    this.deviceName = 'muqtaren_mobile',
    this.apiBaseUrl = kDefaultMuqtarenApiBase,
    this.auth,
  });

  final String platformLabel;
  final String deviceName;
  final String apiBaseUrl;
  final SanctumAuthService? auth;

  @override
  State<MuqtarenMerchantApp> createState() => _MuqtarenMerchantAppState();
}

class _MuqtarenMerchantAppState extends State<MuqtarenMerchantApp> {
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
      title: 'MUQTAREN Cashier',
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
      backgroundColor: MqColors.canvas,
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(
                color: MqColors.emeraldSoft,
                borderRadius: BorderRadius.circular(MqRadii.xl),
                border: Border.all(color: MqColors.emeraldBorder),
              ),
              alignment: Alignment.center,
              child: const MuqtarenMark(size: 46),
            ),
            const SizedBox(height: 16),
            Text(
              'مُقْتَرِن',
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    color: MqColors.pine,
                    fontWeight: FontWeight.w800,
                  ),
            ),
            const SizedBox(height: 10),
            Text(
              'جاري استعادة الجلسة…',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: MqColors.textMuted,
                    fontWeight: FontWeight.w600,
                  ),
            ),
            const SizedBox(height: 16),
            const SizedBox(
              width: 24,
              height: 24,
              child: CircularProgressIndicator(strokeWidth: 2.5),
            ),
          ],
        ),
      ),
    );
  }
}
