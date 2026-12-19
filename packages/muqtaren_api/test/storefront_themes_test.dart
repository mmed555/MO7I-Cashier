import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

http.Response jsonResponse(Object body, int status) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

void main() {
  test('draft merge keeps unknown keys and pricing labels', () {
    expect(themePackageFilename(r'C:\packs\classic.zip'), 'classic.zip');
    expect(themePackageFilename('/tmp/private.ZIP'), 'private.ZIP');
    expect(
      () => themePackageFilename('/tmp/notes.txt'),
      throwsA(isA<MuqtarenApiException>()),
    );
    expect(
      () => themePackageFilename('../secret.zip'),
      throwsA(isA<MuqtarenApiException>()),
    );

    expect(storefrontPricingLabel('free'), 'مجاني');
    expect(storefrontPricingLabel('one_time'), 'شراء لمرة واحدة');
    expect(storefrontPricingLabel('subscription'), 'اشتراك شهري');

    final merged = mergeStorefrontThemeDraft(
      {
        'keep': true,
        'theme': {'accent': '#0F4C3A', 'logo': 'mark'},
        'settings': {'announcement': 'قديم'},
      },
      accent: '#22C55E',
      announcement: 'عرض الموسم',
      showAnnouncement: true,
    );
    expect(merged['keep'], isTrue);
    expect(merged['theme'], {'accent': '#22C55E', 'logo': 'mark'});
    expect(merged['settings'], {
      'announcement': 'عرض الموسم',
      'show_announcement': true,
    });
    expect(storefrontThemeAccent(merged), '#22C55E');
    expect(storefrontThemeAnnouncement(merged), 'عرض الموسم');
    expect(storefrontThemeShowAnnouncement(merged), isTrue);

    final cleared = mergeStorefrontThemeDraft(merged, accent: '  ');
    expect((cleared['theme'] as Map).containsKey('accent'), isFalse);
    expect(cleared['theme'], {'logo': 'mark'});
  });

  test('catalog install draft publish preview and zip upload', () async {
    final mock = MockClient((request) async {
      expect(request.headers['Authorization'], 'Bearer tok');
      expect(request.headers['X-Tenant-ID'], '7');
      final path = request.url.path;
      final method = request.method;

      if (path.endsWith('/storefront-themes/catalog') && method == 'GET') {
        return jsonResponse({
          'data': [
            {
              'id': 3,
              'handle': 'muqtaren-classic',
              'name': 'MUQTAREN Classic',
              'description': 'مرجع عربي',
              'pricing_model': 'free',
              'author_label': 'MUQTAREN',
              'is_platform_default': true,
            },
            {
              'id': 4,
              'handle': 'paid',
              'name': 'Paid',
              'pricing_model': 'one_time',
              'is_platform_default': 0,
            },
          ],
        }, 200);
      }
      if (path.endsWith('/storefront-themes/instances') && method == 'GET') {
        return jsonResponse({
          'data': [
            {
              'id': 9,
              'name': 'كلاسيك',
              'is_active': false,
              'package_version_id': 2,
              'entitlement_id': 5,
              'draft_overrides': {
                'theme': {'accent': '#0F4C3A'},
                'keep': true,
              },
              'published_overrides': <String, Object?>{},
              'package_version': {'version': '1.0.0'},
            },
          ],
        }, 200);
      }
      if (path.endsWith('/storefront-themes/entitlements') && method == 'GET') {
        return jsonResponse({
          'data': [
            {
              'id': 5,
              'source': 'free_install',
              'pricing_model': 'free',
              'status': 'active',
              'catalog_theme': {'name': 'MUQTAREN Classic'},
            },
          ],
        }, 200);
      }
      if (path.endsWith('/storefront-themes/catalog/3/install-free') &&
          method == 'POST') {
        return jsonResponse({
          'data': {
            'id': 11,
            'name': 'MUQTAREN Classic',
            'is_active': true,
            'package_version_id': 2,
            'entitlement_id': 5,
            'draft_overrides': <String, Object?>{},
            'published_overrides': <String, Object?>{},
          },
        }, 201);
      }
      if (path.endsWith('/storefront-themes/instances/9/activate') &&
          method == 'POST') {
        return jsonResponse({
          'data': {
            'id': 9,
            'name': 'كلاسيك',
            'is_active': true,
            'package_version_id': 2,
            'entitlement_id': 5,
          },
        }, 200);
      }
      if (path.endsWith('/storefront-themes/instances/9/draft') &&
          method == 'PUT') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['draft_overrides'], {
          'theme': {'accent': '#22C55E'},
        });
        return jsonResponse({
          'data': {
            'id': 9,
            'name': 'كلاسيك',
            'is_active': true,
            'package_version_id': 2,
            'entitlement_id': 5,
            'draft_overrides': body['draft_overrides'],
          },
        }, 200);
      }
      if (path.endsWith('/storefront-themes/instances/9/publish') &&
          method == 'POST') {
        return jsonResponse({
          'data': {
            'id': 9,
            'name': 'كلاسيك',
            'is_active': true,
            'package_version_id': 2,
            'entitlement_id': 5,
            'published_overrides': {
              'theme': {'accent': '#22C55E'},
            },
          },
        }, 200);
      }
      if (path.endsWith('/storefront-themes/instances/9/preview-token') &&
          method == 'POST') {
        return jsonResponse({
          'data': {'token': 'preview-tok', 'expires_in': 900, 'instance_id': 9},
        }, 200);
      }
      if (path.endsWith('/storefront-themes/custom-upload') &&
          method == 'POST') {
        expect(
          request.headers['content-type'],
          contains('multipart/form-data'),
        );
        expect(request.body, contains('name="package"'));
        expect(request.body, contains('filename="private.zip"'));
        expect(request.body, contains('name="name"'));
        expect(request.body, contains('Private Classic'));
        expect(request.body, contains('PK'));
        return jsonResponse({
          'data': {
            'id': 12,
            'name': 'Private Classic',
            'is_active': false,
            'package_version_id': 8,
            'entitlement_id': 6,
          },
        }, 201);
      }
      if (path.endsWith('/storefront-themes/catalog/99/install-free') &&
          method == 'POST') {
        return jsonResponse({'message': 'Theme is not free.'}, 422);
      }
      return jsonResponse({'message': 'unexpected $method $path'}, 500);
    });

    final client = StorefrontThemesClient(
      http: MuqtarenHttpClient(
        baseUrl: 'http://127.0.0.1:8000/api',
        token: 'tok',
        tenantId: 7,
        httpClient: mock,
      ),
    );

    final catalog = await client.catalog();
    expect(catalog, hasLength(2));
    expect(catalog.first.canInstallFree, isTrue);
    expect(catalog.first.isPlatformDefault, isTrue);
    expect(catalog.first.authorLabel, 'MUQTAREN');
    expect(catalog.last.canInstallFree, isFalse);

    final installed = await client.instances();
    expect(installed.single.name, 'كلاسيك');
    expect(installed.single.packageVersion, '1.0.0');
    expect(storefrontThemeAccent(installed.single.draftOverrides), '#0F4C3A');
    expect(installed.single.draftOverrides['keep'], isTrue);

    final rights = await client.entitlements();
    expect(rights.single.catalogName, 'MUQTAREN Classic');
    expect(rights.single.status, 'active');

    final created = await client.installFree(3);
    expect(created.id, 11);
    expect(created.isActive, isTrue);

    final active = await client.activate(9);
    expect(active.isActive, isTrue);

    final drafted = await client.updateDraft(9, {
      'theme': {'accent': '#22C55E'},
    });
    expect(storefrontThemeAccent(drafted.draftOverrides), '#22C55E');

    final published = await client.publish(9);
    expect(storefrontThemeAccent(published.publishedOverrides), '#22C55E');

    final preview = await client.previewToken(9);
    expect(preview.token, 'preview-tok');
    expect(preview.expiresIn, 900);
    expect(preview.instanceId, 9);

    final uploaded = await client.customUpload(
      bytes: [0x50, 0x4b, 0x03, 0x04],
      filename: 'private.zip',
      name: 'Private Classic',
    );
    expect(uploaded.id, 12);
    expect(uploaded.name, 'Private Classic');

    expect(
      () => client.installFree(99),
      throwsA(
        isA<MuqtarenApiException>().having(
          (error) => error.message,
          'message',
          'Theme is not free.',
        ),
      ),
    );
    expect(
      () => client.customUpload(bytes: [], filename: 'empty.zip'),
      throwsA(isA<MuqtarenApiException>()),
    );
  });
}
