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

class _Invoices implements SalesInvoicesApi {
  @override
  Future<SalesInvoice> getById(int id) async => const SalesInvoice(
        id: 1,
        invoiceNo: 'INV-1',
        status: 'completed',
        paymentMethod: 'cash',
        totalNet: 10,
        items: [],
      );

  @override
  Future<SalesInvoicesResult> list({String? search, int perPage = 50}) async {
    return const SalesInvoicesResult(
      invoices: [
        SalesInvoice(
          id: 1,
          invoiceNo: 'INV-100',
          status: 'completed',
          paymentMethod: 'cash',
          totalNet: 55,
          clientName: 'عميل نقدي',
          items: [],
        ),
      ],
      total: 1,
    );
  }
}

class _Ops implements SalesOpsApi {
  SalesReturnDraft? posted;
  String? checked;

  @override
  Future<SalesInvoice> createInvoice(AdminInvoiceDraft draft) async {
    return const SalesInvoice(
      id: 2,
      invoiceNo: 'INV-NEW',
      status: 'completed',
      paymentMethod: 'cash',
      totalNet: 10,
      items: [],
    );
  }

  @override
  Future<CashierShiftSnapshot> currentShift({bool passive = true}) async {
    return const CashierShiftSnapshot(
      shiftId: 8,
      shiftNumber: 'SHIFT-8',
      cashierName: 'كاشير',
      status: 'active',
      summary: ShiftSummary(invoicesCount: 1, totalSales: 55),
    );
  }

  @override
  Future<void> deleteHeld(int id) async {}

  @override
  Future<HeldInvoice> holdInvoice({
    required List<SalesLineDraft> items,
    required double totalAmount,
    String? clientName,
    String? referenceNote,
  }) async {
    return const HeldInvoice(id: 1, holdRef: 'HOLD-1', totalAmount: 10);
  }

  @override
  Future<List<HeldInvoice>> listHeld() async => const [];

  @override
  Future<List<SalesReturnRecord>> listReturns({String? search}) async {
    return const [
      SalesReturnRecord(id: 1, returnNo: 'RET-1', netRefund: 12, clientName: 'سارة'),
    ];
  }

  @override
  Future<PriceCheckResult> priceCheck(String barcode) async {
    checked = barcode;
    return const PriceCheckResult(id: 5, name: 'شاي', price: 6, barcode: '555');
  }

  @override
  Future<List<SalesInvoice>> shiftInvoices(int shiftId) async => const [
        SalesInvoice(
          id: 1,
          invoiceNo: 'INV-SHIFT',
          status: 'completed',
          paymentMethod: 'cash',
          totalNet: 55,
          items: [],
        ),
      ];

  @override
  Future<SalesReturnRecord> storeReturn(SalesReturnDraft draft) async {
    posted = draft;
    return const SalesReturnRecord(id: 2, returnNo: 'RET-2', netRefund: 10);
  }

  @override
  Future<void> voidReturn(int id) async {}
}

class _Kds implements KdsApi {
  int bumps = 0;

  @override
  Future<KitchenOrderRecord> bump(int id) async {
    bumps++;
    return const KitchenOrderRecord(id: 3, number: 'KDS-3', status: 'preparing');
  }

  @override
  Future<List<KitchenOrderRecord>> orders({String status = 'active'}) async {
    return const [
      KitchenOrderRecord(
        id: 3,
        number: 'KDS-3',
        status: 'pending',
        tableNumber: '4',
        items: [KitchenOrderItem(name: 'برجر', quantity: 1)],
      ),
    ];
  }

  @override
  Future<KitchenOrderRecord> recall(int id) async {
    return const KitchenOrderRecord(id: 3, number: 'KDS-3', status: 'pending');
  }

  @override
  Future<KdsStats> stats() async => const KdsStats(active: 1, pending: 1);
}

class _Delivery implements DeliveryApi {
  int? assignedAgent;

  @override
  Future<List<DeliveryAgentRecord>> agents() async => const [
        DeliveryAgentRecord(id: 2, name: 'كريم', phone: '0100', cashBalance: 40),
      ];

  @override
  Future<DeliveryOrderRecord> assignOrder(int orderId, int agentId) async {
    assignedAgent = agentId;
    return const DeliveryOrderRecord(
      id: 4,
      number: 'DEL-4',
      status: 'dispatched',
      customerName: 'نورا',
      agentName: 'كريم',
    );
  }

  @override
  Future<List<DeliveryOrderRecord>> orders({String? status}) async => const [
        DeliveryOrderRecord(
          id: 4,
          number: 'DEL-4',
          status: 'pending',
          customerName: 'نورا',
          totalToCollect: 80,
        ),
      ];

  @override
  Future<List<CourierSettlementRecord>> settlements() async => const [
        CourierSettlementRecord(id: 1, number: 'STL-1', amount: 25, agentName: 'كريم'),
      ];

  @override
  Future<DeliveryStats> stats() async => const DeliveryStats(pendingOrders: 1);

  @override
  Future<DeliveryAgentRecord> storeAgent({
    required String name,
    required String phone,
    required String vehicleType,
    String? plateNumber,
  }) async {
    return DeliveryAgentRecord(id: 9, name: name, phone: phone);
  }

  @override
  Future<DeliveryOrderRecord> updateOrderStatus(int orderId, String status) async {
    return DeliveryOrderRecord(id: orderId, number: 'DEL-4', status: status);
  }

  @override
  Future<CourierSettlementRecord> settleCash({
    required int agentId,
    required int safeId,
    required double amount,
    String? notes,
  }) async {
    return CourierSettlementRecord(id: 2, number: 'STL-2', amount: amount);
  }
}

class _Accounting implements AccountingApi {
  @override
  Future<BalanceSheetReport> balanceSheet() async =>
      const BalanceSheetReport(totalAssets: 40, totalEquity: 40, balanced: true);

  @override
  Future<ChartSnapshot> chart({String? search}) async => const ChartSnapshot(
        accounts: [
          LedgerAccount(id: 1, code: '1210', nameAr: 'المخزون', type: 'asset', balance: 40),
        ],
        assets: 40,
      );

  @override
  Future<IncomeStatementReport> incomeStatement() async =>
      const IncomeStatementReport(netSales: 100, netProfit: 20);

  @override
  Future<List<JournalEntryRecord>> journal({String? search}) async => const [
        JournalEntryRecord(id: 9, number: 'JE-9', entryDate: '2026-12-18', totalDebit: 10),
      ];

  @override
  Future<LedgerAccount> storeAccount({
    required int parentId,
    required String code,
    required String nameAr,
  }) async {
    return LedgerAccount(id: 2, code: code, nameAr: nameAr, type: 'asset');
  }

  @override
  Future<JournalEntryRecord> storeJournal({
    required String entryDate,
    required String notes,
    required List<JournalLineDraft> lines,
  }) async {
    return JournalEntryRecord(id: 10, number: 'JE-10', entryDate: entryDate, totalDebit: 10);
  }

  @override
  Future<TrialBalanceReport> trialBalance() async => const TrialBalanceReport(
        rows: [TrialBalanceRow(code: '1210', nameAr: 'المخزون', endingDebit: 40)],
        totalDebit: 40,
        totalCredit: 40,
        balanced: true,
      );
}

class _Depth implements TreasuryDepthApi {
  @override
  Future<ShiftCloseResult> closeShift({
    required int shiftId,
    required int safeId,
    required List<CashDenomination> denominations,
    int? destinationSafeId,
    double retainFloat = 0,
    String? notes,
  }) async {
    return const ShiftCloseResult(actualCash: 200, expectedCash: 200, statusLabel: 'متزن');
  }

  @override
  Future<List<DrawerOpenLogRecord>> drawerLogs() async => const [];

  @override
  Future<DrawerStatus> drawerStatus() async => const DrawerStatus(safeId: 1, safeName: 'درج الكاشير', currentBalance: 200);

  @override
  Future<List<ExpenseCategoryRecord>> expenseCategories() async => const [];

  @override
  Future<List<ExpenseRecord>> expenses() async => const [
        ExpenseRecord(id: 1, number: 'EXP-1', totalAmount: 15, recipientName: 'كهرباء'),
      ];

  @override
  Future<void> logDrawerOpen({
    required int safeId,
    required String reason,
    String? notes,
    int? shiftId,
  }) async {}

  @override
  Future<void> safeDrop({
    required int fromSafeId,
    required double amount,
    int? toSafeId,
    int? shiftId,
    String? notes,
  }) async {}

  @override
  Future<ExpenseRecord> storeExpense({
    required int safeId,
    required int categoryId,
    required double netAmount,
    required String recipientName,
    String? notes,
  }) async {
    return ExpenseRecord(id: 2, number: 'EXP-2', totalAmount: netAmount, recipientName: recipientName);
  }
}

class _Overview implements TreasuryApi {
  @override
  Future<TreasuryDashboard> dashboard() async {
    return const TreasuryDashboard(
      summary: TreasurySummary(totalLiquidity: 1000),
      safes: [
        TreasurySafe(
          id: 1,
          code: 'SAFE-1',
          nameAr: 'الخزنة الرئيسية',
          type: 'main_safe',
          currentBalance: 1000,
        ),
      ],
    );
  }

  @override
  Future<TreasurySafesResult> listSafes() async {
    return const TreasurySafesResult(safes: [], total: 0);
  }
}

Future<void> _pump(WidgetTester tester, Widget child) async {
  tester.view.physicalSize = const Size(1400, 1100);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      theme: buildMuqtarenTheme(),
      home: Scaffold(body: child),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('sales section lists invoices, returns, and checks a price', (tester) async {
    final ops = _Ops();
    await _pump(
      tester,
      SalesSection(
        session: _session,
        invoices: _Invoices(),
        ops: ops,
        kds: _Kds(),
        digital: _EmptyDigital(),
      ),
    );
    expect(find.text('INV-100'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'المرتجعات'));
    await tester.pumpAndSettle();
    expect(find.text('RET-1'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'فحص السعر'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'باركود أو اسم الصنف'), '555');
    await tester.tap(find.text('فحص'));
    await tester.pumpAndSettle();
    expect(ops.checked, '555');
    expect(find.text('شاي'), findsOneWidget);
  });

  testWidgets('kds bump and delivery assign and accounting chart', (tester) async {
    final kds = _Kds();
    await _pump(tester, KdsPage(api: kds));
    expect(find.text('KDS-3'), findsOneWidget);
    await tester.tap(find.text('تقديم'));
    await tester.pumpAndSettle();
    expect(kds.bumps, 1);

    final delivery = _Delivery();
    await _pump(tester, DeliverySection(session: _session, api: delivery));
    expect(find.text('DEL-4'), findsOneWidget);
    await tester.tap(find.text('توجيه'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('كريم · متاح'));
    await tester.pumpAndSettle();
    expect(delivery.assignedAgent, 2);

    await _pump(tester, AccountingSection(session: _session, api: _Accounting()));
    expect(find.textContaining('1210'), findsWidgets);
    await tester.tap(find.widgetWithText(Tab, 'القوائم'));
    await tester.pumpAndSettle();
    expect(find.text('ميزان المراجعة'), findsOneWidget);
    expect(find.textContaining('متزن'), findsWidgets);
  });

  testWidgets('treasury expenses tab lists a posted expense', (tester) async {
    await _pump(
      tester,
      TreasurySection(session: _session, overview: _Overview(), depth: _Depth()),
    );
    await tester.tap(find.widgetWithText(Tab, 'المصروفات'));
    await tester.pumpAndSettle();
    expect(find.text('EXP-1'), findsOneWidget);
  });

  testWidgets('returns page posts a line', (tester) async {
    final ops = _Ops();
    await _pump(tester, SalesReturnsPage(api: ops));
    await tester.enterText(find.widgetWithText(TextField, 'رقم الصنف'), '4');
    await tester.enterText(find.widgetWithText(TextField, 'السعر'), '10');
    await tester.tap(find.text('مرتجع'));
    await tester.pumpAndSettle();
    expect(ops.posted?.items.single.productId, 4);
  });

  testWidgets('price checker is reachable as its own page', (tester) async {
    final ops = _Ops();
    await _pump(tester, PriceCheckerPage(api: ops));
    expect(find.text('فحص الأسعار'), findsOneWidget);
  });
}

class _EmptyDigital implements DigitalServicesApi {
  @override
  Future<DigitalTransactionRecord> execute({
    required int serviceId,
    required String customerIdentifier,
    required double amount,
    String? customerName,
  }) async {
    return const DigitalTransactionRecord(id: 1, amount: 1);
  }

  @override
  Future<List<DigitalServiceRecord>> services({bool activeOnly = true}) async => const [];

  @override
  Future<List<DigitalTransactionRecord>> transactions() async => const [];
}
