import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:material_ui/material_ui.dart';
import 'package:sqlite3_flutter_libs/sqlite3_flutter_libs.dart';

import 'auth/login_page.dart';
import 'auth/sanctum_auth.dart';
import 'shell/merchant_shell.dart';
import 'theme/muqtaren_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await applyWorkaroundToOpenSqlite3OnOldAndroidVersions();
  runApp(const Mo7iMerchantApp(platformLabel: 'سطح المكتب'));
}

class Mo7iMerchantApp extends StatefulWidget {
  const Mo7iMerchantApp({super.key, this.platformLabel = 'سطح المكتب'});

  final String platformLabel;

  @override
  State<Mo7iMerchantApp> createState() => _Mo7iMerchantAppState();
}

class _Mo7iMerchantAppState extends State<Mo7iMerchantApp> {
  final _auth = SanctumAuthStub();

  void _refresh() => setState(() {});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'مُقْتَرِن',
      debugShowCheckedModeBanner: false,
      theme: buildMuqtarenTheme(),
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
      home: _auth.isAuthenticated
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
