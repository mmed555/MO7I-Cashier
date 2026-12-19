import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class AuditsPage extends StatefulWidget {
  const AuditsPage({
    super.key,
    required this.inventory,
    required this.warehouses,
  });

  final InventoryApi inventory;
  final CatalogWarehousesApi warehouses;

  @override
  State<AuditsPage> createState() => _AuditsPageState();
}

class _AuditsPageState extends State<AuditsPage> {
  List<StockAuditRecord> _audits = [];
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
      final audits = await widget.inventory.audits();
      if (!mounted) return;
      setState(() {
        _audits = audits;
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

  Future<void> _start() async {
    try {
      final warehouses = await widget.warehouses.list();
      if (!mounted) return;
      if (warehouses.warehouses.isEmpty) {
        showAdminMessage(context, 'أضف مخزناً قبل بدء الجرد');
        return;
      }
      var warehouseId = warehouses.warehouses.first.id;
      var type = 'guided';
      final notes = TextEditingController();
      final saved = await showRtlDialog<bool>(
        context,
        (ctx) => StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: const Text('جرد جديد'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<int>(
                  initialValue: warehouseId,
                  decoration: const InputDecoration(labelText: 'المخزن'),
                  items: [
                    for (final warehouse in warehouses.warehouses)
                      DropdownMenuItem(value: warehouse.id, child: Text(warehouse.name)),
                  ],
                  onChanged: (value) {
                    if (value != null) setLocal(() => warehouseId = value);
                  },
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: type,
                  decoration: const InputDecoration(labelText: 'نوع الجرد'),
                  items: const [
                    DropdownMenuItem(value: 'guided', child: Text('جرد موجه')),
                    DropdownMenuItem(value: 'blind', child: Text('جرد أعمى')),
                  ],
                  onChanged: (value) {
                    if (value != null) setLocal(() => type = value);
                  },
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: notes,
                  decoration: const InputDecoration(labelText: 'ملاحظة'),
                ),
              ],
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('بدء')),
            ],
          ),
        ),
      );
      final note = notes.text;
      notes.dispose();
      if (saved != true || !mounted) return;
      final audit = await widget.inventory.startAudit(
        warehouseId: warehouseId,
        type: type,
        notes: note,
      );
      if (!mounted) return;
      await _open(audit);
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  Future<void> _open(StockAuditRecord audit) async {
    try {
      final full = audit.items.isEmpty ? await widget.inventory.getAudit(audit.id) : audit;
      if (!mounted) return;
      await Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => AuditCountPage(inventory: widget.inventory, audit: full),
        ),
      );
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
                  'الجرد',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              FilledButton.icon(
                onPressed: _start,
                icon: const Icon(Icons.playlist_add_check),
                label: const Text('جرد جديد'),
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
        title: 'تعذر تحميل الجرد',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    if (_audits.isEmpty) {
      return const AdminStatePane(
        icon: Icons.fact_check_outlined,
        title: 'لا جلسات جرد',
        subtitle: 'ابدأ جرداً موجهاً أو أعمى لمطابقة الرصيد الفعلي.',
      );
    }
    return ListView.separated(
      itemCount: _audits.length,
      separatorBuilder: (_, _) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final audit = _audits[index];
        return ListTile(
          title: Text('${audit.number} · ${auditStatusLabel(audit.status)}'),
          subtitle: Text(
            '${audit.warehouseName} · ${auditTypeLabel(audit.type)} · ${audit.countedItems} بند',
          ),
          trailing: Text(formatQty(audit.totalVariance)),
          onTap: () async {
            await _open(audit);
            if (mounted) await _load();
          },
        );
      },
    );
  }
}

class AuditCountPage extends StatefulWidget {
  const AuditCountPage({
    super.key,
    required this.inventory,
    required this.audit,
  });

  final InventoryApi inventory;
  final StockAuditRecord audit;

  @override
  State<AuditCountPage> createState() => _AuditCountPageState();
}

class _AuditCountPageState extends State<AuditCountPage> {
  late final List<TextEditingController> _counts;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _counts = [
      for (final line in widget.audit.items)
        TextEditingController(text: formatQty(line.countedQuantity)),
    ];
  }

  @override
  void dispose() {
    for (final controller in _counts) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save({required bool complete}) async {
    if (_saving) return;
    final lines = <CountedAuditLine>[];
    for (var i = 0; i < widget.audit.items.length; i++) {
      final qty = double.tryParse(_counts[i].text.trim().replaceAll(',', '.'));
      if (qty == null || qty < 0) {
        showAdminMessage(context, 'كمية غير صالحة للصنف ${widget.audit.items[i].productName}');
        return;
      }
      lines.add(CountedAuditLine(productId: widget.audit.items[i].productId, countedQuantity: qty));
    }
    setState(() => _saving = true);
    try {
      if (lines.isNotEmpty) {
        await widget.inventory.updateAuditItems(widget.audit.id, lines);
      }
      if (complete) await widget.inventory.completeAudit(widget.audit.id);
      if (!mounted) return;
      Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final audit = widget.audit;
    final locked = audit.isCompleted;
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: Text(audit.number)),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text('${audit.warehouseName} · ${auditTypeLabel(audit.type)}'),
            const SizedBox(height: 12),
            if (audit.items.isEmpty)
              const Text('لا بنود في هذه الجلسة.')
            else
              for (var i = 0; i < audit.items.length; i++)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: TextField(
                    controller: _counts[i],
                    enabled: !locked && !_saving,
                    decoration: InputDecoration(
                      labelText: audit.items[i].productName,
                      helperText: 'رصيد النظام ${formatQty(audit.items[i].systemQuantity)}',
                    ),
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  ),
                ),
            if (!locked) ...[
              FilledButton(
                onPressed: _saving ? null : () => _save(complete: false),
                child: const Text('حفظ العدّ'),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: _saving ? null : () => _save(complete: true),
                child: const Text('اعتماد الجرد وتسوية الرصيد'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
