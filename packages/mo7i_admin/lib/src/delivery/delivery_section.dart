import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/admin_format.dart';
import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';

String deliveryStatusLabel(String status) {
  return switch (status) {
    'pending' => 'بانتظار',
    'dispatched' => 'مُوجّه',
    'in_transit' => 'في الطريق',
    'delivered' => 'تم التسليم',
    'failed' => 'فشل',
    'returned' => 'مرتجع',
    'cancelled' => 'ملغى',
    'available' => 'متاح',
    'on_delivery' => 'في توصيل',
    'busy' => 'مشغول',
    'offline' => 'غير متصل',
    _ => status,
  };
}

class DeliverySection extends StatefulWidget {
  const DeliverySection({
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
  final DeliveryApi? api;

  @override
  State<DeliverySection> createState() => _DeliverySectionState();
}

class _DeliverySectionState extends State<DeliverySection> {
  late final DeliveryApi _api;

  @override
  void initState() {
    super.initState();
    _api = widget.api ??
        DeliveryClient.fromSession(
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
        length: 3,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'لوحة التوجيه'),
                Tab(text: 'المناديب'),
                Tab(text: 'التسويات'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  _DeliveryBoard(api: _api),
                  _AgentsPage(api: _api),
                  _SettlementsPage(api: _api),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DeliveryBoard extends StatefulWidget {
  const _DeliveryBoard({required this.api});
  final DeliveryApi api;

  @override
  State<_DeliveryBoard> createState() => _DeliveryBoardState();
}

class _DeliveryBoardState extends State<_DeliveryBoard> {
  DeliveryStats _stats = const DeliveryStats();
  List<DeliveryOrderRecord> _orders = [];
  List<DeliveryAgentRecord> _agents = [];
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
      final stats = await widget.api.stats();
      final orders = await widget.api.orders();
      final agents = await widget.api.agents();
      if (!mounted) return;
      setState(() {
        _stats = stats;
        _orders = orders;
        _agents = agents;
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

  Future<void> _assign(DeliveryOrderRecord order) async {
    if (_agents.isEmpty) {
      showAdminMessage(context, 'أضف مندوباً قبل التوجيه');
      return;
    }
    final agentId = await showRtlDialog<int>(
      context,
      (ctx) => SimpleDialog(
        title: const Text('اختر المندوب'),
        children: [
          for (final agent in _agents)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(ctx, agent.id),
              child: Text('${agent.name} · ${deliveryStatusLabel(agent.status)}'),
            ),
        ],
      ),
    );
    if (agentId == null) return;
    if (!mounted) return;
    await submitFinance(context, () async {
      await widget.api.assignOrder(order.id, agentId);
      await _load();
    }, 'تم توجيه الطلب');
  }

  Future<void> _advance(DeliveryOrderRecord order) async {
    final next = switch (order.status) {
      'dispatched' => 'in_transit',
      'in_transit' => 'delivered',
      _ => null,
    };
    if (next == null) return;
    await submitFinance(context, () async {
      await widget.api.updateOrderStatus(order.id, next);
      await _load();
    }, 'تم تحديث حالة التوصيل');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Text(
            'بانتظار ${_stats.pendingOrders} · موجّه ${_stats.dispatchedOrders} · طريق ${_stats.inTransitOrders} · سُلّم اليوم ${_stats.deliveredToday}',
            style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w700),
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _orders.isEmpty,
            emptyTitle: 'لا أوامر توصيل',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _orders.length,
              itemBuilder: (context, index) {
                final order = _orders[index];
                return Card(
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          order.number,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${order.customerName ?? 'عميل'} · ${deliveryStatusLabel(order.status)}'
                          '${order.agentName == null || order.agentName!.isEmpty ? '' : ' · ${order.agentName}'}',
                        ),
                        const SizedBox(height: 8),
                        Text(formatMoney(order.totalToCollect)),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            if (order.status == 'pending' || order.status == 'dispatched')
                              FilledButton(
                                onPressed: () => _assign(order),
                                child: const Text('توجيه'),
                              ),
                            if (order.status == 'dispatched' || order.status == 'in_transit')
                              OutlinedButton(
                                onPressed: () => _advance(order),
                                child: const Text('التالي'),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _AgentsPage extends StatefulWidget {
  const _AgentsPage({required this.api});
  final DeliveryApi api;

  @override
  State<_AgentsPage> createState() => _AgentsPageState();
}

class _AgentsPageState extends State<_AgentsPage> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  String _vehicle = 'motorcycle';
  List<DeliveryAgentRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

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
      final rows = await widget.api.agents();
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
    if (_name.text.trim().isEmpty || _phone.text.trim().isEmpty) {
      showAdminMessage(context, 'الاسم والهاتف مطلوبان');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.storeAgent(
        name: _name.text,
        phone: _phone.text,
        vehicleType: _vehicle,
      );
      _name.clear();
      _phone.clear();
      await _load();
    }, 'تم تسجيل المندوب');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SizedBox(
                width: 160,
                child: TextField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'الاسم'),
                ),
              ),
              SizedBox(
                width: 140,
                child: TextField(
                  controller: _phone,
                  decoration: const InputDecoration(labelText: 'الهاتف'),
                ),
              ),
              SizedBox(
                width: 140,
                child: DropdownButtonFormField<String>(
                  initialValue: _vehicle,
                  items: const [
                    DropdownMenuItem(value: 'motorcycle', child: Text('دراجة')),
                    DropdownMenuItem(value: 'car', child: Text('سيارة')),
                    DropdownMenuItem(value: 'bicycle', child: Text('عجلة')),
                    DropdownMenuItem(value: 'van', child: Text('فان')),
                  ],
                  onChanged: (value) {
                    if (value != null) setState(() => _vehicle = value);
                  },
                ),
              ),
              FilledButton(onPressed: _save, child: const Text('إضافة')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا مناديب',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.name,
                  subtitle: '${row.phone} · ${deliveryStatusLabel(row.status)}',
                  trailing: formatMoney(row.cashBalance),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _SettlementsPage extends StatefulWidget {
  const _SettlementsPage({required this.api});
  final DeliveryApi api;

  @override
  State<_SettlementsPage> createState() => _SettlementsPageState();
}

class _SettlementsPageState extends State<_SettlementsPage> {
  final _agentId = TextEditingController();
  final _safeId = TextEditingController();
  final _amount = TextEditingController();
  List<CourierSettlementRecord> _rows = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _agentId.dispose();
    _safeId.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final rows = await widget.api.settlements();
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

  Future<void> _settle() async {
    final agentId = int.tryParse(_agentId.text.trim());
    final safeId = int.tryParse(_safeId.text.trim());
    final amount = double.tryParse(_amount.text.trim());
    if (agentId == null || safeId == null || amount == null) {
      showAdminMessage(context, 'أدخل المندوب والخزينة والمبلغ');
      return;
    }
    await submitFinance(context, () async {
      await widget.api.settleCash(agentId: agentId, safeId: safeId, amount: amount);
      await _load();
    }, 'تم توريد عهدة المندوب');
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 0),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SizedBox(
                width: 110,
                child: TextField(
                  controller: _agentId,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'مندوب'),
                ),
              ),
              SizedBox(
                width: 110,
                child: TextField(
                  controller: _safeId,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'خزينة'),
                ),
              ),
              SizedBox(
                width: 120,
                child: TextField(
                  controller: _amount,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'المبلغ'),
                ),
              ),
              FilledButton(onPressed: _settle, child: const Text('تسوية')),
            ],
          ),
        ),
        Expanded(
          child: FinanceLoadBody(
            loading: _loading,
            failure: _failure,
            empty: _rows.isEmpty,
            emptyTitle: 'لا تسويات',
            onRetry: _load,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _rows.length,
              itemBuilder: (context, index) {
                final row = _rows[index];
                return FinanceCard(
                  title: row.number,
                  subtitle: row.agentName?.isNotEmpty == true ? row.agentName! : 'مندوب',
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
