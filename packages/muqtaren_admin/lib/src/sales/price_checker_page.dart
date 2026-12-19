import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../theme/muqtaren_theme.dart';

class PriceCheckerPage extends StatefulWidget {
  const PriceCheckerPage({super.key, required this.api});

  final SalesOpsApi api;

  @override
  State<PriceCheckerPage> createState() => _PriceCheckerPageState();
}

class _PriceCheckerPageState extends State<PriceCheckerPage> {
  final _barcode = TextEditingController();
  PriceCheckResult? _result;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _barcode.dispose();
    super.dispose();
  }

  Future<void> _check() async {
    final code = _barcode.text.trim();
    if (code.isEmpty) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await widget.api.priceCheck(code);
      if (!mounted) return;
      setState(() {
        _result = result;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _result = null;
        _loading = false;
        _error = explainAdminError(error).message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'فحص الأسعار',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: mqHeading(context),
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _barcode,
                  decoration: const InputDecoration(
                    labelText: 'باركود أو اسم الصنف',
                  ),
                  onSubmitted: (_) => _check(),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _loading ? null : _check,
                child: const Text('فحص'),
              ),
            ],
          ),
          const SizedBox(height: 24),
          if (_loading) const LinearProgressIndicator(),
          if (_error != null)
            Text(_error!, style: const TextStyle(color: MqColors.pine)),
          if (result != null)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      result.name,
                      style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                            color: mqHeading(context),
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    const SizedBox(height: 8),
                    Text(formatMoney(result.price)),
                    Text('الوحدة: ${result.unit}'),
                    Text('المخزون: ${formatQty(result.stock)}'),
                    if (result.barcode.isNotEmpty) Text('الباركود: ${result.barcode}'),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
