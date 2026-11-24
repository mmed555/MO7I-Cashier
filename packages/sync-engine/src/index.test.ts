import test from 'node:test';
import assert from 'node:assert';
import { SyncQueueManager } from './queue';
import { SyncClient } from './client';
import type { SalesInvoice, SyncBatchWireRequest } from '@mo7i/shared-types';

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

test('SyncClient sends canonical snake_case wire format with X-Device-Fingerprint and parses response', async () => {
  const queue = new SyncQueueManager(1, 'POS-TERMINAL-01');

  const event = await queue.enqueue('invoice_created', {
    invoiceNumber: 'OFF-100',
    grandTotal: 250,
  });

  let dispatchedRequestCount = 0;
  const captured: { body?: SyncBatchWireRequest; headers: Record<string, string> } = {
    headers: {},
  };

  const mockFetch: typeof fetch = async (_input, init) => {
    dispatchedRequestCount += 1;
    const body = JSON.parse(init?.body as string) as SyncBatchWireRequest;
    captured.body = body;
    captured.headers = (init?.headers as Record<string, string>) ?? {};

    return {
      ok: true,
      status: 200,
      json: async () => ({
        processed_event_ids: body.events.map((e) => e.event_id),
        failed_event_ids: [],
        synced_at: new Date().toISOString(),
      }),
    } as Response;
  };

  const client = new SyncClient(queue, {
    baseUrl: 'https://api.casher.app',
    apiToken: 'test-sanctum-token',
    tenantId: 1,
    terminalId: 'POS-TERMINAL-01',
    deviceFingerprint: 'fp-desktop-001',
    fetchFn: mockFetch,
  });

  const result1 = await client.syncOnce();
  assert.strictEqual(result1.sentCount, 1);
  assert.strictEqual(result1.syncedCount, 1);
  assert.strictEqual(dispatchedRequestCount, 1);

  assert.strictEqual(captured.headers['X-Device-Fingerprint'], 'fp-desktop-001');
  assert.strictEqual(captured.headers['X-Tenant-ID'], '1');
  assert.strictEqual(captured.body?.terminal_id, 'POS-TERMINAL-01');
  assert.strictEqual(captured.body?.tenant_id, 1);
  assert.strictEqual(captured.body?.device_fingerprint, 'fp-desktop-001');
  assert.strictEqual(captured.body?.events[0].event_id, event.eventId);
  assert.strictEqual(captured.body?.events[0].event_type, 'invoice_created');

  const statsAfterFirst = await queue.getStats();
  assert.strictEqual(statsAfterFirst.pending, 0);
  assert.strictEqual(statsAfterFirst.synced, 1);

  const result2 = await client.syncOnce();
  assert.strictEqual(result2.sentCount, 0);
  assert.strictEqual(result2.syncedCount, 0);
  assert.strictEqual(dispatchedRequestCount, 1);
});

test('SyncClient keeps transient HTTP 5xx and network errors retryable in pending state', async () => {
  const queue = new SyncQueueManager(1, 'POS-TERMINAL-01');
  const event = await queue.enqueue('invoice_created', { invoiceNumber: 'OFF-500', grandTotal: 75 });

  let attempt = 0;
  const mockFetch: typeof fetch = async (_input, init) => {
    attempt += 1;
    if (attempt === 1) {
      return {
        ok: false,
        status: 503,
        text: async () => JSON.stringify({ message: 'Service Unavailable' }),
      } as Response;
    }
    if (attempt === 2) {
      throw new Error('ECONNRESET');
    }
    const body = JSON.parse(init?.body as string);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        processed_event_ids: body.events.map((e: any) => e.event_id),
        failed_event_ids: [],
        synced_at: new Date().toISOString(),
      }),
    } as Response;
  };

  const client = new SyncClient(queue, {
    baseUrl: 'https://api.casher.app',
    apiToken: 'token-123',
    tenantId: 1,
    terminalId: 'POS-TERMINAL-01',
    fetchFn: mockFetch,
  });

  // Attempt 1: HTTP 503 -> stays pending, retryCount = 1
  const res1 = await client.syncOnce();
  assert.strictEqual(res1.failedCount, 0);
  assert.strictEqual(res1.requeuedCount, 1);
  let item = await queue.getItem(event.eventId);
  assert.strictEqual(item?.status, 'pending');
  assert.strictEqual(item?.retryCount, 1);
  assert.ok(item?.errorMessage?.includes('503'));

  // Attempt 2: Network throw -> stays pending, retryCount = 2
  const res2 = await client.syncOnce();
  assert.strictEqual(res2.requeuedCount, 1);
  item = await queue.getItem(event.eventId);
  assert.strictEqual(item?.status, 'pending');
  assert.strictEqual(item?.retryCount, 2);
  assert.strictEqual(item?.errorMessage, 'ECONNRESET');

  // Attempt 3: HTTP 200 -> synced
  const res3 = await client.syncOnce();
  assert.strictEqual(res3.syncedCount, 1);
  const stats = await queue.getStats();
  assert.strictEqual(stats.synced, 1);
  assert.strictEqual(stats.pending, 0);
});

test('SyncQueueManager distinguishes terminal validation failures and supports requeueFailed', async () => {
  const queue = new SyncQueueManager(1, 'POS-TERMINAL-01');
  const event = await queue.enqueue('invoice_created', { invoiceNumber: 'OFF-422' });

  const client = new SyncClient(queue, {
    baseUrl: 'https://api.casher.app',
    apiToken: 'token-123',
    tenantId: 1,
    terminalId: 'POS-TERMINAL-01',
    fetchFn: async () =>
      ({
        ok: false,
        status: 422,
        text: async () => JSON.stringify({ message: 'Invalid payload' }),
      }) as Response,
  });

  const res = await client.syncOnce();
  assert.strictEqual(res.failedCount, 1);
  assert.strictEqual((await queue.getStats()).failed, 1);
  assert.strictEqual((await queue.getStats()).pending, 0);

  const requeued = await queue.requeueFailed();
  assert.strictEqual(requeued, 1);
  assert.strictEqual((await queue.getStats()).failed, 0);
  assert.strictEqual((await queue.getStats()).pending, 1);
  assert.strictEqual((await queue.getItem(event.eventId))?.status, 'pending');
});

test('SyncClient stops auto-sync, preserves pending events, and triggers callbacks on 401/402/403 revocation', async () => {
  const queue = new SyncQueueManager(1, 'POS-TERMINAL-01');
  const event = await queue.enqueue('invoice_created', { invoiceNumber: 'OFF-KILL', grandTotal: 99 });

  const revokedCalls: Array<{ status: number; code?: string; message?: string }> = [];
  const killSwitchCalls: Array<{ code: string; message?: string }> = [];

  let mockStatus = 403;
  let mockBody: Record<string, string> = {
    code: 'KILL_SWITCH_ACTIVE',
    message: 'Terminal killed by SuperAdmin',
  };

  const client = new SyncClient(queue, {
    baseUrl: 'https://api.casher.app',
    apiToken: 'token-revoked',
    tenantId: 1,
    terminalId: 'POS-TERMINAL-01',
    deviceFingerprint: 'fp-kill-01',
    fetchFn: async () =>
      ({
        ok: false,
        status: mockStatus,
        text: async () => JSON.stringify(mockBody),
      }) as Response,
    onAuthRevoked: (status, code, message) => {
      revokedCalls.push({ status, code, message });
    },
    onKillSwitch: (code, message) => {
      killSwitchCalls.push({ code, message });
    },
  });

  client.startAutoSync(60000);
  assert.strictEqual(client.isAutoSyncRunning(), true);

  const killResult = await client.syncOnce();
  assert.strictEqual(killResult.abortedByAuth, true);
  assert.strictEqual(killResult.statusCode, 403);
  assert.strictEqual(killResult.errorCode, 'KILL_SWITCH_ACTIVE');
  assert.strictEqual(client.isAutoSyncRunning(), false);
  assert.strictEqual(killSwitchCalls.length, 1);
  assert.strictEqual(killSwitchCalls[0].code, 'KILL_SWITCH_ACTIVE');
  assert.strictEqual(revokedCalls.length, 1);
  assert.strictEqual(revokedCalls[0].status, 403);

  // Event must stay safely pending for re-auth
  let item = await queue.getItem(event.eventId);
  assert.strictEqual(item?.status, 'pending');

  // Test 402 SUBSCRIPTION_EXPIRED
  mockStatus = 402;
  mockBody = { code: 'SUBSCRIPTION_EXPIRED', message: 'Subscription expired' };
  client.startAutoSync(60000);
  const subResult = await client.syncOnce();
  assert.strictEqual(subResult.abortedByAuth, true);
  assert.strictEqual(client.isAutoSyncRunning(), false);
  assert.strictEqual(killSwitchCalls.length, 1); // not called for 402
  assert.strictEqual(revokedCalls[1].status, 402);
  assert.strictEqual(revokedCalls[1].code, 'SUBSCRIPTION_EXPIRED');

  // Test 401 Unauthorized
  mockStatus = 401;
  mockBody = { message: 'Unauthenticated.' };
  client.startAutoSync(60000);
  const unauthResult = await client.syncOnce();
  assert.strictEqual(unauthResult.abortedByAuth, true);
  assert.strictEqual(client.isAutoSyncRunning(), false);
  assert.strictEqual(revokedCalls[2].status, 401);

  item = await queue.getItem(event.eventId);
  assert.strictEqual(item?.status, 'pending');
});

