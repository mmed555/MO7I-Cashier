import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart' show kDefaultMuqtarenApiBase;
import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';

import '../theme/muqtaren_theme.dart';

typedef CashSaleHook = Future<void> Function(PosCheckoutResult result);

/// Merchant POS: search, multi-unit cart, cash/card checkout, pending sync badge.
class PosPage extends StatefulWidget {
  const PosPage({
    super.key,
    required this.session,
    required this.syncQueue,
    this.apiBaseUrl = kDefaultMuqtarenApiBase,
    this.productsClient,
    this.onCashSaleSuccess,
    this.onSaleQueued,
    this.headerTrailing,
  });

  final SanctumSession session;
  final SyncQueueManager syncQueue;
  final String apiBaseUrl;
  final ProductsClient? productsClient;
  final CashSaleHook? onCashSaleSuccess;

  /// Called after every successful checkout (cash and card) so the shell can flush.
  final CashSaleHook? onSaleQueued;
  final Widget? headerTrailing;

  @override
  State<PosPage> createState() => _PosPageState();
}

class _PosPageState extends State<PosPage> {
  late final ProductsClient _client;
  late final PosCheckout _checkout;
  late final PosCart _cart;

  final _search = TextEditingController();
  List<PosProduct> _products = [];
  bool _loading = true;
  bool _checkingOut = false;
  bool _fromDemo = false;
  int _pendingSync = 0;
  String? _statusMessage;

  @override
  void initState() {
    super.initState();
    _client = widget.productsClient ??
        ProductsClient(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _cart = PosCart();
    _checkout = PosCheckout(
      queue: widget.syncQueue,
      tenantId: widget.session.tenantId,
    );
    _refreshPending();
    _loadProducts();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _refreshPending() async {
    final stats = await widget.syncQueue.getStats();
    if (!mounted) return;
    setState(() => _pendingSync = stats.pending + stats.inFlight);
  }

  Future<void> _loadProducts([String? query]) async {
    setState(() => _loading = true);
    final result = await _client.fetchProducts(search: query);
    if (!mounted) return;
    setState(() {
      _products = result.products;
      _fromDemo = result.fromDemoCatalog;
      _cart.taxRatePercent = resolveVatRatePercent(
        tenantVatRatePercent: result.vatRatePercent,
      );
      _loading = false;
      if (_fromDemo) {
        _statusMessage = 'كتالوج تجريبي (غير متصل بالخادم)';
      } else {
        _statusMessage = null;
      }
    });
  }

  Future<void> _checkoutWith(PosPaymentMethod method) async {
    if (_cart.isEmpty || _checkingOut) return;
    setState(() => _checkingOut = true);
    try {
      final result = await _checkout.checkout(
        cart: _cart,
        paymentMethod: method,
        clientName: 'عميل نقدي يومي',
      );
      if (method == PosPaymentMethod.cash && widget.onCashSaleSuccess != null) {
        await widget.onCashSaleSuccess!(result);
      }
      if (widget.onSaleQueued != null) {
        await widget.onSaleQueued!(result);
      }
      await _refreshPending();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'تم البيع · ${result.invoiceNumber} · ${result.totals.grandTotal.toStringAsFixed(2)} ج.م',
          ),
        ),
      );
      setState(() {});
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('فشل البيع: $e')),
      );
    } finally {
      if (mounted) setState(() => _checkingOut = false);
    }
  }

  void _addProduct(PosProduct product) {
    final units = product.units;
    if (units.length <= 1) {
      setState(() => _cart.addProduct(product));
      return;
    }
    showModalBottomSheet<void>(
      context: context,
      builder: (ctx) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: SafeArea(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    'اختر الوحدة · ${product.name}',
                    style: Theme.of(ctx).textTheme.titleMedium,
                  ),
                ),
                for (final unit in units)
                  ListTile(
                    title: Text(unit.name),
                    subtitle: Text(
                      '${unit.sellingPrice.toStringAsFixed(2)} ج.م',
                    ),
                    onTap: () {
                      Navigator.pop(ctx);
                      setState(() => _cart.addProduct(product, unit: unit));
                    },
                  ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final totals = _cart.totals();

    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'نقطة البيع',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: MqColors.pine,
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              _PendingSyncBadge(count: _pendingSync),
              if (widget.headerTrailing != null) ...[
                const SizedBox(width: 8),
                widget.headerTrailing!,
              ],
            ],
          ),
          if (_statusMessage != null) ...[
            const SizedBox(height: 8),
            Text(
              _statusMessage!,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: MqColors.steel,
                  ),
            ),
          ],
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            decoration: InputDecoration(
              hintText: 'بحث بالاسم أو الباركود…',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: IconButton(
                tooltip: 'بحث',
                onPressed: () => _loadProducts(_search.text),
                icon: const Icon(Icons.arrow_back),
              ),
            ),
            textInputAction: TextInputAction.search,
            onSubmitted: _loadProducts,
          ),
          const SizedBox(height: 12),
          Expanded(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  flex: 3,
                  child: _loading
                      ? const Center(child: CircularProgressIndicator())
                      : _ProductGrid(
                          products: _products,
                          onAdd: _addProduct,
                        ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: _CartPanel(
                    cart: _cart,
                    totals: totals,
                    checkingOut: _checkingOut,
                    onChanged: () => setState(() {}),
                    onCash: () => _checkoutWith(PosPaymentMethod.cash),
                    onCard: () => _checkoutWith(PosPaymentMethod.card),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PendingSyncBadge extends StatelessWidget {
  const _PendingSyncBadge({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) {
    return Chip(
      avatar: Icon(
        count > 0 ? Icons.cloud_upload_outlined : Icons.cloud_done_outlined,
        size: 18,
        color: count > 0 ? MqColors.pine : MqColors.emerald,
      ),
      label: Text(count > 0 ? 'معلّق: $count' : 'متزامن'),
      backgroundColor: Colors.white,
      side: BorderSide(color: MqColors.steel.withValues(alpha: 0.35)),
    );
  }
}

class _ProductGrid extends StatelessWidget {
  const _ProductGrid({required this.products, required this.onAdd});

  final List<PosProduct> products;
  final ValueChanged<PosProduct> onAdd;

  @override
  Widget build(BuildContext context) {
    if (products.isEmpty) {
      return const Center(child: Text('لا توجد منتجات'));
    }
    return GridView.builder(
      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
        maxCrossAxisExtent: 200,
        mainAxisSpacing: 8,
        crossAxisSpacing: 8,
        childAspectRatio: 1.15,
      ),
      itemCount: products.length,
      itemBuilder: (context, index) {
        final p = products[index];
        return Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(8),
          child: InkWell(
            borderRadius: BorderRadius.circular(8),
            onTap: () => onAdd(p),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    p.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const Spacer(),
                  Text(
                    '${p.defaultSaleUnit.sellingPrice.toStringAsFixed(2)} ج.م',
                    style: const TextStyle(color: MqColors.pine),
                  ),
                  Text(
                    p.defaultSaleUnit.name,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: MqColors.steel,
                        ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _CartPanel extends StatelessWidget {
  const _CartPanel({
    required this.cart,
    required this.totals,
    required this.checkingOut,
    required this.onChanged,
    required this.onCash,
    required this.onCard,
  });

  final PosCart cart;
  final CartTotals totals;
  final bool checkingOut;
  final VoidCallback onChanged;
  final VoidCallback onCash;
  final VoidCallback onCard;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: MqColors.steel.withValues(alpha: 0.25)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'السلة',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: cart.isEmpty
                  ? Center(
                      child: Text(
                        'أضف منتجات للبدء',
                        style: TextStyle(color: MqColors.steel),
                      ),
                    )
                  : ListView.separated(
                      itemCount: cart.lines.length,
                      separatorBuilder: (context, index) => const Divider(height: 1),
                      itemBuilder: (context, index) {
                        final line = cart.lines[index];
                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(line.product.name),
                          subtitle: Text(
                            '${line.unit.name} · ${line.unitPrice.toStringAsFixed(2)}',
                          ),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                tooltip: 'إنقاص',
                                onPressed: () {
                                  cart.setQuantity(
                                    line.lineKey,
                                    line.quantity - 1,
                                  );
                                  onChanged();
                                },
                                icon: const Icon(Icons.remove_circle_outline),
                              ),
                              Text(line.quantity.toStringAsFixed(
                                line.quantity % 1 == 0 ? 0 : 2,
                              )),
                              IconButton(
                                tooltip: 'زيادة',
                                onPressed: () {
                                  cart.setQuantity(
                                    line.lineKey,
                                    line.quantity + 1,
                                  );
                                  onChanged();
                                },
                                icon: const Icon(Icons.add_circle_outline),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
            ),
            const Divider(),
            _TotalRow(label: 'المجموع', value: totals.subtotal),
            _TotalRow(
              label: 'ضريبة (${totals.taxRatePercent.toStringAsFixed(0)}%)',
              value: totals.taxTotal,
            ),
            _TotalRow(
              label: 'الإجمالي',
              value: totals.grandTotal,
              emphasize: true,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: FilledButton(
                    onPressed:
                        cart.isEmpty || checkingOut ? null : onCash,
                    child: Text(checkingOut ? '…' : 'نقدي'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton(
                    onPressed:
                        cart.isEmpty || checkingOut ? null : onCard,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: MqColors.pine,
                      minimumSize: const Size(48, 48),
                    ),
                    child: const Text('بطاقة'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _TotalRow extends StatelessWidget {
  const _TotalRow({
    required this.label,
    required this.value,
    this.emphasize = false,
  });

  final String label;
  final double value;
  final bool emphasize;

  @override
  Widget build(BuildContext context) {
    final style = emphasize
        ? Theme.of(context).textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w800,
              color: MqColors.pine,
            )
        : Theme.of(context).textTheme.bodyMedium;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Expanded(child: Text(label, style: style)),
          Text('${value.toStringAsFixed(2)} ج.م', style: style),
        ],
      ),
    );
  }
}
