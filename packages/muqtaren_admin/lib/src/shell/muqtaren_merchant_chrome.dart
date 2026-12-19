import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/muqtaren_brand_widgets.dart';
import '../theme/muqtaren_theme.dart';

/// Navigation module descriptor shared across desktop sidebar and mobile drawer.
class MqNavModule {
  const MqNavModule({
    required this.label,
    required this.icon,
    this.activeIcon,
    this.group = '',
  });

  final String label;
  final IconData icon;
  final IconData? activeIcon;
  final String group;
}

/// Top-level dual-mode option shown in the shell switcher.
class MqModeOption {
  const MqModeOption({
    required this.id,
    required this.label,
    required this.icon,
  });

  final String id;
  final String label;
  final IconData icon;
}

/// Unified responsive RTL merchant shell matching web `/admin`:
/// - Wide (>= 960px): collapsible light right sidebar + clean 64px white top bar + F1 shortcut.
/// - Compact (< 960px): clean white top bar + full branded RTL Drawer + thumb-friendly bottom NavigationBar.
class MuqtarenMerchantChrome extends StatefulWidget {
  const MuqtarenMerchantChrome({
    super.key,
    required this.platformLabel,
    required this.userName,
    required this.tenantId,
    required this.modes,
    required this.selectedModeId,
    required this.onModeChanged,
    required this.modules,
    required this.selectedIndex,
    required this.onSelectIndex,
    required this.onLogout,
    required this.body,
    this.online = true,
    this.syncAction,
    this.onQuickPos,
    this.quickPosLabel = 'شاشة الكاشير السريع',
    this.bottomNavIndices,
  });

  final String platformLabel;
  final String userName;
  final int tenantId;
  final List<MqModeOption> modes;
  final String selectedModeId;
  final ValueChanged<String> onModeChanged;
  final List<MqNavModule> modules;
  final int selectedIndex;
  final ValueChanged<int> onSelectIndex;
  final VoidCallback onLogout;
  final Widget body;
  final bool online;
  final Widget? syncAction;
  final VoidCallback? onQuickPos;
  final String quickPosLabel;

  /// Optional indices from [modules] pinned in the mobile bottom NavigationBar
  /// (max 4; a 5th "المزيد" item always opens the full Drawer).
  final List<int>? bottomNavIndices;

  @override
  State<MuqtarenMerchantChrome> createState() => _MuqtarenMerchantChromeState();
}

class _MuqtarenMerchantChromeState extends State<MuqtarenMerchantChrome> {
  final _scaffoldKey = GlobalKey<ScaffoldState>();
  final _searchController = TextEditingController();
  bool _collapsed = false;
  String _query = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _toggleCollapse() => setState(() => _collapsed = !_collapsed);

  void _openDrawer() => _scaffoldKey.currentState?.openDrawer();

  @override
  Widget build(BuildContext context) {
    final safeIndex =
        widget.selectedIndex.clamp(0, widget.modules.length - 1);
    final selectedModule = widget.modules[safeIndex];

    Widget content = LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 960;
        if (wide) {
          return _buildDesktopLayout(context, safeIndex, selectedModule);
        }
        return _buildMobileLayout(context, safeIndex, selectedModule);
      },
    );

    if (widget.onQuickPos != null) {
      content = CallbackShortcuts(
        bindings: {
          const SingleActivator(LogicalKeyboardKey.f1): widget.onQuickPos!,
        },
        child: Focus(
          autofocus: true,
          child: content,
        ),
      );
    }

    return Directionality(
      textDirection: TextDirection.rtl,
      child: content,
    );
  }

  Widget _buildDesktopLayout(
    BuildContext context,
    int safeIndex,
    MqNavModule selectedModule,
  ) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final canvasBg = dark ? MqColors.obsidian : MqColors.canvas;
    final headerBg = dark ? MqColors.surface : MqColors.card;
    final borderColor = dark ? MqColors.elevated : MqColors.border;

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: canvasBg,
      body: Row(
        children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            curve: Curves.easeOut,
            width: _collapsed ? 76 : 264,
            decoration: BoxDecoration(
              color: headerBg,
              border: Border(
                left: BorderSide(color: borderColor),
              ),
            ),
            child: _SidebarContent(
              collapsed: _collapsed,
              platformLabel: widget.platformLabel,
              userName: widget.userName,
              tenantId: widget.tenantId,
              modes: widget.modes,
              selectedModeId: widget.selectedModeId,
              onModeChanged: (id) {
                _searchController.clear();
                setState(() => _query = '');
                widget.onModeChanged(id);
              },
              modules: widget.modules,
              selectedIndex: safeIndex,
              onSelectIndex: widget.onSelectIndex,
              onLogout: widget.onLogout,
              searchController: _searchController,
              query: _query,
              onQueryChanged: (v) => setState(() => _query = v.trim()),
            ),
          ),
          Expanded(
            child: Column(
              children: [
                Container(
                  height: 64,
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  decoration: BoxDecoration(
                    color: headerBg,
                    border: Border(bottom: BorderSide(color: borderColor)),
                  ),
                  child: Row(
                    children: [
                      _HeaderIconButton(
                        tooltip: _collapsed ? 'توسيع القائمة' : 'طي القائمة',
                        icon: _collapsed
                            ? Icons.menu_open_rounded
                            : Icons.view_sidebar_outlined,
                        onPressed: _toggleCollapse,
                      ),
                      const SizedBox(width: 12),
                      Container(width: 1, height: 22, color: borderColor),
                      const SizedBox(width: 12),
                      MuqtarenStatusPill(
                        label: widget.online ? 'سحابي متصل' : 'غير متصل',
                        icon: widget.online
                            ? Icons.wifi_rounded
                            : Icons.wifi_off_rounded,
                        tone: widget.online ? MqTone.mint : MqTone.amber,
                        showLiveDot: widget.online,
                      ),
                      if (widget.syncAction != null) ...[
                        const SizedBox(width: 8),
                        widget.syncAction!,
                      ],
                      const Spacer(),
                      if (widget.onQuickPos != null)
                        _QuickPosGradientButton(
                          label: widget.quickPosLabel,
                          shortcut: 'F1',
                          onPressed: widget.onQuickPos!,
                        ),
                    ],
                  ),
                ),
                Expanded(child: widget.body),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMobileLayout(
    BuildContext context,
    int safeIndex,
    MqNavModule selectedModule,
  ) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final headerBg = dark ? MqColors.surface : MqColors.card;
    final borderColor = dark ? MqColors.elevated : MqColors.border;

    final pinned = widget.bottomNavIndices
            ?.where((i) => i >= 0 && i < widget.modules.length)
            .take(4)
            .toList() ??
        const <int>[];

    Widget? bottomBar;
    if (pinned.isNotEmpty) {
      final matched = pinned.indexOf(safeIndex);
      final currentNavIndex = matched >= 0 ? matched : pinned.length;
      bottomBar = Container(
        decoration: BoxDecoration(
          color: headerBg,
          border: Border(top: BorderSide(color: borderColor)),
        ),
        child: NavigationBar(
          selectedIndex: currentNavIndex,
          onDestinationSelected: (idx) {
            if (idx == pinned.length) {
              _openDrawer();
            } else {
              widget.onSelectIndex(pinned[idx]);
            }
          },
          destinations: [
            for (final i in pinned)
              NavigationDestination(
                icon: Icon(widget.modules[i].icon),
                selectedIcon: Icon(
                  widget.modules[i].activeIcon ?? widget.modules[i].icon,
                ),
                label: widget.modules[i].label,
              ),
            const NavigationDestination(
              icon: Icon(Icons.grid_view_outlined),
              selectedIcon: Icon(Icons.grid_view_rounded),
              label: 'المزيد',
            ),
          ],
        ),
      );
    }

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: dark ? MqColors.obsidian : MqColors.canvas,
      appBar: PreferredSize(
        preferredSize: const Size.fromHeight(60),
        child: Container(
          decoration: BoxDecoration(
            color: headerBg,
            border: Border(bottom: BorderSide(color: borderColor)),
          ),
          child: SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Row(
                children: [
                  _HeaderIconButton(
                    tooltip: 'القائمة',
                    icon: Icons.menu_rounded,
                    onPressed: _openDrawer,
                  ),
                  const SizedBox(width: 8),
                  const MuqtarenMark(size: 24),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      selectedModule.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                            color: mqHeading(context),
                          ),
                    ),
                  ),
                  if (widget.syncAction != null)
                    Flexible(flex: 0, child: widget.syncAction!),
                ],
              ),
            ),
          ),
        ),
      ),
      drawer: Drawer(
        backgroundColor: headerBg,
        surfaceTintColor: Colors.transparent,
        width: 288,
        child: SafeArea(
          child: _SidebarContent(
            collapsed: false,
            platformLabel: widget.platformLabel,
            userName: widget.userName,
            tenantId: widget.tenantId,
            modes: widget.modes,
            selectedModeId: widget.selectedModeId,
            onModeChanged: (id) {
              _searchController.clear();
              setState(() => _query = '');
              widget.onModeChanged(id);
            },
            modules: widget.modules,
            selectedIndex: safeIndex,
            onSelectIndex: (i) {
              Navigator.of(context).pop();
              widget.onSelectIndex(i);
            },
            onLogout: () {
              Navigator.of(context).pop();
              widget.onLogout();
            },
            searchController: _searchController,
            query: _query,
            onQueryChanged: (v) => setState(() => _query = v.trim()),
          ),
        ),
      ),
      body: widget.body,
      bottomNavigationBar: bottomBar,
    );
  }
}

class _SidebarContent extends StatelessWidget {
  const _SidebarContent({
    required this.collapsed,
    required this.platformLabel,
    required this.userName,
    required this.tenantId,
    required this.modes,
    required this.selectedModeId,
    required this.onModeChanged,
    required this.modules,
    required this.selectedIndex,
    required this.onSelectIndex,
    required this.onLogout,
    required this.searchController,
    required this.query,
    required this.onQueryChanged,
  });

  final bool collapsed;
  final String platformLabel;
  final String userName;
  final int tenantId;
  final List<MqModeOption> modes;
  final String selectedModeId;
  final ValueChanged<String> onModeChanged;
  final List<MqNavModule> modules;
  final int selectedIndex;
  final ValueChanged<int> onSelectIndex;
  final VoidCallback onLogout;
  final TextEditingController searchController;
  final String query;
  final ValueChanged<String> onQueryChanged;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final borderColor = dark ? MqColors.elevated : MqColors.border;
    final muted = dark ? MqColors.steel : MqColors.textMuted;

    final filtered = <(int, MqNavModule)>[];
    for (var i = 0; i < modules.length; i++) {
      final m = modules[i];
      if (query.isEmpty ||
          m.label.toLowerCase().contains(query.toLowerCase()) ||
          m.group.toLowerCase().contains(query.toLowerCase())) {
        filtered.add((i, m));
      }
    }

    String? lastGroup;

    return Column(
      children: [
        // Brand Header (mirrors web AppSidebar header)
        Padding(
          padding: EdgeInsets.fromLTRB(
            collapsed ? 12 : 16,
            16,
            collapsed ? 12 : 16,
            12,
          ),
          child: collapsed
              ? Tooltip(
                  message: 'مُقْتَرِن · $platformLabel',
                  child: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: MqColors.emeraldSoft,
                      borderRadius: BorderRadius.circular(MqRadii.md),
                      border: Border.all(color: MqColors.emeraldBorder),
                    ),
                    alignment: Alignment.center,
                    child: const MuqtarenMark(size: 28),
                  ),
                )
              : Row(
                  children: [
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: dark ? MqColors.elevated : MqColors.emeraldSoft,
                        borderRadius: BorderRadius.circular(MqRadii.md),
                        border: Border.all(
                          color: dark
                              ? const Color(0xFF1F4F3C)
                              : MqColors.emeraldBorder,
                        ),
                      ),
                      alignment: Alignment.center,
                      child: MuqtarenMark(size: 28, onDark: dark),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'مُقْتَرِن كاشير',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context)
                                .textTheme
                                .titleMedium
                                ?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  color: mqHeading(context),
                                  height: 1.15,
                                ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'MUQTAREN Cashier · $platformLabel',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11,
                              color: muted,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
        ),

        if (!collapsed) ...[
          // Clean Mode Switcher (POS | Storefront)
          if (modes.length > 1)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 0, 14, 10),
              child: Container(
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  color: dark ? MqColors.obsidian : MqColors.subtle,
                  borderRadius: BorderRadius.circular(MqRadii.md),
                  border: Border.all(color: borderColor),
                ),
                child: Row(
                  children: [
                    for (final mode in modes)
                      Expanded(
                        child: _ModeTab(
                          label: mode.label,
                          icon: mode.icon,
                          selected: mode.id == selectedModeId,
                          onTap: () => onModeChanged(mode.id),
                        ),
                      ),
                  ],
                ),
              ),
            ),

          // Live sidebar quick search
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
            child: TextField(
              controller: searchController,
              onChanged: onQueryChanged,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: mqHeading(context),
                    fontWeight: FontWeight.w600,
                  ),
              decoration: InputDecoration(
                hintText: 'بحث سريع في القائمة...',
                filled: true,
                fillColor: dark ? MqColors.obsidian : MqColors.canvas,
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                prefixIcon: Icon(Icons.search_rounded, size: 18, color: muted),
                suffixIcon: query.isNotEmpty
                    ? IconButton(
                        iconSize: 16,
                        onPressed: () {
                          searchController.clear();
                          onQueryChanged('');
                        },
                        icon: const Icon(Icons.close_rounded),
                      )
                    : null,
              ),
            ),
          ),
        ],

        Divider(height: 1, color: borderColor),

        // Grouped Modules List
        Expanded(
          child: filtered.isEmpty
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Text(
                      'لا توجد أقسام مطابقة',
                      style: TextStyle(color: muted, fontSize: 12),
                    ),
                  ),
                )
              : ListView.builder(
                  padding: EdgeInsets.symmetric(
                    horizontal: collapsed ? 10 : 12,
                    vertical: 10,
                  ),
                  itemCount: filtered.length,
                  itemBuilder: (context, idx) {
                    final (originalIndex, module) = filtered[idx];
                    final selected = originalIndex == selectedIndex;
                    final showHeader = !collapsed &&
                        module.group.isNotEmpty &&
                        module.group != lastGroup;
                    lastGroup = module.group;

                    final tile = _SidebarItemTile(
                      module: module,
                      selected: selected,
                      collapsed: collapsed,
                      onTap: () => onSelectIndex(originalIndex),
                    );

                    if (!showHeader) return tile;

                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (idx > 0) const SizedBox(height: 10),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(8, 4, 8, 6),
                          child: Text(
                            module.group,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: muted.withValues(alpha: 0.9),
                            ),
                          ),
                        ),
                        tile,
                      ],
                    );
                  },
                ),
        ),

        // Footer user profile card (matches web bottom card)
        Divider(height: 1, color: borderColor),
        Padding(
          padding: EdgeInsets.all(collapsed ? 10 : 12),
          child: collapsed
              ? IconButton(
                  tooltip: 'تسجيل الخروج',
                  onPressed: onLogout,
                  icon: Icon(Icons.logout_rounded, color: muted, size: 20),
                )
              : Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                  decoration: BoxDecoration(
                    color: dark ? MqColors.obsidian : MqColors.canvas,
                    borderRadius: BorderRadius.circular(MqRadii.md),
                    border: Border.all(color: borderColor),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 36,
                        height: 36,
                        decoration: BoxDecoration(
                          color: MqColors.pine,
                          borderRadius: BorderRadius.circular(MqRadii.sm),
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          muqtarenUserInitials(userName),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              userName.isEmpty ? 'مستخدم المتجر' : userName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context)
                                  .textTheme
                                  .bodySmall
                                  ?.copyWith(
                                    fontWeight: FontWeight.w800,
                                    color: mqHeading(context),
                                  ),
                            ),
                            Text(
                              'المتجر #$tenantId',
                              style: TextStyle(
                                fontSize: 11,
                                color: muted,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'تسجيل الخروج',
                        visualDensity: VisualDensity.compact,
                        onPressed: onLogout,
                        icon: Icon(
                          Icons.logout_rounded,
                          size: 18,
                          color: muted,
                        ),
                      ),
                    ],
                  ),
                ),
        ),
      ],
    );
  }
}

class _ModeTab extends StatelessWidget {
  const _ModeTab({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Material(
      color: selected
          ? (dark ? MqColors.emerald : MqColors.pine)
          : Colors.transparent,
      borderRadius: BorderRadius.circular(MqRadii.sm + 1),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(MqRadii.sm + 1),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 6),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 15,
                color: selected
                    ? (dark ? MqColors.obsidian : Colors.white)
                    : (dark ? MqColors.steel : MqColors.textSecondary),
              ),
              const SizedBox(width: 5),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: selected
                        ? (dark ? MqColors.obsidian : Colors.white)
                        : (dark ? MqColors.steel : MqColors.textSecondary),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SidebarItemTile extends StatelessWidget {
  const _SidebarItemTile({
    required this.module,
    required this.selected,
    required this.collapsed,
    required this.onTap,
  });

  final MqNavModule module;
  final bool selected;
  final bool collapsed;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final activeBg = dark ? MqColors.emerald : MqColors.pine;
    final activeFg = dark ? MqColors.obsidian : Colors.white;
    final inactiveFg = dark ? MqColors.steel : MqColors.textSecondary;

    final tile = Padding(
      padding: const EdgeInsets.only(bottom: 3),
      child: Material(
        color: selected ? activeBg : Colors.transparent,
        borderRadius: BorderRadius.circular(MqRadii.md),
        elevation: selected && !dark ? 1 : 0,
        shadowColor: MqColors.pine.withValues(alpha: 0.25),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(MqRadii.md),
          hoverColor: dark
              ? MqColors.elevated
              : MqColors.emeraldSoft.withValues(alpha: 0.7),
          child: Container(
            height: 42,
            padding: EdgeInsets.symmetric(horizontal: collapsed ? 0 : 12),
            alignment:
                collapsed ? Alignment.center : AlignmentDirectional.centerStart,
            child: collapsed
                ? Icon(
                    selected ? (module.activeIcon ?? module.icon) : module.icon,
                    size: 20,
                    color: selected ? activeFg : inactiveFg,
                  )
                : Row(
                    children: [
                      Icon(
                        selected
                            ? (module.activeIcon ?? module.icon)
                            : module.icon,
                        size: 19,
                        color: selected ? activeFg : inactiveFg,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          module.label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight:
                                selected ? FontWeight.w800 : FontWeight.w600,
                            color: selected
                                ? activeFg
                                : (dark
                                    ? MqColors.canvas
                                    : MqColors.text),
                          ),
                        ),
                      ),
                    ],
                  ),
          ),
        ),
      ),
    );

    return collapsed ? Tooltip(message: module.label, child: tile) : tile;
  }
}

class _HeaderIconButton extends StatelessWidget {
  const _HeaderIconButton({
    required this.icon,
    required this.onPressed,
    required this.tooltip,
  });

  final IconData icon;
  final VoidCallback onPressed;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Tooltip(
      message: tooltip,
      child: Material(
        color: dark ? MqColors.elevated : MqColors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MqRadii.sm + 2),
          side: BorderSide(color: dark ? MqColors.elevated : MqColors.border),
        ),
        child: InkWell(
          onTap: onPressed,
          borderRadius: BorderRadius.circular(MqRadii.sm + 2),
          child: SizedBox(
            width: 36,
            height: 36,
            child: Icon(
              icon,
              size: 19,
              color: dark ? MqColors.canvas : MqColors.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}

class _QuickPosGradientButton extends StatelessWidget {
  const _QuickPosGradientButton({
    required this.label,
    required this.shortcut,
    required this.onPressed,
  });

  final String label;
  final String shortcut;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [MqColors.pine, Color(0xFF166534), MqColors.emerald],
        ),
        borderRadius: BorderRadius.circular(MqRadii.md),
        boxShadow: MqShadows.softEmerald,
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onPressed,
          borderRadius: BorderRadius.circular(MqRadii.md),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.shopping_cart_outlined,
                  color: Colors.white,
                  size: 17,
                ),
                const SizedBox(width: 8),
                Text(
                  label,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(5),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.28),
                    ),
                  ),
                  child: Text(
                    shortcut,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
