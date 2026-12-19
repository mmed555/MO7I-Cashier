import 'package:material_ui/material_ui.dart';

import 'muqtaren_theme.dart';

/// Semantic color tone for tinted icon badges & pills (matches web /admin).
enum MqTone { mint, pine, blue, purple, amber, danger, neutral }

class MqToneColors {
  const MqToneColors({
    required this.bg,
    required this.fg,
    required this.border,
  });

  final Color bg;
  final Color fg;
  final Color border;

  static MqToneColors of(BuildContext context, MqTone tone) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    if (dark) {
      return switch (tone) {
        MqTone.mint => const MqToneColors(
            bg: Color(0xFF103326),
            fg: MqColors.emerald,
            border: Color(0xFF1B4E3A),
          ),
        MqTone.pine => const MqToneColors(
            bg: MqColors.elevated,
            fg: MqColors.emerald,
            border: Color(0xFF1D4F3C),
          ),
        MqTone.blue => const MqToneColors(
            bg: Color(0xFF172554),
            fg: Color(0xFF93C5FD),
            border: Color(0xFF1E3A8A),
          ),
        MqTone.purple => const MqToneColors(
            bg: Color(0xFF3B0764),
            fg: Color(0xFFD8B4FE),
            border: Color(0xFF581C87),
          ),
        MqTone.amber => const MqToneColors(
            bg: Color(0xFF451A03),
            fg: MqColors.gold,
            border: Color(0xFF78350F),
          ),
        MqTone.danger => const MqToneColors(
            bg: Color(0xFF450A0A),
            fg: Color(0xFFFCA5A5),
            border: Color(0xFF7F1D1D),
          ),
        MqTone.neutral => const MqToneColors(
            bg: MqColors.elevated,
            fg: MqColors.steel,
            border: Color(0xFF1F4738),
          ),
      };
    }

    return switch (tone) {
      MqTone.mint => const MqToneColors(
          bg: MqColors.emeraldSoft,
          fg: MqColors.pineDark,
          border: MqColors.emeraldBorder,
        ),
      MqTone.pine => const MqToneColors(
          bg: Color(0xFFEAF4F0),
          fg: MqColors.pine,
          border: Color(0xFFCCE2D9),
        ),
      MqTone.blue => const MqToneColors(
          bg: MqColors.blueSoft,
          fg: MqColors.blue,
          border: MqColors.blueBorder,
        ),
      MqTone.purple => const MqToneColors(
          bg: MqColors.purpleSoft,
          fg: MqColors.purple,
          border: MqColors.purpleBorder,
        ),
      MqTone.amber => const MqToneColors(
          bg: MqColors.amberSoft,
          fg: MqColors.amber,
          border: MqColors.amberBorder,
        ),
      MqTone.danger => const MqToneColors(
          bg: MqColors.dangerSoft,
          fg: MqColors.danger,
          border: MqColors.dangerBorder,
        ),
      MqTone.neutral => const MqToneColors(
          bg: MqColors.subtle,
          fg: MqColors.textSecondary,
          border: MqColors.border,
        ),
    };
  }
}

/// Pure-vector official MUQTAREN interlocking mark (matches muqtaren-symbol.svg).
class MuqtarenMark extends StatelessWidget {
  const MuqtarenMark({
    super.key,
    this.size = 36,
    this.onDark = false,
  });

  final double size;
  final bool onDark;

  @override
  Widget build(BuildContext context) {
    final width = size;
    final height = size * (113.58 / 153.88);
    return SizedBox(
      width: width,
      height: height,
      child: CustomPaint(
        painter: _MuqtarenMarkPainter(onDark: onDark),
      ),
    );
  }
}

class _MuqtarenMarkPainter extends CustomPainter {
  const _MuqtarenMarkPainter({required this.onDark});

  final bool onDark;

  @override
  void paint(Canvas canvas, Size size) {
    final sx = size.width / 153.88;
    final sy = size.height / 113.58;
    canvas.save();
    canvas.scale(sx, sy);

    final primary = Paint()
      ..color = onDark ? Colors.white : const Color(0xFF0F4C3A)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 17.5
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final accent = Paint()
      ..color = const Color(0xFF22C55E)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 17.5
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    // Two interlocking rounded diamond links matching the MUQTAREN symbol.
    final leftLink = RRect.fromRectAndRadius(
      const Rect.fromLTWH(20, 26, 62, 62),
      const Radius.circular(18),
    );
    final rightLink = RRect.fromRectAndRadius(
      const Rect.fromLTWH(72, 26, 62, 62),
      const Radius.circular(18),
    );

    canvas.save();
    canvas.translate(51, 57);
    canvas.rotate(0.7853981633974483);
    canvas.translate(-51, -57);
    canvas.drawRRect(leftLink, primary);
    canvas.restore();

    canvas.save();
    canvas.translate(103, 57);
    canvas.rotate(0.7853981633974483);
    canvas.translate(-103, -57);
    canvas.drawRRect(rightLink, accent);
    canvas.restore();

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _MuqtarenMarkPainter oldDelegate) =>
      oldDelegate.onDark != onDark;
}

/// Branded elevated card matching web `rounded-2xl border bg-white shadow-sm`.
class MuqtarenCard extends StatelessWidget {
  const MuqtarenCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(20),
    this.borderRadius = MqRadii.lg,
    this.color,
    this.borderColor,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double borderRadius;
  final Color? color;
  final Color? borderColor;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: color ?? (dark ? MqColors.surface : MqColors.card),
        borderRadius: BorderRadius.circular(borderRadius),
        border: Border.all(
          color: borderColor ?? (dark ? MqColors.elevated : MqColors.border),
        ),
        boxShadow: MqShadows.cardFor(context),
      ),
      child: Padding(
        padding: padding,
        child: child,
      ),
    );
  }
}

/// Tinted rounded-xl icon chip used across KPIs, quick actions, and card headers.
class MuqtarenIconBadge extends StatelessWidget {
  const MuqtarenIconBadge({
    super.key,
    required this.icon,
    this.tone = MqTone.mint,
    this.size = 40,
    this.iconSize = 20,
    this.bordered = true,
  });

  final IconData icon;
  final MqTone tone;
  final double size;
  final double iconSize;
  final bool bordered;

  @override
  Widget build(BuildContext context) {
    final c = MqToneColors.of(context, tone);
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: c.bg,
        borderRadius: BorderRadius.circular(MqRadii.md),
        border: bordered ? Border.all(color: c.border) : null,
      ),
      alignment: Alignment.center,
      child: Icon(icon, size: iconSize, color: c.fg),
    );
  }
}

/// Operational status pill with optional live dot and click handler.
class MuqtarenStatusPill extends StatelessWidget {
  const MuqtarenStatusPill({
    super.key,
    required this.label,
    this.icon,
    this.tone = MqTone.mint,
    this.showLiveDot = false,
    this.onTap,
    this.tooltip,
  });

  final String label;
  final IconData? icon;
  final MqTone tone;
  final bool showLiveDot;
  final VoidCallback? onTap;
  final String? tooltip;

  @override
  Widget build(BuildContext context) {
    final c = MqToneColors.of(context, tone);
    final pill = Material(
      color: c.bg,
      shape: StadiumBorder(side: BorderSide(color: c.border)),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (showLiveDot) ...[
                Container(
                  width: 7,
                  height: 7,
                  decoration: BoxDecoration(
                    color: tone == MqTone.mint
                        ? MqColors.emerald
                        : c.fg,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 6),
              ],
              if (icon != null) ...[
                Icon(icon, size: 15, color: c.fg),
                const SizedBox(width: 5),
              ],
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: c.fg,
                      fontWeight: FontWeight.w800,
                      fontSize: 12,
                    ),
              ),
            ],
          ),
        ),
      ),
    );
    if (tooltip != null) {
      return Tooltip(message: tooltip!, child: pill);
    }
    return pill;
  }
}

/// Computes Arabic/Latin initials for user avatars (`أ م`).
String muqtarenUserInitials(String? name) {
  final parts = (name ?? '')
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return 'م ت';
  if (parts.length == 1) {
    final s = parts.first;
    return s.length <= 2 ? s : s.substring(0, 2);
  }
  return '${parts.first[0]} ${parts[1][0]}';
}
