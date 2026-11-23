import test from 'node:test';
import assert from 'node:assert';
import { buildEscPosReceipt, DesktopPrinterDriver, ESC_POS } from './printer';
import type { ReceiptData } from './printer';

test('buildEscPosReceipt generates valid ESC/POS byte sequence', () => {
  const receiptData: ReceiptData = {
    storeName: 'Al-Madina Supermarket',
    invoiceNumber: 'INV-2026-999',
    date: '2026-11-23 12:00',
    cashierName: 'Mohamed',
    items: [
      { name: 'Milk 1L', quantity: 2, price: 35.0, total: 70.0 },
      { name: 'Bread', quantity: 5, price: 5.0, total: 25.0 },
    ],
    subtotal: 95.0,
    tax: 13.3,
    grandTotal: 108.3,
    paymentMethod: 'Cash',
    footerMessage: 'Thank you for shopping with us!',
  };

  const bytes = buildEscPosReceipt(receiptData);

  // 1. Must start with ESC @ (Init)
  assert.strictEqual(bytes[0], 0x1b);
  assert.strictEqual(bytes[1], 0x40);

  // 2. Must contain store name in UTF-8
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes('Al-Madina Supermarket'));
  assert.ok(text.includes('INV-2026-999'));
  assert.ok(text.includes('Milk 1L'));
  assert.ok(text.includes('TOTAL: 108.30 (Cash)'));
  assert.ok(text.includes('Thank you for shopping with us!'));

  // 3. Must end with Feed & Cut (0x1D 0x56 0x41 0x03)
  const len = bytes.length;
  assert.strictEqual(bytes[len - 4], 0x1d);
  assert.strictEqual(bytes[len - 3], 0x56);
  assert.strictEqual(bytes[len - 2], 0x41);
  assert.strictEqual(bytes[len - 1], 0x03);
});

test('DesktopPrinterDriver invokes print and cash drawer commands', async () => {
  let invokedCommand: string | null = null;
  let passedArgs: Record<string, unknown> | null = null;

  const mockInvoker = async (cmd: string, args: Record<string, unknown>) => {
    invokedCommand = cmd;
    passedArgs = args;
    return true;
  };

  const driver = new DesktopPrinterDriver({ type: 'Network', address: '192.168.1.150:9100' }, mockInvoker);

  assert.strictEqual(driver.getTarget().type, 'Network');

  // Test cash drawer kick
  const drawerResult = await driver.openCashDrawer();
  assert.strictEqual(drawerResult, true);
  assert.strictEqual(invokedCommand, 'open_cash_drawer');
  assert.deepStrictEqual(passedArgs, { target: { type: 'Network', address: '192.168.1.150:9100' } });

  // Test printing receipt
  const receiptResult = await driver.printReceipt({
    storeName: 'Test Store',
    invoiceNumber: 'INV-01',
    date: '2026-11-23',
    cashierName: 'Admin',
    items: [],
    subtotal: 0,
    tax: 0,
    grandTotal: 0,
    paymentMethod: 'Cash',
  });

  assert.strictEqual(receiptResult, true);
  assert.strictEqual(invokedCommand, 'print_raw_escpos');
  assert.ok(Array.isArray((passedArgs as any).data));
  assert.ok((passedArgs as any).data.length > 10);
});
