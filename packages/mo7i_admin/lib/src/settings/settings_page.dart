import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';
import 'package:mo7i_sync/mo7i_sync.dart';

import '../theme/muqtaren_theme.dart';
import 'roles_page.dart';
import 'store_settings_page.dart';

/// Merchant settings: API base (dart-define), tenant/session, pending sync.
class SettingsPage extends StatefulWidget {
  const SettingsPage({
    super.key,
    required this.session,
    this.syncQueue,
    this.onLogout,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.extraSections = const [],
    this.storeSettings,
    this.rbac,
  });

  final SanctumSession session;
  final SyncQueueManager? syncQueue;
  final VoidCallback? onLogout;
  final String apiBaseUrl;
  final List<Widget> extraSections;
  final StoreSettingsApi? storeSettings;
  final RbacApi? rbac;

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  SyncQueueStats? _stats;
  bool _loadingStats = false;

  @override
  void initState() {
    super.initState();
    _refreshStats();
  }

  Future<void> _refreshStats() async {
    final queue = widget.syncQueue;
    if (queue == null) {
      setState(() => _stats = null);
      return;
    }
    setState(() => _loadingStats = true);
    try {
      final stats = await queue.getStats();
      if (!mounted) return;
      setState(() {
        _stats = stats;
        _loadingStats = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _stats = null;
        _loadingStats = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: ListView(
        children: [
          Text(
            'الإعدادات',
            style: Theme.of(context).textTheme.headlineSmall
                ?.copyWith(color: MqColors.pine, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 16),
          Text(
            'الاتصال',
            style: Theme.of(context).textTheme.titleMedium
                ?.copyWith(fontWeight: FontWeight.w700, color: MqColors.pine),
          ),
          const SizedBox(height: 8),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.link_outlined, color: MqColors.pine),
            title: const Text('عنوان واجهة البرمجة (API)'),
            subtitle: Text(widget.apiBaseUrl),
          ),
          Text(
            'يُضبط عبر --dart-define=MO7I_API_BASE=… عند البناء/التشغيل.',
            style: Theme.of(context).textTheme.bodySmall
                ?.copyWith(color: MqColors.steel),
          ),
          const SizedBox(height: 20),
          Text(
            'المستأجر والجلسة',
            style: Theme.of(context).textTheme.titleMedium
                ?.copyWith(fontWeight: FontWeight.w700, color: MqColors.pine),
          ),
          const SizedBox(height: 8),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(
              Icons.storefront_outlined,
              color: MqColors.pine,
            ),
            title: const Text('معرّف المستأجر'),
            subtitle: Text('#${widget.session.tenantId}'),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.person_outline, color: MqColors.pine),
            title: Text(widget.session.userName),
            subtitle: Text(widget.session.userEmail),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              Expanded(
                child: Text(
                  'المزامنة غير المتصلة',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: MqColors.pine,
                  ),
                ),
              ),
              IconButton(
                tooltip: 'تحديث',
                onPressed: _refreshStats,
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
          if (widget.syncQueue == null)
            Text(
              'مدير قائمة المزامنة غير موصول بهذه الشاشة.',
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: MqColors.steel),
            )
          else if (_loadingStats)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 12),
              child: LinearProgressIndicator(),
            )
          else ...[
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(
                Icons.cloud_queue_outlined,
                color: MqColors.pine,
              ),
              title: const Text('أحداث بانتظار المزامنة'),
              subtitle: Text('${_stats?.pending ?? 0}'),
            ),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.sync_outlined, color: MqColors.pine),
              title: const Text('قيد الإرسال / فاشل / إجمالي'),
              subtitle: Text(
                '${_stats?.inFlight ?? 0} / ${_stats?.failed ?? 0} / ${_stats?.total ?? 0}',
              ),
            ),
          ],
          const SizedBox(height: 20),
          Text(
            'المتجر',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w700,
              color: mqHeading(context),
            ),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.store_outlined, color: MqColors.pine),
            title: const Text('إعدادات المتجر والاشتراك'),
            subtitle: const Text('الاسم، الضريبة، العملة، وتغيير الباقة'),
            trailing: const Icon(Icons.chevron_left),
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => StoreSettingsPage(
                    session: widget.session,
                    api: widget.storeSettings,
                    apiBaseUrl: widget.apiBaseUrl,
                  ),
                ),
              );
            },
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(
              Icons.admin_panel_settings_outlined,
              color: MqColors.pine,
            ),
            title: const Text('الأدوار والصلاحيات'),
            subtitle: const Text('أدوار المتجر ومصفوفة الإجراءات'),
            trailing: const Icon(Icons.chevron_left),
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => RolesPage(
                    session: widget.session,
                    api: widget.rbac,
                    apiBaseUrl: widget.apiBaseUrl,
                  ),
                ),
              );
            },
          ),
          for (final section in widget.extraSections) ...[
            const SizedBox(height: 24),
            section,
          ],
          if (widget.onLogout != null) ...[
            const SizedBox(height: 32),
            OutlinedButton.icon(
              onPressed: widget.onLogout,
              icon: const Icon(Icons.logout),
              label: const Text('تسجيل الخروج'),
            ),
          ],
        ],
      ),
    );
  }
}
