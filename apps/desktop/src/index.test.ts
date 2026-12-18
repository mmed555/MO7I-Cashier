import test from 'node:test';
import assert from 'node:assert';
import { DesktopPosBridge } from './pos-bridge';
import type { SalesInvoice } from '@mo7i/shared-types';

function createSampleInvoice(uuid: string, invoiceNumber: string): SalesInvoice {
  return {
    clientUuid: uuid,
    tenantId: 1,
    invoiceNumber,
    cashierId: 3,
    shiftId: 1,
    subtotal: 50,
    discountTotal: 0,
    taxTotal: 0,
    grandTotal: 50,
    paidAmount: 50,
    remainingAmount: 0,
    paymentMethod: 'cash',
    items: [],
    isSynced: false,
    createdAt: new Date().toISOString(),
  };
}

test('DesktopPosBridge records offline sales through sync queue', async () => {
  const bridge = new DesktopPosBridge(1, 'POS-DESK-01');
  const invoice = createSampleInvoice('11111111-2222-3333-4444-555555555555', 'DESK-001');

  const event = await bridge.recordOfflineSale(invoice);

  assert.strictEqual(event.eventId, '11111111-2222-3333-4444-555555555555');
  assert.strictEqual(event.terminalId, 'POS-DESK-01');
  assert.strictEqual(event.payload.invoiceNumber, 'DESK-001');

  const stats = await bridge.getQueue().getStats();
  assert.strictEqual(stats.pending, 1);
  assert.strictEqual(stats.total, 1);
});

test('DesktopPosBridge manages shortcut subscriptions', () => {
  const bridge = new DesktopPosBridge(1, 'POS-DESK-01');

  let firedAction: string | null = null;
  const unsubscribe = bridge.onShortcut((action) => {
    firedAction = action;
  });

  (bridge as any).shortcutListeners.forEach((fn: any) => fn('QUICK_CASH'));
  assert.strictEqual(firedAction, 'QUICK_CASH');

  unsubscribe();
  firedAction = null;
  (bridge as any).shortcutListeners.forEach((fn: any) => fn('QUICK_CARD'));
  assert.strictEqual(firedAction, null);
});

test('DesktopPosBridge resolves deviceFingerprint and invokes native lock/clear commands', async () => {
  const invoked: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
  const bridge = new DesktopPosBridge(1, 'POS-DESK-02', undefined, {
    invoker: async (cmd, args) => {
      invoked.push({ cmd, args });
      if (cmd === 'get_device_fingerprint') {
        return 'mo7i-0123456789abcdef0123456789abcdef';
      }
      return null;
    },
  });

  const fp = await bridge.resolveDeviceFingerprint();
  assert.strictEqual(fp, 'mo7i-0123456789abcdef0123456789abcdef');
  assert.strictEqual(bridge.getDeviceFingerprint(), 'mo7i-0123456789abcdef0123456789abcdef');

  await bridge.lockTerminal('KILL_SWITCH_ACTIVE');
  assert.strictEqual(bridge.isLocked(), true);
  assert.strictEqual(bridge.getLockReason(), 'KILL_SWITCH_ACTIVE');
  assert.deepStrictEqual(
    invoked.map((i) => i.cmd),
    ['get_device_fingerprint', 'lock_terminal_session', 'clear_local_session_state']
  );

  // Recording offline sale must be blocked while locked
  await assert.rejects(
    () => bridge.recordOfflineSale(createSampleInvoice('22222222-2222-3333-4444-555555555555', 'DESK-LOCKED')),
    /Terminal is locked/
  );

  // Unlock restores sale recording
  bridge.unlockTerminal();
  assert.strictEqual(bridge.isLocked(), false);
  const recorded = await bridge.recordOfflineSale(
    createSampleInvoice('33333333-2222-3333-4444-555555555555', 'DESK-UNLOCKED')
  );
  assert.strictEqual(recorded.payload.invoiceNumber, 'DESK-UNLOCKED');
});

test('DesktopPosBridge wires SyncClient to send deviceFingerprint and lock terminal on KillSwitch', async () => {
  const lockedReasons: string[] = [];
  const invokedCmds: string[] = [];
  const captured: {
    headers: Record<string, string>;
    body?: import('@mo7i/shared-types').SyncBatchWireRequest;
  } = {
    headers: {},
  };

  const bridge = new DesktopPosBridge(1, 'POS-DESK-03', undefined, {
    deviceFingerprint: 'mo7i-fp-desk-03',
    invoker: async (cmd) => {
      invokedCmds.push(cmd);
      return null;
    },
    onTerminalLocked: (reason) => {
      lockedReasons.push(reason);
    },
    syncConfig: {
      baseUrl: 'https://api.casher.app',
      apiToken: 'desk-token-1',
      fetchFn: async (_input, init) => {
        captured.headers = (init?.headers as Record<string, string>) ?? {};
        captured.body = JSON.parse(init?.body as string);
        return {
          ok: false,
          status: 403,
          text: async () =>
            JSON.stringify({
              code: 'KILL_SWITCH_ACTIVE',
              message: 'Device killed from SuperAdmin',
            }),
        } as Response;
      },
    },
  });

  await bridge.recordOfflineSale(
    createSampleInvoice('44444444-2222-3333-4444-555555555555', 'DESK-SYNC-01')
  );

  const client = bridge.getSyncClient()!;
  client.startAutoSync(60000);
  const result = await client.syncOnce();

  assert.strictEqual(result.abortedByAuth, true);
  assert.strictEqual(captured.headers['X-Device-Fingerprint'], 'mo7i-fp-desk-03');
  assert.strictEqual(captured.body?.device_fingerprint, 'mo7i-fp-desk-03');
  assert.strictEqual(client.isAutoSyncRunning(), false);
  assert.strictEqual(bridge.isLocked(), true);
  assert.strictEqual(lockedReasons.length, 1);
  assert.ok(lockedReasons[0].includes('KILL_SWITCH_ACTIVE'));
  assert.ok(invokedCmds.includes('lock_terminal_session'));
  assert.ok(invokedCmds.includes('clear_local_session_state'));

  // Queued offline invoice must remain safely pending for recovery
  const stats = await bridge.getQueue().getStats();
  assert.strictEqual(stats.pending, 1);
});

test('DesktopPosBridge prefetches offline unit media and purges cache on KillSwitch lock', async () => {
  const bridge = new DesktopPosBridge(5, 'POS-DESK-MEDIA', undefined, {
    mediaCacheOptions: {
      fetchFn: async () =>
        ({
          ok: true,
          status: 200,
          headers: { get: () => 'image/png' },
          arrayBuffer: async () => new Uint8Array(256).buffer,
        }) as unknown as Response,
    },
  });

  const sampleProduct: import('@mo7i/shared-types').Product = {
    id: 77,
    tenantId: 5,
    barcode: '77001',
    name: 'Tea Box',
    category: 'Grocery',
    purchasePrice: 10,
    sellingPrice: 15,
    stockQuantity: 40,
    minStockLevel: 5,
    unit: 'box',
    isTaxable: false,
    thumbnailUrl: '/api/media/tenants/5/products/tea-thumb.png',
    units: [
      {
        id: 771,
        name: 'carton',
        factor: 12,
        barcode: '77012',
        purchase_price: 110,
        selling_price: 165,
        thumbnail_url: '/api/media/tenants/5/products/tea-carton-thumb.png',
      },
    ],
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const res = await bridge.prefetchProductMedia([sampleProduct]);
  assert.strictEqual(res.fetched, 2);
  const localCarton = await bridge.resolveOfflineProductImage(sampleProduct, 771);
  assert.ok(localCarton?.startsWith('mem://media-cache/'));

  await bridge.lockTerminal('DEVICE_REVOKED');
  assert.strictEqual(bridge.getMediaCache().getStats().entryCount, 0);
  assert.strictEqual(await bridge.resolveOfflineProductImage(sampleProduct, 771), null);
});

