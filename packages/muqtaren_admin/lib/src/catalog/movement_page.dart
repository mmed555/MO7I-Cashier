import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../theme/muqtaren_theme.dart';
import 'admin_format.dart';
import 'admin_state_pane.dart';

/// Per-product stock ledger from `GET /api/products/{id}/movements`.
class MovementPage extends StatefulWidget {
  const MovementPage({
    super.key,
    required this.products,
    required this.admin,
    this.initialProductId,
    this.showTitle = true,
  });

  final CatalogProductsApi products;
  final ProductAdminApi admin;
  final int? initialProductId;
  final bool showTitle;

  @override
  State<MovementPage> createState() => _MovementPageState();
}

class _MovementPageState extends State<MovementPage> {
  List<CatalogProduct> _products = [];
  List<StockMovement> _movements = [];
  int? _productId;
  bool _loadingProducts = true;
  bool _loadingMoves = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _productId = widget.initialProductId;
    _loadProducts();
  }

  Future<void> _loadProducts() async {
    setState(() {
      _loadingProducts = true;
      _failure = null;
    });
    try {
      final result = await widget.products.list(perPage: 500);
      if (!mounted) return;
      setState(() {
        _products = result.products;
        _loadingProducts = false;
        _productId ??= result.products.isEmpty ? null : result.products.first.id;
      });
      final id = _productId;
      if (id != null) await _loadMoves(id);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingProducts = false;
        _failure = explainAdminError(error);
      });
    }
  }

  Future<void> _loadMoves(int productId) async {
    setState(() {
      _loadingMoves = true;
      _failure = null;
      _productId = productId;
    });
    try {
      final movements = await widget.admin.movements(productId);
      if (!mounted) return;
      setState(() {
        _movements = movements;
        _loadingMoves = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingMoves = false;
        _failure = explainAdminError(error);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.showTitle)
            Text(
              'حركة المخزون',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: mqHeading(context),
                    fontWeight: FontWeight.w800,
                  ),
            ),
          if (widget.showTitle) const SizedBox(height: 12),
          if (_loadingProducts)
            const LinearProgressIndicator()
          else if (_products.isEmpty)
            const Expanded(
              child: AdminStatePane(
                icon: Icons.swap_vert,
                title: 'لا توجد أصناف',
                subtitle: 'أضف صنفاً أولاً لعرض حركة مخزونه.',
              ),
            )
          else ...[
            DropdownButtonFormField<int>(
              initialValue: _products.any((item) => item.id == _productId) ? _productId : null,
              decoration: const InputDecoration(labelText: 'الصنف'),
              items: [
                for (final product in _products)
                  DropdownMenuItem(value: product.id, child: Text(product.name)),
              ],
              onChanged: (value) {
                if (value != null) _loadMoves(value);
              },
            ),
            const SizedBox(height: 12),
            Expanded(child: _movesBody()),
          ],
        ],
      ),
    );
  }

  Widget _movesBody() {
    if (_loadingMoves) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null) {
      return AdminStatePane(
        icon: Icons.error_outline,
        title: 'تعذر تحميل الحركة',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: () {
          final id = _productId;
          if (id != null) _loadMoves(id);
        },
      );
    }
    if (_movements.isEmpty) {
      return const AdminStatePane(
        icon: Icons.receipt_long_outlined,
        title: 'لا حركات',
        subtitle: 'لم تُسجَّل حركة مخزنية لهذا الصنف بعد.',
      );
    }
    return ListView.separated(
      itemCount: _movements.length,
      separatorBuilder: (_, _) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final move = _movements[index];
        return ListTile(
          title: Text('${movementTypeLabel(move.type)} · ${formatQty(move.quantity)}'),
          subtitle: Text(
            [
              if (move.warehouseName != null) move.warehouseName!,
              if (move.referenceType != null) move.referenceType!,
              if (move.notes != null && move.notes!.isNotEmpty) move.notes!,
              if (move.createdAt != null) move.createdAt!.split('T').first,
            ].join(' · '),
          ),
          trailing: move.balanceAfter == null
              ? null
              : Text(formatQty(move.balanceAfter!)),
        );
      },
    );
  }
}
