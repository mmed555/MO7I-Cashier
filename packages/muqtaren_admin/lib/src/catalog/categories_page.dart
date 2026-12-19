import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../theme/muqtaren_theme.dart';
import 'admin_format.dart';
import 'admin_state_pane.dart';

/// Product categories: list, create, rename, and delete.
class CategoriesPage extends StatefulWidget {
  const CategoriesPage({super.key, required this.admin});

  final ProductAdminApi admin;

  @override
  State<CategoriesPage> createState() => _CategoriesPageState();
}

class _CategoriesPageState extends State<CategoriesPage> {
  List<ProductCategory> _categories = [];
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
      final categories = await widget.admin.categories();
      if (!mounted) return;
      setState(() {
        _categories = categories;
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

  Future<void> _edit({ProductCategory? existing}) async {
    final name = TextEditingController(text: existing?.name ?? '');
    final code = TextEditingController(text: existing?.code ?? '');
    var active = existing?.isActive ?? true;
    final saved = await showRtlDialog<bool>(
      context,
      (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(existing == null ? 'تصنيف جديد' : 'تعديل التصنيف'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: name,
                decoration: const InputDecoration(labelText: 'اسم التصنيف'),
                autofocus: true,
              ),
              const SizedBox(height: 12),
              TextField(
                controller: code,
                decoration: const InputDecoration(labelText: 'الرمز'),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('نشط'),
                value: active,
                onChanged: (value) => setLocal(() => active = value),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('حفظ')),
          ],
        ),
      ),
    );
    final nextName = name.text.trim();
    final nextCode = code.text.trim();
    name.dispose();
    code.dispose();
    if (saved != true || !mounted) return;
    if (nextName.isEmpty) {
      showAdminMessage(context, 'اسم التصنيف مطلوب');
      return;
    }
    try {
      if (existing == null) {
        await widget.admin.createCategory(
          name: nextName,
          code: nextCode.isEmpty ? null : nextCode,
          isActive: active,
        );
      } else {
        await widget.admin.updateCategory(
          existing.id,
          name: nextName,
          code: nextCode,
          isActive: active,
        );
      }
      await _load();
    } catch (error) {
      if (!mounted) return;
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  Future<void> _delete(ProductCategory category) async {
    final confirmed = await showRtlDialog<bool>(
      context,
      (ctx) => AlertDialog(
        title: const Text('حذف التصنيف'),
        content: Text('سيُفك ارتباط الأصناف عن «${category.name}» ثم يُحذف التصنيف.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('حذف')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await widget.admin.deleteCategory(category.id);
      await _load();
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
                  'التصنيفات',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: mqHeading(context),
                        fontWeight: FontWeight.w800,
                      ),
                ),
              ),
              FilledButton.icon(
                onPressed: () => _edit(),
                icon: const Icon(Icons.add),
                label: const Text('تصنيف جديد'),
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
        icon: failure.offline ? Icons.wifi_off_outlined : Icons.error_outline,
        title: failure.forbidden ? 'غير مصرح' : 'تعذر تحميل التصنيفات',
        subtitle: failure.message,
        actionLabel: 'إعادة المحاولة',
        onAction: _load,
      );
    }
    if (_categories.isEmpty) {
      return const AdminStatePane(
        icon: Icons.category_outlined,
        title: 'لا توجد تصنيفات',
        subtitle: 'أضف تصنيفاً ليظهر في نموذج الصنف.',
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        itemCount: _categories.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, index) {
          final category = _categories[index];
          return ListTile(
            title: Text(category.name),
            subtitle: Text(
              [
                if (category.code != null && category.code!.isNotEmpty) category.code!,
                '${category.productsCount} صنف',
                category.isActive ? 'نشط' : 'موقوف',
              ].join(' · '),
            ),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  tooltip: 'تعديل',
                  onPressed: () => _edit(existing: category),
                  icon: const Icon(Icons.edit_outlined),
                ),
                IconButton(
                  tooltip: 'حذف',
                  onPressed: () => _delete(category),
                  icon: const Icon(Icons.delete_outline),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
