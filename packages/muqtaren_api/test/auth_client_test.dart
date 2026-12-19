import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:test/test.dart';

http.Response jsonResponse(Object? body, int status) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: {'content-type': 'application/json; charset=utf-8'},
  );
}

void main() {
  const successBody = {
    'token': '1|plain-token',
    'user': {
      'id': 5,
      'name': 'تاجر تجريبي',
      'email': 'merchant@example.com',
      'tenant_id': 3,
    },
    'tenant': {'id': 3, 'name': 'متجر', 'slug': 'store'},
  };

  AuthClient client(
    MockClient httpClient, {
    String deviceName = 'muqtaren_merchant',
  }) {
    return AuthClient(
      baseUrl: 'http://example.test/api',
      httpClient: httpClient,
      deviceName: deviceName,
    );
  }

  test('login parses token, user, and tenant and omits bearer', () async {
    late http.Request seen;
    final auth = client(
      MockClient((request) async {
        seen = request;
        return jsonResponse(successBody, 200);
      }),
    );

    final session = await auth.login(
      email: ' merchant@example.com ',
      password: 'secret',
    );

    expect(session.token, '1|plain-token');
    expect(session.tenantId, 3);
    expect(session.userName, 'تاجر تجريبي');
    expect(session.userEmail, 'merchant@example.com');
    expect(seen.method, 'POST');
    expect(seen.url.path, '/api/auth/login');
    expect(seen.headers['authorization'], isNull);
    expect(seen.headers['x-tenant-id'], isNull);
    expect(jsonDecode(seen.body), {
      'email': 'merchant@example.com',
      'password': 'secret',
      'device_name': 'muqtaren_merchant',
    });
  });

  test('login falls back to user.tenant_id when tenant is null', () async {
    final auth = client(
      MockClient((request) async {
        return jsonResponse({
          'token': 'tok',
          'user': {
            'name': '',
            'email': 'cashier@example.com',
            'tenant_id': '9',
          },
          'tenant': null,
        }, 200);
      }),
    );

    final session = await auth.login(
      email: 'cashier@example.com',
      password: 'pw',
    );
    expect(session.tenantId, 9);
    expect(session.userName, 'cashier');
  });

  test('login maps 401 and 403 server messages', () async {
    final unauthorized = client(
      MockClient((request) async {
        return jsonResponse({'message': 'بيانات الدخول غير صحيحة'}, 401);
      }),
    );
    expect(
      () => unauthorized.login(email: 'a@b.co', password: 'nope'),
      throwsA(
        isA<AuthUnauthorized>().having(
          (e) => e.message,
          'message',
          'بيانات الدخول غير صحيحة',
        ),
      ),
    );

    final forbidden = client(
      MockClient((request) async {
        return jsonResponse({
          'message': 'الحساب موقوف أو بانتظار التفعيل',
        }, 403);
      }),
    );
    expect(
      () => forbidden.login(email: 'a@b.co', password: 'nope'),
      throwsA(isA<AuthForbidden>()),
    );
  });

  test('login returns an OTP challenge with channel and email', () async {
    final auth = client(
      MockClient((request) async {
        return jsonResponse({
          'message': 'تم إرسال رمز التحقق',
          'requires_otp': true,
          'channel': 'whatsapp',
        }, 200);
      }),
    );

    expect(
      () => auth.login(email: ' a@b.co ', password: 'secret'),
      throwsA(
        isA<AuthOtpRequired>()
            .having((e) => e.message, 'message', 'تم إرسال رمز التحقق')
            .having((e) => e.channel, 'channel', 'whatsapp')
            .having((e) => e.email, 'email', 'a@b.co'),
      ),
    );
  });

  test('verifyOtp posts the code and parses the login session', () async {
    late http.Request seen;
    final auth = client(
      MockClient((request) async {
        seen = request;
        return jsonResponse(successBody, 200);
      }),
      deviceName: 'muqtaren_mobile',
    );

    final session = await auth.verifyOtp(
      email: ' merchant@example.com ',
      otp: '123456',
    );

    expect(session.token, '1|plain-token');
    expect(session.tenantId, 3);
    expect(seen.method, 'POST');
    expect(seen.url.path, '/api/auth/verify-otp');
    expect(seen.headers['authorization'], isNull);
    expect(jsonDecode(seen.body), {
      'email': 'merchant@example.com',
      'otp': '123456',
      'device_name': 'muqtaren_mobile',
    });
  });

  test('verifyOtp maps the Arabic 401 and rejects a short code', () async {
    final auth = client(
      MockClient((request) async {
        return jsonResponse({
          'message': 'الرمز غير صحيح أو منتهي الصلاحية',
        }, 401);
      }),
    );

    expect(
      () => auth.verifyOtp(email: 'a@b.co', otp: '000000'),
      throwsA(
        isA<AuthUnauthorized>().having(
          (e) => e.message,
          'message',
          'الرمز غير صحيح أو منتهي الصلاحية',
        ),
      ),
    );

    expect(
      () => auth.verifyOtp(email: 'a@b.co', otp: '12345'),
      throwsA(
        isA<AuthFailure>().having(
          (e) => e.message,
          'message',
          'أدخل رمز التحقق المكوّن من 6 أرقام',
        ),
      ),
    );
  });

  test('login maps network and empty credential failures', () async {
    final auth = client(
      MockClient((request) async {
        throw http.ClientException('offline');
      }),
    );
    expect(
      () => auth.login(email: 'a@b.co', password: 'secret'),
      throwsA(isA<AuthNetworkFailure>()),
    );

    expect(
      () => auth.login(email: '  ', password: ''),
      throwsA(isA<AuthFailure>()),
    );
  });

  test('login rejects a success body with no tenant', () async {
    final auth = client(
      MockClient((request) async {
        return jsonResponse({
          'token': 'tok',
          'user': {'name': 'Admin', 'email': 'admin@example.com'},
          'tenant': null,
        }, 200);
      }),
    );
    expect(
      () => auth.login(email: 'admin@example.com', password: 'secret'),
      throwsA(
        isA<AuthFailure>().having(
          (e) => e.message,
          'message',
          'الحساب غير مرتبط بمتجر',
        ),
      ),
    );
  });

  test(
    'logout posts bearer and tenant then service clears storage offline',
    () async {
      final requests = <http.Request>[];
      final httpClient = MockClient((request) async {
        requests.add(request);
        if (request.url.path.endsWith('/auth/login')) {
          return jsonResponse(successBody, 200);
        }
        throw http.ClientException('offline');
      });
      final store = MemorySanctumSessionStore();
      final service = SanctumAuthService(
        client: client(httpClient, deviceName: 'muqtaren_mobile'),
        store: store,
      );

      await service.login(email: 'merchant@example.com', password: 'secret');
      expect(service.isAuthenticated, isTrue);
      expect((await store.read())?.token, '1|plain-token');

      await service.logout();
      expect(service.session, isNull);
      expect(await store.read(), isNull);
      expect(requests.last.url.path, '/api/auth/logout');
      expect(requests.last.headers['authorization'], 'Bearer 1|plain-token');
      expect(requests.last.headers['x-tenant-id'], '3');
    },
  );

  test(
    'OTP login does not persist, and verifyOtp writes the same store',
    () async {
      final requests = <http.Request>[];
      final httpClient = MockClient((request) async {
        requests.add(request);
        if (request.url.path.endsWith('/auth/login')) {
          return jsonResponse({
            'message': 'تم إرسال رمز التحقق',
            'requires_otp': true,
            'channel': 'both',
          }, 200);
        }
        return jsonResponse(successBody, 200);
      });
      final store = MemorySanctumSessionStore();
      final service = SanctumAuthService(
        client: client(httpClient),
        store: store,
      );

      await expectLater(
        service.login(email: 'merchant@example.com', password: 'secret'),
        throwsA(
          isA<AuthOtpRequired>().having((e) => e.channel, 'channel', 'both'),
        ),
      );
      expect(service.isAuthenticated, isFalse);
      expect(await store.read(), isNull);

      final session = await service.verifyOtp(
        email: 'merchant@example.com',
        otp: '654321',
      );
      expect(session.token, '1|plain-token');
      expect(service.isAuthenticated, isTrue);
      expect((await store.read())?.token, '1|plain-token');
      expect(requests.last.url.path, '/api/auth/verify-otp');
    },
  );

  test('restore reads a persisted session', () async {
    final store = MemorySanctumSessionStore()
      ..session = const SanctumSession(
        token: 'saved',
        tenantId: 4,
        userName: 'محفوظ',
        userEmail: 'saved@example.com',
      );
    final service = SanctumAuthService(
      client: client(
        MockClient((request) async {
          return jsonResponse(const <String, dynamic>{}, 500);
        }),
      ),
      store: store,
    );

    expect(service.isAuthenticated, isFalse);
    await service.restore();
    expect(service.restored, isTrue);
    expect(service.session?.tenantId, 4);
    expect(service.session?.userEmail, 'saved@example.com');
  });
}
