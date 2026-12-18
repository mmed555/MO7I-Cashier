import 'package:material_ui/material_ui.dart';
import 'package:mo7i_sync/mo7i_sync.dart';

import '../auth/sanctum_auth.dart';
import '../catalog/products_page.dart';
import '../catalog/warehouses_page.dart';
import '../customers/customers_page.dart';
import '../employees/employees_page.dart';
import '../pos/pos_page.dart';
import '../reports/reports_hub_page.dart';
import '../sales/sales_invoices_page.dart';
import '../settings/settings_page.dart';
import '../storefront/offers_page.dart';
import '../storefront/storefront_home_page.dart';
import '../storefront/storefront_orders_page.dart';
import '../theme/muqtaren_theme.dart';
import '../treasury/treasury_page.dart';

enum MerchantMode { pos, storefront }

/// Dual-mode merchant shell: POS | storefront.
class MerchantShell extends StatefulWidget {
  const MerchantShell({
    super.key,
    required this.session,
    required this.onLogout,
    this.platformLabel = 'جوال',
    this.syncQueue,
  });

  final SanctumSession session;
  final VoidCallback onLogout;
  final String platformLabel;
  final SyncQueueManager? syncQueue;

  @override
  State<MerchantShell> createState() => _MerchantShellState();
}

class _MerchantShellState extends State<MerchantShell> {
  MerchantMode _mode = MerchantMode.pos;
  int _selectedIndex = 0;
  late final SyncQueueManager _syncQueue;

  static const _posModules = <_NavModule>[
    _NavModule('نقطة البيع', Icons.point_of_sale_outlined),
    _NavModule('المنتجات', Icons.inventory_2_outlined),
    _NavModule('المخازن', Icons.warehouse_outlined),
    _NavModule('المبيعات', Icons.receipt_long_outlined),
    _NavModule('الخزينة', Icons.account_balance_wallet_outlined),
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
    _syncQueue = widget.syncQueue ??
        SyncQueueManager(
          tenantId: widget.session.tenantId,
          terminalId: 'MOB-${widget.session.tenantId}',
        );
  }

  List<_NavModule> get _modules =>
      _mode == MerchantMode.pos ? _posModules : _storefrontModules;

  Widget _bodyForSelection(_NavModule selected) {
    if (_mode == MerchantMode.pos && _selectedIndex == 0) {
      return PosPage(
        session: widget.session,
        syncQueue: _syncQueue,
      );
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 1) {
      return ProductsPage(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 2) {
      return WarehousesPage(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 3) {
      return SalesInvoicesPage(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 4) {
      return TreasuryPage(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 5) {
      return EmployeesPage(session: widget.session);
    }
    if (_mode == MerchantMode.pos && _selectedIndex == 6) {
      return ReportsHubPage(session: widget.session);
    }
    if (_mode == MerchantMode.pos &&
        _selectedIndex == _posModules.length - 1) {
      return SettingsPage(
        session: widget.session,
        syncQueue: _syncQueue,
        onLogout: widget.onLogout,
      );
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 0) {
      return StorefrontHomePage(session: widget.session);
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 1) {
      return StorefrontOrdersPage(session: widget.session);
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 2) {
      return CustomersPage(session: widget.session);
    }
    if (_mode == MerchantMode.storefront && _selectedIndex == 3) {
      return OffersPage(session: widget.session);
    }
    if (_mode == MerchantMode.storefront &&
        _selectedIndex == _storefrontModules.length - 1) {
      return SettingsPage(
        session: widget.session,
        syncQueue: _syncQueue,
        onLogout: widget.onLogout,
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
                  ButtonSegment(value: MerchantMode.pos, label: Text('نقطة البيع')),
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
              backgroundColor: Colors.white,
              selectedIndex: _selectedIndex.clamp(0, modules.length - 1),
              onDestinationSelected: (i) => setState(() => _selectedIndex = i),
              labelType: NavigationRailLabelType.all,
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
            style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 8),
          Text(
            title,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.text,
                ),
          ),
          const SizedBox(height: 16),
          Text(
            'وضع $modeLabel · المستأجر #$tenantId · $userName',
            style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                  color: MqColors.steel,
                ),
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
