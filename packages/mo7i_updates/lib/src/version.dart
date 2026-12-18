/// Numeric `x.y.z` plus an integer build (`pubspec` `+N`).
class AppVersion {
  const AppVersion({
    required this.major,
    required this.minor,
    required this.patch,
    required this.build,
  });

  final int major;
  final int minor;
  final int patch;
  final int build;

  int compareTo(AppVersion other) {
    if (major != other.major) return major.compareTo(other.major);
    if (minor != other.minor) return minor.compareTo(other.minor);
    if (patch != other.patch) return patch.compareTo(other.patch);
    return build.compareTo(other.build);
  }

  bool isNewerThan(AppVersion other) => compareTo(other) > 0;

  String get label => '$major.$minor.$patch+$build';

  @override
  bool operator ==(Object other) =>
      other is AppVersion && compareTo(other) == 0;

  @override
  int get hashCode => Object.hash(major, minor, patch, build);
}

/// Manifest `version` (`x.y.z`) plus integer `build`.
AppVersion? parseReleaseVersion(String version, int build) {
  if (build < 0) return null;
  final parts = _splitNumeric(version);
  if (parts == null || parts.length != 3) return null;
  return AppVersion(
    major: parts[0],
    minor: parts[1],
    patch: parts[2],
    build: build,
  );
}

/// `package_info_plus` version and buildNumber.
///
/// Empty [buildNumber] counts as 0. If [buildNumber] is empty and [version]
/// is `a.b.c.d` (Windows ProductVersion), the fourth component is the build.
/// A single `x.y.z+b` left unsplit by the plugin is accepted when
/// [buildNumber] is empty.
AppVersion? parseLocalVersion(String version, String buildNumber) {
  final trimmed = version.trim();
  final buildRaw = buildNumber.trim();
  if (buildRaw.isEmpty && trimmed.contains('+')) {
    final bits = trimmed.split('+');
    if (bits.length != 2) return null;
    return parseLocalVersion(bits[0], bits[1]);
  }

  final parts = trimmed.split('.');
  if (parts.length == 4 && buildRaw.isEmpty) {
    final build = _component(parts[3]);
    final core = _splitNumeric(parts.take(3).join('.'));
    if (build == null || core == null || core.length != 3) return null;
    return AppVersion(
      major: core[0],
      minor: core[1],
      patch: core[2],
      build: build,
    );
  }

  final core = _splitNumeric(
    parts.length == 4 ? parts.take(3).join('.') : trimmed,
  );
  if (core == null || core.length != 3) return null;
  final build = buildRaw.isEmpty ? 0 : _component(buildRaw);
  if (build == null) return null;
  return AppVersion(
    major: core[0],
    minor: core[1],
    patch: core[2],
    build: build,
  );
}

AppVersion? parseVersionLabel(String label) {
  final bits = label.trim().split('+');
  if (bits.length != 2) return null;
  return parseLocalVersion(bits[0], bits[1]);
}

List<int>? _splitNumeric(String version) {
  final parts = version.trim().split('.');
  if (parts.isEmpty) return null;
  final numbers = <int>[];
  for (final part in parts) {
    final value = _component(part);
    if (value == null) return null;
    numbers.add(value);
  }
  return numbers;
}

int? _component(String raw) {
  if (!RegExp(r'^\d+$').hasMatch(raw)) return null;
  return int.tryParse(raw);
}
