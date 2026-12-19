import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_mobile/auth/otp_page.dart';
import 'package:muqtaren_mobile/auth/sanctum_auth.dart';
import 'package:muqtaren_mobile/main.dart';

void main() {
  testWidgets('login shows the Arabic server error', (tester) async {
    final auth = SanctumAuthService(
      client: AuthClient(
        baseUrl: 'http://example.test/api',
        httpClient: MockClient((request) async {
          return http.Response.bytes(
            utf8.encode(jsonEncode({'message': 'بيانات الدخول غير صحيحة'})),
            401,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      ),
      store: MemorySanctumSessionStore(),
    );

    await tester.pumpWidget(MuqtarenMerchantApp(auth: auth));
    await tester.pump();
    await tester.enterText(
      find.byType(TextField).at(0),
      'merchant@example.com',
    );
    await tester.enterText(find.byType(TextField).at(1), 'wrong-password');
    await tester.tap(find.byKey(const Key('merchant-login-submit')));
    await tester.pump();
    await tester.pump();

    expect(find.text('بيانات الدخول غير صحيحة'), findsOneWidget);
    expect(find.text('حساب التاجر'), findsOneWidget);
  });

  testWidgets('otp screen shows the channel, a bad code, then returns', (
    tester,
  ) async {
    final auth = SanctumAuthService(
      client: AuthClient(
        baseUrl: 'http://example.test/api',
        httpClient: MockClient((request) async {
          if (request.url.path.endsWith('/auth/verify-otp')) {
            return http.Response.bytes(
              utf8.encode(
                jsonEncode({'message': 'الرمز غير صحيح أو منتهي الصلاحية'}),
              ),
              401,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          return http.Response.bytes(
            utf8.encode(
              jsonEncode({
                'message': 'تم إرسال رمز التحقق',
                'requires_otp': true,
                'channel': 'email',
              }),
            ),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      ),
      store: MemorySanctumSessionStore(),
    );

    await tester.pumpWidget(MuqtarenMerchantApp(auth: auth));
    await tester.pump();
    await tester.enterText(
      find.byType(TextField).at(0),
      'merchant@example.com',
    );
    await tester.enterText(find.byType(TextField).at(1), 'secret');
    await tester.tap(find.byKey(const Key('merchant-login-submit')));
    await tester.pump();
    await tester.pump();

    expect(find.text('التحقق بخطوتين'), findsOneWidget);
    expect(find.text('تم إرسال رمز التحقق'), findsOneWidget);
    expect(find.text('أُرسل الرمز إلى البريد الإلكتروني'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('otp-code')), '000000');
    await tester.tap(find.text('تأكيد الرمز'));
    await tester.pump();
    await tester.pump();
    expect(find.text('الرمز غير صحيح أو منتهي الصلاحية'), findsOneWidget);

    await tester.tap(find.text('العودة لتسجيل الدخول'));
    await tester.pump();
    expect(find.text('حساب التاجر'), findsOneWidget);
  });

  testWidgets('otp confirm stores the session and continues login', (
    tester,
  ) async {
    final store = MemorySanctumSessionStore();
    var verified = false;
    final auth = SanctumAuthService(
      client: AuthClient(
        baseUrl: 'http://example.test/api',
        deviceName: 'muqtaren_mobile',
        httpClient: MockClient((request) async {
          return http.Response.bytes(
            utf8.encode(
              jsonEncode({
                'token': '1|plain-token',
                'user': {
                  'name': 'تاجر',
                  'email': 'merchant@example.com',
                  'tenant_id': 3,
                },
                'tenant': {'id': 3},
              }),
            ),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      ),
      store: store,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: OtpPage(
          auth: auth,
          email: 'merchant@example.com',
          channel: 'both',
          notice: 'تم إرسال رمز التحقق',
          onVerified: () => verified = true,
          onBack: () {},
        ),
      ),
    );

    expect(
      find.text('أُرسل الرمز إلى البريد الإلكتروني وواتساب'),
      findsOneWidget,
    );
    await tester.enterText(find.byKey(const Key('otp-code')), '123456');
    await tester.tap(find.text('تأكيد الرمز'));
    await tester.pump();
    await tester.pump();

    expect(verified, isTrue);
    expect((await store.read())?.token, '1|plain-token');
  });

  testWidgets('otp page builds on the dark surface', (tester) async {
    final auth = SanctumAuthService(
      client: AuthClient(
        baseUrl: 'http://example.test/api',
        httpClient: MockClient((request) async => http.Response('{}', 401)),
      ),
      store: MemorySanctumSessionStore(),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(
          brightness: Brightness.dark,
          scaffoldBackgroundColor: MqColors.obsidian,
        ),
        home: OtpPage(
          auth: auth,
          email: 'merchant@example.com',
          onVerified: () {},
          onBack: () {},
        ),
      ),
    );

    expect(find.text('التحقق بخطوتين'), findsOneWidget);
    final scaffold = tester.widget<Scaffold>(find.byType(Scaffold));
    expect(scaffold.backgroundColor, MqColors.obsidian);
  });
}
