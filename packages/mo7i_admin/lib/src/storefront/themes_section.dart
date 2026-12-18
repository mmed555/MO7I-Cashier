import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import 'theme_upload_page.dart';
import 'themes_installed_page.dart';
import 'themes_marketplace_page.dart';

/// ثيمات المتجر: marketplace, installed copies, and a private zip upload.
class StorefrontThemesSection extends StatefulWidget {
  const StorefrontThemesSection({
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
  final StorefrontThemesApi? api;

  @override
  State<StorefrontThemesSection> createState() =>
      _StorefrontThemesSectionState();
}

class _StorefrontThemesSectionState extends State<StorefrontThemesSection> {
  late final StorefrontThemesApi _api;

  @override
  void initState() {
    super.initState();
    _api =
        widget.api ??
        StorefrontThemesClient.fromSession(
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
                Tab(text: 'السوق'),
                Tab(text: 'المثبتة'),
                Tab(text: 'رفع خاص'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  ThemesMarketplacePage(api: _api),
                  ThemesInstalledPage(api: _api),
                  ThemeUploadPage(api: _api),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
