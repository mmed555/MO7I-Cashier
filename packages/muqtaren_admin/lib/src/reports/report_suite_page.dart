import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class ReportSuitePage extends StatefulWidget {
  const ReportSuitePage({
    super.key,
    required this.api,
    required this.suiteKey,
    required this.title,
  });

  final ReportsSuiteApi api;
  final String suiteKey;
  final String title;

  @override
  State<ReportSuitePage> createState() => _ReportSuitePageState();
}

class _ReportSuitePageState extends State<ReportSuitePage> {
  final _from = TextEditingController();
  final _to = TextEditingController();
  ReportSuiteView? _view;
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    final start = DateTime(now.year, now.month, 1);
    _from.text = _iso(start);
    _to.text = _iso(now);
    _load();
  }

  @override
  void dispose() {
    _from.dispose();
    _to.dispose();
    super.dispose();
  }

  String _iso(DateTime date) {
    return '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final view = await widget.api.suite(
        widget.suiteKey,
        fromDate: _from.text.trim(),
        toDate: _to.text.trim(),
      );
      if (!mounted) return;
      setState(() {
        _view = view;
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

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: Text(widget.title)),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _failure != null && _view == null
            ? AdminStatePane(
                icon: _failure!.offline
                    ? Icons.wifi_off_outlined
                    : Icons.error_outline,
                title: _failure!.forbidden ? 'غير مصرح' : 'تعذر تحميل التقرير',
                subtitle: _failure!.message,
                actionLabel: 'إعادة المحاولة',
                onAction: _load,
              )
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  TextField(
                    controller: _from,
                    decoration: const InputDecoration(labelText: 'من تاريخ'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _to,
                    decoration: const InputDecoration(labelText: 'إلى تاريخ'),
                  ),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: _load,
                    child: const Text('تحديث التقرير'),
                  ),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final metric
                          in (_view?.metrics ?? const <ReportMetric>[]).take(
                            24,
                          ))
                        Chip(
                          label: Text('${metric.label}: ${metric.value}'),
                          backgroundColor: MqColors.gold.withValues(
                            alpha: 0.35,
                          ),
                        ),
                    ],
                  ),
                  if ((_view?.metrics ?? const []).isEmpty &&
                      (_view?.tables ?? const []).isEmpty)
                    const Padding(
                      padding: EdgeInsets.only(top: 16),
                      child: Text('لا أرقام في هذه الفترة.'),
                    ),
                  for (final table
                      in _view?.tables ?? const <ReportTable>[]) ...[
                    const SizedBox(height: 16),
                    Text(
                      table.title,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    for (final row in table.rows)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(row.title),
                        subtitle: row.detail.isEmpty ? null : Text(row.detail),
                      ),
                  ],
                ],
              ),
      ),
    );
  }
}
