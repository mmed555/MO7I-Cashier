import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart' show kDefaultMuqtarenApiBase;
import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';

import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_brand_widgets.dart';
import '../theme/muqtaren_theme.dart';

typedef CashSaleHook = Future<void> Function(PosCheckoutResult result);

/// Merchant POS: search, category chips, multi-unit cart, cash/card checkout,
/// responsive desktop split / mobile bottom-sheet cart, and pending sync badge.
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
  static const _allCategory = 'الكل';

  late final ProductsClient _client;
  late final PosCheckout _checkout;
  late final PosCart _cart;

  final _search = TextEditingController();
  List<PosProduct> _products = [];
  String _selectedCategory = _allCategory;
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

  List<String> get _categories {
    final seen = <String>{};
    for (final p in _products) {
      final cat = p.category?.trim();
      if (cat != null && cat.isNotEmpty) {
        seen.add(cat);
      }
    }
    return [_allCategory, ...seen];
  }

  List<PosProduct> get _visibleProducts {
    if (_selectedCategory == _allCategory) return _products;
    return _products
        .where((p) => (p.category?.trim() ?? '') == _selectedCategory)
        .toList();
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
      if (!_categories.contains(_selectedCategory)) {
        _selectedCategory = _allCategory;
      }
      _loading = false;
      _statusMessage =
          _fromDemo ? 'كتالوج تجريبي (غير متصل بالخادم)' : null;
    });
  }

  Future<bool> _checkoutWith(PosPaymentMethod method) async {
    if (_cart.isEmpty || _checkingOut) return false;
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
      if (!mounted) return true;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'تم البيع · ${result.invoiceNumber} · ${formatMqMoney(result.totals.grandTotal)}',
          ),
        ),
      );
      setState(() {});
      return true;
    } catch (e) {
      if (!mounted) return false;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('فشل البيع: $e')),
      );
      return false;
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
      isScrollControlled: true,
      builder: (ctx) {
        final dark = Theme.of(ctx).brightness == Brightness.dark;
        return Directionality(
          textDirection: TextDirection.rtl,
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      const MuqtarenIconBadge(
                        icon: Icons.straighten_rounded,
                        tone: MqTone.mint,
                        size: 38,
                        iconSize: 19,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          'اختر الوحدة · ${product.name}',
                          style: Theme.of(ctx).textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.w800,
                                color: mqHeading(ctx),
                              ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  for (final unit in units)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Material(
                        color: dark ? MqColors.elevated : MqColors.canvas,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(MqRadii.md),
                          side: BorderSide(
                            color: dark ? MqColors.elevated : MqColors.border,
                          ),
                        ),
                        child: ListTile(
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(MqRadii.md),
                          ),
                          title: Text(
                            unit.name,
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: mqHeading(ctx),
                            ),
                          ),
                          subtitle: Text(
                            formatMqMoney(unit.sellingPrice),
                            style: TextStyle(
                              color: dark ? MqColors.emerald : MqColors.pine,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          trailing: Icon(
                            Icons.add_circle_rounded,
                            color: dark ? MqColors.emerald : MqColors.pine,
                          ),
                          onTap: () {
                            Navigator.pop(ctx);
                            setState(
                              () => _cart.addProduct(product, unit: unit),
                            );
                          },
                        ),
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

  void _openMobileCartSheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (sheetCtx, setSheetState) {
            return Directionality(
              textDirection: TextDirection.rtl,
              child: FractionallySizedBox(
                heightFactor: 0.85,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 12),
                  child: _CartPanel(
                    cart: _cart,
                    totals: _cart.totals(),
                    checkingOut: _checkingOut,
                    onChanged: () {
                      setState(() {});
                      setSheetState(() {});
                    },
                    onClear: () {
                      setState(() => _cart.clear());
                      setSheetState(() {});
                    },
                    onCash: () async {
                      final ok = await _checkoutWith(PosPaymentMethod.cash);
                      if (ok && sheetCtx.mounted) {
                        Navigator.of(sheetCtx).pop();
                      }
                    },
                    onCard: () async {
                      final ok = await _checkoutWith(PosPaymentMethod.card);
                      if (ok && sheetCtx.mounted) {
                        Navigator.of(sheetCtx).pop();
                      }
                    },
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final totals = _cart.totals();
    final categories = _categories;
    final visible = _visibleProducts;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final amber = MqToneColors.of(context, MqTone.amber);

    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 760;

        final searchAndFilters = Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header row
            Row(
              children: [
                const MuqtarenIconBadge(
                  icon: Icons.point_of_sale_rounded,
                  tone: MqTone.mint,
                  size: 40,
                  iconSize: 21,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'نقطة البيع',
                        style: Theme.of(context).textTheme.titleLarge?.copyWith(
                              color: mqHeading(context),
                              fontWeight: FontWeight.w800,
                              height: 1.15,
                            ),
                      ),
                      if (wide)
                        Text(
                          'بحث سريع بالاسم أو الباركود وإتمام الفواتير',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style:
                              Theme.of(context).textTheme.bodySmall?.copyWith(
                                    color: dark
                                        ? MqColors.steel
                                        : MqColors.textMuted,
                                  ),
                        ),
                    ],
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
              const SizedBox(height: 10),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: amber.bg,
                  borderRadius: BorderRadius.circular(MqRadii.md),
                  border: Border.all(color: amber.border),
                ),
                child: Row(
                  children: [
                    Icon(Icons.cloud_off_rounded, size: 17, color: amber.fg),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _statusMessage!,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                              color: amber.fg,
                              fontWeight: FontWeight.w700,
                            ),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            const SizedBox(height: 12),

            // Search / barcode input
            Row(
              children: [
                Expanded(
                  child: ValueListenableBuilder<TextEditingValue>(
                    valueListenable: _search,
                    builder: (context, value, _) {
                      return TextField(
                        controller: _search,
                        decoration: InputDecoration(
                          hintText: 'بحث بالاسم أو الباركود…',
                          prefixIcon: const Icon(Icons.search_rounded),
                          suffixIcon: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (value.text.isNotEmpty)
                                IconButton(
                                  tooltip: 'مسح',
                                  onPressed: () {
                                    _search.clear();
                                    _loadProducts('');
                                  },
                                  icon: const Icon(
                                    Icons.close_rounded,
                                    size: 18,
                                  ),
                                ),
                              IconButton(
                                tooltip: 'بحث',
                                onPressed: () => _loadProducts(_search.text),
                                icon: Icon(
                                  Icons.qr_code_scanner_rounded,
                                  size: 20,
                                  color: dark
                                      ? MqColors.emerald
                                      : MqColors.pine,
                                ),
                              ),
                            ],
                          ),
                        ),
                        textInputAction: TextInputAction.search,
                        onSubmitted: _loadProducts,
                      );
                    },
                  ),
                ),
              ],
            ),

            if (categories.length > 1) ...[
              const SizedBox(height: 10),
              SizedBox(
                height: 36,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: categories.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 6),
                  itemBuilder: (context, index) {
                    final cat = categories[index];
                    final selected = cat == _selectedCategory;
                    return ChoiceChip(
                      label: Text(cat),
                      selected: selected,
                      showCheckmark: false,
                      selectedColor:
                          dark ? MqColors.emerald : MqColors.pine,
                      backgroundColor:
                          dark ? MqColors.surface : MqColors.card,
                      side: BorderSide(
                        color: selected
                            ? (dark ? MqColors.emerald : MqColors.pine)
                            : (dark ? MqColors.elevated : MqColors.border),
                      ),
                      labelStyle: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: selected
                            ? (dark ? MqColors.obsidian : Colors.white)
                            : (dark
                                ? MqColors.canvas
                                : MqColors.textSecondary),
                      ),
                      onSelected: (_) =>
                          setState(() => _selectedCategory = cat),
                    );
                  },
                ),
              ),
            ],
          ],
        );

        final gridArea = _loading
            ? const Center(child: CircularProgressIndicator())
            : _ProductGrid(
                products: visible,
                onAdd: _addProduct,
              );

        if (wide) {
          return Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                searchAndFilters,
                const SizedBox(height: 12),
                Expanded(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(flex: 3, child: gridArea),
                      const SizedBox(width: 14),
                      Expanded(
                        flex: 2,
                        child: _CartPanel(
                          cart: _cart,
                          totals: totals,
                          checkingOut: _checkingOut,
                          onChanged: () => setState(() {}),
                          onClear: () => setState(() => _cart.clear()),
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

        // Compact mobile layout: full-width product grid + sticky cart summary bar
        final itemCount = _cart.lines.fold<double>(
          0,
          (sum, line) => sum + line.quantity,
        );
        return Stack(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(
                14,
                14,
                14,
                _cart.isEmpty ? 14 : 84,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  searchAndFilters,
                  const SizedBox(height: 12),
                  Expanded(child: gridArea),
                ],
              ),
            ),
            if (!_cart.isEmpty)
              Positioned(
                left: 14,
                right: 14,
                bottom: 12,
                child: _MobileCartBar(
                  itemCount: itemCount,
                  grandTotal: totals.grandTotal,
                  onTap: _openMobileCartSheet,
                ),
              ),
          ],
        );
      },
    );
  }
}

class _PendingSyncBadge extends StatelessWidget {
  const _PendingSyncBadge({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) {
    return MuqtarenStatusPill(
      label: count > 0 ? 'معلّق: $count' : 'متزامن',
      icon: count > 0
          ? Icons.cloud_upload_outlined
          : Icons.cloud_done_outlined,
      tone: count > 0 ? MqTone.amber : MqTone.mint,
    );
  }
}

class _MobileCartBar extends StatelessWidget {
  const _MobileCartBar({
    required this.itemCount,
    required this.grandTotal,
    required this.onTap,
  });

  final double itemCount;
  final double grandTotal;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [MqColors.pine, Color(0xFF166534), MqColors.emerald],
        ),
        borderRadius: BorderRadius.circular(MqRadii.lg),
        boxShadow: MqShadows.softEmerald,
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(MqRadii.lg),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(MqRadii.pill),
                  ),
                  child: Text(
                    formatMqQty(itemCount),
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      fontSize: 13,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text(
                    'عرض السلة والدفع',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      fontSize: 14,
                    ),
                  ),
                ),
                Text(
                  formatMqMoney(grandTotal),
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                    fontSize: 15,
                  ),
                ),
                const SizedBox(width: 4),
                const Icon(
                  Icons.chevron_left_rounded,
                  color: Colors.white,
                  size: 20,
                ),
              ],
            ),
          ),
        ),
      ),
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
      return const AdminStatePane(
        icon: Icons.inventory_2_outlined,
        title: 'لا توجد منتجات',
        subtitle: 'جرّب تعديل كلمة البحث أو اختيار تصنيف آخر.',
      );
    }
    return GridView.builder(
      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
        maxCrossAxisExtent: 205,
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        childAspectRatio: 0.86,
      ),
      itemCount: products.length,
      itemBuilder: (context, index) => _ProductCard(
        product: products[index],
        onTap: () => onAdd(products[index]),
      ),
    );
  }
}

class _ProductCard extends StatelessWidget {
  const _ProductCard({required this.product, required this.onTap});

  final PosProduct product;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final unit = product.defaultSaleUnit;
    final stock = product.stockQuantity;
    final hasImage = product.imageUrl != null && product.imageUrl!.isNotEmpty;
    final tone = _toneForProduct(product.id);
    final toneColors = MqToneColors.of(context, tone);
    final borderColor = dark ? MqColors.elevated : MqColors.border;

    final MqTone stockTone = stock <= 0
        ? MqTone.danger
        : stock <= 5
            ? MqTone.amber
            : MqTone.mint;
    final stockColors = MqToneColors.of(context, stockTone);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: dark ? MqColors.surface : MqColors.card,
        borderRadius: BorderRadius.circular(MqRadii.lg),
        border: Border.all(color: borderColor),
        boxShadow: MqShadows.cardFor(context),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(MqRadii.lg),
        child: InkWell(
          borderRadius: BorderRadius.circular(MqRadii.lg),
          hoverColor: dark
              ? MqColors.elevated.withValues(alpha: 0.5)
              : MqColors.emeraldSoft.withValues(alpha: 0.4),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Top image or branded monogram thumbnail + stock pill
                Expanded(
                  child: Stack(
                    children: [
                      Container(
                        width: double.infinity,
                        decoration: BoxDecoration(
                          color: toneColors.bg,
                          borderRadius: BorderRadius.circular(MqRadii.md),
                          border: Border.all(
                            color: toneColors.border.withValues(alpha: 0.6),
                          ),
                        ),
                        clipBehavior: Clip.antiAlias,
                        alignment: Alignment.center,
                        child: hasImage
                            ? Image.network(
                                product.imageUrl!,
                                fit: BoxFit.cover,
                                width: double.infinity,
                                height: double.infinity,
                                errorBuilder: (_, _, _) => _ProductFallbackIcon(
                                  name: product.name,
                                  color: toneColors.fg,
                                ),
                              )
                            : _ProductFallbackIcon(
                                name: product.name,
                                color: toneColors.fg,
                              ),
                      ),
                      if (stock > 0)
                        PositionedDirectional(
                          top: 6,
                          start: 6,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: stockColors.bg,
                              borderRadius: BorderRadius.circular(MqRadii.pill),
                              border: Border.all(color: stockColors.border),
                            ),
                            child: Text(
                              formatMqQty(stock),
                              style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                color: stockColors.fg,
                              ),
                            ),
                          ),
                        ),
                      if (product.units.length > 1)
                        PositionedDirectional(
                          top: 6,
                          end: 6,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: (dark ? MqColors.obsidian : Colors.white)
                                  .withValues(alpha: 0.92),
                              borderRadius: BorderRadius.circular(MqRadii.pill),
                              border: Border.all(color: borderColor),
                            ),
                            child: Text(
                              '${product.units.length} وحدات',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                color: dark ? MqColors.emerald : MqColors.pine,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  product.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                        color: mqHeading(context),
                        height: 1.25,
                      ),
                ),
                const SizedBox(height: 6),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            formatMqMoney(unit.sellingPrice),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w900,
                              color: dark ? MqColors.emerald : MqColors.pine,
                            ),
                          ),
                          Text(
                            unit.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context)
                                .textTheme
                                .bodySmall
                                ?.copyWith(
                                  fontSize: 11,
                                  color: dark
                                      ? MqColors.steel
                                      : MqColors.textMuted,
                                ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        color: dark ? MqColors.elevated : MqColors.emeraldSoft,
                        borderRadius: BorderRadius.circular(MqRadii.sm),
                        border: Border.all(
                          color: dark
                              ? const Color(0xFF1F4F3C)
                              : MqColors.emeraldBorder,
                        ),
                      ),
                      alignment: Alignment.center,
                      child: Icon(
                        Icons.add_rounded,
                        size: 18,
                        color: dark ? MqColors.emerald : MqColors.pine,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  static MqTone _toneForProduct(int id) {
    const tones = [
      MqTone.mint,
      MqTone.blue,
      MqTone.purple,
      MqTone.amber,
      MqTone.pine,
    ];
    return tones[id.abs() % tones.length];
  }
}

class _ProductFallbackIcon extends StatelessWidget {
  const _ProductFallbackIcon({required this.name, required this.color});

  final String name;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final trimmed = name.trim();
    final letter = trimmed.isNotEmpty ? trimmed.characters.first : 'م';
    return Text(
      letter,
      style: TextStyle(
        fontSize: 28,
        fontWeight: FontWeight.w900,
        color: color.withValues(alpha: 0.72),
      ),
    );
  }
}

class _CartPanel extends StatelessWidget {
  const _CartPanel({
    required this.cart,
    required this.totals,
    required this.checkingOut,
    required this.onChanged,
    required this.onClear,
    required this.onCash,
    required this.onCard,
  });

  final PosCart cart;
  final CartTotals totals;
  final bool checkingOut;
  final VoidCallback onChanged;
  final VoidCallback onClear;
  final VoidCallback onCash;
  final VoidCallback onCard;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final borderColor = dark ? MqColors.elevated : MqColors.border;
    final lineCount = cart.lines.length;

    return MuqtarenCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Cart Header
          Row(
            children: [
              const MuqtarenIconBadge(
                icon: Icons.shopping_cart_outlined,
                tone: MqTone.pine,
                size: 36,
                iconSize: 18,
              ),
              const SizedBox(width: 10),
              Text(
                'السلة',
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                      color: mqHeading(context),
                    ),
              ),
              if (lineCount > 0) ...[
                const SizedBox(width: 8),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(
                    color: dark ? MqColors.elevated : MqColors.emeraldSoft,
                    borderRadius: BorderRadius.circular(MqRadii.pill),
                  ),
                  child: Text(
                    '$lineCount',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: dark ? MqColors.emerald : MqColors.pine,
                    ),
                  ),
                ),
              ],
              const Spacer(),
              if (!cart.isEmpty)
                TextButton.icon(
                  onPressed: checkingOut ? null : onClear,
                  style: TextButton.styleFrom(
                    foregroundColor: MqColors.danger,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    visualDensity: VisualDensity.compact,
                  ),
                  icon: const Icon(Icons.delete_outline_rounded, size: 17),
                  label: const Text('تفريغ', style: TextStyle(fontSize: 12)),
                ),
            ],
          ),
          const SizedBox(height: 10),
          Divider(height: 1, color: borderColor),
          const SizedBox(height: 8),

          // Cart Lines
          Expanded(
            child: cart.isEmpty
                ? Center(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const MuqtarenIconBadge(
                            icon: Icons.add_shopping_cart_rounded,
                            tone: MqTone.neutral,
                            size: 44,
                            iconSize: 22,
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'أضف منتجات للبدء',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: dark
                                  ? MqColors.steel
                                  : MqColors.textSecondary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'اضغط على أي صنف لإضافته إلى الفاتورة',
                            textAlign: TextAlign.center,
                            style:
                                Theme.of(context).textTheme.bodySmall?.copyWith(
                                      color: dark
                                          ? MqColors.steel
                                          : MqColors.textMuted,
                                    ),
                          ),
                        ],
                      ),
                    ),
                  )
                : ListView.separated(
                    itemCount: cart.lines.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 6),
                    itemBuilder: (context, index) {
                      final line = cart.lines[index];
                      final lineTotal = line.unitPrice * line.quantity;
                      return Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: dark ? MqColors.obsidian : MqColors.canvas,
                          borderRadius: BorderRadius.circular(MqRadii.md),
                          border: Border.all(color: borderColor),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    line.product.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 13,
                                      color: mqHeading(context),
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${line.unit.name} · ${formatMqMoney(line.unitPrice, suffix: '')} ← ${formatMqMoney(lineTotal)}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodySmall
                                        ?.copyWith(
                                          fontSize: 11.5,
                                          color: dark
                                              ? MqColors.steel
                                              : MqColors.textMuted,
                                        ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            _QtyStepper(
                              quantity: line.quantity,
                              onDecrement: () {
                                cart.setQuantity(
                                  line.lineKey,
                                  line.quantity - 1,
                                );
                                onChanged();
                              },
                              onIncrement: () {
                                cart.setQuantity(
                                  line.lineKey,
                                  line.quantity + 1,
                                );
                                onChanged();
                              },
                            ),
                          ],
                        ),
                      );
                    },
                  ),
          ),

          const SizedBox(height: 10),

          // Summary Box
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: dark ? MqColors.obsidian : MqColors.canvas,
              borderRadius: BorderRadius.circular(MqRadii.md),
              border: Border.all(color: borderColor),
            ),
            child: Column(
              children: [
                _TotalRow(label: 'المجموع', value: totals.subtotal),
                _TotalRow(
                  label:
                      'ضريبة (${totals.taxRatePercent.toStringAsFixed(0)}%)',
                  value: totals.taxTotal,
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Divider(height: 1, color: borderColor),
                ),
                _TotalRow(
                  label: 'الإجمالي',
                  value: totals.grandTotal,
                  emphasize: true,
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // Checkout Buttons
          Row(
            children: [
              Expanded(
                flex: 3,
                child: _CashCheckoutButton(
                  enabled: !cart.isEmpty && !checkingOut,
                  checkingOut: checkingOut,
                  onPressed: onCash,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                flex: 2,
                child: OutlinedButton.icon(
                  onPressed: cart.isEmpty || checkingOut ? null : onCard,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: dark ? MqColors.emerald : MqColors.pine,
                    minimumSize: const Size(48, 48),
                    side: BorderSide(
                      color: cart.isEmpty || checkingOut
                          ? borderColor
                          : (dark ? MqColors.emerald : MqColors.pine)
                              .withValues(alpha: 0.45),
                    ),
                  ),
                  icon: const Icon(Icons.credit_card_rounded, size: 18),
                  label: const Text('بطاقة'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _QtyStepper extends StatelessWidget {
  const _QtyStepper({
    required this.quantity,
    required this.onDecrement,
    required this.onIncrement,
  });

  final double quantity;
  final VoidCallback onDecrement;
  final VoidCallback onIncrement;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final bg = dark ? MqColors.surface : MqColors.card;
    final border = dark ? MqColors.elevated : MqColors.border;

    return Container(
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(MqRadii.sm),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _StepperButton(
            tooltip: 'إنقاص',
            icon: Icons.remove_rounded,
            onTap: onDecrement,
          ),
          ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 28),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Text(
                formatMqQty(quantity),
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                  color: mqHeading(context),
                ),
              ),
            ),
          ),
          _StepperButton(
            tooltip: 'زيادة',
            icon: Icons.add_rounded,
            accent: true,
            onTap: onIncrement,
          ),
        ],
      ),
    );
  }
}

class _StepperButton extends StatelessWidget {
  const _StepperButton({
    required this.tooltip,
    required this.icon,
    required this.onTap,
    this.accent = false,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback onTap;
  final bool accent;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(MqRadii.sm),
        child: SizedBox(
          width: 30,
          height: 30,
          child: Icon(
            icon,
            size: 16,
            color: accent
                ? (dark ? MqColors.emerald : MqColors.pine)
                : (dark ? MqColors.steel : MqColors.textSecondary),
          ),
        ),
      ),
    );
  }
}

class _CashCheckoutButton extends StatelessWidget {
  const _CashCheckoutButton({
    required this.enabled,
    required this.checkingOut,
    required this.onPressed,
  });

  final bool enabled;
  final bool checkingOut;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: enabled
            ? const LinearGradient(
                colors: [MqColors.pine, Color(0xFF166534), MqColors.emerald],
              )
            : null,
        color: enabled ? null : (dark ? MqColors.elevated : MqColors.border),
        borderRadius: BorderRadius.circular(MqRadii.md),
        boxShadow: enabled ? MqShadows.softEmerald : null,
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: enabled ? onPressed : null,
          borderRadius: BorderRadius.circular(MqRadii.md),
          child: SizedBox(
            height: 48,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (!checkingOut) ...[
                  Icon(
                    Icons.payments_outlined,
                    size: 19,
                    color: enabled
                        ? Colors.white
                        : (dark ? MqColors.steel : MqColors.textMuted),
                  ),
                  const SizedBox(width: 8),
                ],
                Text(
                  checkingOut ? '…' : 'نقدي',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: enabled
                        ? Colors.white
                        : (dark ? MqColors.steel : MqColors.textMuted),
                  ),
                ),
              ],
            ),
          ),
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
    final dark = Theme.of(context).brightness == Brightness.dark;
    final style = emphasize
        ? Theme.of(context).textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w900,
              color: dark ? MqColors.emerald : MqColors.pine,
            )
        : Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: dark ? MqColors.steel : MqColors.textSecondary,
              fontWeight: FontWeight.w600,
            );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Expanded(child: Text(label, style: style)),
          Text(formatMqMoney(value), style: style),
        ],
      ),
    );
  }
}
