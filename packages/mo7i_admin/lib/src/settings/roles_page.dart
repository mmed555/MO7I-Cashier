import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import '../catalog/admin_format.dart';
import '../catalog/admin_state_pane.dart';
import '../theme/muqtaren_theme.dart';

class RolesPage extends StatefulWidget {
  const RolesPage({
    super.key,
    required this.session,
    this.api,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
  });

  final SanctumSession session;
  final RbacApi? api;
  final String apiBaseUrl;

  @override
  State<RolesPage> createState() => _RolesPageState();
}

class _RolesPageState extends State<RolesPage> {
  late final RbacApi _api;
  List<RbacRole> _roles = [];
  bool _loading = true;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _api =
        widget.api ??
        RbacClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final roles = await _api.roles();
      if (!mounted) return;
      setState(() {
        _roles = roles;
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

  Future<void> _create() async {
    final nameAr = TextEditingController();
    final nameEn = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          title: const Text('دور جديد'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: nameAr,
                decoration: const InputDecoration(labelText: 'الاسم بالعربية'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: nameEn,
                decoration: const InputDecoration(
                  labelText: 'الاسم بالإنجليزية',
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('إلغاء'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('إنشاء'),
            ),
          ],
        ),
      ),
    );
    final draft = RoleDraft(nameAr: nameAr.text, nameEn: nameEn.text);
    nameAr.dispose();
    nameEn.dispose();
    if (saved != true || !mounted) return;
    if (draft.nameAr.isEmpty || draft.nameEn.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('الاسم العربي والإنجليزي مطلوبان')),
      );
      return;
    }
    try {
      await _api.createRole(draft);
      if (!mounted) return;
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
  }

  Future<void> _delete(RbacRole role) async {
    try {
      await _api.deleteRole(role.id);
      if (!mounted) return;
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: const Text('الأدوار والصلاحيات')),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: _create,
          icon: const Icon(Icons.add),
          label: const Text('دور'),
        ),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _failure != null && _roles.isEmpty
            ? AdminStatePane(
                icon: Icons.error_outline,
                title: 'تعذر تحميل الأدوار',
                subtitle: _failure!.message,
                actionLabel: 'إعادة المحاولة',
                onAction: _load,
              )
            : ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount: _roles.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (context, index) {
                  final role = _roles[index];
                  return ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(role.nameAr),
                    subtitle: Text(
                      '${role.nameEn} · ${role.permissionsCount}/${role.totalActions}',
                    ),
                    trailing: role.isSystem
                        ? const Chip(label: Text('نظام'))
                        : IconButton(
                            tooltip: 'حذف',
                            onPressed: () => _delete(role),
                            icon: const Icon(Icons.delete_outline),
                          ),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) =>
                              RolePermissionsPage(api: _api, role: role),
                        ),
                      );
                    },
                  );
                },
              ),
      ),
    );
  }
}

class RolePermissionsPage extends StatefulWidget {
  const RolePermissionsPage({super.key, required this.api, required this.role});

  final RbacApi api;
  final RbacRole role;

  @override
  State<RolePermissionsPage> createState() => _RolePermissionsPageState();
}

class _RolePermissionsPageState extends State<RolePermissionsPage> {
  List<RbacPermission> _permissions = [];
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
      final permissions = await widget.api.permissions(widget.role.id);
      if (!mounted) return;
      setState(() {
        _permissions = List<RbacPermission>.of(permissions);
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

  Future<void> _toggle(int index, bool value) async {
    final current = _permissions[index];
    setState(() {
      _permissions[index] = current.copyWith(isAllowed: value);
    });
    try {
      await widget.api.toggle(
        roleId: widget.role.id,
        actionCode: current.actionCode,
        isAllowed: value,
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _permissions[index] = current);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(explainAdminError(error).message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: Text(widget.role.nameAr)),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _failure != null && _permissions.isEmpty
            ? AdminStatePane(
                icon: Icons.error_outline,
                title: 'تعذر تحميل الصلاحيات',
                subtitle: _failure!.message,
                actionLabel: 'إعادة المحاولة',
                onAction: _load,
              )
            : ListView.builder(
                padding: const EdgeInsets.all(8),
                itemCount: _permissions.length,
                itemBuilder: (context, index) {
                  final permission = _permissions[index];
                  final showCategory =
                      index == 0 ||
                      _permissions[index - 1].categoryAr !=
                          permission.categoryAr;
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (showCategory)
                        Padding(
                          padding: const EdgeInsetsDirectional.only(
                            start: 8,
                            top: 12,
                            bottom: 4,
                          ),
                          child: Text(
                            permission.categoryAr,
                            style: Theme.of(context).textTheme.titleSmall
                                ?.copyWith(
                                  color: mqHeading(context),
                                  fontWeight: FontWeight.w700,
                                ),
                          ),
                        ),
                      SwitchListTile(
                        title: Text(permission.actionNameAr),
                        subtitle: permission.description == null
                            ? null
                            : Text(permission.description!),
                        value: permission.isAllowed,
                        onChanged: (value) => _toggle(index, value),
                      ),
                    ],
                  );
                },
              ),
      ),
    );
  }
}
