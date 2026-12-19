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

Customer _customer(int id, String name, double balance) {
  return Customer(
    id: id,
    name: name,
    phone1: '010$id',
    currentBalance: balance,
    code: 'C-$id',
  );
}

class _Customers implements CustomersApi, CustomersLedgerApi {
  _Customers(this.rows);

  final List<Customer> rows;
  CustomerDraft? created;
  double? collected;

  @override
  Future<Customer> create(CustomerDraft draft) async {
    created = draft;
    final customer = Customer(
      id: 99,
      name: draft.name,
      phone1: draft.phone1,
      currentBalance: 0,
      address: draft.address,
    );
    rows.add(customer);
    return customer;
  }

  @override
  Future<CustomerCollectionResult> collect(
    int id, {
    required double amount,
    String paymentMethod = 'cash',
    String? notes,
  }) async {
    collected = amount;
    return CustomerCollectionResult(newBalance: 5, message: 'تم التحصيل');
  }

  @override
  Future<CustomerDormant> dormant({int days = 30}) async {
    return CustomerDormant(
      days: days,
      count: 1,
      customers: [_customer(4, 'خامل', 0)],
    );
  }

  @override
  Future<Customer> getById(int id) async =>
      rows.firstWhere((row) => row.id == id);

  @override
  Future<CustomersResult> list({String? search, int perPage = 50}) async {
    return CustomersResult(customers: rows, total: rows.length);
  }

  @override
  Future<CustomerDues> monthlyPayments() async {
    return CustomerDues(
      todayDay: 18,
      todayDate: '2026-12-18',
      dueToday: [_customer(1, 'مستحق اليوم', 10)],
      overdue: [_customer(2, 'حساب متأخر', 40)],
      dueTodayAmount: 10,
      overdueAmount: 40,
    );
  }

  @override
  Future<Customer> postpone(
    int id, {
    required String postponedTo,
    required String reason,
  }) async {
    return rows.first;
  }

  @override
  Future<CustomerStatement> statement(int id) async {
    return CustomerStatement(
      customer: rows.firstWhere((row) => row.id == id),
      totalDebit: 20,
      totalCredit: 5,
      currentBalance: 15,
      ledger: const [
        CustomerLedgerEntry(
          id: 'inv-1',
          date: '2026-12-01',
          docNo: 'INV-1',
          type: 'فاتورة مبيعات',
          typeKey: 'invoice',
          description: 'مشتريات',
          debit: 20,
          credit: 0,
          runningBalance: 20,
        ),
      ],
    );
  }

  @override
  Future<Customer> update(int id, CustomerDraft draft) async => rows.first;
}

class _Employees implements EmployeesApi {
  @override
  Future<Employee> getById(int id) async =>
      const Employee(id: 2, name: 'سارة', status: 'active');

  @override
  Future<EmployeesResult> list({String? search, int perPage = 50}) async {
    return const EmployeesResult(
      employees: [Employee(id: 2, name: 'سارة', status: 'active')],
      total: 1,
    );
  }
}

class _Hr implements HrApi {
  int? clockedIn;
  AdvanceDraft? advance;
  int? generatedMonth;

  @override
  Future<List<AttendanceLogEntry>> attendance({
    int? employeeId,
    String? date,
  }) async {
    return const [
      AttendanceLogEntry(
        id: 1,
        employeeId: 2,
        employeeName: 'سارة',
        date: '2026-12-18',
        status: 'present',
        workHours: 8,
      ),
    ];
  }

  @override
  Future<AttendanceSummary> attendanceSummary({int? month, int? year}) async {
    return const AttendanceSummary(
      presentCount: 3,
      lateCount: 1,
      absentCount: 0,
    );
  }

  @override
  Future<AttendanceLogEntry> clockIn({required int employeeId}) async {
    clockedIn = employeeId;
    return AttendanceLogEntry(
      id: 2,
      employeeId: employeeId,
      date: '2026-12-18',
      status: 'late',
    );
  }

  @override
  Future<AttendanceLogEntry> clockOut({required int employeeId}) async {
    return AttendanceLogEntry(
      id: 2,
      employeeId: employeeId,
      date: '2026-12-18',
      status: 'present',
      workHours: 8,
    );
  }

  @override
  Future<List<EmployeeAdvanceRecord>> advances() async => const [];

  @override
  Future<EmployeeAdvanceRecord> requestAdvance(AdvanceDraft draft) async {
    advance = draft;
    return EmployeeAdvanceRecord(
      id: 5,
      employeeId: draft.employeeId,
      employeeName: 'سارة',
      amount: draft.amount,
      status: 'pending',
      advanceNumber: 'ADV-5',
      deductionMonth: draft.deductionMonth,
    );
  }

  @override
  Future<EmployeeAdvanceRecord> disburseAdvance(int id) async {
    return EmployeeAdvanceRecord(
      id: id,
      employeeId: 2,
      amount: 50,
      status: 'disbursed',
    );
  }

  @override
  Future<EmployeeAdvanceRecord> rejectAdvance(int id, {String? notes}) async {
    return EmployeeAdvanceRecord(
      id: id,
      employeeId: 2,
      amount: 50,
      status: 'rejected',
    );
  }

  @override
  Future<PayrollList> payroll({int? month, int? year}) async {
    return const PayrollList(
      records: [
        PayrollRecordEntry(
          id: 7,
          employeeId: 2,
          employeeName: 'سارة',
          month: 12,
          year: 2026,
          netSalary: 2800,
          paymentStatus: 'draft',
          baseSalary: 3000,
          payrollNumber: 'PAY-7',
        ),
      ],
      stats: PayrollStats(totalNetPayroll: 2800, pendingCount: 1),
    );
  }

  @override
  Future<List<PayrollRecordEntry>> generatePayroll({
    required int month,
    required int year,
  }) async {
    generatedMonth = month;
    return const [];
  }

  @override
  Future<PayrollRecordEntry> approvePayroll(int id) async {
    return PayrollRecordEntry(
      id: id,
      employeeId: 2,
      month: 12,
      year: 2026,
      netSalary: 2800,
      paymentStatus: 'approved',
    );
  }

  @override
  Future<PayrollRecordEntry> payPayroll(int id, {required int safeId}) async {
    return PayrollRecordEntry(
      id: id,
      employeeId: 2,
      month: 12,
      year: 2026,
      netSalary: 2800,
      paymentStatus: 'paid',
    );
  }

  @override
  Future<AttendanceLogEntry> storeManualAttendance({
    required int employeeId,
    required String date,
    required String status,
    String? notes,
  }) async {
    return AttendanceLogEntry(
      id: 3,
      employeeId: employeeId,
      date: date,
      status: status,
    );
  }
}

class _Suites implements ReportsSuiteApi {
  String? loaded;

  @override
  Future<ReportSuiteView> suite(
    String key, {
    String? fromDate,
    String? toDate,
  }) async {
    loaded = key;
    return const ReportSuiteView(
      key: 'sales',
      metrics: [ReportMetric(label: 'صافي المبيعات', value: '1500.50')],
      tables: [
        ReportTable(
          title: 'أعلى الأصناف',
          rows: [ReportRow(title: 'أرز', detail: 'الإجمالي: 90.00')],
        ),
      ],
    );
  }
}

class _Store implements StoreSettingsApi {
  int? planId;

  StoreSettings _settings({int plan = 1}) {
    return StoreSettings(
      currency: 'SAR',
      storeName: 'متجر النور',
      vatRate: 15,
      vatMode: 'exclusive',
      planId: plan,
      planName: plan == 2 ? 'نمو' : 'أساسي',
      subscriptionStatus: 'active',
      limits: const StorePlanLimits(maxEmployees: 5),
      availablePlans: const [
        SubscriptionPlanOption(id: 1, name: 'أساسي', monthlyPrice: 99),
        SubscriptionPlanOption(id: 2, name: 'نمو', monthlyPrice: 199),
      ],
    );
  }

  @override
  Future<StoreSettings> changePlan({required int planId}) async {
    this.planId = planId;
    return _settings(plan: planId);
  }

  @override
  Future<StoreSettings> show() async => _settings();

  @override
  Future<StoreSettings> update(StoreSettingsDraft draft) async => _settings();
}

class _Rbac implements RbacApi {
  bool? toggled;

  @override
  Future<RbacRole> createRole(RoleDraft draft) async {
    return RbacRole(id: 9, nameAr: draft.nameAr, nameEn: draft.nameEn);
  }

  @override
  Future<void> deleteRole(int id) async {}

  @override
  Future<List<RbacPermission>> permissions(int roleId) async {
    return const [
      RbacPermission(
        actionCode: 'reprint_receipt',
        actionNameAr: 'إعادة طباعة',
        categoryAr: 'المبيعات',
        isAllowed: false,
      ),
    ];
  }

  @override
  Future<List<RbacRole>> roles() async {
    return const [
      RbacRole(
        id: 3,
        nameAr: 'كاشير',
        nameEn: 'Cashier',
        permissionsCount: 1,
        totalActions: 4,
      ),
    ];
  }

  @override
  Future<void> toggle({
    required int roleId,
    required String actionCode,
    required bool isAllowed,
  }) async {
    toggled = isAllowed;
  }
}

Future<void> _pump(WidgetTester tester, Widget child) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: buildMuqtarenTheme(),
      home: Scaffold(body: child),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('customers section shows dues and a statement line', (
    tester,
  ) async {
    final api = _Customers([_customer(3, 'محمود', 20)]);
    await _pump(
      tester,
      CustomersSection(session: _session, client: api, ledger: api),
    );
    expect(find.text('محمود'), findsOneWidget);

    await tester.tap(find.text('المستحقات'));
    await tester.pumpAndSettle();
    expect(find.text('حساب متأخر'), findsOneWidget);

    await tester.tap(find.text('الدليل'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('محمود'));
    await tester.pumpAndSettle();
    expect(find.text('فاتورة مبيعات'), findsOneWidget);
    expect(find.text('تحصيل'), findsOneWidget);
  });

  testWidgets('attendance records a clock-in for the selected employee', (
    tester,
  ) async {
    final hr = _Hr();
    await _pump(tester, AttendancePage(api: hr, employees: _Employees()));
    expect(find.text('سارة'), findsWidgets);
    await tester.tap(find.text('تسجيل حضور'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    expect(hr.clockedIn, 2);
  });

  testWidgets('payroll lists net salary and can generate the month', (
    tester,
  ) async {
    final hr = _Hr();
    await _pump(tester, PayrollPage(api: hr, loadSafes: () async => const []));
    expect(find.textContaining('2800.00'), findsWidgets);
    await tester.tap(find.text('توليد المسير'));
    await tester.pumpAndSettle();
    expect(hr.generatedMonth, isNotNull);
  });

  testWidgets('report suite renders the sales metric', (tester) async {
    final suites = _Suites();
    await _pump(
      tester,
      ReportSuitePage(api: suites, suiteKey: 'sales', title: 'المبيعات'),
    );
    expect(suites.loaded, 'sales');
    expect(find.textContaining('صافي المبيعات'), findsOneWidget);
    expect(find.text('أرز'), findsOneWidget);
  });

  testWidgets('settings opens the store plan and a role permission', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1200, 2000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final store = _Store();
    final rbac = _Rbac();
    await _pump(
      tester,
      SettingsPage(
        session: _session,
        apiBaseUrl: 'http://example.test/api',
        storeSettings: store,
        rbac: rbac,
      ),
    );
    expect(find.text('إعدادات المتجر والاشتراك'), findsOneWidget);
    await tester.tap(find.text('إعدادات المتجر والاشتراك'));
    await tester.pumpAndSettle();
    expect(find.text('متجر النور'), findsOneWidget);
    await tester.tap(find.text('اختيار'));
    await tester.pumpAndSettle();
    expect(store.planId, 2);

    Navigator.of(tester.element(find.text('المتجر والاشتراك'))).pop();
    await tester.pumpAndSettle();
    await tester.tap(find.text('الأدوار والصلاحيات'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('كاشير'));
    await tester.pumpAndSettle();
    expect(find.text('إعادة طباعة'), findsOneWidget);
    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();
    expect(rbac.toggled, isTrue);
  });
}
