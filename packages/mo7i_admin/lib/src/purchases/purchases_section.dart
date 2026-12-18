import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';

class PurchasesSection extends StatefulWidget {
  const PurchasesSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.api,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final PurchasesApi? api;

  @override
  State<PurchasesSection> createState() => _PurchasesSectionState();
}

class _PurchasesSectionState extends State<PurchasesSection> {
  late final PurchasesApi _api;

  @override
  void initState() {
    super.initState();
    _api = widget.api ??
        PurchasesClient.fromSession(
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
        length: 4,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'فواتير الشراء'),
                Tab(text: 'المرتجعات'),
                Tab(text: 'الموردون'),
                Tab(text: 'المدفوعات'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  _InvoicesPage(api: _api),
                  _PurchaseReturnsPage(api: _api),
                  _SuppliersPage(api: _api),
                  _PaymentsPage(api: _api),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InvoicesPage extends StatefulWidget {
  const _InvoicesPage({required this.api});
  final PurchasesApi api;
  @override
  State<_InvoicesPage> createState() => _InvoicesPageState();
}

class _InvoicesPageState extends State<_InvoicesPage> {
  final _supplier = TextEditingController();
  final _warehouse = TextEditingController();
  final _product = TextEditingController();
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  List<PurchaseInvoiceRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _supplier.dispose();
    _warehouse.dispose();
    _product.dispose();
    _qty.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.invoices();
      if (!mounted) return;
      setState(() {
        _rows = rows;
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

  Future<void> _save() async {
    final supplierId = int.tryParse(_supplier.text.trim());
    final warehouseId = int.tryParse(_warehouse.text.trim());
    final productId = int.tryParse(_product.text.trim());
    final qty = double.tryParse(_qty.text.trim());
    final price = double.tryParse(_price.text.trim());
    if (supplierId == null ||
        warehouseId == null ||
        productId == null ||
        qty == null ||
        price == null) {
      showAdminMessage(context, 'أكمل المورد والمخزن والصنف');
      return;
    }
    final today = DateTime.now().toIso8601String().split('T').first;
    await submitFinance(context, () async {
      await widget.api.storeInvoice(
        supplierId: supplierId,
        warehouseId: warehouseId,
        invoiceDate: today,
        items: [
          PurchaseLineDraft(productId: productId, quantity: qty, unitPrice: price),
        ],
      );
      await _load();
    }, 'تم تسجيل فاتورة الشراء');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        _IdRow(
          fields: [
            _Field(_supplier, 'مورد'),
            _Field(_warehouse, 'مخزن'),
            _Field(_product, 'صنف'),
            _Field(_qty, 'كمية'),
            _Field(_price, 'سعر'),
          ],
          action: 'شراء',
          onPressed: _save,
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا فواتير شراء',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.number,
                  subtitle: row.supplierName ?? 'مورد',
                  trailing: formatMoney(row.total),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _PurchaseReturnsPage extends StatefulWidget {
  const _PurchaseReturnsPage({required this.api});
  final PurchasesApi api;
  @override
  State<_PurchaseReturnsPage> createState() => _PurchaseReturnsPageState();
}

class _PurchaseReturnsPageState extends State<_PurchaseReturnsPage> {
  final _supplier = TextEditingController();
  final _warehouse = TextEditingController();
  final _product = TextEditingController();
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  List<PurchaseReturnRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _supplier.dispose();
    _warehouse.dispose();
    _product.dispose();
    _qty.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.returns();
      if (!mounted) return;
      setState(() {
        _rows = rows;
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

  Future<void> _save() async {
    final supplierId = int.tryParse(_supplier.text.trim());
    final warehouseId = int.tryParse(_warehouse.text.trim());
    final productId = int.tryParse(_product.text.trim());
    final qty = double.tryParse(_qty.text.trim());
    final price = double.tryParse(_price.text.trim());
    if (supplierId == null ||
        warehouseId == null ||
        productId == null ||
        qty == null ||
        price == null) {
      showAdminMessage(context, 'أكمل بيانات مرتجع الشراء');
      return;
    }
    final today = DateTime.now().toIso8601String().split('T').first;
    await submitFinance(context, () async {
      await widget.api.storeReturn(
        supplierId: supplierId,
        warehouseId: warehouseId,
        returnDate: today,
        refundMethod: 'credit_balance',
        items: [
          PurchaseLineDraft(productId: productId, quantity: qty, unitPrice: price),
        ],
      );
      await _load();
    }, 'تم تسجيل مرتجع الشراء');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        _IdRow(
          fields: [
            _Field(_supplier, 'مورد'),
            _Field(_warehouse, 'مخزن'),
            _Field(_product, 'صنف'),
            _Field(_qty, 'كمية'),
            _Field(_price, 'سعر'),
          ],
          action: 'مرتجع',
          onPressed: _save,
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا مرتجعات شراء',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.number,
                  subtitle: row.supplierName ?? 'مورد',
                  trailing: formatMoney(row.total),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _SuppliersPage extends StatefulWidget {
  const _SuppliersPage({required this.api});
  final PurchasesApi api;
  @override
  State<_SuppliersPage> createState() => _SuppliersPageState();
}

class _SuppliersPageState extends State<_SuppliersPage> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  List<SupplierRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.suppliers();
      if (!mounted) return;
      setState(() {
        _rows = rows;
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

  Future<void> _save() async {
    if (_name.text.trim().isEmpty) {
      showAdminMessage(context, 'اسم المورد مطلوب');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.storeSupplier(name: _name.text, phone: _phone.text);
      _name.clear();
      await _load();
    }, 'تم إضافة المورد');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'اسم المورد'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _phone,
                  decoration: const InputDecoration(labelText: 'الهاتف'),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(onPressed: _save, child: const Text('إضافة')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا موردين',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.name,
                  subtitle: '${row.code ?? ''} ${row.phone ?? ''}'.trim(),
                  trailing: formatMoney(row.currentBalance),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _PaymentsPage extends StatefulWidget {
  const _PaymentsPage({required this.api});
  final PurchasesApi api;
  @override
  State<_PaymentsPage> createState() => _PaymentsPageState();
}

class _PaymentsPageState extends State<_PaymentsPage> {
  final _supplier = TextEditingController();
  final _safe = TextEditingController();
  final _amount = TextEditingController();
  List<SupplierPaymentRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _supplier.dispose();
    _safe.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.payments();
      if (!mounted) return;
      setState(() {
        _rows = rows;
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

  Future<void> _save() async {
    final supplierId = int.tryParse(_supplier.text.trim());
    final safeId = int.tryParse(_safe.text.trim());
    final amount = double.tryParse(_amount.text.trim());
    if (supplierId == null || safeId == null || amount == null) {
      showAdminMessage(context, 'أدخل المورد والخزينة والمبلغ');
      return;
    }
    final today = DateTime.now().toIso8601String().split('T').first;
    await submitFinance(context, () async {
      await widget.api.storePayment(
        supplierId: supplierId,
        safeId: safeId,
        amount: amount,
        paymentDate: today,
      );
      await _load();
    }, 'تم صرف دفعة المورد');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        _IdRow(
          fields: [
            _Field(_supplier, 'مورد'),
            _Field(_safe, 'خزينة'),
            _Field(_amount, 'المبلغ'),
          ],
          action: 'صرف',
          onPressed: _save,
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا دفعات',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.number,
                  subtitle: row.supplierName ?? 'مورد',
                  trailing: formatMoney(row.amount),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _Field {
  const _Field(this.controller, this.label);
  final TextEditingController controller;
  final String label;
}

class _IdRow extends StatelessWidget {
  const _IdRow({
    required this.fields,
    required this.action,
    required this.onPressed,
  });

  final List<_Field> fields;
  final String action;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          for (final field in fields)
            SizedBox(
              width: 110,
              child: TextField(
                controller: field.controller,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(labelText: field.label),
              ),
            ),
          FilledButton(onPressed: onPressed, child: Text(action)),
        ],
      ),
    );
  }
}
