import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';
import 'admin_format.dart';
import 'admin_state_pane.dart';
import 'movement_page.dart';
import 'product_form_page.dart';

/// Products admin: search, list, create, edit, and detail.
class ProductsPage extends StatefulWidget {
  const ProductsPage({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.client,
    this.admin,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final CatalogProductsApi? client;
  final ProductAdminApi? admin;

  @override
  State<ProductsPage> createState() => _ProductsPageState();
}

class _ProductsPageState extends State<ProductsPage> {
  late final CatalogProductsApi _client;
  late final ProductAdminApi _admin;
  final _search = TextEditingController();
  Timer? _debounce;

  List<CatalogProduct> _products = [];
  bool _loading = true;
  String? _error;
  bool _offline = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        CatalogProductsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _admin = widget.admin ??
        ProductAdminClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load([String? query]) async {
    setState(() {
      _loading = true;
      _error = null;
      _offline = false;
    });
    try {
      final result = await _client.list(search: query);
      if (!mounted) return;
      setState(() {
        _products = result.products;
        _loading = false;
      });
    } on SocketException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _offline = true;
        _error = e.message;
      });
    } on TimeoutException {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _offline = true;
        _error = 'انتهت مهلة الاتصال بالخادم';
      });
    } on Mo7iApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.isUnauthorized
            ? 'غير مصرح — تحقق من الجلسة وصلاحيات المستأجر'
            : e.message;
      });
    } catch (e) {
      if (!mounted) return;
      final text = e.toString();
      final looksOffline = text.contains('SocketException') ||
          text.contains('Failed host lookup') ||
          text.contains('Connection refused') ||
          text.contains('ClientException');
      setState(() {
        _loading = false;
        _offline = looksOffline;
        _error = text;
      });
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _load(value);
    });
  }

  Future<void> _openDetail(CatalogProduct product) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ProductDetailPage(
          session: widget.session,
          productId: product.id,
          initial: product,
          client: _client,
          admin: _admin,
        ),
      ),
    );
    if (mounted) await _load(_search.text);
  }

  Future<void> _openCreate() async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => ProductFormPage(admin: _admin),
      ),
    );
    if (saved == true && mounted) await _load(_search.text);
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
                  'المنتجات',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              FilledButton.icon(
                onPressed: _openCreate,
                icon: const Icon(Icons.add),
                label: const Text('منتج جديد'),
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'بحث بالاسم أو الباركود أو SKU…',
              prefixIcon: Icon(Icons.search),
            ),
          ),
          const SizedBox(height: 12),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null) {
      return _StatePane(
        icon: _offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: _offline ? 'غير متصل' : 'تعذر تحميل المنتجات',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: () => _load(_search.text),
      );
    }
    if (_products.isEmpty) {
      return _StatePane(
        icon: Icons.inventory_2_outlined,
        title: 'لا توجد منتجات',
        subtitle: _search.text.trim().isEmpty
            ? 'لم يُسجَّل أي منتج لهذا المستأجر بعد.'
            : 'لا نتائج مطابقة لـ «${_search.text.trim()}».',
        actionLabel: 'تحديث',
        onAction: () => _load(_search.text),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _load(_search.text),
      child: ListView.separated(
        itemCount: _products.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final product = _products[index];
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: MqColors.pine.withValues(alpha: 0.1),
              child: const Icon(Icons.inventory_2_outlined, color: MqColors.pine),
            ),
            title: Text(product.name),
            subtitle: Text(
              [
                if (product.sku != null && product.sku!.isNotEmpty) product.sku!,
                if (product.barcode.isNotEmpty) product.barcode,
                if (product.category != null) product.category!,
              ].join(' · '),
            ),
            trailing: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  '${product.sellingPrice.toStringAsFixed(2)} ج.م',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(
                  'المخزون: ${product.stockQuantity.toStringAsFixed(product.stockQuantity % 1 == 0 ? 0 : 2)}',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: MqColors.steel,
                      ),
                ),
              ],
            ),
            onTap: () => _openDetail(product),
          );
        },
      ),
    );
  }
}

class ProductDetailPage extends StatefulWidget {
  const ProductDetailPage({
    super.key,
    required this.session,
    required this.productId,
    required this.client,
    required this.admin,
    this.initial,
  });

  final SanctumSession session;
  final int productId;
  final CatalogProductsApi client;
  final ProductAdminApi admin;
  final CatalogProduct? initial;

  @override
  State<ProductDetailPage> createState() => _ProductDetailPageState();
}

class _ProductDetailPageState extends State<ProductDetailPage> {
  CatalogProduct? _product;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _product = widget.initial;
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final product = await widget.client.getById(widget.productId);
      if (!mounted) return;
      setState(() {
        _product = product;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
        // Keep initial snapshot if refresh fails.
        _product ??= widget.initial;
      });
    }
  }

  Future<void> _edit() async {
    final product = _product;
    if (product == null) return;
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => ProductFormPage(admin: widget.admin, initial: product),
      ),
    );
    if (saved == true) await _load();
  }

  Future<void> _delete() async {
    final product = _product;
    if (product == null) return;
    final confirmed = await showRtlDialog<bool>(
      context,
      (ctx) => AlertDialog(
        title: const Text('حذف المنتج'),
        content: Text('حذف «${product.name}» من دليل الأصناف.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('حذف')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await widget.admin.deleteProduct(product.id);
      if (!mounted) return;
      Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  void _openMovement() {
    final product = _product;
    if (product == null) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            appBar: AppBar(title: Text('حركة ${product.name}')),
            body: MovementPage(
              products: widget.client,
              admin: widget.admin,
              initialProductId: product.id,
              showTitle: false,
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final product = _product;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(product?.name ?? 'تفاصيل المنتج'),
          actions: [
            IconButton(
              tooltip: 'حركة',
              onPressed: product == null ? null : _openMovement,
              icon: const Icon(Icons.swap_vert),
            ),
            IconButton(
              tooltip: 'تعديل',
              onPressed: product == null ? null : _edit,
              icon: const Icon(Icons.edit_outlined),
            ),
            IconButton(
              tooltip: 'حذف',
              onPressed: product == null ? null : _delete,
              icon: const Icon(Icons.delete_outline),
            ),
          ],
        ),
        body: _loading && product == null
            ? const Center(child: CircularProgressIndicator())
            : product == null
                ? _StatePane(
                    icon: Icons.error_outline,
                    title: 'تعذر تحميل المنتج',
                    subtitle: _error ?? 'غير موجود',
                    actionLabel: 'إعادة المحاولة',
                    onAction: _load,
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Text(
                            'تعذر التحديث من الخادم — عرض آخر بيانات متاحة.',
                            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                                  color: MqColors.steel,
                                ),
                          ),
                        ),
                      Text(
                        product.name,
                        style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                              color: mqHeading(context),
                              fontWeight: FontWeight.w800,
                            ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          if (product.sku != null)
                            Chip(label: Text('SKU: ${product.sku}')),
                          if (product.barcode.isNotEmpty)
                            Chip(label: Text('باركود: ${product.barcode}')),
                          if (product.category != null)
                            Chip(label: Text(product.category!)),
                        ],
                      ),
                      const SizedBox(height: 16),
                      _DetailRow(
                        label: 'سعر البيع',
                        value: '${product.sellingPrice.toStringAsFixed(2)} ج.م',
                      ),
                      _DetailRow(
                        label: 'المخزون',
                        value: product.stockQuantity.toStringAsFixed(
                          product.stockQuantity % 1 == 0 ? 0 : 2,
                        ),
                      ),
                      _DetailRow(
                        label: 'حد التنبيه',
                        value: product.minStockLevel.toStringAsFixed(
                          product.minStockLevel % 1 == 0 ? 0 : 2,
                        ),
                      ),
                      _DetailRow(
                        label: 'ضريبة',
                        value: product.isTaxable ? 'خاضع' : 'معفى',
                      ),
                      if (product.purchasePrice > 0)
                        _DetailRow(
                          label: 'سعر الشراء',
                          value: formatMoney(product.purchasePrice),
                        ),
                      if (parseExpiryDate(product.expiryDate) != null)
                        _DetailRow(
                          label: 'الصلاحية',
                          value: parseExpiryDate(product.expiryDate)!
                              .toIso8601String()
                              .split('T')
                              .first,
                        ),
                      if (product.isScaleItem)
                        const _DetailRow(label: 'الميزان', value: 'صنف ميزان'),
                      const SizedBox(height: 24),
                      Text(
                        'الوحدات والأسعار',
                        style: Theme.of(context).textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                      ),
                      const SizedBox(height: 8),
                      for (final unit in product.units)
                        Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: ListTile(
                            title: Text(unit.name),
                            subtitle: Text(
                              [
                                'معامل ${unit.factor}',
                                if (unit.barcode != null && unit.barcode!.isNotEmpty)
                                  'باركود ${unit.barcode}',
                                if (unit.isDefaultSale) 'افتراضي للبيع',
                              ].join(' · '),
                            ),
                            trailing: Text(
                              '${unit.sellingPrice.toStringAsFixed(2)} ج.م',
                              style: const TextStyle(fontWeight: FontWeight.w700),
                            ),
                          ),
                        ),
                    ],
                  ),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: MqColors.steel,
                  ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StatePane extends StatelessWidget {
  const _StatePane({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.actionLabel,
    required this.onAction,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 48, color: MqColors.steel),
              const SizedBox(height: 16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      color: MqColors.pine,
                      fontWeight: FontWeight.w700,
                    ),
              ),
              const SizedBox(height: 8),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: MqColors.steel,
                    ),
              ),
              const SizedBox(height: 20),
              FilledButton(onPressed: onAction, child: Text(actionLabel)),
            ],
          ),
        ),
      ),
    );
  }
}
