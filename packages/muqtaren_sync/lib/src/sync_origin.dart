/// Laravel origin for `POST /api/sync/batch`.
///
/// Merchant apps pass `MUQTAREN_API_BASE`, which already includes `/api`
/// (`http://127.0.0.1:8000/api`). [SyncClient] appends `/api/sync/batch`,
/// so this strips a single trailing `/api` segment.
String syncOriginFromApiBase(String apiBaseUrl) {
  var root = apiBaseUrl.trim();
  if (root.isEmpty) {
    throw ArgumentError.value(
      apiBaseUrl,
      'apiBaseUrl',
      'API base URL is required',
    );
  }
  while (root.endsWith('/')) {
    root = root.substring(0, root.length - 1);
  }
  if (root.endsWith('/api')) {
    root = root.substring(0, root.length - 4);
  }
  return root;
}

/// SQLite file name scoped to one tenant: `muqtaren_sync_tenant_{id}.sqlite`.
String tenantSyncDatabaseFileName(int tenantId) =>
    'muqtaren_sync_tenant_$tenantId.sqlite';
