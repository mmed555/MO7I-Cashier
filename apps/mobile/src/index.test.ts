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

test('MobileAppManager supports multi-unit cart lines, unit checkout metadata, and offline unit thumbnail cache', async () => {
  const manager = new MobileAppManager(
    {
      tenantId: 3,
      tenantSlug: 'riyadh-mart',
      tenantName: 'Riyadh Mart',
      currency: 'SAR',
    },
    'MOB-UNIT-01',
    'MERCHANT_POS',
    undefined,
    {
      fetchFn: async () =>
        ({
          ok: true,
          status: 200,
          headers: { get: () => 'image/webp' },
          arrayBuffer: async () => new Uint8Array(128).buffer,
        }) as unknown as Response,
    }
  );

  const pieceUnit = {
    id: 301,
    name: 'قطعة',
    factor: 1,
    barcode: 'COLA-1',
    purchase_price: 2,
    selling_price: 3,
    thumbnail_url: '/api/media/tenants/3/products/cola-piece-thumb.webp',
  };
  const cartonUnit = {
    id: 302,
    name: 'كرتونة',
    factor: 24,
    barcode: 'COLA-24',
    purchase_price: 42,
    selling_price: 60,
    thumbnail_url: '/api/media/tenants/3/products/cola-carton-thumb.webp',
  };

  const multiUnitProduct: Product = {
    ...mockProduct,
    id: 202,
    tenantId: 3,
    name: 'كولا بارد',
    thumbnailUrl: '/api/media/tenants/3/products/cola-thumb.webp',
    units: [pieceUnit, cartonUnit],
  };

  const prefetch = await manager.prefetchProductMedia([multiUnitProduct]);
  assert.strictEqual(prefetch.fetched, 3);
  const resolvedCartonImg = await manager.resolveOfflineProductImage(multiUnitProduct, 302);
  assert.ok(resolvedCartonImg?.startsWith('mem://media-cache/'));

  manager.addToCart(multiUnitProduct, 2, pieceUnit);
  manager.addToCart(multiUnitProduct, 1, cartonUnit);
  assert.strictEqual(manager.getState().cart.length, 2);

  const totals = manager.calculateTotals();
  assert.strictEqual(totals.subtotal, 66); // 2*3 + 1*60

  const event = await manager.checkoutMerchantSale(9, 4, 'cash');
  assert.strictEqual(event.payload.items.length, 2);
  assert.strictEqual(event.payload.items[0].productUnitId, 301);
  assert.strictEqual(event.payload.items[1].productUnitId, 302);
  assert.strictEqual(event.payload.items[1].conversionFactor, 24);
  assert.strictEqual(event.payload.items[1].unitName, 'كرتونة');

  // Switching tenant clears old tenant media cache
  manager.setTenant({
    tenantId: 4,
    tenantSlug: 'jeddah-mart',
    tenantName: 'Jeddah Mart',
    currency: 'SAR',
  });
  assert.strictEqual(manager.getMediaCache().getTenantId(), 4);
  assert.strictEqual(manager.getMediaCache().getStats().entryCount, 0);
});
