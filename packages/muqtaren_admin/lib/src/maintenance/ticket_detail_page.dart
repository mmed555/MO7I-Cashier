import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../marketing/marketing_card.dart';
import '../theme/muqtaren_theme.dart';
import 'maintenance_labels.dart';

class TicketDetailPage extends StatefulWidget {
  const TicketDetailPage({
    super.key,
    required this.api,
    required this.ticketId,
    this.initial,
  });

  final MaintenanceApi api;
  final int ticketId;
  final MaintenanceTicket? initial;

  @override
  State<TicketDetailPage> createState() => _TicketDetailPageState();
}

class _TicketDetailPageState extends State<TicketDetailPage> {
  final _partName = TextEditingController();
  final _partQty = TextEditingController(text: '1');
  final _partPrice = TextEditingController(text: '0');
  MaintenanceTicket? _ticket;
  bool _loading = false;
  bool _saving = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _ticket = widget.initial;
    _load();
  }

  @override
  void dispose() {
    _partName.dispose();
    _partQty.dispose();
    _partPrice.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _ticket == null;
      _failure = null;
    });
    try {
      final ticket = await widget.api.getTicket(widget.ticketId);
      if (!mounted) return;
      setState(() {
        _ticket = ticket;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        if (_ticket == null) _failure = explainAdminError(error);
      });
      if (_ticket != null && mounted) {
        showAdminMessage(context, explainAdminError(error).message);
      }
    }
  }

  Future<void> _setStatus(String status) async {
    setState(() => _saving = true);
    await submitFinance(context, () async {
      _ticket = await widget.api.updateTicketStatus(
        widget.ticketId,
        status: status,
      );
    }, 'تم تحديث حالة التذكرة');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _addPart() async {
    final name = _partName.text.trim();
    final qty = double.tryParse(_partQty.text.trim());
    final price = double.tryParse(_partPrice.text.trim()) ?? 0;
    if (name.isEmpty || qty == null || qty <= 0) {
      showAdminMessage(context, 'أدخل اسم القطعة والكمية');
      return;
    }
    setState(() => _saving = true);
    await submitFinance(context, () async {
      _ticket = await widget.api.addPart(
        widget.ticketId,
        MaintenancePartDraft(partName: name, quantity: qty, unitPrice: price),
      );
      _partName.clear();
    }, 'تمت إضافة قطعة الغيار');
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _removePart(int partId) async {
    setState(() => _saving = true);
    await submitFinance(context, () async {
      _ticket = await widget.api.removePart(widget.ticketId, partId);
    }, 'تم حذف قطعة الغيار');
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    final ticket = _ticket;
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            ticket == null || ticket.ticketNumber.isEmpty
                ? 'تذكرة الصيانة'
                : ticket.ticketNumber,
          ),
        ),
        body: ticket == null
            ? FinanceLoadBody(
                loading: _loading,
                failure: _failure,
                empty: false,
                emptyTitle: '',
                onRetry: _load,
                child: const SizedBox.shrink(),
              )
            : ListView(
                padding: const EdgeInsetsDirectional.fromSTEB(16, 16, 16, 24),
                children: [
                  Text(
                    '${ticket.customerName} · ${ticket.customerPhone}',
                    style: TextStyle(
                      color: mqHeading(context),
                      fontWeight: FontWeight.w700,
                      fontSize: 20,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${ticket.brand} ${ticket.model} · ${maintenanceDeviceLabel(ticket.deviceType)} · ${maintenancePriorityLabel(ticket.priority)}',
                  ),
                  const SizedBox(height: 8),
                  Text('الحالة: ${maintenanceStatusLabel(ticket.status)}'),
                  const SizedBox(height: 8),
                  Text('العطل: ${ticket.reportedFault}'),
                  if (ticket.serialNumber != null) ...[
                    const SizedBox(height: 8),
                    Text('التسلسل: ${ticket.serialNumber}'),
                  ],
                  if (ticket.diagnosisNotes != null) ...[
                    const SizedBox(height: 8),
                    Text('التشخيص: ${ticket.diagnosisNotes}'),
                  ],
                  const SizedBox(height: 8),
                  Text(
                    'الإجمالي ${formatMoney(ticket.totalPrice)} · ${maintenancePaymentLabel(ticket.paymentStatus)} · ضمان ${ticket.warrantyDurationDays} يوم',
                  ),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final status in maintenanceStatusActions(
                        ticket.status,
                      ))
                        OutlinedButton(
                          style: marketingActionStyle,
                          onPressed: _saving ? null : () => _setStatus(status),
                          child: Text(maintenanceStatusLabel(status)),
                        ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'قطع الغيار',
                    style: TextStyle(
                      color: mqHeading(context),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  if (ticket.parts.isEmpty)
                    const Text('لا توجد قطع مسجلة على هذه التذكرة'),
                  for (final part in ticket.parts) ...[
                    const SizedBox(height: 8),
                    MarketingActionCard(
                      title: part.partName,
                      subtitle:
                          'الكمية ${formatQty(part.quantity)} · ${formatMoney(part.subtotalPrice)}',
                      actions: [
                        OutlinedButton(
                          style: marketingActionStyle,
                          onPressed: _saving
                              ? null
                              : () => _removePart(part.id),
                          child: const Text('حذف القطعة'),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 16),
                  TextField(
                    controller: _partName,
                    decoration: const InputDecoration(labelText: 'اسم القطعة'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _partQty,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'كمية القطعة'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _partPrice,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'سعر القطعة'),
                  ),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: _saving ? null : _addPart,
                    child: const Text('إضافة قطعة'),
                  ),
                ],
              ),
      ),
    );
  }
}
