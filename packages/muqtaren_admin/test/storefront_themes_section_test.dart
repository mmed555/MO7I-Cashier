import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

const _session = SanctumSession(
  token: 'tok',
  tenantId: 1,
  userName: 'cashier',
  userEmail: 'c@example.com',
);

class _Api implements StorefrontThemesApi {
  int installs = 0;
  int activations = 0;
  Map<String, dynamic>? savedDraft;
  int publishes = 0;
  int previews = 0;
  List<int>? uploaded;
  String? uploadedName;

  var _activeId = 8;

  StorefrontThemeInstance _classic({bool? active}) {
    return StorefrontThemeInstance(
      id: 8,
      name: 'كلاسيك',
      isActive: active ?? _activeId == 8,
      packageVersionId: 2,
      entitlementId: 5,
      packageVersion: '1.0.0',
      draftOverrides:
          savedDraft ??
          {
            'keep': true,
            'theme': {'accent': '#22C55E', 'logo': 'mark'},
          },
      publishedOverrides: publishes == 0
          ? const {}
          : (savedDraft ??
                const {
                  'theme': {'accent': '#22C55E'},
                }),
    );
  }

  @override
  Future<StorefrontThemeInstance> activate(int instanceId) async {
    activations += 1;
    _activeId = instanceId;
    return instanceId == 8
        ? _classic(active: true)
        : StorefrontThemeInstance(
            id: instanceId,
            name: 'خاص',
            isActive: true,
            packageVersionId: 3,
            entitlementId: 6,
          );
  }

  @override
  Future<List<StorefrontCatalogTheme>> catalog() async {
    return const [
      StorefrontCatalogTheme(
        id: 3,
        handle: 'muqtaren-classic',
        name: 'MUQTAREN Classic',
        pricingModel: 'free',
        description: 'مرجع عربي',
        authorLabel: 'MUQTAREN',
        isPlatformDefault: true,
      ),
      StorefrontCatalogTheme(
        id: 4,
        handle: 'paid',
        name: 'ثيم مدفوع',
        pricingModel: 'one_time',
      ),
    ];
  }

  @override
  Future<StorefrontThemeInstance> customUpload({
    required List<int> bytes,
    required String filename,
    String? name,
  }) async {
    uploaded = bytes;
    uploadedName = name;
    return StorefrontThemeInstance(
      id: 12,
      name: name ?? filename,
      isActive: false,
      packageVersionId: 9,
      entitlementId: 7,
    );
  }

  @override
  Future<List<StorefrontThemeEntitlement>> entitlements() async => const [];

  @override
  Future<StorefrontThemeInstance> installFree(int catalogThemeId) async {
    installs += 1;
    expect(catalogThemeId, 3);
    return _classic(active: true);
  }

  @override
  Future<List<StorefrontThemeInstance>> instances() async {
    return [
      _classic(),
      StorefrontThemeInstance(
        id: 9,
        name: 'خاص',
        isActive: _activeId == 9,
        packageVersionId: 3,
        entitlementId: 6,
      ),
    ];
  }

  @override
  Future<ThemePreviewToken> previewToken(int instanceId) async {
    previews += 1;
    expect(instanceId, 8);
    return const ThemePreviewToken(
      token: 'preview-tok',
      expiresIn: 900,
      instanceId: 8,
    );
  }

  @override
  Future<StorefrontThemeInstance> publish(int instanceId) async {
    publishes += 1;
    expect(instanceId, 8);
    return _classic();
  }

  @override
  Future<StorefrontThemeInstance> updateDraft(
    int instanceId,
    Map<String, dynamic> draftOverrides,
  ) async {
    expect(instanceId, 8);
    savedDraft = draftOverrides;
    return _classic();
  }
}

Future<void> _pump(
  WidgetTester tester,
  Widget child, {
  ThemeData? theme,
}) async {
  tester.view.physicalSize = const Size(1400, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      theme: theme ?? buildMuqtarenTheme(),
      darkTheme: buildMuqtarenDarkTheme(),
      home: Scaffold(body: child),
    ),
  );
  await tester.pump();
  await tester.pump();
}

Future<void> _frames(WidgetTester tester) async {
  await tester.pump();
  await tester.pump();
}

Future<void> _type(WidgetTester tester, String label, String value) async {
  await tester.showKeyboard(find.widgetWithText(TextField, label));
  tester.testTextInput.enterText(value);
  await tester.pump();
}

void main() {
  testWidgets('install, activate, customize, and upload a theme package', (
    tester,
  ) async {
    final api = _Api();
    await _pump(tester, StorefrontThemesSection(session: _session, api: api));

    expect(find.text('MUQTAREN Classic'), findsOneWidget);
    expect(find.text('ثيم مدفوع'), findsOneWidget);
    expect(find.text('تثبيت مجاني'), findsOneWidget);
    expect(find.textContaining('يتطلب استحقاق مدفوع'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'المثبتة'));
    await tester.pumpAndSettle();
    expect(find.text('كلاسيك'), findsOneWidget);
    expect(find.text('خاص'), findsOneWidget);

    await tester.tap(find.text('تفعيل'));
    await _frames(tester);
    expect(api.activations, 1);

    await tester.tap(find.text('تخصيص').first);
    await _frames(tester);
    expect(find.widgetWithText(TextField, 'لون التمييز'), findsOneWidget);

    await _type(tester, 'لون التمييز', '#0F4C3A');
    await _type(tester, 'نص الإعلان', 'عرض الموسم');
    await tester.tap(find.text('إظهار شريط الإعلان'));
    await _frames(tester);
    await tester.ensureVisible(find.text('حفظ المسودة'));
    await tester.tap(find.text('حفظ المسودة'));
    await _frames(tester);

    expect(api.savedDraft?['keep'], isTrue);
    expect(api.savedDraft?['theme'], {'accent': '#0F4C3A', 'logo': 'mark'});
    expect(api.savedDraft?['settings'], {
      'announcement': 'عرض الموسم',
      'show_announcement': true,
    });

    await tester.ensureVisible(find.text('نشر'));
    await tester.tap(find.text('نشر'));
    await _frames(tester);
    expect(api.publishes, 1);

    await tester.ensureVisible(find.text('معاينة'));
    await tester.tap(find.text('معاينة'));
    await _frames(tester);
    expect(api.previews, 1);
    expect(find.textContaining('theme_preview=preview-tok'), findsWidgets);
  });

  testWidgets('free install reports success on the marketplace', (tester) async {
    final api = _Api();
    await _pump(tester, StorefrontThemesSection(session: _session, api: api));
    await tester.tap(find.text('تثبيت مجاني'));
    await _frames(tester);
    expect(api.installs, 1);
    expect(find.text('تم تثبيت الثيم المجاني'), findsWidgets);
  });

  testWidgets('custom zip upload sends the package bytes', (tester) async {
    final api = _Api();
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Scaffold(
          body: ThemeUploadPage(
            api: api,
            readBytes: (path) async {
              expect(path, '/tmp/private.zip');
              return const [0x50, 0x4b, 0x03, 0x04];
            },
          ),
        ),
      ),
    );
    await tester.pump();
    tester
            .widget<TextField>(find.widgetWithText(TextField, 'مسار ملف zip'))
            .controller!
            .text =
        '/tmp/private.zip';
    tester
            .widget<TextField>(find.widgetWithText(TextField, 'اسم النسخة'))
            .controller!
            .text =
        'Private Classic';
    await tester.tap(find.text('رفع الحزمة'));
    await _frames(tester);
    expect(api.uploadedName, 'Private Classic');
    expect(api.uploaded, [0x50, 0x4b, 0x03, 0x04]);
    expect(find.textContaining('Private Classic'), findsWidgets);
  });

  testWidgets('themes marketplace renders in the dark theme', (tester) async {
    await _pump(
      tester,
      StorefrontThemesSection(session: _session, api: _Api()),
      theme: buildMuqtarenDarkTheme(),
    );
    expect(find.text('سوق ثيمات المتجر'), findsOneWidget);
    expect(find.text('تثبيت مجاني'), findsOneWidget);
  });
}
