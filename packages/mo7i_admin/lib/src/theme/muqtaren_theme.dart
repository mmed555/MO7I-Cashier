import 'package:material_ui/material_ui.dart';

/// MUQTAREN brand tokens (see muqtaren-brand DESIGN.md). Never invent hex.
class MqColors {
  static const pine = Color(0xFF0F4C3A);
  static const emerald = Color(0xFF22C55E);
  static const gold = Color(0xFFF6C667);
  static const canvas = Color(0xFFF8FAFC);
  static const text = Color(0xFF1F2937);
  static const textMuted = Color(0xFF4B5563);
  static const obsidian = Color(0xFF081B14);
  static const surface = Color(0xFF0E261D);
  static const elevated = Color(0xFF133327);
  static const steel = Color(0xFF8FA89E);
}

ThemeData buildMuqtarenTheme() {
  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    colorScheme: ColorScheme.light(
      primary: MqColors.pine,
      onPrimary: Colors.white,
      secondary: MqColors.emerald,
      onSecondary: MqColors.obsidian,
      tertiary: MqColors.gold,
      surface: MqColors.canvas,
      onSurface: MqColors.text,
    ),
    scaffoldBackgroundColor: MqColors.canvas,
  );

  // Tajawal is the Arabic brand face; system fallback until fonts are bundled.
  final textTheme = base.textTheme.apply(
    bodyColor: MqColors.text,
    displayColor: MqColors.pine,
    fontFamily: 'Tajawal',
  );

  return base.copyWith(
    textTheme: textTheme,
    appBarTheme: AppBarTheme(
      backgroundColor: MqColors.pine,
      foregroundColor: Colors.white,
      elevation: 0,
      titleTextStyle: textTheme.titleLarge?.copyWith(
        color: Colors.white,
        fontWeight: FontWeight.w700,
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: MqColors.emerald,
        foregroundColor: MqColors.obsidian,
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        textStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(8),
        borderSide: const BorderSide(color: MqColors.emerald, width: 2),
      ),
    ),
  );
}

/// Obsidian stack. Beacon accent is Emerald; body text is Canvas.
ThemeData buildMuqtarenDarkTheme() {
  const scheme = ColorScheme.dark(
    primary: MqColors.emerald,
    onPrimary: MqColors.obsidian,
    secondary: MqColors.gold,
    onSecondary: MqColors.obsidian,
    tertiary: MqColors.gold,
    surface: MqColors.surface,
    onSurface: MqColors.canvas,
  );
  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: scheme,
    scaffoldBackgroundColor: MqColors.obsidian,
  );
  final textTheme = base.textTheme.apply(
    bodyColor: MqColors.canvas,
    displayColor: MqColors.canvas,
    fontFamily: 'Tajawal',
  );

  return base.copyWith(
    textTheme: textTheme,
    appBarTheme: AppBarTheme(
      backgroundColor: MqColors.obsidian,
      foregroundColor: MqColors.canvas,
      elevation: 0,
      titleTextStyle: textTheme.titleLarge?.copyWith(
        color: MqColors.canvas,
        fontWeight: FontWeight.w700,
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: MqColors.emerald,
        foregroundColor: MqColors.obsidian,
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        textStyle: textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: MqColors.elevated,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(8),
        borderSide: const BorderSide(color: MqColors.emerald, width: 2),
      ),
    ),
  );
}

/// Normal-size headings: Pine on light canvas, Canvas on Obsidian.
Color mqHeading(BuildContext context) {
  return Theme.of(context).brightness == Brightness.dark
      ? MqColors.canvas
      : MqColors.pine;
}
