import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../theme/muqtaren_theme.dart';
import 'admin_format.dart';
import 'admin_state_pane.dart';

/// Barcode and scale-item maintenance on the existing product payload.
class BarcodesPage extends StatefulWidget {
  const BarcodesPage({
    super.key,
    required this.products,
    required this.admin,
  });

  final CatalogProductsApi products;
  final ProductAdminApi admin;

  @override
  State<BarcodesPage> createState() => _BarcodesPageState();
}

class _BarcodesPageState extends State<BarcodesPage> {
  final _search = TextEditingController();
  List<CatalogProduct> _products = [];
  bool _loading = true;
  bool _missingOnly = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final result = await widget.products.list(search: _search.text, perPage: 500);
      if (!mounted) return;
      setState(() {
        _products = result.products;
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

  List<CatalogProduct> get _visible {
    if (!_missingOnly) return _products;
    return _products.where((product) => product.barcode.trim().isEmpty).toList();
  }

  Future<void> _edit(CatalogProduct product) async {
    final barcode = TextEditingController(text: product.barcode);
    var scale = product.isScaleItem;
    final saved = await showRtlDialog<bool>(
      context,
      (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(product.name),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: barcode,
                decoration: const InputDecoration(labelText: 'الباركود'),
                autofocus: true,
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('صنف ميزان'),
                value: scale,
                onChanged: (value) => setLocal(() => scale = value),
              ),
              if (product.units.length > 1)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    product.units
                        .map((unit) => '${unit.name}: ${unit.barcode ?? 'بدون باركود'}')
                        .join('\n'),
                    style: Theme.of(ctx).textTheme.bodySmall,
                  ),
                ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('حفظ')),
          ],
        ),
      ),
    );
    final next = barcode.text;
    barcode.dispose();
    if (saved != true || !mounted) return;
    try {
      await widget.admin.updateProduct(
        product.id,
        ProductDraft(
          name: product.name,
          barcode: next,
          setBarcode: true,
          isScaleItem: scale,
        ),
      );
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final visible = _visible;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'الباركود',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: mqHeading(context),
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onSubmitted: (_) => _load(),
            decoration: const InputDecoration(
              hintText: 'بحث بالاسم أو الباركود…',
              prefixIcon: Icon(Icons.search),
            ),
          ),
          const SizedBox(height: 8),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: FilterChip(
              label: const Text('بدون باركود فقط'),
              selected: _missingOnly,
              onSelected: (value) => setState(() => _missingOnly = value),
            ),
          ),
          const SizedBox(height: 8),
          Expanded(child: _body(visible)),
        ],
      ),
    );
  }

  Widget _body(List<CatalogProduct> visible) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final failure = _failure;
    if (failure != null) {
      return AdminStatePane(
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: 'تعذر تحميل الباركود',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    if (visible.isEmpty) {
      return const AdminStatePane(
        icon: Icons.qr_code_2_outlined,
        title: 'لا توجد أصناف',
        subtitle: 'لا نتائج مطابقة لفلتر الباركود الحالي.',
      );
    }
    return ListView.separated(
      itemCount: visible.length,
      separatorBuilder: (_, _) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final product = visible[index];
        final unitCodes = product.units
            .where((unit) => unit.barcode != null && unit.barcode!.isNotEmpty)
            .map((unit) => '${unit.name} ${unit.barcode}')
            .join(' · ');
        return ListTile(
          title: Text(product.name),
          subtitle: Text(
            [
              product.barcode.isEmpty ? 'بدون باركود' : product.barcode,
              if (product.isScaleItem) 'ميزان',
              if (unitCodes.isNotEmpty) unitCodes,
            ].join(' · '),
          ),
          trailing: const Icon(Icons.edit_outlined),
          onTap: () => _edit(product),
        );
      },
    );
  }
}
