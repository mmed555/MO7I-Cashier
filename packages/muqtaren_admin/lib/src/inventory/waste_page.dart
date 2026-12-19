import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class WastePage extends StatefulWidget {
  const WastePage({
    super.key,
    required this.inventory,
    required this.products,
    required this.warehouses,
  });

  final InventoryApi inventory;
  final CatalogProductsApi products;
  final CatalogWarehousesApi warehouses;

  @override
  State<WastePage> createState() => _WastePageState();
}

class _WastePageState extends State<WastePage> {
  List<WasteRecord> _records = [];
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
      final records = await widget.inventory.waste();
      if (!mounted) return;
      setState(() {
        _records = records;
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

  Future<void> _create() async {
    try {
      final catalogs = await Future.wait([
        widget.warehouses.list(),
        widget.products.list(perPage: 500),
      ]);
      if (!mounted) return;
      final warehouseRows = (catalogs[0] as CatalogWarehousesResult).warehouses;
      final productRows = (catalogs[1] as CatalogProductsResult).products;
      if (warehouseRows.isEmpty || productRows.isEmpty) {
        showAdminMessage(context, 'يلزم مخزن وصنف لتسجيل الهدر');
        return;
      }
      var warehouseId = warehouseRows.first.id;
      var productId = productRows.first.id;
      var reason = 'damaged';
      final qty = TextEditingController();
      final notes = TextEditingController();
      final saved = await showRtlDialog<bool>(
        context,
        (ctx) => StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: const Text('تسجيل هدر'),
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
                    initialValue: reason,
                    decoration: const InputDecoration(labelText: 'السبب'),
                    items: const [
                      DropdownMenuItem(value: 'damaged', child: Text('تالف')),
                      DropdownMenuItem(value: 'expired', child: Text('منتهي الصلاحية')),
                      DropdownMenuItem(value: 'lost', child: Text('فاقد')),
                      DropdownMenuItem(value: 'other', child: Text('أخرى')),
                    ],
                    onChanged: (value) {
                      if (value != null) setLocal(() => reason = value);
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
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('تسجيل')),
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
      await widget.inventory.createWaste(
        warehouseId: warehouseId,
        productId: productId,
        quantity: quantity,
        reason: reason,
        notes: note,
      );
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  Future<void> _setStatus(WasteRecord record, String status) async {
    try {
      await widget.inventory.updateWasteStatus(record.id, status);
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'الهدر والتالف',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              FilledButton.icon(
                onPressed: _create,
                icon: const Icon(Icons.add),
                label: const Text('تسجيل هدر'),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Expanded(child: _body()),
        ],
      ),
    );
  }

  Widget _body() {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null) {
      return AdminStatePane(
        icon: Icons.error_outline,
        title: 'تعذر تحميل الهدر',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    if (_records.isEmpty) {
      return const AdminStatePane(
        icon: Icons.delete_outline,
        title: 'لا سجلات هدر',
        subtitle: 'سجّل تلفاً أو انتهاء صلاحية ليُخصم من رصيد المخزن.',
      );
    }
    return ListView.separated(
      itemCount: _records.length,
      separatorBuilder: (_, _) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final record = _records[index];
        return ListTile(
          title: Text('${record.productName} · ${wasteReasonLabel(record.reason)}'),
          subtitle: Text(
            [
              record.trackingNumber,
              record.warehouseName,
              disposalStatusLabel(record.disposalStatus),
              formatMoney(record.totalCost),
            ].join(' · '),
          ),
          trailing: record.disposalStatus == 'pending'
              ? TextButton(
                  onPressed: () => _setStatus(record, 'disposed'),
                  child: const Text('إتلاف'),
                )
              : Text(formatQty(record.quantity)),
        );
      },
    );
  }
}
