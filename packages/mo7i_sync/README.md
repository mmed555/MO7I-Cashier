# mo7i_sync

Dart port of `@mo7i/sync-engine`: `SyncQueueManager`, pluggable `SyncStorageAdapter`, in-memory adapter for tests, **Drift/SQLite** durable storage (`DriftSyncStorageAdapter`), and `SyncClient` for `POST /api/sync/batch`.

Offline POS sales must survive process / app restarts (ADR 0004 / [#124](https://github.com/mmed555/MO7I-Cashier/issues/124)). Use the Drift adapter in merchant apps; keep `MemorySyncStorageAdapter` for pure unit tests that do not need SQLite.

## App wiring (mobile + desktop)

1. Depend on native SQLite for Flutter targets:

```yaml
dependencies:
  mo7i_sync:
    path: ../../packages/mo7i_sync
  path_provider: ^2.1.0
  sqlite3_flutter_libs: ^0.5.0
```

2. Open the database under the app documents (or support) directory, then pass it into `SyncQueueManager`:

```dart
import 'package:mo7i_sync/mo7i_sync.dart';
import 'package:path_provider/path_provider.dart';

Future<SyncQueueManager> createSyncQueue({
  required int tenantId,
  required String terminalId,
}) async {
  final docs = await getApplicationDocumentsDirectory();
  final storage = await DriftSyncStorageAdapter.openInDirectory(docs.path);
  // Or: DriftSyncStorageAdapter.open('${docs.path}/mo7i_sync.sqlite')

  return SyncQueueManager(
    tenantId: tenantId,
    terminalId: terminalId,
    storage: storage,
  );
}
```

3. Close the adapter on app shutdown if you own its lifecycle: `await storage.close()`.

`DriftSyncStorageAdapter.memory()` opens an in-process SQLite DB (still Drift, not durable). Prefer `MemorySyncStorageAdapter` when tests should avoid native SQLite.

## Schema

Table `sync_queue_entries`: `event_id`, `tenant_id`, `terminal_id`, `event_type`, `payload_json`, `status`, `retry_count`, `error_message`, `created_at`, `synced_at`.
