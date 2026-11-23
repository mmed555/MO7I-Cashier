import test from 'node:test';
import assert from 'node:assert';
import { SyncQueueManager, MemorySyncStorageAdapter } from './queue';
import { SyncClient } from './client';
import type { SalesInvoice } from '@mo7i/shared-types';

test('SyncQueueManager enqueues offline transactions and returns pending batch', async () => {
  const queue = new SyncQueueManager(1, 'POS-TERMINAL-01');

  const invoicePayload: Partial<SalesInvoice> = {
    clientUuid: '550e8400-e29b-41d4-a716-446655440000',
    tenantId: 1,
    invoiceNumber: 'OFF-001',
    grandTotal: 150.5,
    paidAmount: 150.5,
    paymentMethod: 'cash',
  };

  const event = await queue.enqueue('invoice_created', invoicePayload, invoicePayload.clientUuid);

  assert.strictEqual(event.eventId, '550e8400-e29b-41d4-a716-446655440000');
  assert.strictEqual(event.eventType, 'invoice_created');

  const pending = await queue.getPendingBatch();
  assert.strictEqual(pending.length, 1);
  assert.strictEqual(pending[0].eventId, '550e8400-e29b-41d4-a716-446655440000');

  const stats = await queue.getStats();
  assert.strictEqual(stats.pending, 1);
  assert.strictEqual(stats.synced, 0);
});

test('SyncQueueManager acknowledges synced events properly', async () => {
  const queue = new SyncQueueManager(1, 'POS-TERMINAL-01');

  const event1 = await queue.enqueue('invoice_created', { total: 100 });
  const event2 = await queue.enqueue('invoice_created', { total: 200 });

  await queue.acknowledgeSynced([event1.eventId]);

  const stats = await queue.getStats();
  assert.strictEqual(stats.pending, 1);
  assert.strictEqual(stats.synced, 1);
  assert.strictEqual(stats.total, 2);

  const pending = await queue.getPendingBatch();
  assert.strictEqual(pending.length, 1);
  assert.strictEqual(pending[0].eventId, event2.eventId);
});

test('SyncClient performs idempotent batch sync using mock fetcher', async () => {
  const queue = new SyncQueueManager(1, 'POS-TERMINAL-01');

  const event = await queue.enqueue('invoice_created', {
    invoiceNumber: 'OFF-100',
    grandTotal: 250,
  });

  let dispatchedRequestCount = 0;

  // Mock fetch simulating idempotent backend response
  const mockFetch: typeof fetch = async (input, init) => {
    dispatchedRequestCount += 1;
    const body = JSON.parse(init?.body as string);

    return {
      ok: true,
      status: 200,
      json: async () => ({
        processedEventIds: body.events.map((e: any) => e.eventId),
        failedEventIds: [],
        syncedAt: new Date().toISOString(),
      }),
    } as any;
  };

  const client = new SyncClient(queue, {
    baseUrl: 'https://api.casher.app',
    apiToken: 'test-sanctum-token',
    tenantId: 1,
    terminalId: 'POS-TERMINAL-01',
    fetchFn: mockFetch,
  });

  // First sync pass
  const result1 = await client.syncOnce();
  assert.strictEqual(result1.sentCount, 1);
  assert.strictEqual(result1.syncedCount, 1);
  assert.strictEqual(dispatchedRequestCount, 1);

  // Queue should now have 0 pending
  const statsAfterFirst = await queue.getStats();
  assert.strictEqual(statsAfterFirst.pending, 0);
  assert.strictEqual(statsAfterFirst.synced, 1);

  // Second sync pass: idempotent, nothing to send
  const result2 = await client.syncOnce();
  assert.strictEqual(result2.sentCount, 0);
  assert.strictEqual(result2.syncedCount, 0);
  assert.strictEqual(dispatchedRequestCount, 1); // Mock fetch not called because queue was clean
});
