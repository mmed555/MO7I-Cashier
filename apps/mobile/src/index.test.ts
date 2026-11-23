import test from 'node:test';
import assert from 'node:assert';
import { MobileAppManager } from './mode-manager';
import type { Product } from '@mo7i/shared-types';

const mockProduct: Product = {
  id: 101,
  tenantId: 1,
  barcode: '622000111222',
  name: 'Smartphone Case',
  category: 'Accessories',
  purchasePrice: 20,
  sellingPrice: 50,
  stockQuantity: 15,
  minStockLevel: 2,
  unit: 'item',
  isTaxable: true,
  isActive: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

test('MobileAppManager initializes with default Storefront mode and switches to Merchant POS', () => {
  const manager = new MobileAppManager({
    tenantId: 1,
    tenantSlug: 'apple-store',
    tenantName: 'Apple Store Cairo',
    currency: 'EGP',
  });

  assert.strictEqual(manager.getState().mode, 'STOREFRONT');
  assert.strictEqual(manager.getState().tenant.tenantSlug, 'apple-store');

  manager.setMode('MERCHANT_POS');
  assert.strictEqual(manager.getState().mode, 'MERCHANT_POS');
});

test('MobileAppManager handles cart additions, updates, and tax calculations', () => {
  const manager = new MobileAppManager({
    tenantId: 1,
    tenantSlug: 'demo-store',
    tenantName: 'Demo Store',
    currency: 'SAR',
  });

  manager.addToCart(mockProduct, 2);
  let totals = manager.calculateTotals();
  assert.strictEqual(totals.subtotal, 100);
  assert.strictEqual(totals.tax, 14);
  assert.strictEqual(totals.grandTotal, 114);
  assert.strictEqual(totals.itemCount, 2);

  // Increment item
  manager.addToCart(mockProduct, 1);
  totals = manager.calculateTotals();
  assert.strictEqual(totals.subtotal, 150);
  assert.strictEqual(totals.itemCount, 3);

  // Update quantity
  manager.updateCartQuantity(mockProduct.id, 1);
  totals = manager.calculateTotals();
  assert.strictEqual(totals.subtotal, 50);
  assert.strictEqual(totals.itemCount, 1);
});

test('MobileAppManager executes offline POS checkout and enqueues sync event', async () => {
  const manager = new MobileAppManager(
    {
      tenantId: 1,
      tenantSlug: 'cairo-pos',
      tenantName: 'Cairo Branch',
      currency: 'EGP',
    },
    'MOB-DEVICE-99',
    'MERCHANT_POS'
  );

  manager.addToCart(mockProduct, 2);
  const event = await manager.checkoutMerchantSale(42, 7, 'card');

  assert.strictEqual(event.eventType, 'invoice_created');
  assert.strictEqual(event.tenantId, 1);
  assert.strictEqual(event.terminalId, 'MOB-DEVICE-99');
  assert.strictEqual(event.payload.paymentMethod, 'card');
  assert.strictEqual(event.payload.items.length, 1);
  assert.strictEqual(event.payload.grandTotal, 114);

  // Cart must be empty after checkout
  assert.strictEqual(manager.getState().cart.length, 0);

  // Queue must hold 1 pending event
  const stats = await manager.getSyncQueue().getStats();
  assert.strictEqual(stats.pending, 1);
  assert.strictEqual(stats.total, 1);
});
