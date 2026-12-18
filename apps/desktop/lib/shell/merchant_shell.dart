import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_admin/mo7i_admin.dart';
import 'package:mo7i_api/mo7i_api.dart';
import 'package:mo7i_pos/mo7i_pos.dart';
import 'package:mo7i_print/mo7i_print.dart';
import 'package:mo7i_sync/mo7i_sync.dart';
import 'package:mo7i_updates/mo7i_updates.dart';
import 'package:path_provider/path_provider.dart';

import '../auth/sanctum_auth.dart';
import '../settings/printer_settings.dart';
import '../sync/merchant_sync_status_button.dart';

enum MerchantMode { pos, storefront }

/// Dual-mode merchant shell: POS | storefront + desktop print/drawer on cash.
class MerchantShell extends StatefulWidget {
  const MerchantShell({
    super.key,
    required this.session,
    required this.onLogout,
    this.platformLabel = 'سطح المكتب',
    this.syncQueue,
    this.syncController,
    this.autoFlushInterval = const Duration(seconds: 30),
    this.initialModuleIndex = 0,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.printerTransport,
    this.printerSettings,
    this.reportsClient,
  });

  final SanctumSession session;
  final VoidCallback onLogout;
  final String platformLabel;

  /// When set, the shell uses this queue and does not open Drift.
  final SyncQueueManager? syncQueue;

  /// Fully wired queue + client. Takes priority over [syncQueue].
  final MerchantSyncController? syncController;

  /// [Duration.zero] disables the periodic flush (widget tests).
  final Duration autoFlushInterval;
  final int initialModuleIndex;
  final String apiBaseUrl;
  final PrinterTransport? printerTransport;
  final PrinterSettingsController? printerSettings;
  final ReportsApi? reportsClient;

  @override
  State<MerchantShell> createState() => _MerchantShellState();
}

class _MerchantShellState extends State<MerchantShell> {
  MerchantMode _mode = MerchantMode.pos;
  late int _selectedIndex;
  MerchantSyncController? _sync;
  bool _ownsSync = false;
  String? _syncError;
  Timer? _autoFlushTimer;
  late final PrinterTransport _printer;
  late final PrinterSettingsController _printerSettings;

  static const _posModules = <_NavModule>[
    _NavModule('لوحة القيادة', Icons.dashboard_outlined),
    _NavModule('نقطة البيع', Icons.point_of_sale_outlined),
    _NavModule('المنتجات', Icons.inventory_2_outlined),
    _NavModule('المخازن', Icons.warehouse_outlined),
    _NavModule('المبيعات', Icons.receipt_long_outlined),
    _NavModule('التوصيل', Icons.local_shipping_outlined),
    _NavModule('المشتريات', Icons.shopping_cart_outlined),
    _NavModule('الخزينة', Icons.account_balance_wallet_outlined),
    _NavModule('المحاسبة', Icons.account_balance_outlined),
    _NavModule('التسويق', Icons.campaign_outlined),
    _NavModule('الصيانة', Icons.handyman_outlined),
    _NavModule('ثيمات المتجر', Icons.palette_outlined),
    _NavModule('الموظفين', Icons.badge_outlined),
    _NavModule('التقارير', Icons.bar_chart_outlined),
    _NavModule('الإعدادات', Icons.settings_outlined),
  ];

  static const _storefrontModules = <_NavModule>[
    _NavModule('واجهة المتجر', Icons.storefront_outlined),
    _NavModule('الطلبات', Icons.shopping_bag_outlined),
    _NavModule('العملاء', Icons.people_outline),
    _NavModule('العروض', Icons.local_offer_outlined),
    _NavModule('الإعدادات', Icons.settings_outlined),
  ];

  @override
  void initState() {
    super.initState();
    _selectedIndex = widget.initialModuleIndex;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(
        offerSoftClientUpdate(context, allowed: const {UpdateChannel.windows}),
      );
    });
    _printer = widget.printerTransport ?? PrinterTransport();
    _printerSettings = widget.printerSettings ?? PrinterSettingsController();
    final injected = widget.syncController;
    if (injected != null) {
      _arm(injected, owns: false);
    } else if (widget.syncQueue != null) {
      _arm(
        MerchantSyncController.attach(
          queue: widget.syncQueue!,
          apiBaseUrl: widget.apiBaseUrl,
          token: widget.session.token,
        ),
        owns: true,
      );
    } else {
      _openDrift();
    }
  }

  @override
  void dispose() {
    _autoFlushTimer?.cancel();
    final sync = _sync;
    if (_ownsSync && sync != null) {
      unawaited(sync.close());
    }
    super.dispose();
  }

  void _arm(MerchantSyncController sync, {required bool owns}) {
    _sync = sync;
    _ownsSync = owns;
    _startAutoFlush();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_refreshBadge());
    });
  }

  Future<void> _openDrift() async {
    try {
      final docs = await getApplicationDocumentsDirectory();
      final sync = await MerchantSyncController.open(
        directoryPath: docs.path,
        tenantId: widget.session.tenantId,
        terminalId: 'DESK-${widget.session.tenantId}',
        apiBaseUrl: widget.apiBaseUrl,
        token: widget.session.token,
      );
      if (!mounted) {
        await sync.close();
        return;
      }
      setState(() => _arm(sync, owns: true));
      await _refreshBadge();
    } catch (error) {
      if (!mounted) return;
      setState(() => _syncError = '$error');
    }
  }

  void _startAutoFlush() {
    _autoFlushTimer?.cancel();
    if (widget.autoFlushInterval == Duration.zero) return;
    _autoFlushTimer = Timer.periodic(widget.autoFlushInterval, (_) {
      unawaited(_flush(manual: false));
    });
  }

  Future<void> _refreshBadge() async {
    final sync = _sync;
    if (sync == null) return;
    await sync.refreshPending();
    if (mounted) setState(() {});
  }

  Future<void> _flush({required bool manual}) async {
    final sync = _sync;
    if (sync == null || sync.flushing) return;
    if (mounted) setState(() {});
    final result = await sync.flush(probeFirst: !manual);
    if (!mounted) return;
    setState(() {});
    if (!manual) return;
    final message = !result.online
        ? 'غير متصل — ستُعاد المزامنة لاحقاً'
        : result.pendingAfter == 0
        ? 'تمت المزامنة'
        : 'بقيت ${result.pendingAfter} عمليات معلّقة';
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _flushAfterSale() => _flush(manual: false);

  Widget _syncSettingsExtra() {
    return Align(
      alignment: AlignmentDirectional.centerStart,
      child: FilledButton.icon(
        onPressed: _sync == null ? null : () => _flush(manual: true),
        icon: const Icon(Icons.sync),
        label: const Text('مزامنة الآن'),
      ),
    );
  }

  List<_NavModule> get _modules =>
      _mode == MerchantMode.pos ? _posModules : _storefrontModules;

  void _openAdminModule(AdminModule module) {
    final index = switch (module) {
      AdminModule.pos => 1,
      AdminModule.products => 2,
      AdminModule.warehouses => 3,
      AdminModule.sales => 4,
      AdminModule.treasury => 7,
      AdminModule.reports => 13,
    };
    setState(() => _selectedIndex = index);
  }

  Future<void> _onCashSale(PosCheckoutResult result) async {
    final target = _printerSettings.target;
    final items = <ReceiptItem>[];
    final rawItems = result.payload['items'];
    if (rawItems is List) {
      for (final row in rawItems) {
        if (row is! Map) continue;
        final map = Map<String, dynamic>.from(row);
        items.add(
          ReceiptItem(
            name: (map['product_name'] ?? map['productName'] ?? 'منتج')
                .toString(),
            quantity: (map['quantity'] as num?)?.toDouble() ?? 1,
            price:
                (map['unit_price'] as num?)?.toDouble() ??
                (map['unitPrice'] as num?)?.toDouble() ??
                0,
            total:
                (map['total'] as num?)?.toDouble() ??
                (map['total_price'] as num?)?.toDouble() ??
                0,
          ),
        );
      }
    }

    final receipt = ReceiptPayload(
      storeName: 'مُقْتَرِن',
      invoiceNumber: result.invoiceNumber,
      date: DateTime.now().toIso8601String(),
      cashierName: widget.session.userName,
      items: items,
      subtotal: result.totals.subtotal,
      tax: result.totals.taxTotal,
      grandTotal: result.totals.grandTotal,
      paymentMethod: result.paymentMethod.wire,
      footerMessage: 'شكراً لتسوقكم',
    );

    try {
      await _printer.printReceipt(target, receipt);
      await _printer.openCashDrawer(target);
    } catch (error) {
      if (!mounted) return;
      final detail = error is PrinterTransportException
          ? error.message
          : '$error';
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('تعذّر إرسال أمر الطابعة: $detail')),
      );
    }
  }

  Widget _bodyForSelection(_NavModule selected) {
    final queue = _sync?.queue;
    if (queue == null) {
      if (_syncError != null) {
        return Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Text('تعذر فتح قاعدة المزامنة\n$_syncError'),
          ),
        );
      }
      return const Center(child: CircularProgressIndicator());
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 0) {
      return AdminDashboardPage(
        session: widget.session,
        apiBaseUrl: widget.apiBaseUrl,
        client: widget.reportsClient,
        onOpenModule: _openAdminModule,
      );
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 1) {
      return PosPage(
        session: widget.session,
        syncQueue: queue,
        apiBaseUrl: widget.apiBaseUrl,
        onCashSaleSuccess: _onCashSale,
        onSaleQueued: (_) => _flushAfterSale(),
      );
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 2) {
      return ProductsSection(
        session: widget.session,
        apiBaseUrl: widget.apiBaseUrl,
      );
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 3) {
      return InventorySection(
        session: widget.session,
        apiBaseUrl: widget.apiBaseUrl,
      );
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 4) {
      return SalesSection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 5) {
      return DeliverySection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 6) {
      return PurchasesSection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 7) {
      return TreasurySection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 8) {
      return AccountingSection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 9) {
      return MarketingSection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 10) {
      return MaintenanceSection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 11) {
      return StorefrontThemesSection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 12) {
      return EmployeesSection(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 13) {
      return ReportsHubPage(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == _posModules.length - 1) {
      return SettingsPage(
        session: widget.session,
        syncQueue: queue,
        apiBaseUrl: widget.apiBaseUrl,
        onLogout: widget.onLogout,
        extraSections: [
          _syncSettingsExtra(),
          PrinterSettingsPane(controller: _printerSettings),
        ],
      );
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 0) {
      return StorefrontHomePage(session: widget.session);
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 1) {
      return StorefrontOrdersPage(session: widget.session);
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 2) {
      return CustomersSection(session: widget.session);
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 3) {
      return OffersPage(session: widget.session);
    }
    if (_mode == MerchantMode.storefront &&
        _selectedIndex == _storefrontModules.length - 1) {
      return SettingsPage(
        session: widget.session,
        syncQueue: queue,
        apiBaseUrl: widget.apiBaseUrl,
        onLogout: widget.onLogout,
        extraSections: [
          _syncSettingsExtra(),
          PrinterSettingsPane(controller: _printerSettings),
        ],
      );
    }
    return _EmptyModulePane(
      title: selected.label,
      mode: _mode,
      userName: widget.session.userName,
      tenantId: widget.session.tenantId,
    );
  }

  @override
  Widget build(BuildContext context) {
    final modules = _modules;
    final selected = modules[_selectedIndex.clamp(0, modules.length - 1)];

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text('مُقْتَرِن · ${widget.platformLabel}'),
          actions: [
            Padding(
              padding: const EdgeInsetsDirectional.only(end: 8),
              child: SegmentedButton<MerchantMode>(
                segments: const [
                  ButtonSegment(
                    value: MerchantMode.pos,
                    label: Text('نقطة البيع'),
                  ),
                  ButtonSegment(
                    value: MerchantMode.storefront,
                    label: Text('المتجر'),
                  ),
                ],
                selected: {_mode},
                onSelectionChanged: (next) {
                  setState(() {
                    _mode = next.first;
                    _selectedIndex = 0;
                  });
                },
              ),
            ),
            if (_sync != null)
              MerchantSyncStatusButton(
                online: _sync!.online,
                pendingCount: _sync!.pendingCount,
                flushing: _sync!.flushing,
                onFlush: () => _flush(manual: true),
              ),
            IconButton(
              tooltip: 'تسجيل الخروج',
              onPressed: widget.onLogout,
              icon: const Icon(Icons.logout),
            ),
          ],
        ),
        body: Row(
          children: [
            NavigationRail(
              backgroundColor: Theme.of(context).brightness == Brightness.dark
                  ? MqColors.surface
                  : Colors.white,
              selectedIndex: _selectedIndex.clamp(0, modules.length - 1),
              onDestinationSelected: (i) => setState(() => _selectedIndex = i),
              labelType: NavigationRailLabelType.all,
              scrollable: true,
              selectedIconTheme: const IconThemeData(color: MqColors.pine),
              unselectedIconTheme: const IconThemeData(color: MqColors.steel),
              destinations: [
                for (final m in modules)
                  NavigationRailDestination(
                    icon: Icon(m.icon),
                    label: Text(m.label),
                  ),
              ],
            ),
            const VerticalDivider(width: 1),
            Expanded(child: _bodyForSelection(selected)),
          ],
        ),
      ),
    );
  }
}

class _NavModule {
  const _NavModule(this.label, this.icon);
  final String label;
  final IconData icon;
}

class _EmptyModulePane extends StatelessWidget {
  const _EmptyModulePane({
    required this.title,
    required this.mode,
    required this.userName,
    required this.tenantId,
  });

  final String title;
  final MerchantMode mode;
  final String userName;
  final int tenantId;

  @override
  Widget build(BuildContext context) {
    final modeLabel = mode == MerchantMode.pos ? 'نقطة البيع' : 'واجهة المتجر';
    return Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'مُقْتَرِن',
            style: Theme.of(context).textTheme.headlineMedium
                ?.copyWith(color: MqColors.pine, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          Text(
            title,
            style: Theme.of(context).textTheme.headlineSmall
                ?.copyWith(color: MqColors.text),
          ),
          const SizedBox(height: 16),
          Text(
            'وضع $modeLabel · المستأجر #$tenantId · $userName',
            style: Theme.of(context).textTheme.bodyLarge
                ?.copyWith(color: MqColors.steel),
          ),
          const SizedBox(height: 24),
          Text(
            'هذه شاشة فارغة للوحدة. ستُبنى وحدات الإدارة عبر موجات لاحقة.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
        ],
      ),
    );
  }
}
