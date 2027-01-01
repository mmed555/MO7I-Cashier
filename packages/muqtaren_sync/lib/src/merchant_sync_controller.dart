import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;

import 'drift_sync_storage_adapter.dart';
import 'sync_client.dart';
import 'sync_origin.dart';
import 'sync_queue_manager.dart';

/// Returns an HTTP status code for a reachability probe. Throw when offline.
typedef SyncReachabilityGet = Future<int> Function(Uri uri);

class _OnlineFlag {
  bool value = true;
}

/// Result of one flush attempt against `/api/sync/batch`.
class SyncFlushResult {
  const SyncFlushResult({
    required this.attempted,
    required this.online,
    required this.pendingAfter,
  });

  /// True when [SyncClient.syncOnce] ran. False when a reachability probe
  /// said the API was down, or a flush was already in progress.
  final bool attempted;
  final bool online;
  final int pendingAfter;
}

/// Arabic shell label for the sync status control.
String syncStatusLabel({
  required bool online,
  required int pendingCount,
  required bool flushing,
}) {
  if (flushing) return 'جارٍ المزامنة…';
  if (pendingCount > 0) return 'معلّق: $pendingCount';
  return online ? 'متصل' : 'غير متصل';
}

/// Opens the tenant Drift queue and flushes it with the Sanctum session.
class MerchantSyncController {
  MerchantSyncController._({
    required this.queue,
    required this.client,
    required this.apiBaseUrl,
    required this.origin,
    required this._online,
    this.storage,
    this.ownsStorage = false,
    this._databasePath,
    this._httpClient,
    this._closeHttpClient = false,
    this._reachabilityGet,
  });

  final SyncQueueManager queue;
  final SyncClient client;
  final String apiBaseUrl;
  final String origin;
  final DriftSyncStorageAdapter? storage;
  final bool ownsStorage;
  final String? _databasePath;

  final _OnlineFlag _online;
  final http.Client? _httpClient;
  final bool _closeHttpClient;
  final SyncReachabilityGet? _reachabilityGet;

  bool flushing = false;
  int pendingCount = 0;

  bool get online => _online.value;

  /// Drift file under [directoryPath], named with [tenantId].
  static Future<MerchantSyncController> open({
    required String directoryPath,
    required int tenantId,
    required String terminalId,
    required String apiBaseUrl,
    required String token,
    SyncHttpPost? httpPost,
    SyncReachabilityGet? reachabilityGet,
    String? deviceFingerprint,
    void Function(String code)? onAuthRevoked,
    void Function()? onKillSwitch,
  }) async {
    final fileName = tenantSyncDatabaseFileName(tenantId);
    final storage = await DriftSyncStorageAdapter.openInDirectory(
      directoryPath,
      fileName: fileName,
    );
    final queue = SyncQueueManager(
      tenantId: tenantId,
      terminalId: terminalId,
      storage: storage,
    );
    return _bind(
      queue: queue,
      storage: storage,
      ownsStorage: true,
      databasePath: p.join(directoryPath, fileName),
      apiBaseUrl: apiBaseUrl,
      token: token,
      tenantId: tenantId,
      httpPost: httpPost,
      reachabilityGet: reachabilityGet,
      deviceFingerprint: deviceFingerprint,
      onAuthRevoked: onAuthRevoked,
      onKillSwitch: onKillSwitch,
    );
  }

  /// Wraps an existing queue (tests, or a caller-owned adapter).
  static MerchantSyncController attach({
    required SyncQueueManager queue,
    required String apiBaseUrl,
    required String token,
    DriftSyncStorageAdapter? storage,
    bool ownsStorage = false,
    SyncHttpPost? httpPost,
    SyncReachabilityGet? reachabilityGet,
    String? deviceFingerprint,
    void Function(String code)? onAuthRevoked,
    void Function()? onKillSwitch,
  }) {
    return _bind(
      queue: queue,
      storage: storage,
      ownsStorage: ownsStorage,
      apiBaseUrl: apiBaseUrl,
      token: token,
      tenantId: queue.tenantId,
      httpPost: httpPost,
      reachabilityGet: reachabilityGet,
      deviceFingerprint: deviceFingerprint,
      onAuthRevoked: onAuthRevoked,
      onKillSwitch: onKillSwitch,
    );
  }

  static MerchantSyncController _bind({
    required SyncQueueManager queue,
    required String apiBaseUrl,
    required String token,
    required int tenantId,
    DriftSyncStorageAdapter? storage,
    bool ownsStorage = false,
    String? databasePath,
    SyncHttpPost? httpPost,
    SyncReachabilityGet? reachabilityGet,
    String? deviceFingerprint,
    void Function(String code)? onAuthRevoked,
    void Function()? onKillSwitch,
  }) {
    final origin = syncOriginFromApiBase(apiBaseUrl);
    final online = _OnlineFlag();
    final ownsClient = httpPost == null;
    final httpClient = ownsClient ? http.Client() : null;
    final rawPost =
        httpPost ??
        (({
          required Uri uri,
          required Map<String, String> headers,
          required String body,
        }) => _post(httpClient!, uri: uri, headers: headers, body: body));

    final client = SyncClient(
      baseUrl: origin,
      token: token,
      tenantId: tenantId,
      queue: queue,
      deviceFingerprint: deviceFingerprint,
      onAuthRevoked: onAuthRevoked,
      onKillSwitch: onKillSwitch,
      httpPost:
          ({
            required Uri uri,
            required Map<String, String> headers,
            required String body,
          }) async {
            try {
              final response = await rawPost(
                uri: uri,
                headers: headers,
                body: body,
              );
              online.value = true;
              return response;
            } catch (_) {
              online.value = false;
              rethrow;
            }
          },
    );

    return MerchantSyncController._(
      queue: queue,
      client: client,
      apiBaseUrl: apiBaseUrl,
      origin: origin,
      online: online,
      storage: storage,
      ownsStorage: ownsStorage,
      databasePath: databasePath,
      httpClient: httpClient,
      closeHttpClient: ownsClient,
      reachabilityGet: reachabilityGet,
    );
  }

  static Future<SyncHttpResponse> _post(
    http.Client client, {
    required Uri uri,
    required Map<String, String> headers,
    required String body,
  }) async {
    final response = await client.post(uri, headers: headers, body: body);
    return SyncHttpResponse(
      statusCode: response.statusCode,
      body: response.body,
    );
  }

  Future<void> refreshPending() async {
    final stats = await queue.getStats();
    pendingCount = stats.pending + stats.inFlight;
  }

  /// `GET {origin}/up` (Laravel health). Any HTTP status counts as online.
  Future<bool> probe({Duration timeout = const Duration(seconds: 3)}) async {
    final uri = Uri.parse('$origin/up');
    try {
      final status = await (_reachabilityGet ?? _defaultReachability)(uri)
          .timeout(timeout);
      _online.value = status > 0;
    } catch (_) {
      _online.value = false;
    }
    return _online.value;
  }

  Future<int> _defaultReachability(Uri uri) async {
    final client = _httpClient ?? http.Client();
    final close = _httpClient == null;
    try {
      final response = await client.get(
        uri,
        headers: const {'Accept': 'application/json'},
      );
      return response.statusCode;
    } finally {
      if (close) client.close();
    }
  }

  /// Sends the pending batch. When [probeFirst] is set, skips the POST while
  /// offline so auto-flush does not burn retry counts.
  Future<SyncFlushResult> flush({bool probeFirst = false}) async {
    if (flushing) {
      return SyncFlushResult(
        attempted: false,
        online: online,
        pendingAfter: pendingCount,
      );
    }
    flushing = true;
    try {
      if (probeFirst) {
        final up = await probe();
        if (!up) {
          await refreshPending();
          return SyncFlushResult(
            attempted: false,
            online: false,
            pendingAfter: pendingCount,
          );
        }
      }
      await client.syncOnce();
      await refreshPending();
      return SyncFlushResult(
        attempted: true,
        online: online,
        pendingAfter: pendingCount,
      );
    } finally {
      flushing = false;
    }
  }

  Future<void> close() async {
    if (_closeHttpClient) {
      _httpClient?.close();
    }
    if (ownsStorage) {
      await storage?.close();
    }
  }

  /// Wipes all cached rows, closes the adapter, and deletes the tenant SQLite
  /// file and sidecars (`-wal`, `-shm`, `-journal`) for logout cleanup (MO7I-SEC-030).
  Future<void> wipeAndClose() async {
    try {
      await storage?.clearAll();
    } finally {
      await close();
      final dbPath = _databasePath;
      if (dbPath != null) {
        await DriftSyncStorageAdapter.deleteDatabaseFiles(dbPath);
      }
    }
  }
}
