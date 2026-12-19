import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../marketing/marketing_card.dart';
import 'maintenance_labels.dart';
import 'ticket_detail_page.dart';

class TicketsPage extends StatefulWidget {
  const TicketsPage({super.key, required this.api});

  final MaintenanceApi api;

  @override
  State<TicketsPage> createState() => _TicketsPageState();
}

class _TicketsPageState extends State<TicketsPage> {
  final _search = TextEditingController();
  String _status = 'all';
  MaintenanceStats _stats = const MaintenanceStats();
  List<MaintenanceTicket> _rows = [];
  bool _loading = true;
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
      final results = await Future.wait<Object>([
        widget.api.stats(),
        widget.api.listTickets(search: _search.text, status: _status),
      ]);
      if (!mounted) return;
      setState(() {
        _stats = results[0] as MaintenanceStats;
        _rows = results[1] as List<MaintenanceTicket>;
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

  Future<void> _open(MaintenanceTicket ticket) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => TicketDetailPage(
          api: widget.api,
          ticketId: ticket.id,
          initial: ticket,
        ),
      ),
    );
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _rows.isEmpty,
      emptyTitle: 'لا توجد تذاكر صيانة',
      onRetry: _load,
      header: [
        TextField(
          controller: _search,
          decoration: const InputDecoration(
            labelText: 'بحث برقم التذكرة أو العميل أو التسلسل',
          ),
          onSubmitted: (_) => _load(),
        ),
        DropdownButtonFormField<String>(
          initialValue: _status,
          decoration: const InputDecoration(labelText: 'حالة التذكرة'),
          items: const [
            DropdownMenuItem(value: 'all', child: Text('كل الحالات')),
            DropdownMenuItem(value: 'received', child: Text('تم الاستلام')),
            DropdownMenuItem(value: 'diagnosing', child: Text('قيد الفحص')),
            DropdownMenuItem(value: 'in_progress', child: Text('جاري الإصلاح')),
            DropdownMenuItem(
              value: 'ready_for_pickup',
              child: Text('جاهز للاستلام'),
            ),
            DropdownMenuItem(value: 'delivered', child: Text('تم التسليم')),
          ],
          onChanged: (value) {
            if (value == null) return;
            setState(() => _status = value);
            _load();
          },
        ),
        FilledButton(onPressed: _load, child: const Text('بحث')),
        Text(
          'الكل ${_stats.total} · فحص ${_stats.received + _stats.diagnosing} · إصلاح ${_stats.inProgress} · جاهز ${_stats.readyForPickup}',
        ),
      ],
      cards: [
        for (final row in _rows)
          MarketingActionCard(
            title: row.ticketNumber.isEmpty
                ? 'تذكرة ${row.id}'
                : row.ticketNumber,
            subtitle:
                '${row.customerName} · ${row.customerPhone} · ${row.brand} ${row.model} · ${maintenanceDeviceLabel(row.deviceType)} · ${maintenanceStatusLabel(row.status)} · ${maintenancePriorityLabel(row.priority)} · ${formatMoney(row.totalPrice)}',
            actions: [
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: () => _open(row),
                child: const Text('تفاصيل التذكرة'),
              ),
            ],
          ),
      ],
    );
  }
}
