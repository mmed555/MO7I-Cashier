import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class TransfersPage extends StatefulWidget {
  const TransfersPage({
    super.key,
    required this.inventory,
    required this.products,
    required this.warehouses,
  });

  final InventoryApi inventory;
  final CatalogProductsApi products;
  final CatalogWarehousesApi warehouses;

  @override
  State<TransfersPage> createState() => _TransfersPageState();
}

class _TransfersPageState extends State<TransfersPage> {
  String _status = 'all';
  List<StockTransfer> _transfers = [];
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
      final transfers = await widget.inventory.transfers(
        status: _status == 'all' ? null : _status,
      );
      if (!mounted) return;
      setState(() {
        _transfers = transfers;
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

  Future<void> _act(Future<StockTransfer> Function() action) async {
    try {
      await action();
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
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
      if (warehouseRows.length < 2 || productRows.isEmpty) {
        showAdminMessage(context, 'يلزم مخزنان نشطان وصنف واحد لإنشاء تحويل');
        return;
      }
      var fromId = warehouseRows[0].id;
      var toId = warehouseRows[1].id;
      var productId = productRows.first.id;
      final qty = TextEditingController(text: '1');
      final notes = TextEditingController();
      final saved = await showRtlDialog<bool>(
        context,
        (ctx) => StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: const Text('تحويل جديد'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DropdownButtonFormField<int>(
                    initialValue: fromId,
                    decoration: const InputDecoration(labelText: 'من مخزن'),
                    items: [
                      for (final warehouse in warehouseRows)
                        DropdownMenuItem(value: warehouse.id, child: Text(warehouse.name)),
                    ],
                    onChanged: (value) {
                      if (value != null) setLocal(() => fromId = value);
                    },
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: toId,
                    decoration: const InputDecoration(labelText: 'إلى مخزن'),
                    items: [
                      for (final warehouse in warehouseRows)
                        DropdownMenuItem(value: warehouse.id, child: Text(warehouse.name)),
                    ],
                    onChanged: (value) {
                      if (value != null) setLocal(() => toId = value);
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
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('إنشاء')),
            ],
          ),
        ),
      );
      final quantity = double.tryParse(qty.text.trim().replaceAll(',', '.'));
      final note = notes.text;
      qty.dispose();
      notes.dispose();
      if (saved != true || !mounted) return;
      if (fromId == toId) {
        showAdminMessage(context, 'اختر مخزنين مختلفين');
        return;
      }
      if (quantity == null || quantity <= 0) {
        showAdminMessage(context, 'أدخل كمية أكبر من صفر');
        return;
      }
      await widget.inventory.createTransfer(
        fromWarehouseId: fromId,
        toWarehouseId: toId,
        productId: productId,
        quantity: quantity,
        notes: note,
      );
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
                  'التحويلات',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              FilledButton.icon(
                onPressed: _create,
                icon: const Icon(Icons.add),
                label: const Text('تحويل جديد'),
              ),
            ],
          ),
          const SizedBox(height: 8),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final entry in const [
                  ('all', 'الكل'),
                  ('pending', 'انتظار'),
                  ('approved', 'معتمد'),
                  ('received', 'مستلم'),
                  ('rejected', 'مرفوض'),
                ])
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 8),
                    child: ChoiceChip(
                      label: Text(entry.$2),
                      selected: _status == entry.$1,
                      onSelected: (_) {
                        setState(() => _status = entry.$1);
                        _load();
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 8),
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
        title: 'تعذر تحميل التحويلات',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    if (_transfers.isEmpty) {
      return const AdminStatePane(
        icon: Icons.move_to_inbox_outlined,
        title: 'لا تحويلات',
        subtitle: 'أنشئ طلباً لنقل كمية بين مخزنين.',
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        itemCount: _transfers.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final transfer = _transfers[index];
          final summary = transfer.items
              .map((item) => '${item.productName} ${formatQty(item.quantity)}')
              .join(' · ');
          return ListTile(
            title: Text('${transfer.number} · ${transferStatusLabel(transfer.status)}'),
            subtitle: Text('من ${transfer.fromName} إلى ${transfer.toName}\n$summary'),
            isThreeLine: summary.isNotEmpty,
            trailing: _actions(transfer),
          );
        },
      ),
    );
  }

  Widget? _actions(StockTransfer transfer) {
    if (transfer.status == 'pending') {
      return Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextButton(
            onPressed: () => _act(() => widget.inventory.approveTransfer(transfer.id)),
            child: const Text('اعتماد'),
          ),
          TextButton(
            onPressed: () => _act(() => widget.inventory.rejectTransfer(transfer.id)),
            child: const Text('رفض'),
          ),
        ],
      );
    }
    if (transfer.status == 'approved') {
      return TextButton(
        onPressed: () => _act(() => widget.inventory.receiveTransfer(transfer.id)),
        child: const Text('استلام'),
      );
    }
    return null;
  }
}
