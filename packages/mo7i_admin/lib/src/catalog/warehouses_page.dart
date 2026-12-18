import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Inventory warehouses overview from `GET /api/inventory/warehouses`.
class WarehousesPage extends StatefulWidget {
  const WarehousesPage({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.client,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final CatalogWarehousesApi? client;

  @override
  State<WarehousesPage> createState() => _WarehousesPageState();
}

class _WarehousesPageState extends State<WarehousesPage> {
  late final CatalogWarehousesApi _client;
  final _search = TextEditingController();
  Timer? _debounce;

  List<CatalogWarehouse> _warehouses = [];
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        CatalogWarehousesClient.fromSession(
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
      _forbidden = false;
    });
    try {
      final result = await _client.list(search: query);
      if (!mounted) return;
      setState(() {
        _warehouses = result.warehouses;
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
        _forbidden = e.isUnauthorized;
        _error = e.isUnauthorized
            ? 'مسار المخازن يتطلب صلاحية مدير المتجر (store_manager).'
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

  String _statusLabel(String status) {
    switch (status) {
      case 'active':
        return 'نشط';
      case 'suspended':
        return 'موقوف';
      case 'archived':
        return 'مؤرشف';
      default:
        return status;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'المخازن',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            'نظرة عامة على مخازن المستأجر والمخزون الإجمالي',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: MqColors.steel,
                ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'بحث بالاسم أو الرمز أو العنوان…',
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
      return Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  _offline
                      ? Icons.wifi_off_outlined
                      : _forbidden
                          ? Icons.lock_outline
                          : Icons.error_outline,
                  size: 48,
                  color: MqColors.steel,
                ),
                const SizedBox(height: 16),
                Text(
                  _offline
                      ? 'غير متصل'
                      : _forbidden
                          ? 'غير مصرح'
                          : 'تعذر تحميل المخازن',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        color: MqColors.pine,
                        fontWeight: FontWeight.w700,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  _error!,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: MqColors.steel,
                      ),
                ),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: () => _load(_search.text),
                  child: const Text('إعادة المحاولة'),
                ),
              ],
            ),
          ),
        ),
      );
    }
    if (_warehouses.isEmpty) {
      return Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.warehouse_outlined, size: 48, color: MqColors.steel),
                const SizedBox(height: 16),
                Text(
                  'لا توجد مخازن',
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        color: MqColors.pine,
                        fontWeight: FontWeight.w700,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  _search.text.trim().isEmpty
                      ? 'لم يُنشأ أي مخزن لهذا المستأجر بعد.'
                      : 'لا نتائج مطابقة لـ «${_search.text.trim()}».',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: MqColors.steel,
                      ),
                ),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: () => _load(_search.text),
                  child: const Text('تحديث'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _load(_search.text),
      child: ListView.separated(
        itemCount: _warehouses.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final warehouse = _warehouses[index];
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: MqColors.emerald.withValues(alpha: 0.15),
              child: const Icon(Icons.warehouse_outlined, color: MqColors.pine),
            ),
            title: Text(warehouse.name),
            subtitle: Text(
              [
                if (warehouse.code != null && warehouse.code!.isNotEmpty)
                  warehouse.code!,
                _statusLabel(warehouse.status),
                if (warehouse.address != null && warehouse.address!.isNotEmpty)
                  warehouse.address!,
              ].join(' · '),
            ),
            trailing: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  '${warehouse.totalStock.toStringAsFixed(warehouse.totalStock % 1 == 0 ? 0 : 2)} وحدة',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(
                  '${warehouse.inventoryCount} صنف',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: MqColors.steel,
                      ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
