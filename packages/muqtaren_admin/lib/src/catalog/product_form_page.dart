import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import 'admin_format.dart';
import 'admin_state_pane.dart';

/// Create or edit a product against `POST/PUT /api/products`.
class ProductFormPage extends StatefulWidget {
  const ProductFormPage({
    super.key,
    required this.admin,
    this.initial,
  });

  final ProductAdminApi admin;
  final CatalogProduct? initial;

  @override
  State<ProductFormPage> createState() => _ProductFormPageState();
}

class _ProductFormPageState extends State<ProductFormPage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _barcode;
  late final TextEditingController _sku;
  late final TextEditingController _price;
  late final TextEditingController _purchase;
  late final TextEditingController _stock;
  late final TextEditingController _minStock;
  late final TextEditingController _unit;
  late final TextEditingController _expiry;
  late bool _taxable;
  late bool _scale;
  bool _saving = false;
  bool _loadingCategories = true;
  String? _categoryError;
  List<ProductCategory> _categories = [];
  int? _categoryId;

  bool get _isEdit => widget.initial != null;

  @override
  void initState() {
    super.initState();
    final product = widget.initial;
    _name = TextEditingController(text: product?.name ?? '');
    _barcode = TextEditingController(text: product?.barcode ?? '');
    _sku = TextEditingController(text: product?.sku ?? '');
    _price = TextEditingController(
      text: product == null ? '' : product.sellingPrice.toStringAsFixed(2),
    );
    _purchase = TextEditingController(
      text: product == null || product.purchasePrice == 0
          ? ''
          : product.purchasePrice.toStringAsFixed(2),
    );
    _stock = TextEditingController(
      text: product == null ? '' : formatQty(product.stockQuantity),
    );
    _minStock = TextEditingController(
      text: product == null ? '' : formatQty(product.minStockLevel),
    );
    _unit = TextEditingController(text: product?.unit ?? product?.defaultSaleUnit.name ?? '');
    _expiry = TextEditingController(text: _dateOnly(product?.expiryDate));
    _taxable = product?.isTaxable ?? true;
    _scale = product?.isScaleItem ?? false;
    _categoryId = product?.categoryId;
    _loadCategories();
  }

  String _dateOnly(String? raw) {
    final parsed = parseExpiryDate(raw);
    if (parsed == null) return raw?.split('T').first ?? '';
    final month = parsed.month.toString().padLeft(2, '0');
    final day = parsed.day.toString().padLeft(2, '0');
    return '${parsed.year}-$month-$day';
  }

  @override
  void dispose() {
    _name.dispose();
    _barcode.dispose();
    _sku.dispose();
    _price.dispose();
    _purchase.dispose();
    _stock.dispose();
    _minStock.dispose();
    _unit.dispose();
    _expiry.dispose();
    super.dispose();
  }

  Future<void> _loadCategories() async {
    try {
      final categories = await widget.admin.categories();
      if (!mounted) return;
      setState(() {
        _categories = categories;
        _loadingCategories = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingCategories = false;
        _categoryError = explainAdminError(error).message;
      });
    }
  }

  double? _optionalNumber(String raw) {
    final trimmed = raw.trim().replaceAll(',', '.');
    if (trimmed.isEmpty) return null;
    return double.tryParse(trimmed);
  }

  Future<void> _pickExpiry() async {
    final now = DateTime.now();
    final initial = parseExpiryDate(_expiry.text) ?? now;
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 10),
    );
    if (picked == null || !mounted) return;
    setState(() => _expiry.text = _dateOnly(picked.toIso8601String()));
  }

  Future<void> _save() async {
    if (_saving) return;
    if (_formKey.currentState?.validate() != true) return;
    final price = _optionalNumber(_price.text);
    final purchase = _optionalNumber(_purchase.text);
    final minStock = _optionalNumber(_minStock.text);
    final stock = _optionalNumber(_stock.text);
    setState(() => _saving = true);
    final draft = ProductDraft(
      name: _name.text.trim(),
      barcode: _barcode.text,
      setBarcode: true,
      sku: _sku.text,
      categoryId: _categoryId,
      sellingPrice: price,
      purchasePrice: purchase,
      minStockLevel: minStock,
      stockQuantity: _isEdit ? null : stock,
      unit: _unit.text,
      expiryDate: _expiry.text,
      setExpiry: true,
      isTaxable: _taxable,
      isScaleItem: _scale,
    );
    try {
      if (_isEdit) {
        await widget.admin.updateProduct(widget.initial!.id, draft);
      } else {
        await widget.admin.createProduct(draft);
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(_isEdit ? 'تعديل منتج' : 'منتج جديد'),
        ),
        body: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              TextFormField(
                controller: _name,
                decoration: const InputDecoration(labelText: 'اسم الصنف'),
                textInputAction: TextInputAction.next,
                validator: (value) {
                  if (value == null || value.trim().isEmpty) return 'اسم الصنف مطلوب';
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _barcode,
                decoration: const InputDecoration(labelText: 'الباركود'),
                textInputAction: TextInputAction.next,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _sku,
                decoration: const InputDecoration(labelText: 'SKU'),
                textInputAction: TextInputAction.next,
              ),
              const SizedBox(height: 12),
              if (_loadingCategories)
                const LinearProgressIndicator()
              else
                DropdownButtonFormField<int?>(
                  initialValue: _categories.any((item) => item.id == _categoryId)
                      ? _categoryId
                      : null,
                  decoration: InputDecoration(
                    labelText: 'التصنيف',
                    helperText: _categoryError,
                  ),
                  items: [
                    const DropdownMenuItem<int?>(
                      value: null,
                      child: Text('بدون تصنيف'),
                    ),
                    for (final category in _categories)
                      DropdownMenuItem<int?>(
                        value: category.id,
                        child: Text(category.name),
                      ),
                  ],
                  onChanged: (value) => setState(() => _categoryId = value),
                ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _price,
                decoration: const InputDecoration(labelText: 'سعر البيع'),
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                validator: (value) {
                  if (value == null || value.trim().isEmpty) return null;
                  if (_optionalNumber(value) == null) return 'أدخل رقماً صحيحاً';
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _purchase,
                decoration: const InputDecoration(labelText: 'سعر الشراء'),
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _stock,
                enabled: !_isEdit,
                decoration: InputDecoration(
                  labelText: 'الرصيد الافتتاحي',
                  helperText: _isEdit
                      ? 'تسوية الرصيد بعد الإنشاء تتم من شاشة المخزون'
                      : 'يُسجَّل على أول مخزن نشط',
                ),
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _minStock,
                decoration: const InputDecoration(labelText: 'حد التنبيه'),
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _unit,
                decoration: const InputDecoration(labelText: 'الوحدة'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _expiry,
                readOnly: true,
                decoration: InputDecoration(
                  labelText: 'تاريخ الصلاحية',
                  suffixIcon: IconButton(
                    tooltip: 'اختيار التاريخ',
                    onPressed: _pickExpiry,
                    icon: const Icon(Icons.event_outlined),
                  ),
                ),
                onTap: _pickExpiry,
              ),
              const SizedBox(height: 8),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('خاضع للضريبة'),
                value: _taxable,
                onChanged: (value) => setState(() => _taxable = value),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('صنف ميزان'),
                value: _scale,
                onChanged: (value) => setState(() => _scale = value),
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _saving ? null : _save,
                child: Text(_saving ? 'جارٍ الحفظ…' : 'حفظ'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
