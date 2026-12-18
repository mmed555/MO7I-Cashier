/// Production SaaS API root (includes `/api`).
///
/// Merchant release builds must reach this host — not loopback. Local
/// development overrides with `--dart-define=MO7I_API_BASE=http://127.0.0.1:8000/api`.
const String kMo7iProductionApiBase = 'https://cashier.muqtaren.com/api';

/// Compile-time API base for Flutter merchant clients.
const String kDefaultMo7iApiBase = String.fromEnvironment(
  'MO7I_API_BASE',
  defaultValue: kMo7iProductionApiBase,
);
