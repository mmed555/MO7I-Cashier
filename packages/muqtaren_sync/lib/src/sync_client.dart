import 'dart:convert';

import 'package:muqtaren_api/muqtaren_api.dart';

import 'sync_queue_manager.dart';

typedef SyncHttpPost = Future<SyncHttpResponse> Function({
  required Uri uri,
  required Map<String, String> headers,
  required String body,
});

class SyncHttpResponse {
  const SyncHttpResponse({
    required this.statusCode,
    required this.body,
  });

  final int statusCode;
  final String body;
}

/// Minimal sync client: one `syncOnce` cycle against `/api/sync/batch`.
class SyncClient {
  SyncClient({
    required this.baseUrl,
    required this.token,
    required this.tenantId,
    required this.queue,
    required this.httpPost,
    this.deviceFingerprint,
    this.onAuthRevoked,
    this.onKillSwitch,
  });

  final String baseUrl;
  final String token;
  final int tenantId;
  final SyncQueueManager queue;
  final SyncHttpPost httpPost;
  final String? deviceFingerprint;
  final void Function(String code)? onAuthRevoked;
  final void Function()? onKillSwitch;

  bool _isSyncing = false;
  bool get isSyncing => _isSyncing;

  Future<void> syncOnce() async {
    if (_isSyncing) return;
    _isSyncing = true;
    try {
      final pending = await queue.getPendingBatch();
      if (pending.isEmpty) return;

      final ids = pending.map((e) => e.eventId).toList();
      await queue.markInFlight(ids);

      final request = SyncBatchRequest(
        terminalId: queue.terminalId,
        tenantId: tenantId,
        deviceFingerprint: deviceFingerprint,
        events: pending,
      );

      final uri = Uri.parse('$baseUrl/api/sync/batch');
      final headers = <String, String>{
        'Authorization': 'Bearer $token',
        'X-Tenant-ID': '$tenantId',
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      };
      if (deviceFingerprint != null) {
        headers['X-Device-Fingerprint'] = deviceFingerprint!;
      }

      late final SyncHttpResponse response;
      try {
        response = await httpPost(
          uri: uri,
          headers: headers,
          body: jsonEncode(serializeSyncBatchRequest(request)),
        );
      } catch (_) {
        for (final id in ids) {
          await queue.markRetryable(id, 'network_error');
        }
        return;
      }

      if (response.statusCode == 401 ||
          response.statusCode == 402 ||
          response.statusCode == 403) {
        await queue.requeuePending(ids);
        String? code;
        try {
          final map = jsonDecode(response.body) as Map<String, dynamic>;
          code = map['code']?.toString();
        } catch (_) {}
        onAuthRevoked?.call(code ?? 'unauthorized');
        if (code == SyncRevocationCode.killSwitchActive.wire) {
          onKillSwitch?.call();
        }
        return;
      }

      if (response.statusCode >= 500 ||
          response.statusCode == 408 ||
          response.statusCode == 429) {
        for (final id in ids) {
          await queue.markRetryable(id, 'http_${response.statusCode}');
        }
        return;
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        for (final id in ids) {
          await queue.flagFailed(id, 'http_${response.statusCode}');
        }
        return;
      }

      final decoded = deserializeSyncBatchResponse(
        jsonDecode(response.body) as Map<String, dynamic>,
      );
      await queue.acknowledgeSynced(decoded.processedEventIds);
      for (final failed in decoded.failedEventIds) {
        await queue.flagFailed(failed.eventId, failed.reason);
      }
    } finally {
      _isSyncing = false;
    }
  }
}
