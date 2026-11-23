import test from 'node:test';
import assert from 'node:assert';
import { DesktopPosBridge } from './pos-bridge';
import type { SalesInvoice } from '@mo7i/shared-types';

test('DesktopPosBridge records offline sales through sync queue', async () => {
  const bridge = new DesktopPosBridge(1, 'POS-DESK-01');

  const invoice: SalesInvoice = {
    clientUuid: '11111111-2222-3333-4444-555555555555',
    tenantId: 1,
    invoiceNumber: 'DESK-001',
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

  // Emulate shortcut event trigger
  (bridge as any).shortcutListeners.forEach((fn: any) => fn('QUICK_CASH'));
  assert.strictEqual(firedAction, 'QUICK_CASH');

  unsubscribe();
  firedAction = null;
  (bridge as any).shortcutListeners.forEach((fn: any) => fn('QUICK_CARD'));
  assert.strictEqual(firedAction, null);
});
