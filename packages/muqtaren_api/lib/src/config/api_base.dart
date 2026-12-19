/// Production SaaS API root (includes `/api`).
///
/// Merchant release builds must reach this host — not loopback. Local
/// development overrides with `--dart-define=MUQTAREN_API_BASE=http://127.0.0.1:8000/api`.
const String kMuqtarenProductionApiBase = 'https://cashier.muqtaren.com/api';

/// Compile-time API base for Flutter merchant clients.
///
/// Prefer `--dart-define=MUQTAREN_API_BASE=...`. The previous
/// `MO7I_API_BASE` define remains accepted so existing operator scripts keep working.
const String _muqtarenApiBaseDefine = String.fromEnvironment('MUQTAREN_API_BASE');
const String _legacyMo7iApiBaseDefine = String.fromEnvironment('MO7I_API_BASE');
const String kDefaultMuqtarenApiBase = _muqtarenApiBaseDefine != ''
    ? _muqtarenApiBaseDefine
    : (_legacyMo7iApiBaseDefine != ''
        ? _legacyMo7iApiBaseDefine
        : kMuqtarenProductionApiBase);
