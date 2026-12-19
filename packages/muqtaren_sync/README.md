# muqtaren_sync

Dart port of `@mo7i/sync-engine`: `SyncQueueManager`, pluggable `SyncStorageAdapter`, in-memory adapter for tests, **Drift/SQLite** durable storage (`DriftSyncStorageAdapter`), and `SyncClient` for `POST /api/sync/batch`.

Offline POS sales must survive process / app restarts (ADR 0004 / [#124](https://github.com/mmed555/MO7I-Cashier/issues/124)). Use the Drift adapter in merchant apps; keep `MemorySyncStorageAdapter` for pure unit tests that do not need SQLite.

## App wiring (mobile + desktop)

1. Depend on native SQLite for Flutter targets:

```yaml
dependencies:
  muqtaren_sync:
    path: ../../packages/muqtaren_sync
  path_provider: ^2.1.0
  sqlite3_flutter_libs: ^0.5.0
```

2. On session start, open a tenant-scoped Drift file and flush with the Sanctum bearer token. `MUQTAREN_API_BASE` includes `/api`; `MerchantSyncController` strips that so `SyncClient` still posts to `/api/sync/batch`.

```dart
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:path_provider/path_provider.dart';

Future<MerchantSyncController> openMerchantSync({
  required int tenantId,
  required String terminalId,
  required String token,
  required String apiBaseUrl,
}) async {
  final docs = await getApplicationDocumentsDirectory();
  // File: {docs}/muqtaren_sync_tenant_{tenantId}.sqlite
  return MerchantSyncController.open(
    directoryPath: docs.path,
    tenantId: tenantId,
    terminalId: terminalId,
    apiBaseUrl: apiBaseUrl,
    token: token,
  );
}
```

3. Enqueue POS `invoice_created` events on the controller's `queue`, then `flush()` (manual) or `flush(probeFirst: true)` (auto, skipped while offline). Close on shutdown: `await controller.close()`.

`DriftSyncStorageAdapter.memory()` opens an in-process SQLite DB (still Drift, not durable). Prefer `MemorySyncStorageAdapter` when tests should avoid native SQLite.

## Schema

Table `sync_queue_entries`: `event_id`, `tenant_id`, `terminal_id`, `event_type`, `payload_json`, `status`, `retry_count`, `error_message`, `created_at`, `synced_at`.
