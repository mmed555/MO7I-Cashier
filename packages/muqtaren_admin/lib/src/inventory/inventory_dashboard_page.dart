import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

/// Stock alerts, waste loss, and a manual adjustment voucher.
class InventoryDashboardPage extends StatefulWidget {
  const InventoryDashboardPage({
    super.key,
    required this.inventory,
    required this.products,
    required this.warehouses,
  });

  final InventoryApi inventory;
  final CatalogProductsApi products;
  final CatalogWarehousesApi warehouses;

  @override
  State<InventoryDashboardPage> createState() => _InventoryDashboardPageState();
}

class _InventoryDashboardPageState extends State<InventoryDashboardPage> {
  LowStockReport? _lowStock;
  WasteStats? _waste;
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final results = await Future.wait([
        widget.inventory.lowStock(),
        widget.inventory.wasteStats(),
      ]);
      if (!mounted) return;
      setState(() {
        _lowStock = results[0] as LowStockReport;
        _waste = results[1] as WasteStats;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failure = explainAdminError(error);
      });
    }
  }

  Future<void> _adjust() async {
    try {
      final catalogs = await Future.wait([
        widget.warehouses.list(),
        widget.products.list(perPage: 500),
      ]);
      if (!mounted) return;
      final warehouseRows = (catalogs[0] as CatalogWarehousesResult).warehouses;
      final productRows = (catalogs[1] as CatalogProductsResult).products;
      if (warehouseRows.isEmpty || productRows.isEmpty) {
        showAdminMessage(context, 'يلزم مخزن وصنف واحد على الأقل قبل التسوية');
        return;
      }
      var warehouseId = warehouseRows.first.id;
      var productId = productRows.first.id;
      var type = 'in';
      final qty = TextEditingController();
      final notes = TextEditingController();
      final saved = await showRtlDialog<bool>(
        context,
        (ctx) => StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: const Text('تسوية رصيد'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DropdownButtonFormField<int>(
                    initialValue: warehouseId,
                    decoration: const InputDecoration(labelText: 'المخزن'),
                    items: [
                      for (final warehouse in warehouseRows)
                        DropdownMenuItem(value: warehouse.id, child: Text(warehouse.name)),
                    ],
                    onChanged: (value) {
                      if (value != null) setLocal(() => warehouseId = value);
                    },
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: productId,
                    decoration: const InputDecoration(labelText: 'الصنف'),
                    items: [
                      for (final product in productRows)
                        DropdownMenuItem(value: product.id, child: Text(product.name)),
                    ],
                    onChanged: (value) {
                      if (value != null) setLocal(() => productId = value);
                    },
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: type,
                    decoration: const InputDecoration(labelText: 'نوع الحركة'),
                    items: const [
                      DropdownMenuItem(value: 'in', child: Text('وارد')),
                      DropdownMenuItem(value: 'out', child: Text('صادر')),
                      DropdownMenuItem(value: 'adjust', child: Text('تسوية إلى كمية')),
                    ],
                    onChanged: (value) {
                      if (value != null) setLocal(() => type = value);
                    },
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: qty,
                    decoration: const InputDecoration(labelText: 'الكمية'),
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: notes,
                    decoration: const InputDecoration(labelText: 'ملاحظة'),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('تنفيذ')),
            ],
          ),
        ),
      );
      final quantity = double.tryParse(qty.text.trim().replaceAll(',', '.'));
      final note = notes.text;
      qty.dispose();
      notes.dispose();
      if (saved != true || !mounted) return;
      if (quantity == null || quantity <= 0) {
        showAdminMessage(context, 'أدخل كمية أكبر من صفر');
        return;
      }
      await widget.inventory.adjustStock(
        warehouseId: warehouseId,
        productId: productId,
        type: type,
        quantity: quantity,
        notes: note,
      );
      if (!mounted) return;
      showAdminMessage(context, 'تمت تسوية الرصيد');
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final low = _lowStock;
    final waste = _waste;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'مؤشرات المخزون',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              FilledButton.icon(
                onPressed: _adjust,
                icon: const Icon(Icons.tune),
                label: const Text('تسوية رصيد'),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Expanded(child: _body(low, waste)),
        ],
      ),
    );
  }

  Widget _body(LowStockReport? low, WasteStats? waste) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: failure.forbidden ? 'غير مصرح' : 'تعذر تحميل المؤشرات',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        children: [
          Row(
            children: [
              Expanded(
                child: _StatCard(
                  label: 'نواقص',
                  value: '${low?.totalAlerts ?? 0}',
                  hint: 'حرج ${low?.criticalCount ?? 0}',
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _StatCard(
                  label: 'خسارة الهدر',
                  value: formatMoney(waste?.totalLoss ?? 0),
                  hint: '${formatQty(waste?.totalUnits ?? 0)} وحدة',
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            'نواقص المخزون',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          if (low == null || low.alerts.isEmpty)
            const Text('لا نواقص تحت حد التنبيه.')
          else
            for (final alert in low.alerts)
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(alert.productName),
                subtitle: Text(
                  '${alert.warehouseName} · ${urgencyLabel(alert.urgency)} · الحد ${formatQty(alert.minStockLevel)}',
                ),
                trailing: Text(formatQty(alert.currentStock)),
              ),
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({required this.label, required this.value, required this.hint});

  final String label;
  final String value;
  final String hint;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Card(
      color: dark ? MqColors.elevated : Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: MqColors.steel)),
            const SizedBox(height: 8),
            Text(
              value,
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: mqHeading(context),
                    fontWeight: FontWeight.w800,
                  ),
            ),
            const SizedBox(height: 4),
            Text(hint, style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
    );
  }
}
