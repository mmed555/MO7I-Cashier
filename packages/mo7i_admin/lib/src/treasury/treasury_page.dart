import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../theme/muqtaren_theme.dart';

/// Treasury overview: liquidity summary + safes list.
class TreasuryPage extends StatefulWidget {
  const TreasuryPage({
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
  final TreasuryApi? client;

  @override
  State<TreasuryPage> createState() => _TreasuryPageState();
}

class _TreasuryPageState extends State<TreasuryPage> {
  late final TreasuryApi _client;

  TreasurySummary _summary = const TreasurySummary();
  List<TreasurySafe> _safes = [];
  bool _loading = true;
  String? _error;
  bool _offline = false;
  bool _forbidden = false;

  @override
  void initState() {
    super.initState();
    _client = widget.client ??
        TreasuryClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _offline = false;
      _forbidden = false;
    });
    try {
      final dashboard = await _client.dashboard();
      if (!mounted) return;
      setState(() {
        _summary = dashboard.summary;
        _safes = dashboard.safes;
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
      // Fallback to safes-only if dashboard is forbidden/unavailable.
      if (e.isUnauthorized || e.isNotFound || e.statusCode >= 500) {
        try {
          final safesResult = await _client.listSafes();
          if (!mounted) return;
          setState(() {
            _safes = safesResult.safes;
            _summary = TreasurySummary(
              totalLiquidity: safesResult.safes.fold<double>(
                0,
                (sum, s) => sum + s.currentBalance,
              ),
            );
            _loading = false;
            _forbidden = false;
            _error = null;
          });
          return;
        } on Mo7iApiException catch (inner) {
          if (!mounted) return;
          setState(() {
            _loading = false;
            _forbidden = inner.isUnauthorized;
            _error = inner.isUnauthorized
                ? 'مسار الخزينة يتطلب صلاحية مناسبة للمستأجر.'
                : inner.message;
          });
          return;
        } catch (_) {
          // Fall through to outer error handling.
        }
      }
      if (!mounted) return;
      setState(() {
        _loading = false;
        _forbidden = e.isUnauthorized;
        _error = e.isUnauthorized
            ? 'مسار الخزينة يتطلب صلاحية مناسبة للمستأجر.'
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

  String _typeLabel(String type) {
    switch (type) {
      case 'pos_drawer':
        return 'درج كاشير';
      case 'main_safe':
        return 'خزنة رئيسية';
      case 'bank_account':
        return 'حساب بنكي';
      case 'digital_wallet':
        return 'محفظة رقمية';
      case 'petty_cash':
        return 'نثرية';
      case 'transit':
        return 'تحت التحصيل';
      default:
        return type;
    }
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'active':
        return 'نشط';
      case 'suspended':
        return 'موقوف';
      case 'under_audit':
        return 'قيد المراجعة';
      case 'closed':
        return 'مغلق';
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
            'الخزينة',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            'نظرة عامة على السيولة والخزائن',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: MqColors.steel,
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
      return _StatePane(
        icon: _forbidden
            ? Icons.lock_outline
            : _offline
                ? Icons.wifi_off_outlined
                : Icons.error_outline,
        title: _forbidden
            ? 'غير مصرح'
            : _offline
                ? 'غير متصل'
                : 'تعذر تحميل الخزينة',
        subtitle: _offline
            ? 'تحقق من الاتصال بالخادم ثم أعد المحاولة.'
            : _error!,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        children: [
          _SummaryCard(
            title: 'إجمالي السيولة',
            value: _summary.totalLiquidity,
            emphasize: true,
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _MiniStat(
                label: 'أدراج',
                value: _summary.cashInDrawers,
              ),
              _MiniStat(
                label: 'خزائن',
                value: _summary.cashInVaults,
              ),
              _MiniStat(
                label: 'بنوك',
                value: _summary.bankBalances,
              ),
              _MiniStat(
                label: 'محافظ',
                value: _summary.walletBalances,
              ),
              _MiniStat(
                label: 'مصروفات اليوم',
                value: _summary.todayExpenses,
              ),
              Chip(
                label: Text(
                  'تحويلات معلّقة: ${_summary.pendingTransfersCount}',
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Text(
            'الخزائن',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
          ),
          const SizedBox(height: 8),
          if (_safes.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 32),
              child: Center(
                child: Text('لا توجد خزائن مسجّلة لهذا المستأجر.'),
              ),
            )
          else
            for (final safe in _safes)
              Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: ListTile(
                  leading: CircleAvatar(
                    backgroundColor: MqColors.pine.withValues(alpha: 0.1),
                    child: const Icon(
                      Icons.account_balance_wallet_outlined,
                      color: MqColors.pine,
                    ),
                  ),
                  title: Text(safe.displayName),
                  subtitle: Text(
                    [
                      safe.code,
                      _typeLabel(safe.type),
                      _statusLabel(safe.status),
                      if (safe.custodianName != null) safe.custodianName!,
                    ].join(' · '),
                  ),
                  trailing: Text(
                    '${safe.currentBalance.toStringAsFixed(2)} ج.م',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
        ],
      ),
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({
    required this.title,
    required this.value,
    this.emphasize = false,
  });

  final String title;
  final double value;
  final bool emphasize;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: MqColors.pine.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: MqColors.steel,
                ),
          ),
          const SizedBox(height: 4),
          Text(
            '${value.toStringAsFixed(2)} ج.م',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: MqColors.pine,
                  fontWeight: FontWeight.w800,
                  fontSize: emphasize ? 28 : null,
                ),
          ),
        ],
      ),
    );
  }
}

class _MiniStat extends StatelessWidget {
  const _MiniStat({required this.label, required this.value});

  final String label;
  final double value;

  @override
  Widget build(BuildContext context) {
    return Chip(
      label: Text('$label: ${value.toStringAsFixed(0)}'),
    );
  }
}

class _StatePane extends StatelessWidget {
  const _StatePane({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.actionLabel,
    required this.onAction,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 48, color: MqColors.steel),
              const SizedBox(height: 16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      color: MqColors.pine,
                      fontWeight: FontWeight.w700,
                    ),
              ),
              const SizedBox(height: 8),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: MqColors.steel,
                    ),
              ),
              const SizedBox(height: 20),
              FilledButton(onPressed: onAction, child: Text(actionLabel)),
            ],
          ),
        ),
      ),
    );
  }
}
