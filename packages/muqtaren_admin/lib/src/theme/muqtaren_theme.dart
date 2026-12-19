import 'package:material_ui/material_ui.dart';

/// MUQTAREN brand & web-parity tokens (see DESIGN.md and apps/web/src/app/globals.css).
class MqColors {
  // Core brand
  static const pine = Color(0xFF0F4C3A);
  static const pineDark = Color(0xFF0A3A2C);
  static const emerald = Color(0xFF22C55E);
  static const emeraldText = Color(0xFF16A34A);
  static const emeraldSoft = Color(0xFFECFDF5);
  static const emeraldBorder = Color(0xFFBBF7D0);
  static const gold = Color(0xFFF6C667);
  static const goldSoft = Color(0xFFFEF3C7);

  // Light surface stack (matches web /admin)
  static const canvas = Color(0xFFF8FAFC);
  static const card = Color(0xFFFFFFFF);
  static const subtle = Color(0xFFF1F5F9);
  static const border = Color(0xFFE2E8F0);
  static const borderStrong = Color(0xFFCBD5E1);
  static const inkStrong = Color(0xFF0F172A);
  static const text = Color(0xFF1F2937);
  static const textMuted = Color(0xFF64748B);
  static const textSecondary = Color(0xFF475569);

  // Obsidian dark surface stack
  static const obsidian = Color(0xFF081B14);
  static const surface = Color(0xFF0E261D);
  static const elevated = Color(0xFF133327);
  static const steel = Color(0xFF8FA89E);

  // Semantic accents (matching web /admin KPI & quick-action icon chips)
  static const blue = Color(0xFF1D4ED8);
  static const blueSoft = Color(0xFFEFF6FF);
  static const blueBorder = Color(0xFFBFDBFE);

  static const purple = Color(0xFF7E22CE);
  static const purpleSoft = Color(0xFFFAF5FF);
  static const purpleBorder = Color(0xFFE9D5FF);

  static const amber = Color(0xFFB45309);
  static const amberSoft = Color(0xFFFFFBEB);
  static const amberBorder = Color(0xFFFDE68A);
  static const amberText = Color(0xFF92400E);

  static const danger = Color(0xFFDC2626);
  static const dangerSoft = Color(0xFFFEF2F2);
  static const dangerBorder = Color(0xFFFECACA);
}

class MqRadii {
  static const sm = 8.0;
  static const md = 12.0;
  static const lg = 16.0;
  static const xl = 20.0;
  static const pill = 999.0;
}

class MqShadows {
  static const cardLight = [
    BoxShadow(
      color: Color(0x0A0F172A),
      blurRadius: 10,
      offset: Offset(0, 2),
    ),
    BoxShadow(
      color: Color(0x050F172A),
      blurRadius: 2,
      offset: Offset(0, 1),
    ),
  ];

  static const softEmerald = [
    BoxShadow(
      color: Color(0x330F4C3A),
      blurRadius: 12,
      offset: Offset(0, 4),
    ),
  ];

  static const cardDark = [
    BoxShadow(
      color: Color(0x33000000),
      blurRadius: 10,
      offset: Offset(0, 2),
    ),
  ];

  static List<BoxShadow> cardFor(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark ? cardDark : cardLight;
}

const kMuqtarenFontFamily = 'Tajawal';
const kMuqtarenFontPackage = 'muqtaren_admin';

TextTheme _applyTajawal(TextTheme base, Color bodyColor, Color displayColor) {
  final styled = base.apply(
    bodyColor: bodyColor,
    displayColor: displayColor,
    fontFamily: kMuqtarenFontFamily,
    package: kMuqtarenFontPackage,
  );
  return styled.copyWith(
    headlineSmall: styled.headlineSmall?.copyWith(
      fontWeight: FontWeight.w800,
      height: 1.3,
    ),
    titleLarge: styled.titleLarge?.copyWith(
      fontWeight: FontWeight.w800,
      height: 1.3,
    ),
    titleMedium: styled.titleMedium?.copyWith(
      fontWeight: FontWeight.w700,
      height: 1.35,
    ),
    titleSmall: styled.titleSmall?.copyWith(
      fontWeight: FontWeight.w700,
    ),
    labelLarge: styled.labelLarge?.copyWith(
      fontWeight: FontWeight.w700,
    ),
    bodyMedium: styled.bodyMedium?.copyWith(
      height: 1.45,
    ),
    bodySmall: styled.bodySmall?.copyWith(
      height: 1.4,
    ),
  );
}

ThemeData buildMuqtarenTheme() {
  const scheme = ColorScheme.light(
    primary: MqColors.pine,
    onPrimary: Colors.white,
    primaryContainer: MqColors.emeraldSoft,
    onPrimaryContainer: MqColors.pine,
    secondary: MqColors.emerald,
    onSecondary: MqColors.obsidian,
    tertiary: MqColors.gold,
    onTertiary: MqColors.obsidian,
    surface: MqColors.card,
    onSurface: MqColors.inkStrong,
    onSurfaceVariant: MqColors.textMuted,
    outline: MqColors.border,
    outlineVariant: MqColors.subtle,
    error: MqColors.danger,
    onError: Colors.white,
  );

  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    colorScheme: scheme,
    scaffoldBackgroundColor: MqColors.canvas,
    canvasColor: MqColors.canvas,
    dividerColor: MqColors.border,
  );

  final textTheme = _applyTajawal(
    base.textTheme,
    MqColors.text,
    MqColors.inkStrong,
  );

  return base.copyWith(
    textTheme: textTheme,
    appBarTheme: AppBarTheme(
      backgroundColor: MqColors.card,
      foregroundColor: MqColors.inkStrong,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: textTheme.titleLarge?.copyWith(
        color: MqColors.inkStrong,
        fontWeight: FontWeight.w800,
        fontSize: 18,
      ),
      iconTheme: const IconThemeData(color: MqColors.textSecondary),
    ),
    cardTheme: CardThemeData(
      color: MqColors.card,
      elevation: 0,
      margin: EdgeInsets.zero,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(MqRadii.lg),
        side: const BorderSide(color: MqColors.border),
      ),
    ),
    dividerTheme: const DividerThemeData(
      color: MqColors.border,
      thickness: 1,
      space: 1,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: MqColors.pine,
        foregroundColor: Colors.white,
        disabledBackgroundColor: MqColors.border,
        disabledForegroundColor: MqColors.textMuted,
        elevation: 0,
        minimumSize: const Size(48, 46),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MqRadii.md),
        ),
        textStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
      ),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: MqColors.pine,
        foregroundColor: Colors.white,
        elevation: 0,
        minimumSize: const Size(48, 46),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MqRadii.md),
        ),
        textStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: MqColors.inkStrong,
        backgroundColor: MqColors.card,
        minimumSize: const Size(48, 46),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        side: const BorderSide(color: MqColors.border),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MqRadii.md),
        ),
        textStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: MqColors.pine,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MqRadii.sm),
        ),
        textStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: MqColors.card,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      hintStyle: textTheme.bodyMedium?.copyWith(color: MqColors.textMuted),
      prefixIconColor: MqColors.textMuted,
      suffixIconColor: MqColors.textMuted,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
        borderSide: const BorderSide(color: MqColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
        borderSide: const BorderSide(color: MqColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
        borderSide: const BorderSide(color: MqColors.pine, width: 1.5),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
        borderSide: const BorderSide(color: MqColors.danger),
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: MqColors.card,
      selectedColor: MqColors.pine,
      labelStyle: textTheme.labelMedium?.copyWith(
        color: MqColors.textSecondary,
        fontWeight: FontWeight.w700,
      ),
      secondaryLabelStyle: textTheme.labelMedium?.copyWith(
        color: Colors.white,
        fontWeight: FontWeight.w700,
      ),
      side: const BorderSide(color: MqColors.border),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(MqRadii.pill),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: MqColors.pine,
      unselectedLabelColor: MqColors.textMuted,
      labelStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w800),
      unselectedLabelStyle: textTheme.labelLarge?.copyWith(
        fontWeight: FontWeight.w600,
      ),
      indicatorColor: MqColors.pine,
      indicatorSize: TabBarIndicatorSize.label,
      dividerColor: MqColors.border,
    ),
    dataTableTheme: DataTableThemeData(
      headingRowColor: WidgetStateProperty.all(MqColors.subtle),
      headingTextStyle: textTheme.bodySmall?.copyWith(
        color: MqColors.textSecondary,
        fontWeight: FontWeight.w800,
      ),
      dataTextStyle: textTheme.bodySmall?.copyWith(
        color: MqColors.inkStrong,
        fontWeight: FontWeight.w600,
      ),
      dividerThickness: 1,
    ),
    listTileTheme: ListTileThemeData(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
      ),
      iconColor: MqColors.textSecondary,
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: MqColors.card,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(MqRadii.lg),
        side: const BorderSide(color: MqColors.border),
      ),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: MqColors.card,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(MqRadii.xl)),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: MqColors.inkStrong,
      contentTextStyle: textTheme.bodyMedium?.copyWith(
        color: Colors.white,
        fontWeight: FontWeight.w700,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: MqColors.card,
      indicatorColor: MqColors.emeraldSoft,
      elevation: 0,
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return textTheme.labelSmall?.copyWith(
          fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
          color: selected ? MqColors.pine : MqColors.textMuted,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(
          color: selected ? MqColors.pine : MqColors.textMuted,
          size: 22,
        );
      }),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(
      color: MqColors.pine,
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: ButtonStyle(
        backgroundColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return MqColors.pine;
          return MqColors.subtle;
        }),
        foregroundColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return Colors.white;
          return MqColors.textSecondary;
        }),
        side: WidgetStateProperty.all(const BorderSide(color: MqColors.border)),
        shape: WidgetStateProperty.all(
          RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(MqRadii.md),
          ),
        ),
      ),
    ),
  );
}

/// Obsidian dark stack. Beacon accent is Emerald; body text is Canvas.
ThemeData buildMuqtarenDarkTheme() {
  const scheme = ColorScheme.dark(
    primary: MqColors.emerald,
    onPrimary: MqColors.obsidian,
    primaryContainer: MqColors.elevated,
    onPrimaryContainer: MqColors.canvas,
    secondary: MqColors.gold,
    onSecondary: MqColors.obsidian,
    tertiary: MqColors.gold,
    surface: MqColors.surface,
    onSurface: MqColors.canvas,
    onSurfaceVariant: MqColors.steel,
    outline: MqColors.elevated,
    error: MqColors.danger,
  );
  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: scheme,
    scaffoldBackgroundColor: MqColors.obsidian,
    canvasColor: MqColors.obsidian,
    dividerColor: MqColors.elevated,
  );
  final textTheme = _applyTajawal(
    base.textTheme,
    MqColors.canvas,
    MqColors.canvas,
  );

  return base.copyWith(
    textTheme: textTheme,
    appBarTheme: AppBarTheme(
      backgroundColor: MqColors.surface,
      foregroundColor: MqColors.canvas,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      titleTextStyle: textTheme.titleLarge?.copyWith(
        color: MqColors.canvas,
        fontWeight: FontWeight.w800,
        fontSize: 18,
      ),
    ),
    cardTheme: CardThemeData(
      color: MqColors.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(MqRadii.lg),
        side: const BorderSide(color: MqColors.elevated),
      ),
    ),
    dividerTheme: const DividerThemeData(
      color: MqColors.elevated,
      thickness: 1,
      space: 1,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: MqColors.emerald,
        foregroundColor: MqColors.obsidian,
        minimumSize: const Size(48, 46),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MqRadii.md),
        ),
        textStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w800),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: MqColors.canvas,
        minimumSize: const Size(48, 46),
        side: const BorderSide(color: MqColors.elevated),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MqRadii.md),
        ),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: MqColors.elevated,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
        borderSide: const BorderSide(color: MqColors.elevated),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
        borderSide: const BorderSide(color: MqColors.elevated),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(MqRadii.md),
        borderSide: const BorderSide(color: MqColors.emerald, width: 1.5),
      ),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: MqColors.emerald,
      unselectedLabelColor: MqColors.steel,
      indicatorColor: MqColors.emerald,
      dividerColor: MqColors.elevated,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: MqColors.surface,
      indicatorColor: MqColors.elevated,
      elevation: 0,
      height: 68,
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(
      color: MqColors.emerald,
    ),
  );
}

/// Normal-size headings: Ink on light canvas, Canvas on Obsidian.
Color mqHeading(BuildContext context) {
  return Theme.of(context).brightness == Brightness.dark
      ? MqColors.canvas
      : MqColors.inkStrong;
}

/// Brand-accented pine heading when emphasis is desired.
Color mqBrandHeading(BuildContext context) {
  return Theme.of(context).brightness == Brightness.dark
      ? MqColors.canvas
      : MqColors.pine;
}

/// Format currency values with thousands separators (`267,855.74 ج.م`).
String formatMqMoney(double value, {String suffix = 'ج.م'}) {
  final negative = value < 0;
  final fixed = value.abs().toStringAsFixed(2);
  final parts = fixed.split('.');
  final intPart = parts[0];
  final decPart = parts[1];
  final buf = StringBuffer();
  for (var i = 0; i < intPart.length; i++) {
    final pos = intPart.length - i;
    buf.write(intPart[i]);
    if (pos > 1 && pos % 3 == 1) {
      buf.write(',');
    }
  }
  final formatted = '${negative ? '-' : ''}$buf.$decPart';
  return suffix.isEmpty ? formatted : '$formatted $suffix';
}

String formatMqQty(double value) {
  if (value == value.roundToDouble()) return value.toStringAsFixed(0);
  return value.toStringAsFixed(2);
}
