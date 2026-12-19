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

class _Api implements MaintenanceApi {
  MaintenanceTicketDraft? createdTicket;
  String? statusUpdate;
  String? addedPart;
  int removedPart = 0;
  String? checkedQuery;
  String? claimedDefect;
  WarrantyDraft? createdWarranty;
  WarrantyPolicyDraft? createdPolicy;

  MaintenanceTicket _ticket({
    String status = 'received',
    List<MaintenancePart> parts = const [],
  }) {
    return MaintenanceTicket(
      id: 8,
      ticketNumber: 'MT-100',
      customerName: 'أحمد',
      customerPhone: '01000000000',
      brand: 'Samsung',
      model: 'A54',
      reportedFault: 'الشاشة لا تعمل',
      status: status,
      priority: 'normal',
      serialNumber: 'IMEI-1',
      totalPrice: 80,
      warrantyDurationDays: 30,
      parts: parts,
    );
  }

  var _status = 'received';
  var _parts = <MaintenancePart>[];

  @override
  Future<MaintenanceTicket> addPart(
    int ticketId,
    MaintenancePartDraft draft,
  ) async {
    addedPart = draft.partName;
    _parts = [
      MaintenancePart(
        id: 3,
        partName: draft.partName,
        quantity: draft.quantity,
        unitPrice: draft.unitPrice ?? 0,
        subtotalPrice: draft.quantity * (draft.unitPrice ?? 0),
      ),
    ];
    return _ticket(status: _status, parts: _parts);
  }

  @override
  Future<WarrantyCheck> checkWarranty(String query) async {
    checkedQuery = query;
    return WarrantyCheck(
      found: true,
      isValid: true,
      message: 'الضمان سارٍ',
      status: 'active',
      daysRemaining: 12,
      warrantyId: 4,
      serialNumber: query,
      productName: 'شاشة',
      customerName: 'أحمد',
    );
  }

  @override
  Future<WarrantyClaimResult> claimWarranty(
    int id, {
    required String defectDescription,
    bool createTicket = true,
  }) async {
    claimedDefect = defectDescription;
    return const WarrantyClaimResult(
      warranty: ProductWarrantyRecord(
        id: 4,
        serialNumber: 'IMEI-9',
        productName: 'شاشة',
        status: 'active',
        claimsCount: 1,
      ),
      message: 'تم تسجيل مطالبة الضمان',
      ticketNumber: 'MT-9',
    );
  }

  @override
  Future<WarrantyPolicyRecord> createPolicy(WarrantyPolicyDraft draft) async {
    createdPolicy = draft;
    return WarrantyPolicyRecord(
      id: 2,
      name: draft.name,
      durationDays: draft.durationDays,
      coverageType: draft.coverageType,
    );
  }

  @override
  Future<MaintenanceTicket> createTicket(MaintenanceTicketDraft draft) async {
    createdTicket = draft;
    return MaintenanceTicket(
      id: 21,
      ticketNumber: 'MT-200',
      customerName: draft.customerName,
      customerPhone: draft.customerPhone,
      brand: draft.brand,
      model: draft.model,
      reportedFault: draft.reportedFault,
      status: 'received',
      deviceType: draft.deviceType,
      priority: draft.priority,
      serialNumber: draft.serialNumber,
    );
  }

  @override
  Future<ProductWarrantyRecord> createWarranty(WarrantyDraft draft) async {
    createdWarranty = draft;
    return ProductWarrantyRecord(
      id: 6,
      serialNumber: draft.serialNumber,
      productName: draft.productName,
      status: 'active',
    );
  }

  @override
  Future<MaintenanceTicket> getTicket(int id) async {
    return _ticket(status: _status, parts: _parts);
  }

  @override
  Future<List<WarrantyPolicyRecord>> listPolicies() async {
    return [
      const WarrantyPolicyRecord(
        id: 1,
        name: 'أساسي',
        durationDays: 30,
        coverageType: 'full',
      ),
      if (createdPolicy != null)
        WarrantyPolicyRecord(
          id: 2,
          name: createdPolicy!.name,
          durationDays: createdPolicy!.durationDays,
          coverageType: createdPolicy!.coverageType,
        ),
    ];
  }

  @override
  Future<List<MaintenanceTicket>> listTickets({
    String? search,
    String? status,
    String? deviceType,
  }) async {
    return [_ticket()];
  }

  @override
  Future<List<ProductWarrantyRecord>> listWarranties({
    String? search,
    String? status,
  }) async {
    return [
      const ProductWarrantyRecord(
        id: 4,
        serialNumber: 'IMEI-9',
        productName: 'شاشة',
        status: 'active',
        customerName: 'أحمد',
      ),
      if (createdWarranty != null)
        ProductWarrantyRecord(
          id: 6,
          serialNumber: createdWarranty!.serialNumber,
          productName: createdWarranty!.productName,
          status: 'active',
        ),
    ];
  }

  @override
  Future<MaintenanceTicket> removePart(int ticketId, int partId) async {
    removedPart = partId;
    _parts = const [];
    return _ticket(status: _status);
  }

  @override
  Future<MaintenanceStats> stats() async {
    return const MaintenanceStats(total: 1, received: 1, totalRevenue: 80);
  }

  @override
  Future<MaintenanceTicket> updateTicketStatus(
    int id, {
    required String status,
    String? notes,
    String? diagnosisNotes,
  }) async {
    statusUpdate = status;
    _status = status;
    return _ticket(status: status, parts: _parts);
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
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'tickets open, advance status, take a part, and intake a device',
    (tester) async {
      final api = _Api();
      await _pump(tester, MaintenanceSection(session: _session, api: api));

      expect(find.text('MT-100'), findsOneWidget);
      expect(find.textContaining('الكل 1'), findsOneWidget);

      await tester.tap(find.text('تفاصيل التذكرة'));
      await tester.pumpAndSettle();
      expect(find.textContaining('الشاشة لا تعمل'), findsOneWidget);
      expect(find.textContaining('الحالة: تم الاستلام'), findsOneWidget);

      await tester.tap(find.widgetWithText(OutlinedButton, 'قيد الفحص'));
      await tester.pumpAndSettle();
      expect(api.statusUpdate, 'diagnosing');
      expect(find.textContaining('الحالة: قيد الفحص'), findsOneWidget);

      await tester.enterText(
        find.widgetWithText(TextField, 'اسم القطعة'),
        'شاشة بديلة',
      );
      await tester.enterText(
        find.widgetWithText(TextField, 'سعر القطعة'),
        '50',
      );
      await tester.ensureVisible(find.text('إضافة قطعة'));
      await tester.tap(find.text('إضافة قطعة'));
      await tester.pumpAndSettle();
      expect(api.addedPart, 'شاشة بديلة');
      expect(find.text('شاشة بديلة'), findsOneWidget);

      await tester.pageBack();
      await tester.pumpAndSettle();

      await tester.tap(find.widgetWithText(Tab, 'استلام جهاز'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.widgetWithText(TextField, 'اسم العميل'),
        'سارة',
      );
      await tester.enterText(
        find.widgetWithText(TextField, 'هاتف العميل'),
        '01022222222',
      );
      await tester.enterText(
        find.widgetWithText(TextField, 'الماركة'),
        'Xiaomi',
      );
      await tester.enterText(find.widgetWithText(TextField, 'الموديل'), 'Note');
      await tester.enterText(
        find.widgetWithText(TextField, 'العطل'),
        'لا يشحن',
      );
      await tester.ensureVisible(find.text('استلام الجهاز'));
      await tester.tap(find.text('استلام الجهاز'));
      await tester.pumpAndSettle();
      expect(api.createdTicket?.customerName, 'سارة');
      expect(api.createdTicket?.reportedFault, 'لا يشحن');
      expect(api.createdTicket?.deviceType, 'smartphone');
      expect(find.textContaining('MT-200'), findsOneWidget);
    },
  );

  testWidgets(
    'warranty check, claim, certificate, and policy work in dark mode',
    (tester) async {
      final api = _Api();
      await _pump(
        tester,
        MaintenanceSection(session: _session, api: api),
        theme: buildMuqtarenDarkTheme(),
      );

      await tester.tap(find.widgetWithText(Tab, 'الضمان'));
      await tester.pumpAndSettle();
      expect(find.text('IMEI-9'), findsOneWidget);
      expect(find.text('أساسي'), findsOneWidget);

      await tester.enterText(
        find.widgetWithText(TextField, 'استعلام الضمان'),
        'IMEI-9',
      );
      await tester.tap(find.text('فحص الضمان'));
      await tester.pumpAndSettle();
      expect(api.checkedQuery, 'IMEI-9');
      expect(find.textContaining('الضمان سارٍ'), findsOneWidget);
      expect(find.textContaining('12'), findsOneWidget);

      await tester.enterText(
        find.widgetWithText(TextField, 'وصف عطل المطالبة'),
        'الصوت انقطع',
      );
      await tester.ensureVisible(find.text('مطالبة الضمان'));
      await tester.tap(find.text('مطالبة الضمان'));
      await tester.pumpAndSettle();
      expect(api.claimedDefect, 'الصوت انقطع');
      expect(find.textContaining('MT-9'), findsOneWidget);

      await tester.enterText(
        find.widgetWithText(TextField, 'الرقم التسلسلي للشهادة'),
        'SN-NEW',
      );
      await tester.enterText(
        find.widgetWithText(TextField, 'اسم الصنف'),
        'بطارية',
      );
      await tester.ensureVisible(find.text('تسجيل شهادة الضمان'));
      await tester.tap(find.text('تسجيل شهادة الضمان'));
      await tester.pumpAndSettle();
      expect(api.createdWarranty?.serialNumber, 'SN-NEW');
      expect(api.createdWarranty?.productName, 'بطارية');
      expect(find.text('SN-NEW'), findsOneWidget);

      await tester.enterText(
        find.widgetWithText(TextField, 'اسم السياسة'),
        'ذهبي',
      );
      await tester.ensureVisible(find.text('إنشاء سياسة'));
      await tester.tap(find.text('إنشاء سياسة'));
      await tester.pumpAndSettle();
      expect(api.createdPolicy?.name, 'ذهبي');
      expect(api.createdPolicy?.durationDays, 90);
      expect(api.createdPolicy?.coverageType, 'full');
      expect(find.text('ذهبي'), findsOneWidget);
    },
  );
}
