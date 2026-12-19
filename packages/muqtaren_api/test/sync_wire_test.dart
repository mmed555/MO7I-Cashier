import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

void main() {
  test('serializeSyncBatchRequest emits snake_case envelope', () {
    final request = SyncBatchRequest(
      terminalId: 'POS-1',
      tenantId: 7,
      deviceFingerprint: 'fp-abc',
      events: [
        SyncEventPayload(
          eventId: 'evt-1',
          tenantId: 7,
          terminalId: 'POS-1',
          eventType: SyncEventType.invoiceCreated,
          payload: {'grandTotal': 12.5},
          timestamp: '2026-12-18T00:00:00.000Z',
        ),
      ],
    );

    final wire = serializeSyncBatchRequest(request);
    expect(wire['terminal_id'], 'POS-1');
    expect(wire['tenant_id'], 7);
    expect(wire['device_fingerprint'], 'fp-abc');
    final event = (wire['events'] as List).first as Map<String, dynamic>;
    expect(event['event_type'], 'invoice_created');
    expect(event['event_id'], 'evt-1');
  });

  test('deserializeSyncBatchResponse accepts snake_case', () {
    final response = deserializeSyncBatchResponse({
      'processed_event_ids': ['a'],
      'failed_event_ids': [
        {'event_id': 'b', 'reason': 'invalid'},
      ],
      'synced_at': '2026-12-18T00:00:01.000Z',
    });
    expect(response.processedEventIds, ['a']);
    expect(response.failedEventIds.single.eventId, 'b');
    expect(response.syncedAt, '2026-12-18T00:00:01.000Z');
  });
}
