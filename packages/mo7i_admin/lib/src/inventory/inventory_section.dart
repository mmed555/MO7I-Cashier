import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/warehouses_page.dart';
import 'audits_page.dart';
import 'inventory_dashboard_page.dart';
import 'transfers_page.dart';
import 'waste_page.dart';

/// Inventory depth: indicators, warehouses, transfers, audits, and waste.
class InventorySection extends StatefulWidget {
  const InventorySection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.products,
    this.warehouses,
    this.inventory,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final CatalogProductsApi? products;
  final CatalogWarehousesApi? warehouses;
  final InventoryApi? inventory;

  @override
  State<InventorySection> createState() => _InventorySectionState();
}

class _InventorySectionState extends State<InventorySection> {
  late final CatalogProductsApi _products;
  late final CatalogWarehousesApi _warehouses;
  late final InventoryApi _inventory;

  @override
  void initState() {
    super.initState();
    _products = widget.products ??
        CatalogProductsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _warehouses = widget.warehouses ??
        CatalogWarehousesClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _inventory = widget.inventory ??
        InventoryClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: DefaultTabController(
        length: 5,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'المؤشرات'),
                Tab(text: 'المخازن'),
                Tab(text: 'التحويلات'),
                Tab(text: 'الجرد'),
                Tab(text: 'الهدر'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  InventoryDashboardPage(
                    inventory: _inventory,
                    products: _products,
                    warehouses: _warehouses,
                  ),
                  WarehousesPage(
                    session: widget.session,
                    apiBaseUrl: widget.apiBaseUrl,
                    client: _warehouses,
                    inventory: _inventory,
                  ),
                  TransfersPage(
                    inventory: _inventory,
                    products: _products,
                    warehouses: _warehouses,
                  ),
                  AuditsPage(inventory: _inventory, warehouses: _warehouses),
                  WastePage(
                    inventory: _inventory,
                    products: _products,
                    warehouses: _warehouses,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
